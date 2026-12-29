const HARDCORE_FALLBACK_POOL = new Array(
    { name: 'Steel Chair', hcType: 'Weapon', damage: 4, uses: 3, target: 'any', specialEffect: 'chair_ko', effect: 'Оружие (3 исп.). Любая цель. 3-й удар подряд стулом — бросок на нокаут.' },
    { name: 'Light Tube', hcType: 'Weapon', damage: 5, uses: 1, target: 'any', specialEffect: 'bleed_1', effect: 'Оружие (1 исп.). Любая цель. Накладывает +1 жетон Кровотечения.' },
    { name: 'BBQ Skewers', hcType: 'Weapon', damage: 4, uses: 1, target: 'head', specialEffect: 'bleed_1', effect: 'Оружие (1 исп.). Только в Голову. Накладывает +1 жетон Кровотечения.' },
    { name: 'Low Blow', hcType: 'DirtyMove', damage: 2, target: 'body', specialEffect: 'discard_hand', effect: 'Грязный приём. Соперник сбрасывает всю руку.' },
    { name: 'Eye Poke', hcType: 'DirtyMove', damage: 2, target: 'head', specialEffect: 'lose_mom_2', effect: 'Грязный приём. Соперник теряет ещё 2 моментума.' },
    { name: 'Thumbtacks', hcType: 'Hazard', hazardMode: 'passive', effect: 'Пассивный Hazard. +1 к урону всех неболевых приёмов до конца матча.' },
    { name: 'Wooden Table', hcType: 'Hazard', hazardMode: 'active', damage: 5, uses: 1, effect: 'Активный Hazard (1 исп.). +5 урона к следующему неболевому приёму.' },
    { name: 'Steel Ladder', hcType: 'Hazard', hazardMode: 'active', damage: 3, uses: 2, effect: 'Активный Hazard (2 исп.). +3 урона к следующему неболевому приёму.' }
);

let activeEffectZoneItems = new Array();
let stagedRingHazards = new Array();
let consecutiveChairHits = 0;

function drawHardcoreCardWithCost() {
    if (!playerHand || playerHand.length < 2) {
        return showNotification(gameScene, 'Нужно минимум 2 карты в руке для сброса!');
    }
    openHardcoreDrawDiscardModal(gameScene, () => {
        if (typeof resetSuplexChain === 'function') resetSuplexChain();
        const pool = (gameDatabase.hardcore && gameDatabase.hardcore.length > 0 && gameDatabase.hardcore[0].hcType)
            ? gameDatabase.hardcore : HARDCORE_FALLBACK_POOL;
        const rnd = pool[Math.floor(Math.random() * pool.length)];
        playerHand.push({ ...rnd, cardCategory: 'Hardcore', color: 0xe63946, uid: Math.random() });
        renderPlayerHand();
        updateAllUI();
        syncGameState();
        addBattleLog(`Ты сбросил 2 карты и взял из Хардкора: «${rnd.name}»`);
        showNotification(gameScene, `Получена карта: ${rnd.name}!`);
    });
}

function getPassiveHazardBonus() {
    let bonus = 0;
    activeEffectZoneItems.forEach(item => {
        if (item.hcType === 'Hazard' && item.hazardMode === 'passive') bonus += 1;
    });
    return bonus;
}

function getStagedActiveHazardsBonus() {
    let dmgBonus = 0;
    stagedRingHazards.forEach(h => { dmgBonus += (Number(h.damage) || 0); });
    return { dmgBonus: dmgBonus, count: stagedRingHazards.length };
}

function deployCardToEffectZone(cardData, sync = true) {
    const item = {
        ...cardData,
        uid: cardData.uid || Math.random(),
        currentUses: cardData.uses !== undefined ? Number(cardData.uses) : null
    };
    activeEffectZoneItems.push(item);
    if (typeof renderEffectZone === 'function') renderEffectZone();
    if (sync) {
        sendNetworkData({ type: 'DEPLOY_EFFECT_ITEM', item: item });
        addBattleLog(`В Зону эффектов выложено: «${item.name}»`);
    }
}

function stageHazardOntoRing(itemUid, sync = true) {
    const idx = activeEffectZoneItems.findIndex(x => x.uid === itemUid);
    if (idx === -1) return;
    const item = activeEffectZoneItems.splice(idx, 1)[0];
    stagedRingHazards.push(item);

    if (sync && typeof resetSuplexChain === 'function') {
        resetSuplexChain();
        renderPlayerHand();
        updateAllUI();
    }

    if (typeof renderEffectZone === 'function') renderEffectZone();
    if (sync) {
        sendNetworkData({ type: 'STAGE_HAZARD', itemUid: itemUid });
        addBattleLog(`Hazard «${item.name}» подготовлен на ринге!`);
    }
}

function resolveStagedHazardsAfterAttack(wasSuccess, sync = true) {
    if (stagedRingHazards.length === 0) return;

    const broken = new Array();
    stagedRingHazards.forEach(h => {
        if (wasSuccess && h.currentUses !== null) h.currentUses -= 1;
        if (h.currentUses !== null && h.currentUses <= 0) {
            broken.push(h);
            discardPileData.push(h);
        } else {
            activeEffectZoneItems.push(h);
        }
    });

    stagedRingHazards = new Array();
    if (typeof removeStagedHazardsFromRing === 'function') removeStagedHazardsFromRing();
    if (typeof renderEffectZone === 'function') renderEffectZone();
    updateDiscardText();

    if (sync) {
        sendNetworkData({ type: 'RESOLVE_STAGED_HAZARDS', wasSuccess: wasSuccess });
        if (broken.length > 0) addBattleLog(`Сломаны конструкции: ${broken.map(b => b.name).join(', ')}`);
    }
}
