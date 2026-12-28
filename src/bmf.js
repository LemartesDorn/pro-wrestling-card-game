const BMF_PRESETS = {
    A: { name: 'Acrobatic BMF (450 Splash)', style: 'A', target: 'body', effect: 'Травмирует Тело (0 HP, 3 повр., травма), Моментум 10/0, Супер-удержание (+10)' },
    P: { name: 'Power BMF (Burning Hammer)', style: 'P', target: 'body', effect: 'Травмирует Тело (0 HP, 3 повр., травма), Моментум 10/0, Супер-удержание (+10)' },
    T: { name: 'Technical BMF (Tiger Driver 91)', style: 'T', target: 'head', effect: 'Травмирует Голову (0 HP, 3 повр., травма), Моментум 10/0, Супер-удержание (+10)' },
    S: { name: 'Submission BMF (Cattle Mutilation)', style: 'S', damage: 5, target: 'arms, legs', isSubmission: true, isBmfSub: true, effect: 'Болевой (5 урона в Руки и Ноги), бонус +10, без крит. реверса' }
};

let turnStyleCounts = { A: 0, T: 0, P: 0, S: 0 };
let unlockedBmfData = null;
let canAttemptSuperPin = false;

function resetTurnStyleCounts() {
    turnStyleCounts = { A: 0, T: 0, P: 0, S: 0 };
}

function registerSuccessfulMoveForBmf(cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return;

    // Тестовая карта: выставляет все 4 счётчика стиля на 4
    if (cardData.setAllStyleCounts4) {
        turnStyleCounts = { A: 4, T: 4, P: 4, S: 4 };
        showNotification(gameScene, 'Счётчики всех стилей установлены на 4/5!');
        addBattleLog('Счётчики стилей за ход установлены на 4/5 для теста BMF');
        return;
    }

    const st = normalizeStyleCode(cardData.style);
    if (!st || turnStyleCounts[st] === undefined) return;

    turnStyleCounts[st] += 1;
    if (turnStyleCounts[st] === 5) {
        unlockBigMatchFinisher(st);
    }
}

function unlockBigMatchFinisher(styleCode) {
    const preset = BMF_PRESETS[styleCode];
    if (!preset) return;

    const hadPrevious = Boolean(unlockedBmfData);
    unlockedBmfData = { ...preset, cardCategory: 'BigMatchFinisher', color: 0xd4af37 };

    const msg = hadPrevious
        ? `НОВЫЙ BMF ЗАМЕНИЛ ПРЕДЫДУЩИЙ: ${unlockedBmfData.name}!`
        : `РАЗБЛОКИРОВАН BIG MATCH FINISHER: ${unlockedBmfData.name}!`;
    showNotification(gameScene, msg);
    addBattleLog(msg);

    if (typeof refreshBmfSlotVisual === 'function') refreshBmfSlotVisual();
}

function executeBigMatchFinisher(cardData) {
    // BMF применяется один раз и сразу сгорает из слота
    unlockedBmfData = null;
    if (typeof refreshBmfSlotVisual === 'function') refreshBmfSlotVisual();

    sendNetworkData({ type: 'ATTACK_DECLARED', cardData: cardData });

    // Моментум атакующего -> 10, соперника -> 0
    playerState.momentum = 10;
    opponentState.momentum = 0;

    if (cardData.isBmfSub) {
        addBattleLog(`Проведён болевой BMF «${cardData.name}»! Моментум 10 / 0.`);
        updateAllUI();
        syncGameState();
        startSubmissionSequence(cardData, true, true);
        return;
    }

    // Обычный BMF (A, P, T): мгновенно переводит целевую конечность в травмированное состояние
    pendingAttackCard = null;
    const part = normalizeTargetPart(cardData.target) || 'body';
    opponentState.damageTokens[part] = 3;
    opponentState.parts[part] = 0;
    opponentState.injuries[part] = true;

    canAttemptSuperPin = true;
    addBattleLog(`Проведён BMF «${cardData.name}»! Конечность (${PART_NAMES_RU[part]}) травмирована (0 HP, 3 повр., Травма). Доступно Супер-удержание (+10)!`);

    updateAllUI();
    syncGameState();
}
