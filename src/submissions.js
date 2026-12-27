let activeSubmission = null; // { cardData, round, isFinisher }
let noSubmissionWin = false;

function isSubmissionCard(cardData) {
    if (!cardData) return false;
    if (cardData.isSubmission === true || cardData.type === 'submission') return true;
    // Для регулярных приёмов: если у карты указан стиль S (Submission), считаем её болевым приёмом
    if (cardData.cardCategory === 'Move' && normalizeStyleCode(cardData.style) === 'S') return true;
    return false;
}

function startSubmissionSequence(cardData, isFinisher) {
    activeSubmission = {
        cardData: cardData,
        round: 1,
        isFinisher: isFinisher
    };
    processSubmissionRound();
}

function processSubmissionRound() {
    if (!activeSubmission) return;
    const { cardData, round, isFinisher } = activeSubmission;
    const roundTitle = `${isFinisher ? 'ФИНИШЁР-БОЛЕВОЙ' : 'БОЛЕВОЙ ЗАХВАТ'} — РАУНД ${round}/5`;
    addBattleLog(`${roundTitle}: «${cardData.name}»`);

    // 1. Нанесение урона раунда
    const rawTargets = Array.isArray(cardData.target) ? cardData.target : String(cardData.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const styleBonus = isFinisher ? 0 : getStyleDamageBonus(myCharacterData, cardData);
    const baseDmg = (Number(cardData.damage) || 0) + styleBonus;

    let hitExistingInjury = false;

    targets.forEach(part => {
        // Проверяем, стоял ли жетон травмы ДО нанесения урона в этом раунде
        const alreadyInjured = Boolean(opponentState.injuries && opponentState.injuries[part]);
        const totalDmg = baseDmg + opponentState.damageTokens[part];

        if (totalDmg > 0 && alreadyInjured) {
            hitExistingInjury = true;
        }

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

    // 2. Автоматическая сдача, если урон прошёл по конечности, на которой УЖЕ стоял жетон травмы
    if (hitExistingInjury) {
        const msg = `АВТОМАТИЧЕСКАЯ СДАЧА! Болевой пришёлся по уже травмированной конечности!`;
        showNotification(gameScene, msg);
        addBattleLog(msg);
        handleSubmissionVictory();
        return;
    }

    // 3. Проверка на вырывание: если обычный болевой — даём защищающемуся выбор (сбросить 2 карты или терпеть бросок)
    if (!isFinisher) {
        showNotification(gameScene, `Раунд ${round}: ожидание реакции соперника...`);
        sendNetworkData({ type: 'SUBMISSION_ESCAPE_PROMPT', cardData: cardData, round: round });
    } else {
        // Для финишёра-болевого сброс 2 карт недоступен — сразу кидаем дайс (+5 к порогу)
        setTimeout(() => rollSubmissionCheck(false), 900);
    }
}

// Обработка ответа защищающегося или автоматический бросок d20
function rollSubmissionCheck(escapedByDiscard) {
    if (!activeSubmission) return;
    const { cardData, round, isFinisher } = activeSubmission;

    if (escapedByDiscard) {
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
    const threshold = isFinisher ? (oppFat + 5) : oppFat;
    const bonusStr = isFinisher ? ' + 5 финишёр' : '';
    const penStr = r.penalty > 0 ? ` (${r.raw} + ${r.penalty} травм)` : '';
    const msg = `ПРОВЕРКА БОЛЕВОГО Р.${round} (d20): ${r.total}${penStr} (Порог: ${oppFat}${bonusStr})`;
    showNotification(gameScene, msg);
    addBattleLog(msg);

    if (r.raw === 20) {
        activeSubmission = null;
        pendingAttackCard = null;
        setTimeout(() => {
            showNotification(gameScene, 'КРИТИЧЕСКИЙ РЕВЕРС (20) НА БОЛЕВОМ! Сброс руки, моментума и хода!');
            addBattleLog('Критическая неудача (20) на болевом — РЕВЕРС!');
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = new Array();
            playerState.momentum = 0;
            renderPlayerHand();
            updateDiscardText();
            finishMyTurn();
        }, 1200);
    } else if (r.total <= threshold) {
        // Соперник не вырвался
        if (round >= 5) {
            const winMsg = `5 РАУНДОВ ЗАВЕРШЕНО! Соперник не выдержал боли и сдался!`;
            showNotification(gameScene, winMsg);
            addBattleLog(winMsg);
            handleSubmissionVictory();
        } else {
            activeSubmission.round += 1;
            setTimeout(() => processSubmissionRound(), 1100);
        }
    } else {
        // Соперник вырвался по дайсу, но ход остаётся у атакующего!
        activeSubmission = null;
        pendingAttackCard = null;
        if (!pinAttemptedThisTurn) canAttemptPin = true;
        updateAllUI();
        setTimeout(() => {
            showNotification(gameScene, 'СОПЕРНИК ВЫРВАЛСЯ ИЗ ЗАХВАТА! Ход остаётся у тебя.');
            addBattleLog('Соперник вырвался из болевого захвата');
        }, 900);
    }
}

function handleSubmissionVictory() {
    activeSubmission = null;
    pendingAttackCard = null;

    if (!noSubmissionWin) {
        setTimeout(() => {
            endMatch('ПОБЕДА БОЛЕВЫМ ПРИЁМОМ!', 'Соперник постучал в знак сдачи!');
        }, 900);
    } else {
        // Если победа сабмишеном отключена правилами матча: соперник теряет руку и моментум, атакующий начинает новый ход
        opponentState.momentum = 0;
        canAttemptPin = false;
        pinAttemptedThisTurn = false;
        canAttemptFinisherPin = false;
        drawMovesToFive();
        updateAllUI();
        sendNetworkData({ type: 'SUBMISSION_NO_WIN_PENALTY' });
        syncGameState();
        showNotification(gameScene, 'Сдача! В этом матче победа сабмишеном отключена — ты начинаешь новый ход!');
    }
}
