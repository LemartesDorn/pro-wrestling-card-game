const MAX_PART_HP = { head: 10, body: 20, arms: 10, legs: 10 };

let playerHand = [];
let canAttemptPin = false;
let pendingAttackCard = null;
let noDisqualification = false;

function createInitialWrestlerState() {
    return {
        parts: { head: 10, body: 20, arms: 10, legs: 10 },
        injuries: { head: 0, body: 0, arms: 0, legs: 0 },
        momentum: 0,
        bleeding: false
    };
}

function getFatigue(state) {
    const inj = state.injuries;
    return inj.head + inj.body + inj.arms + inj.legs + (state.bleeding ? 1 : 0);
}

function rollD20() {
    return Math.floor(Math.random() * 20) + 1;
}

// Нормализация названия части тела (поддержка англ, рус и букв H/B/A/L)
function normalizeTargetPart(raw) {
    const t = String(raw || '').trim().toLowerCase();
    if (t === 'head' || t === 'голова' || t === 'h') return 'head';
    if (t === 'body' || t === 'тело' || t === 'chest' || t === 'b') return 'body';
    if (t === 'arms' || t === 'руки' || t === 'a') return 'arms';
    if (t === 'legs' || t === 'ноги' || t === 'l') return 'legs';
    return null;
}

function drawMovesToFive(isInitial = false) {
    const pool = (gameDatabase.moves && gameDatabase.moves.length > 0)
        ? gameDatabase.moves
        : [
            { name: 'Chop', damage: 3, target: 'body' },
            { name: 'Clothesline', damage: 4, target: 'head' },
            { name: 'Arm Drag', damage: 3, target: 'arms' },
            { name: 'Low Kick', damage: 3, target: 'legs' },
            { name: 'Body Slam', damage: 5, target: 'body' }
        ];

    while (playerHand.length < 5) {
        const randomCard = pool[Math.floor(Math.random() * pool.length)];
        playerHand.push({ ...randomCard, cardCategory: 'Move', color: 0xc77d1e, uid: Math.random() });
    }

    if (!isInitial) {
        renderPlayerHand();
        syncGameState();
    }
}

function initiateAttack(cardData) {
    pendingAttackCard = cardData;

    if (cardData.cardCategory === 'Move') {
        showNotification(gameScene, 'Ожидание реакции соперника...');
        sendNetworkData({ type: 'ATTACK_DECLARED', cardData });
    } else {
        sendNetworkData({ type: 'ATTACK_DECLARED', cardData });
        resolveAttackOnAttackerSide(cardData, false);
    }
}

function resolveAttackOnAttackerSide(cardData, wasBlocked) {
    pendingAttackCard = null;

    if (wasBlocked) {
        showNotification(gameScene, 'Соперник заблокировал приём!');
        syncGameState();
        return;
    }

    // Изменение моментума при успешном приёме
    playerState.momentum = Math.min(10, playerState.momentum + 1);
    opponentState.momentum = Math.max(0, opponentState.momentum - 1);

    // Разбираем цель (может быть строкой "head", "head, body" или массивом)
    const rawTargets = Array.isArray(cardData.target)
        ? cardData.target
        : String(cardData.target || '').split(/[,/]+/);

    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const had3HeadInjuries = opponentState.injuries.head >= 3;
    const baseDmg = Number(cardData.damage) || 0;

    // Нанесение урона по каждой указанной конечности
    targets.forEach(part => {
        const totalDmg = baseDmg + opponentState.injuries[part];
        opponentState.parts[part] -= totalDmg;

        if (opponentState.parts[part] <= 0) {
            if (opponentState.injuries[part] < 3) {
                opponentState.injuries[part] += 1;
            }
            opponentState.parts[part] = MAX_PART_HP[part];
        }
    });

    if (cardData.cardCategory === 'Move' || cardData.cardCategory === 'Finisher') {
        canAttemptPin = true;
    }

    updateAllUI();
    syncGameState();

    // Проверка на Нокаут (удар в голову при 3 травмах)
    if (targets.includes('head') && had3HeadInjuries) {
        const koRoll = rollD20();
        const isKo = koRoll <= 10;
        const msg = `БРОСОК НА НОКАУТ (d20): выпало ${koRoll}! ${isKo ? 'НОКАУТ!' : 'Соперник устоял!'}`;
        showNotification(gameScene, msg);
        sendNetworkData({ type: 'LOG_EVENT', msg });

        if (isKo) {
            if (!noDisqualification) {
                endMatch('ПОБЕДА НОКАУТОМ!', 'Ты нокаутировал соперника!');
            } else {
                opponentState.momentum = 0;
                drawMovesToFive();
                sendNetworkData({ type: 'KO_NO_DQ_PENALTY' });
                syncGameState();
            }
            return;
        }
    }

    // Проверка на Дисквалификацию после Хардкор-приёма
    if (cardData.cardCategory === 'Hardcore') {
        const dqRoll = rollD20();
        const isDq = dqRoll >= 11;
        const msg = `DQ-БРОСОК ПОСЛЕ ХАРДКОРА (d20): выпало ${dqRoll}! ${isDq ? 'ДИСКВАЛИФИКАЦИЯ!' : 'Рефери не заметил!'}`;
        showNotification(gameScene, msg);
        sendNetworkData({ type: 'LOG_EVENT', msg });

        if (isDq) {
            endMatch('ДИСКВАЛИФИКАЦИЯ!', 'Рефери дисквалифицировал тебя за запрещённый приём!');
        }
    }
}

function attemptPinfall() {
    if (!isMyTurn || !canAttemptPin) return;
    canAttemptPin = false;
    updatePinButton();

    const roll = rollD20();
    const oppFatigue = getFatigue(opponentState);
    const msg = `УДЕРЖАНИЕ (d20): выпало ${roll} (Усталость соперника: ${oppFatigue})`;
    showNotification(gameScene, msg);
    sendNetworkData({ type: 'LOG_EVENT', msg });

    if (roll === 20) {
        setTimeout(() => {
            showNotification(gameScene, 'РЕВЕРС (20)! Ты теряешь руку, моментум и ход!');
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = [];
            playerState.momentum = 0;
            renderPlayerHand();
            updateDiscardText();
            finishMyTurn();
        }, 1200);
    } else if (roll <= oppFatigue) {
        setTimeout(() => {
            endMatch('ПОБЕДА УДЕРЖАНИЕМ!', `1... 2... 3! Успешное удержание (бросок ${roll} <= ${oppFatigue})!`);
        }, 1000);
    } else {
        setTimeout(() => {
            showNotification(gameScene, 'ВЫРВАЛСЯ! Матч продолжается.');
            sendNetworkData({ type: 'LOG_EVENT', msg: 'Соперник вырвался из удержания!' });
        }, 1000);
    }
}

function endMatch(title, reason) {
    sendNetworkData({ type: 'MATCH_OVER', title, reason });
    showMatchOverModal(gameScene, title, reason);
}
