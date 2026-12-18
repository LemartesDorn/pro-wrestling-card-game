// Конфигурация игры Phaser 3
const config = {
    type: Phaser.AUTO,
    width: 1024,
    height: 768,
    parent: 'game-container',
    backgroundColor: '#1e1e24',
    scene: {
        preload: preload,
        create: create,
        update: update
    }
};

const game = new Phaser.Game(config);

// Глобальный объект для хранения всей загруженной базы данных
let gameDatabase = {};

// Начальные состояния игроков по твоим правилам
let playerState = {
    name: 'Игрок 1',
    style: 'Striker',
    totalHp: 100,
    parts: { head: 10, body: 20, arms: 10, legs: 10 },
    injuries: { head: 0, body: 0, arms: 0, legs: 0 },
    momentum: 0,
    bleeding: false
};

let opponentState = {
    name: 'Соперник',
    style: 'Luchador',
    totalHp: 100,
    parts: { head: 10, body: 20, arms: 10, legs: 10 },
    injuries: { head: 0, body: 0, arms: 0, legs: 0 },
    momentum: 0,
    bleeding: false
};

function preload() {
    // Загружаем все 7 файлов базы данных из папки assets/
    this.load.json('characters', 'assets/characters.json');
    this.load.json('finishers', 'assets/finishers.json');
    this.load.json('big_match_finishers', 'assets/big_match_finishers.json');
    this.load.json('moves', 'assets/moves.json');
    this.load.json('hardcore', 'assets/hardcore.json');
    this.load.json('match_rules', 'assets/match_rules.json');
    this.load.json('special', 'assets/special.json');
}

