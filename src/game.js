let gameDatabase = {};
let turnTextObj = null;

let opponentHandCount = 2;
let opponentHandGroup = null;
let opponentCountText = null;

let ringCards = [];
let discardPileData = [];
let discardTextObj = null;

let playerState = {
    totalHp: 100,
    parts: { head: 10, body: 20, arms: 10, legs: 10 },
    injuries: { head: 0, body: 0, arms: 0, legs: 0 },
    momentum: 0, bleeding: false
};

let opponentState = {
    totalHp: 100,
    parts: { head: 10, body: 20, arms: 10, legs: 10 },
    injuries: { head: 0, body: 0, arms: 0, legs: 0 },
    momentum: 0, bleeding: false
};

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

    // Отключаем стандартное контекстное меню браузера, чтобы работал правый клик по картам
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

    // Основные зоны стола
    const ringZone = createZone(scene, 512, 370, 480, 210, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    createZone(scene, 110, 355, 160, 210, 0x2b4c3f, 'ДЕЙСТВУЮЩИЕ\nЭФФЕКТЫ');
    createZone(scene, 845, 305, 105, 130, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    createZone(scene, 960, 305, 105, 130, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    
    // Общий сброс
    createZone(scene, 902, 460, 120, 130, 0x424242, '');
    discardTextObj = scene.add.text(902, 460, 'ОБЩИЙ СБРОС\n(0)\n[Нажми]', {
        fontSize: '12px', fill: '#fff', align: 'center'
    }).setOrigin(0.5);
    const discardHitArea = scene.add.zone(902, 460, 120, 130).setInteractive({ useHandCursor: true });
    discardHitArea.on('pointerdown', (pointer) => {
        if (pointer.leftButtonDown()) openDiscardViewer(scene);
    });

    // Зоны рук и финишёров
    createZone(scene, 565, 125, 620, 85, 0x2b1a1a, '');
    createZone(scene, 575, 690, 450, 130, 0x25252b, 'ТВОЯ РУКА');
    createZone(scene, 230, 690, 215, 130, 0x3d2352, '');

    // Карты персонажей: Противник НАД эффектами, Игрок ПОД эффектами
    const oppChar = gameDatabase.characters[1] || gameDatabase.characters[0] || { name: 'Рестлер 2', style: 'Luchador' };
    const myChar = gameDatabase.characters[0] || { name: 'Рестлер 1', style: 'Striker' };

    createCardVisual(scene, 110, 125, { ...oppChar, cardCategory: 'Character', color: 0x1b4965 }, false);
    createCardVisual(scene, 110, 560, { ...myChar, cardCategory: 'Character', color: 0x1b4965 }, false);

    // Панели состояния (сдвинуты правее, чтобы не перекрывать карты персонажей)
    createStatusPanel(scene, 565, 38, opponentState);
    createStatusPanel(scene, 565, 550, playerState);

    turnTextObj = scene.add.text(110, 222, '', { fontSize: '14px', fontStyle: 'bold', padding: { x: 8, y: 5 }, backgroundColor: '#111' }).setOrigin(0.5);
    updateTurnIndicator();

    // Финишёр и слот Big Match Finisher (правее карты твоего персонажа)
    const finData = gameDatabase.finishers[0] || { name: 'Личный Финишёр', damage: 10, target: 'head' };
    const finCard = createCardVisual(scene, 178, 690, { ...finData, cardCategory: 'Finisher', color: 0x9b5de5 }, true);
    finCard.isFromHand = false;

    createZone(scene, 282, 690, 92, 120, 0x555555, 'BIG MATCH\nFINISHER\n(Заблокирован)');

    // Кнопки управления
    createButton(scene, 910, 650, 180, 42, 0x25465c, 'ВЗЯТЬ ХАРДКОР', () => {
        if (!isMyTurn) return showNotification(scene, 'Сейчас не твой ход!');
        const hCard = gameDatabase.hardcore[0] || { name: 'Hardcore Card', damage: 5, target: 'head' };
        const cardObj = createCardVisual(scene, 710, 690, { ...hCard, cardCategory: 'Hardcore', color: 0xe63946 }, true);
        cardObj.isFromHand = true;
        showNotification(scene, 'Взята карта из Хардкора!');
        sendNetworkData({ type: 'DRAW_HARDCORE' });
    });

    createButton(scene, 910, 715, 180, 48, 0x2e7d32, 'ЗАВЕРШИТЬ ХОД', () => {
        if (!isMyTurn) return showNotification(scene, 'Сейчас не твой ход!');
        clearRingToDiscard();
        isMyTurn = false;
        updateTurnIndicator();
        showNotification(scene, 'Ход передан сопернику');
        sendNetworkData({ type: 'END_TURN' });
    });

    // Рука соперника и стартовые карты игрока
    opponentHandGroup = scene.add.group();
    opponentCountText = scene.add.text(925, 125, '', { fontSize: '15px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);
    renderOpponentHand();

    const startCard1 = gameDatabase.moves[0] || { name: 'Базовый прием 1', damage: 3, target: 'body' };
    const startCard2 = gameDatabase.moves[1] || { name: 'Базовый прием 2', damage: 4, target: 'head' };
    
    [startCard1, startCard2].forEach((cData, idx) => {
        const cardObj = createCardVisual(scene, 420 + (idx * 115), 690, { ...cData, cardCategory: 'Move', color: 0xc77d1e }, true);
        cardObj.isFromHand = true;
    });

    // Перетаскивание левой кнопкой мыши
    scene.input.on('drag', (pointer, obj, dragX, dragY) => {
        if (!isMyTurn || !pointer.leftButtonDown()) return;
        obj.x = dragX; obj.y = dragY;
        scene.children.bringToTop(obj);
    });

    scene.input.on('dragend', (pointer, obj) => {
        if (!isMyTurn) return;

        if (Phaser.Geom.Rectangle.Contains(ringZone, obj.x, obj.y)) {
            scene.input.setDraggable(obj, false);
            addCardToRing(obj);
            sendNetworkData({ type: 'PLAY_CARD', cardData: obj.cardData, fromHand: obj.isFromHand });
            obj.isFromHand = false;
        } else {
            scene.tweens.add({ targets: obj, x: obj.input.dragStartX, y: obj.input.dragStartY, duration: 200 });
        }
    });
}

function addCardToRing(cardObj) {
    ringCards.push(cardObj);
    const count = ringCards.length;
    const spacing = Math.min(105, 440 / count);
    const startX = 512 - ((count - 1) * spacing) / 2;

    ringCards.forEach((card, index) => {
        gameScene.tweens.add({ targets: card, x: startX + index * spacing, y: 370, duration: 150 });
        gameScene.children.bringToTop(card);
    });
}

function clearRingToDiscard() {
    if (!gameScene || ringCards.length === 0) return;

    ringCards.forEach((card) => {
        discardPileData.push(card.cardData);
        gameScene.tweens.add({
            targets: card, x: 902, y: 460, scaleX: 0.4, scaleY: 0.4, alpha: 0,
            duration: 250, onComplete: () => card.destroy()
        });
    });

    ringCards = [];
    if (discardTextObj) discardTextObj.setText(`ОБЩИЙ СБРОС\n(${discardPileData.length})\n[Нажми]`);
}

function updateOpponentHandCount(delta) {
    opponentHandCount = Math.max(0, opponentHandCount + delta);
    renderOpponentHand();
}

function renderOpponentHand() {
    if (!gameScene || !opponentHandGroup) return;
    opponentHandGroup.clear(true, true);
    opponentCountText.setText(`Карт: ${opponentHandCount}`);

    for (let i = 0; i < opponentHandCount; i++) {
        const x = 310 + (i * 80);
        const bg = gameScene.add.graphics().fillStyle(0x800808, 1).lineStyle(2, 0xd4af37, 1).fillRoundedRect(-32, -42, 64, 84, 5).strokeRoundedRect(-32, -42, 64, 84, 5);
        opponentHandGroup.add(gameScene.add.container(x, 125).add(bg));
    }
}

