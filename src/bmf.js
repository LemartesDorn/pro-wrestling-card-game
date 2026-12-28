const BMF_PRESETS = {
    A: { name: 'Acrobatic BMF (450 Splash)', style: 'A', target: 'body', effect: 'Травмирует Тело (0 HP, 3 повр., травма), Моментум 10/0, сброс руки соперника, Супер-удержание (+10)' },
    P: { name: 'Power BMF (Burning Hammer)', style: 'P', target: 'body', effect: 'Травмирует Тело (0 HP, 3 повр., травма), Моментум 10/0, сброс руки соперника, Супер-удержание (+10)' },
    T: { name: 'Technical BMF (Tiger Driver 91)', style: 'T', target: 'head', effect: 'Травмирует Голову (0 HP, 3 повр., травма), Моментум 10/0, сброс руки соперника, Супер-удержание (+10)' },
    S: { name: 'Submission BMF (Cattle Mutilation)', style: 'S', damage: 5, target: 'arms, legs', isSubmission: true, isBmfSub: true, effect: 'Болевой (5 урона в Руки и Ноги), сброс руки соперника, бонус +10, без крит. реверса' }
};

let turnStyleCounts = { A: 0, T: 0, P: 0, S: 0 };
let unlockedBmfData = null;
let canAttemptSuperPin = false;

function resetTurnStyleCounts() {
    turnStyleCounts = { A: 0, T: 0, P: 0, S: 0 };
}

function registerSuccessfulMoveForBmf(cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return;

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
    const hazardCount = Number(cardData.usedHazardCount) || 0;
    unlockedBmfData = null;
    if (typeof refreshBmfSlotVisual === 'function') refreshBmfSlotVisual();

    resolveStagedHazardsAfterAttack(true, true);

    sendNetworkData({ type: 'ATTACK_DECLARED', cardData: cardData });
    sendNetworkData({ type: 'BMF_DISCARD_HAND' });
    opponentHandCount = 0;

    playerState.momentum = 10;
    opponentState.momentum = 0;

    if (cardData.isBmfSub) {
        addBattleLog(`Проведён болевой BMF «${cardData.name}»! Моментум 10 / 0, рука соперника сброшена.`);
        updateAllUI();
        syncGameState();
        startSubmissionSequence(cardData, true, true);
        return;
    }

    pendingAttackCard = null;
    const part = normalizeTargetPart(cardData.target) || 'body';
    opponentState.damageTokens[part] = 3;
    opponentState.parts[part] = 0;
    opponentState.injuries[part] = true;

    canAttemptSuperPin = true;
    addBattleLog(`Проведён BMF «${cardData.name}»! Конечность (${PART_NAMES_RU[part]}) травмирована, рука соперника сброшена. Доступно Супер-удержание (+10)!`);

    updateAllUI();
    syncGameState();
    if (hazardCount > 0) checkPostHitRolls(new Array(part), false, true, false);
}
