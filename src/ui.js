let playerStatusTextObj = null;
let opponentStatusTextObj = null;
let pinButtonObj = null;
let finisherPinButtonObj = null;
let superPinButtonObj = null;

function updateAllUI() {
    updateTurnIndicator();
    updateStatusPanels();
    renderOpponentHand();
    updatePinButtons();
}

function updateTurnIndicator() {
    if (!turnTextObj) return;
    if (!myStyleSelected || !opponentStyleSelected) {
        turnTextObj.setText('ВЫБОР СТИЛЕЙ...');
        turnTextObj.setFill('#ffeb3b');
        return;
    }
    if (typeof chainWrestlingActive !== 'undefined' && chainWrestlingActive) {
        turnTextObj.setText('ЧЕЙН-РЕСТЛИНГ...');
        turnTextObj.setFill('#ffeb3b');
        return;
    }
    if (isMyTurn && suplexChainCount > 0) {
        turnTextObj.setText(`ТВОЙ ХОД | СУПЛЕКСЫ: x${suplexChainCount} (+${suplexChainCount})`);
        turnTextObj.setFill('#00ffcc');
        return;
    }
    turnTextObj.setText(isMyTurn ? 'СЕЙЧАС ТВОЙ ХОД' : 'ХОД СОПЕРНИКА...');
    turnTextObj.setFill(isMyTurn ? '#00ff66' : '#ff5555');
}

function updatePinButtons() {
    if (pinButtonObj) pinButtonObj.setVisible(isMyTurn && canAttemptPin);
    if (finisherPinButtonObj) finisherPinButtonObj.setVisible(isMyTurn && canAttemptFinisherPin);
    if (superPinButtonObj) superPinButtonObj.setVisible(isMyTurn && canAttemptSuperPin);
}

function updateDiscardText() {
    if (discardTextObj) discardTextObj.setText(`ОБЩИЙ СБРОС\n(${discardPileData.length})\n[Нажми]`);
}

