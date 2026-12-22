let gameDatabase = {};
let turnTextObj = null;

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
    new Array('characters', 'finishers', 'big_match_finishers', 'moves', 'hardcore', 'match_rules', 'special')
        .forEach(name => this.load.json(name, `assets/${name}.json`));
}

function create() {
    const scene = this;
    gameScene = scene;
    ringCards = new Array();
    discardPileData = new Array();
    playerHand = new Array();
    battleLog = new Array();
    canAttemptPin = false;
    pinAttemptedThisTurn = false;
    canAttemptFinisherPin = false;
    myStyleSelected = false;
    opponentStyleSelected = false;

    scene.input.mouse.disableContextMenu();

    gameDatabase = {
        characters: scene.cache.json.get('characters') || new Array(),
        finishers: scene.cache.json.get('finishers') || new Array(),
        bigMatchFinishers: scene.cache.json.get('big_match_finishers') || new Array(),
        moves: scene.cache.json.get('moves') || new Array(),
        hardcore: scene.cache.json.get('hardcore') || new Array(),
        matchRules: scene.cache.json.get('match_rules') || new Array(),
        special: scene.cache.json.get('special') || new Array()
    };

    const ringZone = createZone(scene, 512, 370, 480, 210, 0x3a3a43, 'РИНГ (ЗОНА ПРИЕМОВ)');
    createZone(scene, 110, 365, 160, 195, 0x2b4c3f, 'ДЕЙСТВУЮЩИЕ\nЭФФЕКТЫ');
    createZone(scene, 845, 305, 105, 130, 0x5c2525, 'КОЛОДА\nПРИЕМОВ');
    createZone(scene, 960, 305, 105, 130, 0x25465c, 'ХАРДКОР\nКОЛОДА');
    
    createZone(scene, 902, 460, 120, 130, 0x424242, '');
    discardTextObj = scene.add.text(902, 460, 'ОБЩИЙ СБРОС\n(0)\n[Нажми]', { fontSize: '12px', fill: '#fff', align: 'center' }).setOrigin(0.5);
    scene.add.zone(902, 460, 120, 130).setInteractive({ useHandCursor: true })
        .on('pointerdown', (p) => { if (p.leftButtonDown()) openDiscardViewer(scene); });

    createZone(scene, 565, 125, 620, 85, 0x2b1a1a, '');
    createZone(scene, 545, 690, 500, 130, 0x25252b, '');
    createZone(scene, 162, 690, 215, 130, 0x3d2352, '');

    refreshCharacterCards();
    initStatusPanels(scene);
    turnTextObj = scene.add.text(110, 212, '', { fontSize: '13px', fontStyle: 'bold', padding: { x: 8, y: 4 }, backgroundColor: '#111' }).setOrigin(0.5);
    createButton(scene, 110, 245, 150, 28, 0x4a5568, 'ЛОГ БОЯ', () => openBattleLogViewer(scene));

    const finData = gameDatabase.finishers[0] || { name: 'Личный Финишёр', damage: 10, target: 'head' };
    playerFinisherCardObj = createCardVisual(scene, 110, 690, { ...finData, cardCategory: 'Finisher', color: 0x9b5de5 }, true);
    playerFinisherCardObj.isFinisherSlot = true;

    createZone(scene, 215, 690, 92, 120, 0x555555, 'BIG MATCH\nFINISHER\n(Заблокирован)');

    finisherPinButtonObj = createButton(scene, 910, 550, 180, 36, 0x9b5de5, 'УДЕРЖАНИЕ (ФИНИШЁР)', () => attemptPinfall(true));
    finisherPinButtonObj.setVisible(false);
    pinButtonObj = createButton(scene, 910, 595, 180, 36, 0xd4af37, 'УДЕРЖАНИЕ (ОБЫЧНОЕ)', () => attemptPinfall(false));
    pinButtonObj.setVisible(false);

    createButton(scene, 910, 645, 180, 40, 0x25465c, 'ВЗЯТЬ ХАРДКОР', () => {
        if (!isMyTurn || pendingAttackCard || !myStyleSelected || !opponentStyleSelected) return showNotification(scene, 'Сейчас нельзя взять карту!');
        const pool = (gameDatabase.hardcore && gameDatabase.hardcore.length > 0) ? gameDatabase.hardcore : new Array({ name: 'Steel Chair', damage: 5, target: 'head' });
        const hCard = pool[Math.floor(Math.random() * pool.length)];
        playerHand.push({ ...hCard, cardCategory: 'Hardcore', color: 0xe63946, uid: Math.random() });
        renderPlayerHand(); syncGameState();
        addBattleLog('Ты взял карту из Хардкор-колоды'); showNotification(scene, 'Взята карта из Хардкора!');
    });

    createButton(scene, 910, 705, 180, 46, 0x2e7d32, 'ЗАВЕРШИТЬ ХОД', () => {
        if (!isMyTurn || pendingAttackCard || !myStyleSelected || !opponentStyleSelected) return showNotification(scene, 'Сейчас нельзя завершить ход!');
        finishMyTurn();
    });

    opponentHandGroup = scene.add.group();
    opponentCountText = scene.add.text(925, 125, '', { fontSize: '15px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);
    playerHandGroup = scene.add.group();

    drawMovesToFive(true); renderPlayerHand(); updateAllUI();
    openStyleSelectionModal(scene);

    scene.input.on('drag', (p, obj, x, y) => {
        if (!isMyTurn || pendingAttackCard || !myStyleSelected || !opponentStyleSelected || !p.leftButtonDown()) return;
        scene.tweens.killTweensOf(obj);
        obj.setScale(1); obj.x = x; obj.y = y;
        scene.children.bringToTop(obj);
    });

    scene.input.on('dragend', (p, obj) => {
        if (!isMyTurn || pendingAttackCard) return;
        const returnX = obj.baseX !== undefined ? obj.baseX : obj.input.dragStartX;
        const returnY = obj.baseY !== undefined ? obj.baseY : obj.input.dragStartY;

        if (Phaser.Geom.Rectangle.Contains(ringZone, obj.x, obj.y)) {
            const playedData = obj.cardData;
            if (!canWrestlerUseMove(myCharacterData, playedData)) {
                const stCode = normalizeStyleCode(playedData.style);
                showNotification(scene, `Твой стиль (${myCharacterData.styleName}) не владеет приёмами ${STYLE_NAMES_RU[stCode] || stCode}!`);
                scene.tweens.killTweensOf(obj);
                scene.tweens.add({
                    targets: obj, x: returnX, y: returnY, scaleX: 1, scaleY: 1, duration: 180, ease: 'Power2',
                    onComplete: () => resetHandCardsLayout()
                });
                return;
            }

            if (obj.isFinisherSlot) { obj.x = 110; obj.y = 690; obj.setVisible(false); }
            else if (obj.handIndex !== undefined) { playerHand.splice(obj.handIndex, 1); renderPlayerHand(); }

            playCardShowcaseAnimation(scene, playedData, () => {
                addCardToRing(createCardVisual(scene, 512, 370, playedData, false));
            });
            initiateAttack(playedData);
        } else {
            scene.tweens.killTweensOf(obj);
            scene.tweens.add({
                targets: obj, x: returnX, y: returnY, scaleX: 1, scaleY: 1, duration: 180, ease: 'Power2',
                onComplete: () => resetHandCardsLayout()
            });
        }
    });
}

function finishMyTurn() {
    clearRingToDiscard(); isMyTurn = false; canAttemptPin = false;
    pinAttemptedThisTurn = false; canAttemptFinisherPin = false;
    updateAllUI(); addBattleLog('Ты завершил ход');
    showNotification(gameScene, 'Ход передан сопернику');
    sendNetworkData({ type: 'END_TURN' });
}