function create() {
    const scene = this;

    // Сохраняем прочитанные JSON-данные в удобный объект (если файл пустой, ставим пустой массив)
    gameDatabase = {
        characters: scene.cache.json.get('characters') || [],
        finishers: scene.cache.json.get('finishers') || [],
        bigMatchFinishers: scene.cache.json.get('big_match_finishers') || [],
        moves: scene.cache.json.get('moves') || [],
        hardcore: scene.cache.json.get('hardcore') || [],
        matchRules: scene.cache.json.get('match_rules') || [],
        special: scene.cache.json.get('special') || []
    };

    // Выводим в консоль (F12) проверку, что база успешно прочитана
    console.log('База карт загружена:', gameDatabase);

    // --- 1. ОТРИСОВКА ИГРОВЫХ ЗОН ---

    const ringZone = createZone(scene, 512, 384, 500, 220, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    const effectsZone = createZone(scene, 140, 384, 180, 220, 0x2b4c3f, 'ДЕЙСТВУЮЩИЕ\nЭФФЕКТЫ');

    const deckMovesZone = createZone(scene, 850, 315, 110, 140, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    const deckHardcoreZone = createZone(scene, 965, 315, 110, 140, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    const discardZone = createZone(scene, 907, 480, 130, 150, 0x424242, 'ОБЩИЙ СБРОС');

    const opponentHandZone = createZone(scene, 512, 130, 700, 90, 0x2b1a1a, 'РУКА СОПЕРНИКА');
    const handZone = createZone(scene, 512, 690, 700, 130, 0x25252b, 'ТВОЯ РУКА');

    // --- 2. ОБНОВЛЕННЫЕ ПАНЕЛИ СОСТОЯНИЯ ИГРОКОВ ---

    createStatusPanel(scene, 512, 40, opponentState);
    createStatusPanel(scene, 512, 560, playerState);

    // --- 3. ГЕНЕРАЦИЯ ЗАКРЫТЫХ КАРТ СОПЕРНИКА ---

    const opponentCardCount = 4;
    for (let i = 0; i < opponentCardCount; i++) {
        let startX = 310 + (i * 130);
        let startY = 130;
        createOpponentCard(scene, startX, startY);
    }
    scene.add.text(880, 130, `Карт: ${opponentCardCount}`, { fontSize: '16px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);

    // --- 4. ГЕНЕРАЦИЯ КАРТ В РУКЕ ИЗ ЗАГРУЖЕННОЙ БАЗЫ JSON ---

    let initialHand = [];
    // Берем по первой карте из разных файлов, если они там есть
    if (gameDatabase.moves.length > 0) {
        initialHand.push({ ...gameDatabase.moves[0], cardCategory: 'Move', color: 0xc77d1e });
    }
    if (gameDatabase.finishers.length > 0) {
        initialHand.push({ ...gameDatabase.finishers[0], cardCategory: 'Finisher', color: 0x9b5de5 });
    }
    if (gameDatabase.hardcore.length > 0) {
        initialHand.push({ ...gameDatabase.hardcore[0], cardCategory: 'Hardcore', color: 0xe63946 });
    }

    // Если в файлах пока пусто, создаем 1 заглушку, чтобы интерфейс не пустовал
    if (initialHand.length === 0) {
        initialHand.push({ name: 'База пуста', cardCategory: 'Заполни JSON', damage: 0, target: '-', color: 0x555555 });
    }

    initialHand.forEach((data, index) => {
        let startX = 380 + (index * 140);
        let startY = 690;
        createPlayerCard(scene, startX, startY, data);
    });

    // --- 5. ЛОГИКА ПЕРЕТАСКИВАНИЯ (DRAG AND DROP) ---

    scene.input.on('drag', function (pointer, gameObject, dragX, dragY) {
        gameObject.x = dragX;
        gameObject.y = dragY;
        scene.children.bringToTop(gameObject);
    });

    scene.input.on('dragend', function (pointer, gameObject) {
        if (Phaser.Geom.Rectangle.Contains(ringZone.getBounds(), gameObject.x, gameObject.y)) {
            gameObject.x = ringZone.x;
            gameObject.y = ringZone.y;
        } 
        else if (Phaser.Geom.Rectangle.Contains(effectsZone.getBounds(), gameObject.x, gameObject.y)) {
            gameObject.x = effectsZone.x;
            gameObject.y = effectsZone.y;
        }
        else if (Phaser.Geom.Rectangle.Contains(discardZone.getBounds(), gameObject.x, gameObject.y)) {
            gameObject.x = discardZone.x;
            gameObject.y = discardZone.y;
        }
        else {
            scene.tweens.add({
                targets: gameObject,
                x: gameObject.input.dragStartX,
                y: gameObject.input.dragStartY,
                duration: 200,
                ease: 'Power2'
            });
        }
    });
}

function update() {}

// --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ---

function createPlayerCard(scene, x, y, data) {
    const cardContainer = scene.add.container(x, y);
    cardContainer.setSize(110, 140);

    const cardBg = scene.add.graphics();
    cardBg.fillStyle(data.color, 1);
    cardBg.lineStyle(2, 0xffffff, 1);
    cardBg.fillRoundedRect(-55, -70, 110, 140, 8);
    cardBg.strokeRoundedRect(-55, -70, 110, 140, 8);

    // Отображаем данные прямо из JSON (Название, Тип, Урон и Цель)
    const titleText = scene.add.text(0, -45, data.name, { fontSize: '12px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 100 }, align: 'center' }).setOrigin(0.5);
    
    let statsStr = '';
    if (data.damage !== undefined) {
        statsStr = `DMG: ${data.damage} | ${data.target ? data.target.toUpperCase() : '-'}`;
    }
    const statsText = scene.add.text(0, 10, statsStr, { fontSize: '12px', fill: '#ffeb3b', fontStyle: 'bold' }).setOrigin(0.5);
    const typeText = scene.add.text(0, 48, `[${data.cardCategory}]`, { fontSize: '11px', fill: '#ddd' }).setOrigin(0.5);

    cardContainer.add([cardBg, titleText, statsText, typeText]);

    cardContainer.setInteractive();
    scene.input.setDraggable(cardContainer);

    return cardContainer;
}

function createOpponentCard(scene, x, y) {
    const cardContainer = scene.add.container(x, y);
    cardContainer.setSize(75, 100);

    const cardBg = scene.add.graphics();
    cardBg.fillStyle(0x800808, 1);
    cardBg.lineStyle(2, 0xd4af37, 1);
    cardBg.fillRoundedRect(-37, -50, 75, 100, 6);
    cardBg.strokeRoundedRect(-37, -50, 75, 100, 6);

    cardBg.lineStyle(1, 0xd4af37, 0.5);
    cardBg.lineBetween(-37, -50, 37, 50);
    cardBg.lineBetween(37, -50, -37, 50);

    cardContainer.add(cardBg);
    return cardContainer;
}

function createZone(scene, x, y, width, height, color, title) {
    const zoneGraphics = scene.add.graphics();
    zoneGraphics.fillStyle(color, 0.3);
    zoneGraphics.lineStyle(2, color, 1);
    zoneGraphics.fillRoundedRect(x - width/2, y - height/2, width, height, 4);
    zoneGraphics.strokeRoundedRect(x - width/2, y - height/2, width, height, 4);

    scene.add.text(x, y, title, { fontSize: '13px', fill: '#fff', align: 'center', opacity: 0.6 }).setOrigin(0.5);

    return new Phaser.Geom.Rectangle(x - width/2, y - height/2, width, height);
}

// Новая подробная панель состояния рестлера
function createStatusPanel(scene, x, y, state) {
    const bleedText = state.bleeding ? 'КРОВЬ: ДА' : 'КРОВЬ: НЕТ';
    
    // Формируем две компактные строки для всех показателей
    const line1 = `${state.name} [${state.style}] | ОБЩЕЕ HP: ${state.totalHp} | МОМЕНТУМ: ${state.momentum}/10 | ${bleedText}`;
    const line2 = `ЧАСТИ (HP / Травмы):  Голова: ${state.parts.head} (${state.injuries.head}/3)  |  Тело: ${state.parts.body} (${state.injuries.body}/3)  |  Руки: ${state.parts.arms} (${state.injuries.arms}/3)  |  Ноги: ${state.parts.legs} (${state.injuries.legs}/3)`;

    scene.add.text(x, y, `${line1}\n${line2}`, { 
        fontSize: '13px', 
        fill: '#00ffcc', 
        fontStyle: 'bold', 
        backgroundColor: '#111116', 
        padding: { x: 10, y: 6 },
        align: 'center',
        lineSpacing: 4
    }).setOrigin(0.5);
}
