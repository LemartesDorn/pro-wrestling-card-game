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
        momentum: 0, bleeding: false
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
    pendingAttackCard = cardData;
    const styleBonus = getStyleDamageBonus(myCharacterData, cardData);
    const enrichedCard = { ...cardData, effectiveBaseDamage: (Number(cardData.damage) || 0) + styleBonus };

    addBattleLog(`Ты проводишь приём «${cardData.name}»`);
    if (cardData.cardCategory === 'BigMatchFinisher') return executeBigMatchFinisher(enrichedCard);
    if (cardData.cardCategory === 'Finisher') return handleFinisherAttack(enrichedCard);
    if (cardData.cardCategory === 'Move') {
        showNotification(gameScene, 'Ожидание реакции соперника...');
        sendNetworkData({ type: 'ATTACK_DECLARED', cardData: enrichedCard });
    } else {
        sendNetworkData({ type: 'ATTACK_DECLARED', cardData: enrichedCard });
        resolveAttackOnAttackerSide(enrichedCard, false);
    }
}

function resolveAttackOnAttackerSide(cardData, wasBlocked) {
    const isFinisher = cardData.cardCategory === 'Finisher';
    if (wasBlocked) {
        pendingAttackCard = null;
        showNotification(gameScene, 'Соперник заблокировал приём!');
        addBattleLog(`Соперник заблокировал приём «${cardData.name}» сбросом карты`);
        return syncGameState();
    }

    if (isFinisher) playerState.momentum = 0;
    else {
        const extraMom = Number(cardData.bonusMomentum) || 0;
        playerState.momentum = Math.min(10, playerState.momentum + 1 + extraMom);
        if (opponentState.momentum < 10) opponentState.momentum = Math.max(0, opponentState.momentum - 1);
    }

    // Успешный регулярный приём идёт в зачёт разблокировки BMF (5 за ход)
    if (cardData.cardCategory === 'Move') {
        registerSuccessfulMoveForBmf(cardData);
    }

    if (isSubmissionCard(cardData)) {
        if (isFinisher) setTimeout(() => { removeFinishersFromRing(); sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' }); }, 1500);
        updateAllUI(); syncGameState();
        return startSubmissionSequence(cardData, isFinisher, false);
    }

    pendingAttackCard = null;
    const rawTargets = Array.isArray(cardData.target) ? cardData.target : String(cardData.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const had3HeadDmgTokens = opponentState.damageTokens.head >= 3;
    const styleBonus = getStyleDamageBonus(myCharacterData, cardData);
    const baseDmg = (Number(cardData.damage) || 0) + styleBonus;

    targets.forEach(part => {
        const totalDmg = baseDmg + opponentState.damageTokens[part];
        opponentState.parts[part] = Math.max(0, opponentState.parts[part] - totalDmg);
        const bonusNote = styleBonus > 0 ? ` (вкл. +${styleBonus} от стиля)` : '';
        addBattleLog(`Урон ${totalDmg}${bonusNote} в ${PART_NAMES_RU[part]} соперника (осталось HP: ${opponentState.parts[part]})`);

        if (opponentState.parts[part] <= 0) {
            if (opponentState.damageTokens[part] < 3) {
                opponentState.damageTokens[part] += 1;
                opponentState.parts[part] = MAX_PART_HP[part];
                addBattleLog(`Жетон повреждения (${opponentState.damageTokens[part]}/3) на ${PART_NAMES_RU[part]}!`);
            } else {
                opponentState.parts[part] = 0;
                if (!opponentState.injuries[part]) {
                    opponentState.injuries[part] = true;
                    addBattleLog(`ЖЕТОН ТРАВМЫ на ${PART_NAMES_RU[part]} (+1 к d20)!`);
                }
            }
        }
    });

    if (isFinisher) {
        canAttemptFinisherPin = true;
        setTimeout(() => { removeFinishersFromRing(); sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' }); }, 1500);
    } else if (cardData.cardCategory === 'Move' && !pinAttemptedThisTurn) canAttemptPin = true;

    updateAllUI(); syncGameState();
    checkPostHitRolls(targets, had3HeadDmgTokens, cardData.cardCategory);
}
