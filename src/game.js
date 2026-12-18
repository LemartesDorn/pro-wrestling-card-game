let gameDatabase = {};
let turnTextObj = null;

let playerState = {
    name: 'Игрок 1', style: 'Striker', totalHp: 100,
    parts: { head: 10, body: 20, arms: 10, legs: 10 },
    injuries: { head: 0, body: 0, arms: 0, legs: 0 },
    momentum: 0, bleeding: false
};

let opponentState = {
    name: 'Соперник', style: 'Luchador', totalHp: 100,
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

    gameDatabase = {
        characters: scene.cache.json.get('characters') || [],
        finishers: scene.cache.json.get('finishers') || [],
        bigMatchFinishers: scene.cache.json.get('big_match_finishers') || [],
        moves: scene.cache.json.get('moves') || [],
        hardcore: scene.cache.json.get('hardcore') || [],
        matchRules: scene.cache.json.get('match_rules') || [],
        special: scene.cache.json.get('special') || []
    };

    // Зоны стола
    const ringZone = createZone(scene, 512, 370, 480, 210, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    const effectsZone = createZone(scene, 140, 370, 180, 210, 0x2b4c3f, 'ДЕЙСТВУЮЩИЕ\nЭФФЕКТЫ');
    createZone(scene, 845, 305, 105, 130, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    createZone(scene, 960, 305, 105, 130, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    const discardZone = createZone(scene, 902, 460, 120, 130, 0x424242, 'ОБЩИЙ СБРОС');
    createZone(scene, 512, 125, 680, 85, 0x2b1a1a, 'РУКА СОПЕРНИКА');
    createZone(scene, 535, 690, 520, 130, 0x25252b, 'ТВОЯ РУКА');
    createZone(scene, 140, 690, 230, 130, 0x3d2352, '');

    // Панели состояния и индикатор хода
    createStatusPanel(scene, 512, 38, opponentState);
    createStatusPanel(scene, 512, 550, playerState);

    turnTextObj = scene.add.text(140, 220, '', { fontSize: '16px', fontStyle: 'bold', padding: { x: 10, y: 6 }, backgroundColor: '#111' }).setOrigin(0.5);
    updateTurnIndicator();

    // Финишёр и слот Big Match Finisher
    const finData = gameDatabase.finishers[0] || { name: 'Личный Финишёр', damage: 10, target: 'head' };
    createCardVisual(scene, 85, 690, { ...finData, cardCategory: 'Finisher', color: 0x9b5de5 }, true);
    createZone(scene, 195, 690, 95, 120, 0x555555, 'BIG MATCH\nFINISHER\n(Заблокирован)');

    // Кнопки управления
    createButton(scene, 910, 650, 180, 42, 0x25465c, 'ВЗЯТЬ ХАРДКОР', () => {
        if (!isMyTurn) return showNotification(scene, 'Сейчас не твой ход!');
        const hCard = gameDatabase.hardcore[0] || { name: 'Hardcore Card', damage: 5, target: 'head' };
        createCardVisual(scene, 680, 690, { ...hCard, cardCategory: 'Hardcore', color: 0xe63946 }, true);
        showNotification(scene, 'Взята карта из Хардкора!');
        sendNetworkData({ type: 'DRAW_HARDCORE' });
    });

    createButton(scene, 910, 715, 180, 48, 0x2e7d32, 'ЗАВЕРШИТЬ ХОД', () => {
        if (!isMyTurn) return showNotification(scene, 'Сейчас не твой ход!');
        isMyTurn = false;
        updateTurnIndicator();
        showNotification(scene, 'Ход передан сопернику');
        sendNetworkData({ type: 'END_TURN' });
    });

    // Карты соперника и игрока
    for (let i = 0; i < 4; i++) createOpponentCard(scene, 330 + (i * 120), 125);

    const startCard = gameDatabase.moves[0] || { name: 'Базовый прием', damage: 3, target: 'body' };
    createCardVisual(scene, 360, 690, { ...startCard, cardCategory: 'Move', color: 0xc77d1e }, true);

    // Drag and Drop
    scene.input.on('drag', (pointer, obj, dragX, dragY) => {
        if (!isMyTurn) return;
        obj.x = dragX; obj.y = dragY;
        scene.children.bringToTop(obj);
    });

    scene.input.on('dragend', (pointer, obj) => {
        if (!isMyTurn) return;
        if (Phaser.Geom.Rectangle.Contains(ringZone.getBounds(), obj.x, obj.y)) {
            obj.x = ringZone.x; obj.y = ringZone.y;
            sendNetworkData({ type: 'PLAY_CARD', zone: 'ring', cardData: obj.cardData });
        } else if (Phaser.Geom.Rectangle.Contains(effectsZone.getBounds(), obj.x, obj.y)) {
            obj.x = effectsZone.x; obj.y = effectsZone.y;
            sendNetworkData({ type: 'PLAY_CARD', zone: 'effects', cardData: obj.cardData });
        } else if (Phaser.Geom.Rectangle.Contains(discardZone.getBounds(), obj.x, obj.y)) {
            obj.x = discardZone.x; obj.y = discardZone.y;
        } else {
            scene.tweens.add({ targets: obj, x: obj.input.dragStartX, y: obj.input.dragStartY, duration: 200 });
        }
    });
}

function updateTurnIndicator() {
    if (!turnTextObj) return;
    turnTextObj.setText(isMyTurn ? 'СЕЙЧАС ТВОЙ ХОД' : 'ХОД СОПЕРНИКА...');
    turnTextObj.setFill(isMyTurn ? '#00ff66' : '#ff5555');
}

function showNotification(scene, msg) {
    const note = scene.add.text(512, 230, msg, { fontSize: '18px', fill: '#ffeb3b', backgroundColor: '#000', padding: { x: 12, y: 6 }, fontStyle: 'bold' }).setOrigin(0.5);
    scene.tweens.add({ targets: note, alpha: 0, y: 200, duration: 2000, onComplete: () => note.destroy() });
}

function createButton(scene, x, y, w, h, color, text, cb) {
    const c = scene.add.container(x, y).setSize(w, h);
    const bg = scene.add.graphics().fillStyle(color, 1).lineStyle(2, 0xffffff, 0.8).fillRoundedRect(-w/2, -h/2, w, h, 6).strokeRoundedRect(-w/2, -h/2, w, h, 6);
    c.add([bg, scene.add.text(0, 0, text, { fontSize: '13px', fill: '#fff', fontStyle: 'bold' }).setOrigin(0.5)]);
    c.setInteractive({ useHandCursor: true }).on('pointerdown', cb);
}

function createCardVisual(scene, x, y, data, isDraggable) {
    const c = scene.add.container(x, y).setSize(95, 125);
    c.cardData = data;
    const bg = scene.add.graphics().fillStyle(data.color || 0x555555, 1).lineStyle(2, 0xffffff, 1).fillRoundedRect(-47, -62, 95, 125, 6).strokeRoundedRect(-47, -62, 95, 125, 6);
    const title = scene.add.text(0, -40, data.name, { fontSize: '11px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 85 }, align: 'center' }).setOrigin(0.5);
    const stats = scene.add.text(0, 8, data.damage !== undefined ? `DMG: ${data.damage}\n[${data.target || '-'}]` : '', { fontSize: '11px', fill: '#ffeb3b', fontStyle: 'bold', align: 'center' }).setOrigin(0.5);
    const type = scene.add.text(0, 46, `${data.cardCategory || ''}`, { fontSize: '10px', fill: '#ddd' }).setOrigin(0.5);
    c.add([bg, title, stats, type]);
    if (isDraggable) { c.setInteractive({ useHandCursor: true }); scene.input.setDraggable(c); }
    return c;
}

function createOpponentCard(scene, x, y) {
    const bg = scene.add.graphics().fillStyle(0x800808, 1).lineStyle(2, 0xd4af37, 1).fillRoundedRect(-35, -45, 70, 90, 5).strokeRoundedRect(-35, -45, 70, 90, 5);
    return scene.add.container(x, y).add(bg);
}

function createZone(scene, x, y, w, h, color, title) {
    scene.add.graphics().fillStyle(color, 0.3).lineStyle(2, color, 1).fillRoundedRect(x - w/2, y - h/2, w, h, 4).strokeRoundedRect(x - w/2, y - h/2, w, h, 4);
    if (title) scene.add.text(x, y, title, { fontSize: '12px', fill: '#fff', align: 'center', opacity: 0.6 }).setOrigin(0.5);
    return new Phaser.Geom.Rectangle(x - w/2, y - h/2, w, h);
}

function createStatusPanel(scene, x, y, state) {
    const bleed = state.bleeding ? 'КРОВЬ: ДА' : 'КРОВЬ: НЕТ';
    const l1 = `${state.name} [${state.style}] | ОБЩЕЕ HP: ${state.totalHp} | МОМЕНТУМ: ${state.momentum}/10 | ${bleed}`;
    const l2 = `ЧАСТИ (HP / Травмы):  Голова: ${state.parts.head} (${state.injuries.head}/3)  |  Тело: ${state.parts.body} (${state.injuries.body}/3)  |  Руки: ${state.parts.arms} (${state.injuries.arms}/3)  |  Ноги: ${state.parts.legs} (${state.injuries.legs}/3)`;
    scene.add.text(x, y, `${l1}\n${l2}`, { fontSize: '13px', fill: '#00ffcc', fontStyle: 'bold', backgroundColor: '#111116', padding: { x: 10, y: 6 }, align: 'center', lineSpacing: 4 }).setOrigin(0.5);
}
