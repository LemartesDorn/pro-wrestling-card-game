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

function preload() {
    // На этапе MVP работаем с программной графикой
}

function create() {
    const scene = this;

    // --- 1. ОТРИСОВКА ИГРОВЫХ ЗОН ---

    // Зона: Ринг (Центр поля)
    const ringZone = createZone(scene, 512, 384, 500, 250, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    
    // Зона: Действующие эффекты (Слева от Ринга)
    const effectsZone = createZone(scene, 140, 384, 180, 250, 0x2b4c3f, 'ЭФФЕКТЫ');

    // Общий блок колод (Справа от Ринга)
    const deckMovesZone = createZone(scene, 850, 310, 110, 150, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    const deckHardcoreZone = createZone(scene, 970, 310, 110, 150, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    const discardZone = createZone(scene, 910, 490, 130, 160, 0x424242, 'ОБЩИЙ СБРОС');

    // Зона: Рука соперника (Вверху экрана, под панелью состояния)
    const opponentHandZone = createZone(scene, 512, 120, 700, 100, 0x2b1a1a, 'РУКА СОПЕРНИКА');

    // Зона: Рука игрока (Внизу)
    const handZone = createZone(scene, 512, 680, 700, 140, 0x25252b, 'ТВОЯ РУКА');

    // Зоны состояния (Простые плашки для текста статуса)
    createStatusPanel(scene, 512, 30, 'СОСТОЯНИЕ СОПЕРНИКА (HP: 100 | СТИЛЬ: Striker)');
    createStatusPanel(scene, 512, 590, 'ТВОЕ СОСТОЯНИЕ (HP: 100 | СТИЛЬ: Striker)');


    // --- 2. ГЕНЕРАЦИЯ ЗАКРЫТЫХ КАРТ СОПЕРНИКА ---
    
    // Допустим, у соперника сейчас 4 карты в руке
    const opponentCardCount = 4;
    for (let i = 0; i < opponentCardCount; i++) {
        let startX = 310 + (i * 130);
        let startY = 120;
        createOpponentCard(scene, startX, startY);
    }

    // Текстовый индикатор для точного счета (чтобы не высчитывать глазами)
    scene.add.text(880, 120, `Карт: ${opponentCardCount}`, { fontSize: '16px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);


    // --- 3. ГЕНЕРАЦИЯ ТЕСТОВЫХ КАРТ В ТВОЕЙ РУКЕ ---

    const testCardsData = [
        { id: 'move_01', name: 'Chop', type: 'Move', color: 0xc77d1e },
        { id: 'fin_01', name: 'Tombstone', type: 'Finisher', color: 0x9b5de5 },
        { id: 'hard_01', name: 'Steel Chair', type: 'Hardcore', color: 0xe63946 }
    ];

    testCardsData.forEach((data, index) => {
        let startX = 380 + (index * 140);
        let startY = 680;
        createPlayerCard(scene, startX, startY, data);
    });


    // --- 4. ЛОГИКА ПЕРЕТАСКИВАНИЯ (DRAG AND DROP) ---

    scene.input.on('drag', function (pointer, gameObject, dragX, dragY) {
        gameObject.x = dragX;
        gameObject.y = dragY;
        scene.children.bringToTop(gameObject);
    });

    scene.input.on('dragend', function (pointer, gameObject) {
        // Проверяем зоны дропа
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

function update() {
    // Пока пусто
}

// --- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ ОТРИСОВКИ ---

// Функция создания карты игрока (открытая, перетаскиваемая)
function createPlayerCard(scene, x, y, data) {
    const cardContainer = scene.add.container(x, y);
    cardContainer.setSize(110, 150);

    const cardBg = scene.add.graphics();
    cardBg.fillStyle(data.color, 1);
    cardBg.lineStyle(2, 0xffffff, 1);
    cardBg.fillRoundedRect(-55, -75, 110, 150, 8);
    cardBg.strokeRoundedRect(-55, -75, 110, 150, 8);

    const titleText = scene.add.text(0, -40, data.name, { fontSize: '14px', fill: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    const typeText = scene.add.text(0, 40, `[${data.type}]`, { fontSize: '12px', fill: '#ddd' }).setOrigin(0.5);

    cardContainer.add([cardBg, titleText, typeText]);

    cardContainer.setInteractive();
    scene.input.setDraggable(cardContainer);

    return cardContainer;
}

// Функция создания карты соперника (закрытая рубашка, нельзя перетащить)
function createOpponentCard(scene, x, y) {
    const cardContainer = scene.add.container(x, y);
    cardContainer.setSize(80, 110); // Чуть меньше размером, так как она вверху

    const cardBg = scene.add.graphics();
    // Красный "рестлерский" цвет рубашки с узором креста
    cardBg.fillStyle(0x800808, 1);
    cardBg.lineStyle(2, 0xd4af37, 1); // Золотая каемка
    cardBg.fillRoundedRect(-40, -55, 80, 110, 6);
    cardBg.strokeRoundedRect(-40, -55, 80, 110, 6);

    // Рисуем простую геометрию рубашки (крест), чтобы она не выглядела пустым блоком
    cardBg.lineStyle(1, 0xd4af37, 0.5);
    cardBg.lineBetween(-40, -55, 40, 55);
    cardBg.lineBetween(40, -55, -40, 55);

    cardContainer.add(cardBg);
    return cardContainer;
}

function createZone(scene, x, y, width, height, color, title) {
    const zoneGraphics = scene.add.graphics();
    zoneGraphics.fillStyle(color, 0.3);
    zoneGraphics.lineStyle(2, color, 1);
    zoneGraphics.fillRoundedRect(x - width/2, y - height/2, width, height, 4);
    zoneGraphics.strokeRoundedRect(x - width/2, y - height/2, width, height, 4);

    scene.add.text(x, y, title, { fontSize: '14px', fill: '#fff', align: 'center', opacity: 0.6 }).setOrigin(0.5);

    return new Phaser.Geom.Rectangle(x - width/2, y - height/2, width, height);
}

function createStatusPanel(scene, x, y, text) {
    scene.add.text(x, y, text, { fontSize: '16px', fill: '#00ffcc', fontStyle: 'bold', backgroundColor: '#111', padding: 5 }).setOrigin(0.5);
}
