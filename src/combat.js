function initiateAttack(cardData) {
    const isSub = isSubmissionCard(cardData);
    const isSuplex = isSuplexCard(cardData);
    if (!isSuplex) resetSuplexChain();

    const styleBonus = getStyleDamageBonus(myCharacterData, cardData);
    const passiveHaz = isSub ? 0 : getPassiveHazardBonus();
    const activeHaz = isSub ? { dmgBonus: 0, count: 0 } : getStagedActiveHazardsBonus();
    const chainBonus = isSuplex ? suplexChainCount : 0;
    const isUnblockableChain = isSuplex && (chainBonus > 0);

    const enrichedCard = {
        ...cardData,
        effectiveBaseDamage: (Number(cardData.damage) || 0) + styleBonus + passiveHaz + activeHaz.dmgBonus + chainBonus,
        usedHazardCount: activeHaz.count,
        hazardDmgBonus: passiveHaz + activeHaz.dmgBonus,
        suplexChainBonus: chainBonus,
        unblockableSuplex: isUnblockableChain
    };

    pendingAttackCard = enrichedCard;
    const chainNote = isUnblockableChain ? ` [ЦЕПОЧКА +${chainBonus}, НЕ БЛОКИРУЕТСЯ]` : '';
    addBattleLog(`Ты проводишь приём «${cardData.name}»${chainNote}`);

    if (cardData.cardCategory === 'BigMatchFinisher') return executeBigMatchFinisher(enrichedCard);
    if (cardData.cardCategory === 'Finisher') return handleFinisherAttack(enrichedCard);

    sendNetworkData({ type: 'ATTACK_DECLARED', cardData: enrichedCard });
    if (isUnblockableChain) {
        resolveAttackOnAttackerSide(enrichedCard, false);
    } else {
        showNotification(gameScene, 'Ожидание реакции соперника...');
    }
}

function resolveAttackOnAttackerSide(cardData, wasBlocked) {
    const isFinisher = cardData.cardCategory === 'Finisher';
    const isWeaponHit = cardData.hcType === 'Weapon';
    const hazardCount = Number(cardData.usedHazardCount) || 0;
    const chainBonus = Number(cardData.suplexChainBonus) || 0;

    if (wasBlocked) {
        pendingAttackCard = null; consecutiveChairHits = 0; resetSuplexChain();
        resolveStagedHazardsAfterAttack(false, true);
        renderPlayerHand();
        showNotification(gameScene, 'Соперник заблокировал приём!');
        addBattleLog(`Соперник заблокировал приём «${cardData.name}» сбросом карты`);
        return syncGameState();
    }

    if (isSuplexCard(cardData)) {
        suplexChainCount += 1;
        renderPlayerHand();
        if (suplexChainCount > 1) showNotification(gameScene, `Серия суплексов (${suplexChainCount})! Следующий: +${suplexChainCount} урона и моментума!`);
    } else {
        resetSuplexChain();
    }

    if (isWeaponHit && cardData.uid) {
        const wIdx = activeEffectZoneItems.findIndex(x => x.uid === cardData.uid);
        if (wIdx !== -1) {
            activeEffectZoneItems[wIdx].currentUses -= 1;
            if (activeEffectZoneItems[wIdx].currentUses <= 0) {
                const brokenW = activeEffectZoneItems.splice(wIdx, 1)[0];
                discardPileData.push(brokenW);
                addBattleLog(`Оружие «${brokenW.name}» сломалось и ушло в сброс!`);
            }
            if (typeof renderEffectZone === 'function') renderEffectZone();
            sendNetworkData({ type: 'CONSUME_WEAPON_USE', uid: cardData.uid });
        }
    }

    resolveStagedHazardsAfterAttack(true, true);

    if (isFinisher) { playerState.momentum = 0; opponentState.momentum = 0; }
    else {
        const extraMom = (Number(cardData.bonusMomentum) || 0) + hazardCount + chainBonus;
        playerState.momentum = Math.min(10, playerState.momentum + 1 + extraMom);
        if (opponentState.momentum < 10) opponentState.momentum = Math.max(0, opponentState.momentum - (1 + hazardCount));
    }

    if (cardData.cardCategory === 'Move') registerSuccessfulMoveForBmf(cardData);

    if (isSubmissionCard(cardData)) {
        updateAllUI(); syncGameState();
        return startSubmissionSequence(cardData, isFinisher, false);
    }

    pendingAttackCard = null;
    const rawTargets = Array.isArray(cardData.target) ? cardData.target : String(cardData.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const had3HeadDmgTokens = opponentState.damageTokens.head >= 3;
    const baseDmg = cardData.effectiveBaseDamage !== undefined ? Number(cardData.effectiveBaseDamage) : (Number(cardData.damage) || 0);

    const notes = new Array();
    if (cardData.hazardDmgBonus > 0) notes.push(`+${cardData.hazardDmgBonus} от Hazard`);
    if (chainBonus > 0) notes.push(`+${chainBonus} от цепочки`);
    const noteStr = notes.length > 0 ? ` (вкл. ${notes.join(', ')})` : '';

    targets.forEach(part => applyDamageToPart(opponentState, part, baseDmg, noteStr));

    let forceChairKoRoll = false;
    if (cardData.specialEffect === 'chair_ko') {
        consecutiveChairHits += 1;
        if (consecutiveChairHits >= 3) { forceChairKoRoll = true; consecutiveChairHits = 0; }
    } else consecutiveChairHits = 0;

    if (cardData.specialEffect === 'bleed_1') {
        opponentState.bleeding = Math.min(3, (Number(opponentState.bleeding) || 0) + 1);
        addBattleLog(`У соперника открылось кровотечение (${opponentState.bleeding}/3)!`);
    } else if (cardData.specialEffect === 'discard_hand') {
        opponentHandCount = 0; sendNetworkData({ type: 'BMF_DISCARD_HAND' });
        addBattleLog('Грязный приём! Соперник сбрасывает всю руку!');
    } else if (cardData.specialEffect === 'lose_mom_2') {
        opponentState.momentum = Math.max(0, opponentState.momentum - 2);
        addBattleLog('Грязный приём! Соперник теряет ещё 2 моментума!');
    }

    if (isFinisher) {
        canAttemptFinisherPin = true;
        setTimeout(() => { removeFinishersFromRing(); sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' }); }, 1500);
    } else if ((cardData.cardCategory === 'Move' || cardData.cardCategory === 'Hardcore') && !pinAttemptedThisTurn) {
        canAttemptPin = true;
    }

    const triggerDq = (cardData.cardCategory === 'Hardcore') || (hazardCount > 0);
    updateAllUI(); syncGameState();
    checkPostHitRolls(targets, had3HeadDmgTokens, triggerDq, forceChairKoRoll);
}
