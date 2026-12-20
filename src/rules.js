const MAX_PART_HP = { head: 10, body: 20, arms: 10, legs: 10 };
const PART_NAMES_RU = { head: 'Голову', body: 'Тело', arms: 'Руки', legs: 'Ноги' };

let playerHand = [];
let canAttemptPin = false;
let pinAttemptedThisTurn = false;
let pendingAttackCard = null;
let noDisqualification = false;
let battleLog = [];

function createInitialWrestlerState() {
    return {
        parts: { head: 10, body: 20, arms: 10, legs: 10 },
        damageTokens: { head: 0, body: 0, arms: 0, legs: 0 },
        injuries: { head: false, body: false, arms: false, legs: false },
        momentum: 0,
        bleeding: false
    };
}

function getInjuryCount(state) {
    const inj = state.injuries || {};
    return (inj.head ? 1 : 0) + (inj.body ? 1 : 0) + (inj.arms ? 1 : 0) + (inj.legs ? 1 : 0);
}

function getFatigue(state) {
    const dmg = state.damageTokens || { head: 0, body: 0, arms: 0, legs: 0 };
    return dmg.head + dmg.body + dmg.arms + dmg.legs + getInjuryCount(state) + (state.bleeding ? 1 : 0);
}

function rollD20WithPenalty(rollerState) {
    const raw = Math.floor(Math.random() * 20) + 1;
    const penalty = getInjuryCount(rollerState);
    const total = raw + penalty;
    return { raw, penalty, total };
}

function addBattleLog(text, sync = true) {
    const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    battleLog.push(`[${time}] ${text}`);
    if (sync) {
        sendNetworkData({ type: 'LOG_EVENT', msg: text, addToLog: true });
    }
}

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
    addBattleLog(`Ты проводишь приём «${cardData.name}»`);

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
        addBattleLog(`Соперник заблокировал приём «${cardData.name}» сбросом карты`);
        syncGameState();
        return;
    }

    playerState.momentum = Math.min(10, playerState.momentum + 1);
    opponentState.momentum = Math.max(0, opponentState.momentum - 1);

    const rawTargets = Array.isArray(cardData.target)
        ? cardData.target
        : String(cardData.target || '').split(/[,/]+/);

    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const had3HeadDmgTokens = opponentState.damageTokens.head >= 3;
    const baseDmg = Number(cardData.damage) || 0;

    targets.forEach(part => {
        const totalDmg = baseDmg + opponentState.damageTokens[part];
        opponentState.parts[part] = Math.max(0, opponentState.parts[part] - totalDmg);
        addBattleLog(`Урон ${totalDmg} в ${PART_NAMES_RU[part]} соперника (осталось HP: ${opponentState.parts[part]})`);

        if (opponentState.parts[part] <= 0) {
            if (opponentState.damageTokens[part] < 3) {
                opponentState.damageTokens[part] += 1;
                opponentState.parts[part] = MAX_PART_HP[part];
                addBattleLog(`Соперник получает жетон повреждения (${opponentState.damageTokens[part]}/3) на ${PART_NAMES_RU[part]}!`);
            } else {
                opponentState.parts[part] = 0;
                if (!opponentState.injuries[part]) {
                    opponentState.injuries[part] = true;
                    addBattleLog(`КРИТИЧЕСКОЕ ПОВРЕЖДЕНИЕ! Соперник получает ЖЕТОН ТРАВМЫ на ${PART_NAMES_RU[part]} (+1 к d20)!`);
                }
            }
        }
    });

    // Открываем удержание, только если в этот ход его ещё не пытались провести
    if (!pinAttemptedThisTurn && (cardData.cardCategory === 'Move' || cardData.cardCategory === 'Finisher')) {
        canAttemptPin = true;
    }

    updateAllUI();
    syncGameState();

    if (targets.includes('head') && had3HeadDmgTokens) {
        const rollObj = rollD20WithPenalty(playerState);
        const isKo = rollObj.total <= 10;
        const penStr = rollObj.penalty > 0 ? ` (${rollObj.raw} + ${rollObj.penalty} травм)` : '';
        const msg = `БРОСОК НА НОКАУТ (d20): ${rollObj.total}${penStr}! ${isKo ? 'НОКАУТ!' : 'Соперник устоял!'}`;
        showNotification(gameScene, msg);
        addBattleLog(msg);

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

    if (cardData.cardCategory === 'Hardcore') {
        const rollObj = rollD20WithPenalty(playerState);
        const isDq = rollObj.total >= 11;
        const penStr = rollObj.penalty > 0 ? ` (${rollObj.raw} + ${rollObj.penalty} травм)` : '';
        const msg = `DQ-БРОСОК ПОСЛЕ ХАРДКОРА (d20): ${rollObj.total}${penStr}! ${isDq ? 'ДИСКВАЛИФИКАЦИЯ!' : 'Рефери не заметил!'}`;
        showNotification(gameScene, msg);
        addBattleLog(msg);

        if (isDq) {
            endMatch('ДИСКВАЛИФИКАЦИЯ!', 'Рефери дисквалифицировал тебя за запрещённый приём!');
        }
    }
}

function attemptPinfall() {
    if (!isMyTurn || !canAttemptPin || pinAttemptedThisTurn) return;
    canAttemptPin = false;
    pinAttemptedThisTurn = true;
    updatePinButton();

    const rollObj = rollD20WithPenalty(playerState);
    const oppFatigue = getFatigue(opponentState);
    const penStr = rollObj.penalty > 0 ? ` (${rollObj.raw} + ${rollObj.penalty} травм)` : '';
    const msg = `УДЕРЖАНИЕ (d20): ${rollObj.total}${penStr} (Усталость соперника: ${oppFatigue})`;
    showNotification(gameScene, msg);
    addBattleLog(msg);

    if (rollObj.raw === 20) {
        setTimeout(() => {
            showNotification(gameScene, 'РЕВЕРС (20)! Ты теряешь руку, моментум и ход!');
            addBattleLog('Критическая неудача (20) при удержании — РЕВЕРС!');
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = [];
            playerState.momentum = 0;
            renderPlayerHand();
            updateDiscardText();
            finishMyTurn();
        }, 1200);
    } else if (rollObj.total <= oppFatigue) {
        setTimeout(() => {
            endMatch('ПОБЕДА УДЕРЖАНИЕМ!', `1... 2... 3! Успешное удержание (${rollObj.total} <= ${oppFatigue})!`);
        }, 1000);
    } else {
        setTimeout(() => {
            showNotification(gameScene, 'ВЫРВАЛСЯ! Матч продолжается.');
            addBattleLog('Соперник вырвался из удержания');
        }, 1000);
    }
}

function endMatch(title, reason) {
    addBattleLog(`МАТЧ ОКОНЧЕН: ${reason}`);
    sendNetworkData({ type: 'MATCH_OVER', title, reason });
    showMatchOverModal(gameScene, title, reason);
}
