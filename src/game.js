let gameDatabase = {};
let turnTextObj = null;

let opponentHandCount = 5;
let opponentHandGroup = null;
let opponentCountText = null;
let playerHandGroup = null;

let ringCards = [];
let discardPileData = [];
let discardTextObj = null;

let playerState = createInitialWrestlerState();
let opponentState = createInitialWrestlerState();

function launchPhaserScene() {
    document.getElementById('lobby-overlay').style.display = 'none';
    new Phaser.Game({
        type: Phaser.AUTO, width: 1024, height: 768,
        parent: 'game-container', backgroundColor: '#1e1e24',
        scene: { preload, create }
    });
}

function preload() {
    ['characters', 'finishers', 'big_match_finishers', 'moves', 'hardcore', 'match_rules', 'special']
        .forEach(name => this.load.json(name, `assets/${name}.json`));
}

function create() {
    const scene = this;
    gameScene = scene;
    ringCards = [];
    discardPileData = [];
    playerHand = [];
    battleLog = [];
    canAttemptPin = false;
    pinAttemptedThisTurn = false;
    canAttemptFinisherPin = false;

    scene.input.mouse.disableContextMenu();

    gameDatabase = {
        characters: scene.cache.json.get('characters') || [],
        finishers: scene.cache.json.get('finishers') || [],
        bigMatchFinishers: scene.cache.json.get('big_match_finishers') || [],
        moves: scene.cache.json.get('moves') || [],
        hardcore: scene.cache.json.get('hardcore') || [],
        matchRules: scene.cache.json.get('match_rules') || [],
        special: scene.cache.json.get('special') || []
    };

    const ringZone = createZone(scene, 512, 370, 480, 210, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    createZone(scene, 110, 365, 160, 195, 0x2b4c3f, 'ДЕЙСТВУЮЩИЕ\nЭФФЕКТЫ');
    createZone(scene, 845, 305, 105, 130, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    createZone(scene, 960, 305, 105, 130, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    
    createZone(scene, 902, 460, 120, 130, 0x424242, '');
    discardTextObj = scene.add.text(902, 460, 'ОБЩИЙ СБРОС\n(0)\n[Нажми]', { fontSize: '12px', fill: '#fff', align: 'center' }).setOrigin(0.5);
    const discardHitArea = scene.add.zone(902, 460, 120, 130).setInteractive({ useHandCursor: true });
    discardHitArea.on('pointerdown', (pointer) => {
        if (pointer.leftButtonDown()) openDiscardViewer(scene);
    });

    createZone(scene, 565, 125, 620, 85, 0x2b1a1a, '');
    createZone(scene, 545, 690, 500, 130, 0x25252b, '');
    createZone(scene, 162, 690, 215, 130, 0x3d2352, '');

    const oppChar = gameDatabase.characters[1] || gameDatabase.characters[0] || { name: 'Рестлер 2', style: 'Luchador' };
    const myChar = gameDatabase.characters[0] || { name: 'Рестлер 1', style: 'Striker' };
    createCardVisual(scene, 110, 125, { ...oppChar, cardCategory: 'Character', color: 0x1b4965 }, false);
    createCardVisual(scene, 110, 560, { ...myChar, cardCategory: 'Character', color: 0x1b4965 }, false);

    initStatusPanels(scene);
    turnTextObj = scene.add.text(110, 212, '', { fontSize: '13px', fontStyle: 'bold', padding: { x: 8, y: 4 }, backgroundColor: '#111' }).setOrigin(0.5);

    createButton(scene, 110, 245, 150, 28, 0x4a5568, 'ЛОГ БОЯ', () => openBattleLogViewer(scene));

    const finData = gameDatabase.finishers[0] || { name: 'Личный Финишёр', damage: 10, target: 'head' };
    const finCard = createCardVisual(scene, 110, 690, { ...finData, cardCategory: 'Finisher', color: 0x9b5de5 }, true);
    finCard.isFinisherSlot = true;

    createZone(scene, 215, 690, 92, 120, 0x555555, 'BIG MATCH\nFINISHER\n(Заблокирован)');

    // Две независимые кнопки удержания (обычное и пост-финишёрное)
    finisherPinButtonObj = createButton(scene, 910, 550, 180, 36, 0x9b5de5, 'УДЕРЖАНИЕ (ФИНИШЁР)', () => attemptPinfall(true));
    finisherPinButtonObj.setVisible(false);

    pinButtonObj = createButton(scene, 910, 595, 180, 36, 0xd4af37, 'УДЕРЖАНИЕ (ОБЫЧНОЕ)', () => attemptPinfall(false));
    pinButtonObj.setVisible(false);

    createButton(scene, 910, 645, 180, 40, 0x25465c, 'ВЗЯТЬ ХАРДКОР', () => {
        if (!isMyTurn || pendingAttackCard) return showNotification(scene, 'Сейчас нельзя взять карту!');
        const pool = (gameDatabase.hardcore && gameDatabase.hardcore.length > 0)
            ? gameDatabase.hardcore
            : [{ name: 'Steel Chair', damage: 5, target: 'head' }];
        const hCard = pool[Math.floor(Math.random() * pool.length)];
        playerHand.push({ ...hCard, cardCategory: 'Hardcore', color: 0xe63946, uid: Math.random() });
        renderPlayerHand();
        syncGameState();
        addBattleLog('Ты взял карту из Хардкор-колоды');
        showNotification(scene, 'Взята карта из Хардкора!');
    });

    createButton(scene, 910, 705, 180, 46, 0x2e7d32, 'ЗАВЕРШИТЬ ХОД', () => {
        if (!isMyTurn || pendingAttackCard) return showNotification(scene, 'Дождись завершения приёма!');
        finishMyTurn();
    });

    opponentHandGroup = scene.add.group();
    opponentCountText = scene.add.text(925, 125, '', { fontSize: '15px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);
    playerHandGroup = scene.add.group();

    drawMovesToFive(true);
    renderPlayerHand();
    updateAllUI();
    addBattleLog('Матч начался!', false);

    scene.input.on('drag', (pointer, obj, dragX, dragY) => {
        if (!isMyTurn || pendingAttackCard || !pointer.leftButtonDown()) return;
        obj.x = dragX; obj.y = dragY;
        scene.children.bringToTop(obj);
    });

    scene.input.on('dragend', (pointer, obj) => {
        if (!isMyTurn || pendingAttackCard) return;

        if (Phaser.Geom.Rectangle.Contains(ringZone, obj.x, obj.y)) {
            const playedData = obj.cardData;
            
            if (!obj.isFinisherSlot && obj.handIndex !== undefined) {
                playerHand.splice(obj.handIndex, 1);
                renderPlayerHand();
            } else {
                obj.x = 110;
                obj.y = 690;
            }

            const ringCardVisual = createCardVisual(scene, 512, 370, playedData, false);
            addCardToRing(ringCardVisual);
            playCardShowcaseAnimation(scene, playedData);
            initiateAttack(playedData);
        } else {
            scene.tweens.add({ targets: obj, x: obj.input.dragStartX, y: obj.input.dragStartY, duration: 200 });
        }
    });
}

function finishMyTurn() {
    clearRingToDiscard();
    isMyTurn = false;
    canAttemptPin = false;
    pinAttemptedThisTurn = false;
    canAttemptFinisherPin = false;
    updateAllUI();
    addBattleLog('Ты завершил ход');
    showNotification(gameScene, 'Ход передан сопернику');
    sendNetworkData({ type: 'END_TURN' });
}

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

// Мгновенный возврат финишёра с ринга (без попадания в общий сброс)
function removeFinishersFromRing() {
    if (!gameScene) return;
    ringCards = ringCards.filter((card) => {
        if (card.cardData && card.cardData.cardCategory === 'Finisher') {
            gameScene.tweens.add({
                targets: card, x: 110, y: 690, scaleX: 0.3, scaleY: 0.3, alpha: 0,
                duration: 200, onComplete: () => card.destroy()
            });
            return false;
        }
        return true;
    });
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

    ringCards = [];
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
        const bg = gameScene.add.graphics().fillStyle(0x800808, 1).lineStyle(2, 0xd4af37, 1).fillRoundedRect(-32, -42, 64, 84, 5).strokeRoundedRect(-32, -42, 64, 84, 5);
        opponentHandGroup.add(gameScene.add.container(startX + i * spacing, 125).add(bg));
    }
}
