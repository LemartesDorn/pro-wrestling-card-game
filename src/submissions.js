let activeSubmission = null;
let noSubmissionWin = false;

function isSubmissionCard(cardData) {
    if (!cardData) return false;
    if (cardData.isSubmission === true || cardData.type === 'submission') return true;
    if (cardData.cardCategory === 'Move' && normalizeStyleCode(cardData.style) === 'S') return true;
    return false;
}

function finishSubmissionVisualsIfNeeded() {
    if (!activeSubmission) return;
    if (activeSubmission.isFinisher || activeSubmission.isBmf) {
        removeFinishersFromRing();
        sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' });
    }
}

function startSubmissionSequence(cardData, isFinisher, isBmf = false) {
    activeSubmission = { cardData: cardData, round: 1, isFinisher: isFinisher, isBmf: isBmf };
    processSubmissionRound();
}

function processSubmissionRound() {
    if (!activeSubmission) return;
    const { cardData, round, isFinisher, isBmf } = activeSubmission;
    const titlePrefix = isBmf ? 'БОЛЕВОЙ BMF' : (isFinisher ? 'ФИНИШЁР-БОЛЕВОЙ' : 'БОЛЕВОЙ ЗАХВАТ');
    addBattleLog(`${titlePrefix} — РАУНД ${round}/5: «${cardData.name}»`);

    const rawTargets = Array.isArray(cardData.target) ? cardData.target : String(cardData.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const styleBonus = (isFinisher || isBmf) ? 0 : getStyleDamageBonus(myCharacterData, cardData);
    const baseDmg = (Number(cardData.damage) || 0) + styleBonus;

    let hitExistingInjury = false;

    targets.forEach(part => {
        const alreadyInjured = Boolean(opponentState.injuries && opponentState.injuries[part]);
        const totalDmg = baseDmg + opponentState.damageTokens[part];
        if (totalDmg > 0 && alreadyInjured) hitExistingInjury = true;

        opponentState.parts[part] = Math.max(0, opponentState.parts[part] - totalDmg);
        addBattleLog(`Раунд ${round}: урон ${totalDmg} в ${PART_NAMES_RU[part]} соперника (HP: ${opponentState.parts[part]})`);

        if (opponentState.parts[part] <= 0) {
            if (opponentState.damageTokens[part] < 3) {
                opponentState.damageTokens[part] += 1;
                opponentState.parts[part] = MAX_PART_HP[part];
                addBattleLog(`Жетон повреждения (${opponentState.damageTokens[part]}/3) на ${PART_NAMES_RU[part]}!`);
            } else {
                opponentState.parts[part] = 0;
                if (!opponentState.injuries[part]) {
                    opponentState.injuries[part] = true;
                    addBattleLog(`ЖЕТОН ТРАВМЫ на ${PART_NAMES_RU[part]} (+1 к d20)! У соперника есть шанс вырваться!`);
                }
            }
        }
    });

    updateAllUI();
    syncGameState();

    if (hitExistingInjury) {
        const msg = `АВТОМАТИЧЕСКАЯ СДАЧА! Болевой пришёлся по уже травмированной конечности!`;
        showNotification(gameScene, msg);
        addBattleLog(msg);
        handleSubmissionVictory();
        return;
    }

    if (!isFinisher && !isBmf) {
        showNotification(gameScene, `Раунд ${round}: ожидание реакции соперника...`);
        sendNetworkData({ type: 'SUBMISSION_ESCAPE_PROMPT', cardData: cardData, round: round });
    } else {
        setTimeout(() => rollSubmissionCheck(false), 900);
    }
}

function rollSubmissionCheck(escapedByDiscard) {
    if (!activeSubmission) return;
    const { cardData, round, isFinisher, isBmf } = activeSubmission;

    if (escapedByDiscard) {
        finishSubmissionVisualsIfNeeded();
        activeSubmission = null;
        pendingAttackCard = null;
        const msg = `Соперник сбросил 2 карты и вырвался из болевого! Твой ход завершён.`;
        showNotification(gameScene, msg);
        addBattleLog(msg);
        setTimeout(() => finishMyTurn(), 900);
        return;
    }

    const r = rollD20WithPenalty(playerState);
    const oppFat = getFatigue(opponentState);
    const bonusVal = isBmf ? 10 : (isFinisher ? 5 : 0);
    const threshold = oppFat + bonusVal;

    const isCritFail = (!isBmf) && (r.raw === 20);
    const isHeld = (!isCritFail) && (r.total <= threshold);

    showDiceRollAnimation(gameScene, {
        label: `БОЛЕВОЙ РАУНД ${round}/5`,
        raw: r.raw, penalty: r.penalty, total: r.total,
        targetBase: oppFat, targetBonus: bonusVal,
        isSuccess: isHeld, isCritFail: isCritFail
    }, true);

    const animWait = r.penalty > 0 ? 1650 : 1200;

    setTimeout(() => {
        const bonusStr = bonusVal > 0 ? ` + ${bonusVal}` : '';
        const penStr = r.penalty > 0 ? ` (${r.raw} + ${r.penalty} травм)` : '';
        addBattleLog(`ПРОВЕРКА БОЛЕВОГО Р.${round} (d20): ${r.total}${penStr} (Порог: ${oppFat}${bonusStr})`);

        if (isCritFail) {
            finishSubmissionVisualsIfNeeded();
            activeSubmission = null;
            pendingAttackCard = null;
            showNotification(gameScene, 'КРИТИЧЕСКИЙ РЕВЕРС (20) НА БОЛЕВОМ! Сброс руки, моментума и хода!');
            addBattleLog('Критическая неудача (20) на болевом — РЕВЕРС!');
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = new Array();
            playerState.momentum = 0;
            renderPlayerHand();
            updateDiscardText();
            finishMyTurn();
        } else if (isHeld) {
            if (round >= 5) {
                const winMsg = `5 РАУНДОВ ЗАВЕРШЕНО! Соперник не выдержал боли и сдался!`;
                showNotification(gameScene, winMsg);
                addBattleLog(winMsg);
                handleSubmissionVictory();
            } else {
                activeSubmission.round += 1;
                processSubmissionRound();
            }
        } else {
            finishSubmissionVisualsIfNeeded();
            activeSubmission = null;
            pendingAttackCard = null;
            if (!pinAttemptedThisTurn) canAttemptPin = true;
            updateAllUI();
            showNotification(gameScene, 'СОПЕРНИК ВЫРВАЛСЯ ИЗ ЗАХВАТА! Ход остаётся у тебя.');
            addBattleLog('Соперник вырвался из болевого захвата');
        }
    }, animWait);
}

function handleSubmissionVictory() {
    finishSubmissionVisualsIfNeeded();
    activeSubmission = null;
    pendingAttackCard = null;

    if (!noSubmissionWin) {
        setTimeout(() => endMatch('ПОБЕДА БОЛЕВЫМ ПРИЁМОМ!', 'Соперник постучал в знак сдачи!'), 900);
    } else {
        opponentState.momentum = 0;
        canAttemptPin = false;
        pinAttemptedThisTurn = false;
        canAttemptFinisherPin = false;
        canAttemptSuperPin = false;
        drawMovesToFive();
        updateAllUI();
        sendNetworkData({ type: 'SUBMISSION_NO_WIN_PENALTY' });
        syncGameState();
        showNotification(gameScene, 'Сдача! Победа сабмишеном отключена — ты начинаешь новый ход!');
    }
}
