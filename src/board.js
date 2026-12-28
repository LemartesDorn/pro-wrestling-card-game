let opponentHandCount = 5;
let opponentHandGroup = null;
let opponentCountText = null;
let playerHandGroup = null;
let playerFinisherCardObj = null;
let playerBmfCardObj = null;
let playerHandVisuals = new Array();
let effectZoneGroup = null;
let effectZoneVisuals = new Array();

let myCharacterCardObj = null;
let opponentCharacterCardObj = null;

let ringCards = new Array();
let discardPileData = new Array();
let discardTextObj = null;

function refreshCharacterCards() {
    if (!gameScene) return;
    if (opponentCharacterCardObj) opponentCharacterCardObj.destroy();
    if (myCharacterCardObj) myCharacterCardObj.destroy();

    opponentCharacterCardObj = createCardVisual(gameScene, 110, 125, { ...opponentCharacterData, ownerLabel: 'СОПЕРНИК', cardCategory: 'Character', color: 0x1b4965 }, false);
    myCharacterCardObj = createCardVisual(gameScene, 110, 560, { ...myCharacterData, ownerLabel: 'ТЫ', cardCategory: 'Character', color: 0x1b4965 }, false);
}

function refreshBmfSlotVisual() {
    if (!gameScene) return;
    if (playerBmfCardObj) { playerBmfCardObj.destroy(); playerBmfCardObj = null; }
    if (unlockedBmfData) {
        playerBmfCardObj = createCardVisual(gameScene, 215, 690, unlockedBmfData, true);
        playerBmfCardObj.isBmfSlot = true;
    }
}

function renderEffectZone() {
    if (!gameScene || !effectZoneGroup) return;
    effectZoneGroup.clear(true, true);
    effectZoneVisuals = new Array();

    const count = activeEffectZoneItems.length;
    if (count === 0) return;

    const stepY = Math.min(36, 115 / Math.max(1, count));
    const startY = 365 - ((count - 1) * stepY) / 2;

    activeEffectZoneItems.forEach((item, idx) => {
        const canDrag = (item.hcType === 'Weapon') || (item.hcType === 'Hazard' && item.hazardMode === 'active');
        const baseY = startY + idx * stepY;
        const cObj = createCardVisual(gameScene, 110, baseY, item, canDrag);
        cObj.setScale(0.75);
        cObj.isEffectZoneItem = true;
        cObj.baseX = 110;
        cObj.baseY = baseY;

        cObj.on('pointerover', () => {
            if (!cObj.input || cObj.input.dragState === 0) highlightEffectCard(idx);
        });
        cObj.on('pointerout', () => {
            if (!cObj.input || cObj.input.dragState === 0) resetEffectCardsLayout();
        });

        effectZoneGroup.add(cObj);
        effectZoneVisuals.push(cObj);
    });
}

function highlightEffectCard(hoveredIdx) {
    if (!gameScene) return;
    effectZoneVisuals.forEach((card, idx) => {
        if (!card || !card.active || (card.input && card.input.dragState > 0)) return;
        gameScene.tweens.killTweensOf(card);
        if (idx === hoveredIdx) {
            gameScene.children.bringToTop(card);
            gameScene.tweens.add({ targets: card, x: card.baseX + 32, y: card.baseY, scaleX: 1.02, scaleY: 1.02, duration: 120, ease: 'Power2' });
        } else {
            const offsetY = idx < hoveredIdx ? -28 : 28;
            gameScene.tweens.add({ targets: card, x: card.baseX, y: card.baseY + offsetY, scaleX: 0.75, scaleY: 0.75, duration: 120, ease: 'Power2' });
        }
    });
}

function resetEffectCardsLayout() {
    if (!gameScene) return;
    effectZoneVisuals.forEach((card) => {
        if (!card || !card.active || (card.input && card.input.dragState > 0)) return;
        gameScene.tweens.killTweensOf(card);
        gameScene.tweens.add({ targets: card, x: card.baseX, y: card.baseY, scaleX: 0.75, scaleY: 0.75, duration: 120, ease: 'Power2' });
    });
}

function animateCardToDiscard(scene, cardData, startX, startY) {
    if (!scene || !cardData) return;
    const flyingCard = createCardVisual(scene, startX, startY, cardData, false);
    flyingCard.setDepth(2600);
    scene.children.bringToTop(flyingCard);

    scene.tweens.add({
        targets: flyingCard, x: 902, y: 460, scaleX: 0.35, scaleY: 0.35, alpha: 0,
        duration: 380, ease: 'Power2', onComplete: () => flyingCard.destroy()
    });
}

