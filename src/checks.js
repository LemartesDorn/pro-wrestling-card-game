function checkPostHitRolls(targets, had3HeadDmgTokens, category) {
    if (targets.includes('head') && had3HeadDmgTokens) {
        const r = rollD20WithPenalty(playerState);
        const isKo = r.total <= 10;
        showDiceRollAnimation(gameScene, { label: 'БРОСОК НА НОКАУТ (<= 10)', raw: r.raw, penalty: r.penalty, total: r.total, isSuccess: isKo, isCritFail: false }, true);
        setTimeout(() => {
            const msg = `БРОСОК НА НОКАУТ (d20): ${r.total}! ${isKo ? 'НОКАУТ!' : 'Соперник устоял!'}`;
            showNotification(gameScene, msg); addBattleLog(msg);
            if (isKo) {
                if (!noDisqualification) return endMatch('ПОБЕДА НОКАУТОМ!', 'Ты нокаутировал соперника!');
                opponentState.momentum = 0; drawMovesToFive();
                sendNetworkData({ type: 'KO_NO_DQ_PENALTY' }); syncGameState();
            }
        }, 1150);
    }
    if (category === 'Hardcore') {
        const r = rollD20WithPenalty(playerState);
        const isDq = r.total >= 11;
        showDiceRollAnimation(gameScene, { label: 'DQ-БРОСОК (Нужно <= 10)', raw: r.raw, penalty: r.penalty, total: r.total, isSuccess: !isDq, isCritFail: false }, true);
        setTimeout(() => {
            const msg = `DQ-БРОСОК (d20): ${r.total}! ${isDq ? 'ДИСКВАЛИФИКАЦИЯ!' : 'Рефери не заметил!'}`;
            showNotification(gameScene, msg); addBattleLog(msg);
            if (isDq) endMatch('ДИСКВАЛИФИКАЦИЯ!', 'Рефери дисквалифицировал тебя!');
        }, 1150);
    }
}

function attemptPinfall(isPostFinisher = false) {
    if (!isMyTurn) return;
    if (isPostFinisher) { if (!canAttemptFinisherPin) return; canAttemptFinisherPin = false; }
    else { if (!canAttemptPin || pinAttemptedThisTurn) return; canAttemptPin = false; pinAttemptedThisTurn = true; }
    updatePinButtons();

    const r = rollD20WithPenalty(playerState);
    const oppFat = getFatigue(opponentState);
    const threshold = isPostFinisher ? (oppFat + 5) : oppFat;
    const isSuccess = (r.raw !== 20) && (r.total <= threshold);

    showDiceRollAnimation(gameScene, {
        label: `${isPostFinisher ? 'ПОСТ-ФИНИШЁР УДЕРЖАНИЕ' : 'УДЕРЖАНИЕ'} (<= ${threshold})`,
        raw: r.raw, penalty: r.penalty, total: r.total, isSuccess: isSuccess, isCritFail: r.raw === 20
    }, true);

    setTimeout(() => {
        const bonusNote = isPostFinisher ? ' + 5 финишёр' : '';
        const msg = `${isPostFinisher ? 'ПОСТ-ФИНИШЁР УДЕРЖАНИЕ' : 'УДЕРЖАНИЕ'} (d20): ${r.total} (Порог: ${oppFat}${bonusNote})`;
        addBattleLog(msg);

        if (r.raw === 20) {
            showNotification(gameScene, 'РЕВЕРС (20)! Сброс руки, моментума и хода!');
            playerHand.forEach(c => discardPileData.push(c)); playerHand = new Array(); playerState.momentum = 0;
            renderPlayerHand(); updateDiscardText(); finishMyTurn();
        } else if (isSuccess) endMatch('ПОБЕДА УДЕРЖАНИЕМ!', `1... 2... 3! (${r.total} <= ${threshold})`);
        else showNotification(gameScene, 'ВЫРВАЛСЯ! Матч продолжается.');
    }, 1150);
}

function endMatch(title, reason) {
    addBattleLog(`МАТЧ ОКОНЧЕН: ${reason}`);
    sendNetworkData({ type: 'MATCH_OVER', title, reason });
    showMatchOverModal(gameScene, title, reason);
}
