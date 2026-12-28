let canAttemptFinisherPin = false;

function handleFinisherAttack(cardData) {
    sendNetworkData({ type: 'ATTACK_DECLARED', cardData });

    if (playerState.momentum >= 10) {
        const msg = `МАКСИМУМ МОМЕНТУМА! Финишёр «${cardData.name}» проходит без броска!`;
        showNotification(gameScene, msg);
        addBattleLog(msg);
        resolveAttackOnAttackerSide(cardData, false);
        return;
    }

    const rollObj = rollD20WithPenalty(playerState);
    const oppFatigue = getFatigue(opponentState);
    const penStr = rollObj.penalty > 0 ? ` (${rollObj.raw} + ${rollObj.penalty} травм)` : '';
    const isSuccess = (rollObj.raw !== 20) && (rollObj.total <= oppFatigue);

    showDiceRollAnimation(gameScene, {
        label: 'ПРОВЕРКА ФИНИШЁРА',
        raw: rollObj.raw, penalty: rollObj.penalty, total: rollObj.total,
        targetBase: oppFatigue, targetBonus: 0,
        isSuccess: isSuccess, isCritFail: rollObj.raw === 20
    }, true);

    const waitMs = rollObj.penalty > 0 ? 1650 : 1200;

    setTimeout(() => {
        if (isSuccess) {
            const msg = `ФИНИШЁР ПРОШЁЛ! d20: ${rollObj.total}${penStr} <= Усталости (${oppFatigue})`;
            showNotification(gameScene, msg);
            addBattleLog(msg);
            resolveAttackOnAttackerSide(cardData, false);
        } else {
            pendingAttackCard = null;
            resolveStagedHazardsAfterAttack(false, true);
            const lostMomentum = playerState.momentum;
            playerState.momentum = 0;

            if (rollObj.raw === 20) {
                opponentState.momentum = 10;
                const msg = `КРИТИЧЕСКИЙ РЕВЕРС (20)! Сброс руки, моментум соперника 10/10, ход передан!`;
                showNotification(gameScene, msg);
                addBattleLog(msg);
            } else {
                opponentState.momentum = Math.min(10, opponentState.momentum + lostMomentum);
                const msg = `РЕВЕРС! d20: ${rollObj.total}${penStr} > ${oppFatigue}. Сброс руки, +${lostMomentum} моментума сопернику!`;
                showNotification(gameScene, msg);
                addBattleLog(msg);
            }

            playerHand.forEach(c => discardPileData.push(c));
            playerHand = new Array();
            renderPlayerHand();
            updateDiscardText();
            updateAllUI();
            syncGameState();

            setTimeout(() => {
                removeFinishersFromRing();
                sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' });
                finishMyTurn();
            }, 900);
        }
    }, waitMs);
}
