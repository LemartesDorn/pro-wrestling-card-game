const MAX_PART_HP = { head: 10, body: 20, arms: 10, legs: 10 };
const PART_NAMES_RU = { head: 'Голову', body: 'Тело', arms: 'Руки', legs: 'Ноги' };

let playerHand = new Array();
let canAttemptPin = false;
let pinAttemptedThisTurn = false;
let pendingAttackCard = null;
let noDisqualification = false;
let battleLog = new Array();

function createInitialWrestlerState() {
    return {
        parts: { head: 10, body: 20, arms: 10, legs: 10 },
        damageTokens: { head: 0, body: 0, arms: 0, legs: 0 },
        injuries: { head: false, body: false, arms: false, legs: false },
        momentum: 0, bleeding: 0
    };
}

function getInjuryCount(state) {
    const inj = state.injuries || {};
    return (inj.head ? 1 : 0) + (inj.body ? 1 : 0) + (inj.arms ? 1 : 0) + (inj.legs ? 1 : 0);
}

function getFatigue(state) {
    const dmg = state.damageTokens || { head: 0, body: 0, arms: 0, legs: 0 };
    const bleedVal = Number(state.bleeding) || 0;
    return dmg.head + dmg.body + dmg.arms + dmg.legs + getInjuryCount(state) + bleedVal;
}

function rollD20WithPenalty(rollerState) {
    const raw = Math.floor(Math.random() * 20) + 1;
    const penalty = getInjuryCount(rollerState);
    return { raw, penalty, total: raw + penalty };
}

function addBattleLog(text, sync = true) {
    const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    battleLog.push(`[${time}] ${text}`);
    if (sync) sendNetworkData({ type: 'LOG_EVENT', msg: text, addToLog: true });
}

function normalizeTargetPart(raw) {
    const t = String(raw || '').trim().toLowerCase();
    if (t === 'head' || t === 'голова' || t === 'h') return 'head';
    if (t === 'body' || t === 'тело' || t === 'chest' || t === 'b') return 'body';
    if (t === 'arms' || t === 'руки' || t === 'a') return 'arms';
    if (t === 'legs' || t === 'ноги' || t === 'l') return 'legs';
    return null;
}

// Единая функция нанесения урона с переносом избыточного урона через пороги жетонов
function applyDamageToPart(targetState, part, baseDamage, note = '') {
    const totalIncoming = baseDamage + (targetState.damageTokens[part] || 0);
    addBattleLog(`Урон ${totalIncoming}${note} в ${PART_NAMES_RU[part]} соперника`);

    if (targetState.injuries[part]) {
        targetState.parts[part] = 0;
        return;
    }

    let remaining = totalIncoming;
    while (remaining > 0 && !targetState.injuries[part]) {
        if (remaining < targetState.parts[part]) {
            targetState.parts[part] -= remaining;
            remaining = 0;
        } else {
            remaining -= targetState.parts[part];
            if (targetState.damageTokens[part] < 3) {
                targetState.damageTokens[part] += 1;
                targetState.parts[part] = MAX_PART_HP[part];
                addBattleLog(`Жетон повреждения (${targetState.damageTokens[part]}/3) на ${PART_NAMES_RU[part]}!`);
            } else {
                targetState.parts[part] = 0;
                targetState.injuries[part] = true;
                remaining = 0;
                addBattleLog(`ЖЕТОН ТРАВМЫ на ${PART_NAMES_RU[part]} (+1 к d20)!`);
            }
        }
    }
    addBattleLog(`Осталось HP (${PART_NAMES_RU[part]}): ${targetState.parts[part]} [Повр: ${targetState.damageTokens[part]}/3]`);
}

function drawMovesToFive(isInitial = false) {
    const fallbackMoves = new Array(
        { name: 'Hurricanrana', style: 'A', damage: 3, target: 'head' },
        { name: 'Moonsault', style: 'A', damage: 4, target: 'body' },
        { name: 'Arm Bar', style: 'T', damage: 3, target: 'arms' },
        { name: 'Hype Taunt (+8 MOM)', style: 'T', damage: 0, target: 'body', bonusMomentum: 8, effect: 'Даёт +8 к моментуму' },
        { name: 'BMF Boost (Счётчики = 4)', damage: 0, target: 'body', setAllStyleCounts4: true, effect: 'Ставит счётчики всех стилей за ход на 4/5' },
        { name: 'Powerbomb', style: 'P', damage: 5, target: 'body' },
        { name: 'Clothesline', style: 'P', damage: 4, target: 'head' },
        { name: 'Figure Four', style: 'S', damage: 2, target: 'legs', type: 'submission' },
        { name: 'Crossface', style: 'S', damage: 2, target: 'head, arms', type: 'submission' }
    );
    const hasFullTypedDeck = gameDatabase.moves && gameDatabase.moves.length > 1 && gameDatabase.moves[0].style;
    const pool = hasFullTypedDeck ? gameDatabase.moves : fallbackMoves;

    while (playerHand.length < 5) {
        const randomCard = pool[Math.floor(Math.random() * pool.length)];
        playerHand.push({ ...randomCard, cardCategory: 'Move', color: 0xc77d1e, uid: Math.random() });
    }
    if (!isInitial) { renderPlayerHand(); syncGameState(); }
}

function initiateAttack(cardData) {
    const isSub = isSubmissionCard(cardData);
    const styleBonus = getStyleDamageBonus(myCharacterData, cardData);
    const passiveHaz = isSub ? 0 : getPassiveHazardBonus();
    const activeHaz = isSub ? { dmgBonus: 0, count: 0 } : getStagedActiveHazardsBonus();

    const enrichedCard = {
        ...cardData,
        effectiveBaseDamage: (Number(cardData.damage) || 0) + styleBonus + passiveHaz + activeHaz.dmgBonus,
        usedHazardCount: activeHaz.count,
        hazardDmgBonus: passiveHaz + activeHaz.dmgBonus
    };

    pendingAttackCard = enrichedCard;
    addBattleLog(`Ты проводишь приём «${cardData.name}»`);
    if (cardData.cardCategory === 'BigMatchFinisher') return executeBigMatchFinisher(enrichedCard);
    if (cardData.cardCategory === 'Finisher') return handleFinisherAttack(enrichedCard);

    showNotification(gameScene, 'Ожидание реакции соперника...');
    sendNetworkData({ type: 'ATTACK_DECLARED', cardData: enrichedCard });
}

function resolveAttackOnAttackerSide(cardData, wasBlocked) {
    const isFinisher = cardData.cardCategory === 'Finisher';
    const isWeaponHit = cardData.hcType === 'Weapon';
    const hazardCount = Number(cardData.usedHazardCount) || 0;

    if (wasBlocked) {
        pendingAttackCard = null; consecutiveChairHits = 0;
        resolveStagedHazardsAfterAttack(false, true);
        showNotification(gameScene, 'Соперник заблокировал приём!');
        addBattleLog(`Соперник заблокировал приём «${cardData.name}» сбросом карты`);
        return syncGameState();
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
        const extraMom = (Number(cardData.bonusMomentum) || 0) + hazardCount;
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
    const hazNote = cardData.hazardDmgBonus > 0 ? ` (вкл. +${cardData.hazardDmgBonus} от Hazard)` : '';

    targets.forEach(part => applyDamageToPart(opponentState, part, baseDmg, hazNote));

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