function renderPlayerHand() {
    if (!gameScene || !playerHandGroup) return;
    playerHandGroup.clear(true, true);
    playerHandVisuals = new Array();

    const count = playerHand.length;
    if (count === 0) return;

    const spacing = Math.min(95, 420 / count);
    const startX = 545 - ((count - 1) * spacing) / 2;

    playerHand.forEach((cData, idx) => {
        const baseX = startX + idx * spacing;
        const cardObj = createCardVisual(gameScene, baseX, 690, cData, true);
        cardObj.handIndex = idx; cardObj.baseX = baseX; cardObj.baseY = 690;

        cardObj.on('pointerover', () => { if (!cardObj.input || cardObj.input.dragState === 0) highlightHandCard(idx); });
        cardObj.on('pointerout', () => { if (!cardObj.input || cardObj.input.dragState === 0) resetHandCardsLayout(); });

        playerHandGroup.add(cardObj);
        playerHandVisuals.push(cardObj);
    });
}

function highlightHandCard(hoveredIdx) {
    if (!gameScene) return;
    playerHandVisuals.forEach((card, idx) => {
        if (!card || !card.active) return;
        gameScene.tweens.killTweensOf(card);
        if (idx === hoveredIdx) {
            gameScene.children.bringToTop(card);
            gameScene.tweens.add({ targets: card, x: card.baseX, y: card.baseY - 22, scaleX: 1.22, scaleY: 1.22, duration: 120, ease: 'Power2' });
        } else {
            gameScene.tweens.add({ targets: card, x: card.baseX + (idx < hoveredIdx ? -24 : 24), y: card.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
        }
    });
}

function resetHandCardsLayout() {
    if (!gameScene) return;
    playerHandVisuals.forEach((card) => {
        if (!card || !card.active || (card.input && card.input.dragState > 0)) return;
        gameScene.tweens.killTweensOf(card);
        gameScene.tweens.add({ targets: card, x: card.baseX, y: card.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
    });
}

function addCardToRing(cardObj) { ringCards.push(cardObj); arrangeRingCards(); }

function arrangeRingCards() {
    if (!gameScene || ringCards.length === 0) return;
    const count = ringCards.length;
    const spacing = Math.min(105, 440 / count);
    const startX = 512 - ((count - 1) * spacing) / 2;
    ringCards.forEach((card, index) => {
        gameScene.tweens.add({ targets: card, x: startX + index * spacing, y: 370, duration: 150 });
        gameScene.children.bringToTop(card);
    });
}

function removeStagedHazardsFromRing() {
    if (!gameScene) return;
    ringCards = ringCards.filter((card) => {
        if (card.cardData && card.cardData.hcType === 'Hazard') {
            gameScene.tweens.add({
                targets: card, x: 110, y: 365, scaleX: 0.4, scaleY: 0.4, alpha: 0, duration: 220,
                onComplete: () => card.destroy()
            });
            return false;
        }
        return true;
    });
    arrangeRingCards();
}

function removeFinishersFromRing() {
    if (!gameScene) return;
    ringCards = ringCards.filter((card) => {
        const cat = card.cardData && card.cardData.cardCategory;
        if (cat === 'Finisher' || cat === 'BigMatchFinisher') {
            const destX = cat === 'BigMatchFinisher' ? 215 : 110;
            gameScene.tweens.add({
                targets: card, x: destX, y: 690, scaleX: 0.3, scaleY: 0.3, alpha: 0, duration: 200,
                onComplete: () => { card.destroy(); if (cat === 'Finisher' && playerFinisherCardObj) playerFinisherCardObj.setVisible(true); }
            });
            return false;
        }
        return true;
    });
    if (playerFinisherCardObj) playerFinisherCardObj.setVisible(true);
    arrangeRingCards();
}

function clearRingToDiscard() {
    if (!gameScene || ringCards.length === 0) return;
    ringCards.forEach((card) => {
        const d = card.cardData || {};
        const skipDiscardPush = (d.cardCategory === 'Finisher') || (d.cardCategory === 'BigMatchFinisher') || (d.hcType === 'Weapon') || (d.hcType === 'Hazard');
        if (!skipDiscardPush) discardPileData.push(d);

        const destX = skipDiscardPush ? 110 : 902;
        const destY = skipDiscardPush ? 365 : 460;
        gameScene.tweens.add({
            targets: card, x: destX, y: destY, scaleX: 0.4, scaleY: 0.4, alpha: 0, duration: 250,
            onComplete: () => card.destroy()
        });
    });
    ringCards = new Array();
    updateDiscardText(); syncGameState();
}

function renderOpponentHand() {
    if (!gameScene || !opponentHandGroup) return;
    opponentHandGroup.clear(true, true);
    opponentCountText.setText(`Карт: ${opponentHandCount}`);
    if (opponentHandCount === 0) return;
    const spacing = Math.min(80, 500 / opponentHandCount);
    const startX = 565 - ((opponentHandCount - 1) * spacing) / 2;
    for (let i = 0; i < opponentHandCount; i++) {
        const bg = gameScene.add.graphics().fillStyle(0x800808, 1).lineStyle(2, 0xd4af37, 1).fillRoundedRect(-32, -42, 64, 84, 5).strokeRoundedRect(-32, -42, 64, 84, 5);
        opponentHandGroup.add(gameScene.add.container(startX + i * spacing, 125).add(bg));
    }
}
