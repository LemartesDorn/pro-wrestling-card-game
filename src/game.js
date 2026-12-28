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
    activeEffectZoneItems = new Array();
    stagedRingHazards = new Array();
    consecutiveChairHits = 0;
    activeSubmission = null;
    unlockedBmfData = null;
    resetTurnStyleCounts();
    canAttemptPin = false;
    pinAttemptedThisTurn = false;
    canAttemptFinisherPin = false;
    canAttemptSuperPin = false;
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
    effectZoneGroup = scene.add.group();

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

    const finData = isMyTurn
        ? { name: 'Anaconda Vise (Sub)', damage: 2, target: 'head, arms', type: 'submission', isSubmission: true }
        : { name: 'Curb Stomp', damage: 10, target: 'head' };
    playerFinisherCardObj = createCardVisual(scene, 110, 690, { ...finData, cardCategory: 'Finisher', color: 0x9b5de5 }, true);
    playerFinisherCardObj.isFinisherSlot = true;

    createZone(scene, 215, 690, 92, 120, 0x555555, 'BIG MATCH\nFINISHER\n(5 приёмов)');

    superPinButtonObj = createButton(scene, 910, 508, 180, 34, 0xd4af37, 'СУПЕР-УДЕРЖАНИЕ (+10)', () => attemptPinfall('super'));
    superPinButtonObj.setVisible(false);
    finisherPinButtonObj = createButton(scene, 910, 550, 180, 34, 0x9b5de5, 'УСИЛЕННОЕ УДЕРЖАНИЕ (+5)', () => attemptPinfall('enhanced'));
    finisherPinButtonObj.setVisible(false);
    pinButtonObj = createButton(scene, 910, 592, 180, 34, 0x2b6cb0, 'УДЕРЖАНИЕ (ОБЫЧНОЕ)', () => attemptPinfall('normal'));
    pinButtonObj.setVisible(false);

    createButton(scene, 910, 645, 180, 40, 0x25465c, 'ВЗЯТЬ ХАРДКОР (-2 КАРТЫ)', () => {
        if (!isMyTurn || pendingAttackCard || activeSubmission || !myStyleSelected || !opponentStyleSelected) return showNotification(scene, 'Сейчас нельзя взять карту!');
        drawHardcoreCardWithCost();
    });

    createButton(scene, 910, 705, 180, 46, 0x2e7d32, 'ЗАВЕРШИТЬ ХОД', () => {
        if (!isMyTurn || pendingAttackCard || activeSubmission || !myStyleSelected || !opponentStyleSelected) return showNotification(scene, 'Сейчас нельзя завершить ход!');
        finishMyTurn();
    });

    opponentHandGroup = scene.add.group();
    opponentCountText = scene.add.text(925, 125, '', { fontSize: '15px', fill: '#ff6b6b', fontStyle: 'bold' }).setOrigin(0.5);
    playerHandGroup = scene.add.group();

    drawMovesToFive(true); renderPlayerHand(); updateAllUI();
    openStyleSelectionModal(scene);

    scene.input.on('drag', (p, obj, x, y) => {
        if (!isMyTurn || pendingAttackCard || activeSubmission || !myStyleSelected || !opponentStyleSelected || !p.leftButtonDown()) return;
        scene.tweens.killTweensOf(obj);
        obj.setScale(1); obj.x = x; obj.y = y;
        scene.children.bringToTop(obj);
    });

    scene.input.on('dragend', (p, obj) => {
        if (!isMyTurn || pendingAttackCard || activeSubmission) return;
        if (Phaser.Geom.Rectangle.Contains(ringZone, obj.x, obj.y)) {
            const playedData = obj.cardData;

            // Запрет проводить хардкор-приёмы и удары оружием через активные конструкции на ринге
            const isWeaponOrHardcore = (playedData.cardCategory === 'Hardcore') || (playedData.hcType === 'Weapon');
            if (stagedRingHazards.length > 0 && isWeaponOrHardcore) {
                showNotification(scene, 'Хардкор-приёмы и удары оружием нельзя проводить через конструкции!');
                if (obj.isEffectZoneItem) renderEffectZone();
                else renderPlayerHand();
                return;
            }

            // 1. Выкладываем Оружие или Hazard с руки -> уходит в Зону эффектов без боя
            if (!obj.isEffectZoneItem && playedData.cardCategory === 'Hardcore' && (playedData.hcType === 'Weapon' || playedData.hcType === 'Hazard')) {
                playerHand.splice(obj.handIndex, 1);
                renderPlayerHand(); syncGameState();
                playCardShowcaseAnimation(scene, playedData, () => deployCardToEffectZone(playedData, true));
                return;
            }

            // 2. Перетягиваем активный Hazard из Зоны эффектов на ринг -> добавляем в "башню"
            if (obj.isEffectZoneItem && playedData.hcType === 'Hazard') {
                stageHazardOntoRing(playedData.uid, true);
                addCardToRing(createCardVisual(scene, 512, 370, playedData, false));
                return;
            }

            // 3. Атакуем Оружием из Зоны эффектов
            if (obj.isEffectZoneItem && playedData.hcType === 'Weapon') {
                renderEffectZone();
                const launchWeaponAttack = (chosenTarget) => {
                    const attackPayload = { ...playedData, target: chosenTarget };
                    playCardShowcaseAnimation(scene, attackPayload, () => addCardToRing(createCardVisual(scene, 512, 370, attackPayload, false)));
                    initiateAttack(attackPayload);
                };
                if (playedData.target === 'any') openTargetSelectModal(scene, playedData, launchWeaponAttack);
                else launchWeaponAttack(playedData.target);
                return;
            }

            // 4. Обычные приёмы, грязные приёмы, финишёры и BMF
            if (obj.isFinisherSlot) { obj.x = 110; obj.y = 690; obj.setVisible(false); }
            else if (obj.isBmfSlot) { obj.destroy(); }
            else if (obj.handIndex !== undefined) { playerHand.splice(obj.handIndex, 1); renderPlayerHand(); }

            playCardShowcaseAnimation(scene, playedData, () => {
                addCardToRing(createCardVisual(scene, 512, 370, playedData, false));
                if (playedData.cardCategory === 'BigMatchFinisher' && !playedData.isBmfSub) {
                    setTimeout(() => { removeFinishersFromRing(); sendNetworkData({ type: 'REMOVE_FINISHERS_FROM_RING' }); }, 900);
                }
            });
            initiateAttack(playedData);
        } else {
            if (obj.isFinisherSlot) { obj.x = 110; obj.y = 690; obj.setScale(1); }
            else if (obj.isBmfSlot) { obj.x = 215; obj.y = 690; obj.setScale(1); }
            else if (obj.isEffectZoneItem) renderEffectZone();
            else renderPlayerHand();
        }
    });
}

function finishMyTurn() {
    resolveStagedHazardsAfterAttack(false, true);
    clearRingToDiscard(); resetTurnStyleCounts(); consecutiveChairHits = 0;
    isMyTurn = false; canAttemptPin = false;
    pinAttemptedThisTurn = false; canAttemptFinisherPin = false; canAttemptSuperPin = false;
    updateAllUI(); addBattleLog('Ты завершил ход');
    showNotification(gameScene, 'Ход передан сопернику');
    sendNetworkData({ type: 'END_TURN' });
}
