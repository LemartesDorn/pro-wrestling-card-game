let opponentHandCount = 5;
let opponentHandGroup = null;
let opponentCountText = null;
let playerHandGroup = null;
let playerFinisherCardObj = null;

let ringCards = new Array();
let discardPileData = new Array();
let discardTextObj = null;

function renderPlayerHand() {
    if (!gameScene || !playerHandGroup) return;
    playerHandGroup.clear(true, true);

    const count = playerHand.length;
    if (count === 0) return;

    const spacing = Math.min(95, 420 / count);
    const startX = 545 - ((count - 1) * spacing) / 2;

    playerHand.forEach((cData, idx) => {
        const cardObj = createCardVisual(gameScene, startX + idx * spacing, 690, cData, true);
        cardObj.handIndex = idx;
        playerHandGroup.add(cardObj);
    });
}

function addCardToRing(cardObj) {
    ringCards.push(cardObj);
    arrangeRingCards();
}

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

function removeFinishersFromRing() {
    if (!gameScene) return;
    ringCards = ringCards.filter((card) => {
        if (card.cardData && card.cardData.cardCategory === 'Finisher') {
            gameScene.tweens.add({
                targets: card, x: 110, y: 690, scaleX: 0.3, scaleY: 0.3, alpha: 0,
                duration: 200,
                onComplete: () => {
                    card.destroy();
                    if (playerFinisherCardObj) playerFinisherCardObj.setVisible(true);
                }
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
        if (card.cardData && card.cardData.cardCategory !== 'Finisher') {
            discardPileData.push(card.cardData);
        }
        gameScene.tweens.add({
            targets: card, x: 902, y: 460, scaleX: 0.4, scaleY: 0.4, alpha: 0,
            duration: 250, onComplete: () => card.destroy()
        });
    });

    ringCards = new Array();
    updateDiscardText();
    syncGameState();
}

function renderOpponentHand() {
    if (!gameScene || !opponentHandGroup) return;
    opponentHandGroup.clear(true, true);
    opponentCountText.setText(`Карт: ${opponentHandCount}`);

    if (opponentHandCount === 0) return;
    const spacing = Math.min(80, 500 / opponentHandCount);
    const startX = 565 - ((opponentHandCount - 1) * spacing) / 2;

    for (let i = 0; i < opponentHandCount; i++) {
        const bg = gameScene.add.graphics().fillStyle(0x800808, 1).lineStyle(2, 0xd4af37, 1)
            .fillRoundedRect(-32, -42, 64, 84, 5).strokeRoundedRect(-32, -42, 64, 84, 5);
        opponentHandGroup.add(gameScene.add.container(startX + i * spacing, 125).add(bg));
    }
}
