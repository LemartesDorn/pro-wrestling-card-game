function checkPostHitRolls(targets, had3HeadDmgTokens, triggerDq, forceChairKoRoll = false) {
    const needsKoRoll = (targets.includes('head') && had3HeadDmgTokens) || forceChairKoRoll;

    if (needsKoRoll) {
        const r = rollD20WithPenalty(playerState);
        const isKo = r.total <= 10;
        const penStr = r.penalty > 0 ? ` (${r.raw} + ${r.penalty} травм)` : '';
        showDiceRollAnimation(gameScene, {
            label: forceChairKoRoll ? 'НОКАУТ ОТ СТУЛА (3 УДАРА)' : 'БРОСОК НА НОКАУТ',
            raw: r.raw, penalty: r.penalty, total: r.total,
            targetBase: 10, targetBonus: 0, isSuccess: isKo, isCritFail: false
        }, true);

        const waitMs = r.penalty > 0 ? 1650 : 1200;
        setTimeout(() => {
            const msg = `БРОСОК НА НОКАУТ (d20): ${r.total}${penStr}! ${isKo ? 'НОКАУТ!' : 'Соперник устоял!'}`;
            showNotification(gameScene, msg); addBattleLog(msg);
            if (isKo) {
                if (!noDisqualification) return endMatch('ПОБЕДА НОКАУТОМ!', 'Ты нокаутировал соперника!');
                opponentState.momentum = 0; drawMovesToFive();
                sendNetworkData({ type: 'KO_NO_DQ_PENALTY' }); syncGameState();
            }
        }, waitMs);
    }

    if (triggerDq) {
        const r = rollD20WithPenalty(playerState);
        const isDq = r.total >= 11;
        const penStr = r.penalty > 0 ? ` (${r.raw} + ${r.penalty} травм)` : '';
        showDiceRollAnimation(gameScene, {
            label: 'ПРОВЕРКА ДИСКВАЛИФИКАЦИИ', raw: r.raw, penalty: r.penalty, total: r.total,
            targetBase: 10, targetBonus: 0, isSuccess: !isDq, isCritFail: false
        }, true);

        const waitMs = r.penalty > 0 ? 1650 : 1200;
        setTimeout(() => {
            const msg = `DQ-БРОСОК (d20): ${r.total}${penStr}! ${isDq ? 'ДИСКВАЛИФИКАЦИЯ!' : 'Рефери не заметил!'}`;
            showNotification(gameScene, msg); addBattleLog(msg);
            if (isDq) endMatch('ДИСКВАЛИФИКАЦИЯ!', 'Рефери дисквалифицировал тебя!');
        }, waitMs);
    }
}

function attemptPinfall(pinType = 'normal') {
    if (!isMyTurn) return;
    if (pinType === 'super') { if (!canAttemptSuperPin) return; canAttemptSuperPin = false; }
    else if (pinType === 'enhanced') { if (!canAttemptFinisherPin) return; canAttemptFinisherPin = false; }
    else { if (!canAttemptPin || pinAttemptedThisTurn) return; canAttemptPin = false; pinAttemptedThisTurn = true; }

    if (typeof resetSuplexChain === 'function') {
        resetSuplexChain();
        renderPlayerHand();
    }
    updatePinButtons();
    updateTurnIndicator();

    const r = rollD20WithPenalty(playerState);
    const oppFat = getFatigue(opponentState);
    const bonusVal = pinType === 'super' ? 10 : (pinType === 'enhanced' ? 5 : 0);
    const threshold = oppFat + bonusVal;

    const isCritFail = (pinType !== 'super') && (r.raw === 20);
    const isSuccess = (!isCritFail) && (r.total <= threshold);
    const labelTitle = pinType === 'super' ? 'СУПЕР-УДЕРЖАНИЕ' : (pinType === 'enhanced' ? 'УСИЛЕННОЕ УДЕРЖАНИЕ' : 'УДЕРЖАНИЕ');

    showDiceRollAnimation(gameScene, {
        label: labelTitle, raw: r.raw, penalty: r.penalty, total: r.total,
        targetBase: oppFat, targetBonus: bonusVal, isSuccess: isSuccess, isCritFail: isCritFail
    }, true);

    const waitMs = r.penalty > 0 ? 1650 : 1200;
    setTimeout(() => {
        const penStr = r.penalty > 0 ? ` (${r.raw} + ${r.penalty} травм)` : '';
        const bonusNote = bonusVal > 0 ? ` + ${bonusVal}` : '';
        addBattleLog(`${labelTitle} (d20): ${r.total}${penStr} (Порог: ${oppFat}${bonusNote})`);

        if (isCritFail) {
            showNotification(gameScene, 'РЕВЕРС (20)! Сброс руки, моментума и хода!');
            playerHand.forEach(c => discardPileData.push(c)); playerHand = new Array(); playerState.momentum = 0;
            renderPlayerHand(); updateDiscardText(); finishMyTurn();
        } else if (isSuccess) endMatch('ПОБЕДА УДЕРЖАНИЕМ!', `1... 2... 3! (${r.total} <= ${threshold})`);
        else showNotification(gameScene, 'ВЫРВАЛСЯ! Матч продолжается.');
    }, waitMs);
}

function endMatch(title, reason) {
    addBattleLog(`МАТЧ ОКОНЧЕН: ${reason}`);
    sendNetworkData({ type: 'MATCH_OVER', title, reason });
    showMatchOverModal(gameScene, title, reason);
}