function showNotification(scene, msg) {
    const note = scene.add.text(512, 230, msg, {
        fontSize: '16px', fill: '#ffeb3b', backgroundColor: '#000', padding: { x: 12, y: 6 }, fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(1500);
    scene.tweens.add({ targets: note, alpha: 0, y: 195, duration: 2600, onComplete: () => note.destroy() });
}

function createButton(scene, x, y, w, h, color, text, cb) {
    const c = scene.add.container(x, y).setSize(w, h);
    const bg = scene.add.graphics().fillStyle(color, 1).lineStyle(2, 0xffffff, 0.8)
        .fillRoundedRect(-w / 2, -h / 2, w, h, 6).strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
    c.add(new Array(bg, scene.add.text(0, 0, text, { fontSize: '10px', fill: '#fff', fontStyle: 'bold', align: 'center' }).setOrigin(0.5)));
    c.setInteractive({ useHandCursor: true }).on('pointerdown', (p) => { if (p.leftButtonDown()) cb(); });
    return c;
}

function createCardVisual(scene, x, y, data, isDraggable) {
    const c = scene.add.container(x, y).setSize(95, 125);
    c.cardData = data;
    const isUsable = canWrestlerUseMove(myCharacterData, data);
    const isChainReady = isDraggable && isUsable && (suplexChainCount > 0) && isSuplexCard(data);

    const fillCol = isUsable ? (data.color || 0x555555) : 0x2a2a32;
    const borderCol = isChainReady ? 0x00ffcc : (isUsable ? 0xffffff : 0x666670);
    const titleCol = isUsable ? '#ffffff' : '#9999a3';
    const statCol = isChainReady ? '#00ffcc' : (isUsable ? '#ffeb3b' : '#9e9548');

    const bg = scene.add.graphics()
        .fillStyle(fillCol, 1).lineStyle(isChainReady ? 3 : 2, borderCol, 1)
        .fillRoundedRect(-47, -62, 95, 125, 6).strokeRoundedRect(-47, -62, 95, 125, 6);

    const titleText = data.cardCategory === 'Character' ? (data.styleName || data.name) : data.name;
    const title = scene.add.text(0, -40, titleText, { fontSize: '11px', fill: titleCol, fontStyle: 'bold', wordWrap: { width: 85 }, align: 'center' }).setOrigin(0.5);

    let mid = '';
    if (data.cardCategory === 'Character') mid = `${formatCharacterStyles(data)}`;
    else if (data.hcType === 'Hazard') {
        mid = data.hazardMode === 'passive' ? 'ПАССИВ\n+1 DMG' : `+${data.damage} DMG\nИсп: ${data.currentUses !== undefined ? data.currentUses : data.uses}`;
    } else if (data.damage !== undefined) {
        const styleTag = data.style ? ` [${data.style}]` : '';
        const usesStr = data.uses !== undefined ? ` (${data.currentUses !== undefined ? data.currentUses : data.uses})` : '';
        const chainTag = isChainReady ? ` (+${suplexChainCount})` : '';
        mid = `DMG: ${data.damage}${chainTag}${styleTag}${usesStr}\n[${data.target || '-'}]`;
    }

    const stats = scene.add.text(0, 8, mid, { fontSize: '10px', fill: statCol, fontStyle: 'bold', align: 'center', wordWrap: { width: 86 } }).setOrigin(0.5);
    const typeLabel = data.cardCategory === 'Character' ? (data.ownerLabel || 'Character') : (isChainReady ? 'ЦЕПОЧКА!' : (data.hcType ? data.hcType : (isUsable ? `${data.cardCategory || ''}` : 'ЧУЖОЙ СТИЛЬ')));
    const type = scene.add.text(0, 46, typeLabel, { fontSize: '9px', fill: isChainReady ? '#00ffcc' : (isUsable ? '#ddd' : '#d9534f') }).setOrigin(0.5);
    c.add(new Array(bg, title, stats, type));

    const allowDrag = isDraggable && isUsable;
    c.setInteractive({ useHandCursor: allowDrag });
    if (allowDrag) scene.input.setDraggable(c);

    c.on('pointerdown', (p) => {
        if (p.rightButtonDown()) openCardZoom(scene, data);
        else if (p.leftButtonDown() && isDraggable && !isUsable && isMyTurn) {
            const stCode = normalizeStyleCode(data.style);
            showNotification(scene, `Твой стиль (${myCharacterData.styleName}) не владеет приёмами ${STYLE_NAMES_RU[stCode] || stCode}!`);
        }
    });

    scene.children.bringToTop(c);
    return c;
}

function createZone(scene, x, y, w, h, color, title) {
    scene.add.graphics().fillStyle(color, 0.3).lineStyle(2, color, 1)
        .fillRoundedRect(x - w / 2, y - h / 2, w, h, 4).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 4);
    if (title) scene.add.text(x, y, title, { fontSize: '12px', fill: '#fff', align: 'center', opacity: 0.6 }).setOrigin(0.5);
    return new Phaser.Geom.Rectangle(x - w / 2, y - h / 2, w, h);
}

function formatStatusString(state) {
    const fatigue = getFatigue(state);
    const injCount = getInjuryCount(state);
    const bleedVal = Number(state.bleeding) || 0;
    const bleed = bleedVal > 0 ? `КРОВЬ: ${bleedVal}/3 (+${bleedVal})` : 'КРОВЬ: 0/3';
    const d = state.damageTokens || { head: 0, body: 0, arms: 0, legs: 0 };
    const i = state.injuries || { head: false, body: false, arms: false, legs: false };

    const l1 = `УСТАЛОСТЬ: ${fatigue}  |  ТРАВМЫ: ${injCount} (+${injCount} к d20)  |  МОМЕНТУМ: ${state.momentum}/10  |  ${bleed}`;
    const l2 = `HP [Повр. / Травма]:  Голова: ${state.parts.head} [${d.head}/3${i.head ? ' ТРАВМА' : ''}]  |  Тело: ${state.parts.body} [${d.body}/3${i.body ? ' ТРАВМА' : ''}]  |  Руки: ${state.parts.arms} [${d.arms}/3${i.arms ? ' ТРАВМА' : ''}]  |  Ноги: ${state.parts.legs} [${d.legs}/3${i.legs ? ' ТРАВМА' : ''}]`;
    return `${l1}\n${l2}`;
}

function initStatusPanels(scene) {
    const style = { fontSize: '12px', fill: '#00ffcc', fontStyle: 'bold', backgroundColor: '#111116', padding: { x: 10, y: 6 }, align: 'center', lineSpacing: 4 };
    opponentStatusTextObj = scene.add.text(565, 38, formatStatusString(opponentState), style).setOrigin(0.5);
    playerStatusTextObj = scene.add.text(565, 550, formatStatusString(playerState), style).setOrigin(0.5);
}

function updateStatusPanels() {
    if (opponentStatusTextObj) opponentStatusTextObj.setText(formatStatusString(opponentState));
    if (playerStatusTextObj) playerStatusTextObj.setText(formatStatusString(playerState));
}
