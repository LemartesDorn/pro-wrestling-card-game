const MAX_PART_HP = { head: 10, body: 20, arms: 10, legs: 10 };
const PART_NAMES_RU = { head: 'Голову', body: 'Тело', arms: 'Руки', legs: 'Ноги' };

let playerHand = new Array();
let canAttemptPin = false;
let pinAttemptedThisTurn = false;
let pendingAttackCard = null;
let noDisqualification = false;
let battleLog = new Array();
let suplexChainCount = 0;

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

function isSuplexCard(cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return false;
    if (cardData.isSuplex === true) return true;
    const nameLow = String(cardData.name || '').toLowerCase();
    return nameLow.includes('suplex') || nameLow.includes('суплекс');
}

function resetSuplexChain() {
    suplexChainCount = 0;
}

function applyDamageToPart(targetState, part, baseDamage, note = '') {
    const totalIncoming = baseDamage + (targetState.damageTokens[part] || 0);
    addBattleLog(`Урон ${totalIncoming}${note} в ${PART_NAMES_RU[part]} соперника`);

    if (targetState.injuries[part]) { targetState.parts[part] = 0; return; }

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
        { name: 'Snap Suplex', style: 'T', damage: 2, target: 'body', isSuplex: true },
        { name: 'Vertical Suplex', style: 'T', damage: 3, target: 'body', isSuplex: true },
        { name: 'German Suplex', style: 'T', damage: 3, target: 'head', isSuplex: true },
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
