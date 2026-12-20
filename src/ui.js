let playerStatusTextObj = null;
let opponentStatusTextObj = null;
let pinButtonObj = null;

function updateAllUI() {
    updateTurnIndicator();
    updateStatusPanels();
    renderOpponentHand();
    updatePinButton();
}

function updateTurnIndicator() {
    if (!turnTextObj) return;
    turnTextObj.setText(isMyTurn ? 'СЕЙЧАС ТВОЙ ХОД' : 'ХОД СОПЕРНИКА...');
    turnTextObj.setFill(isMyTurn ? '#00ff66' : '#ff5555');
}

function updatePinButton() {
    if (!pinButtonObj) return;
    pinButtonObj.setVisible(isMyTurn && canAttemptPin);
}

function updateDiscardText() {
    if (discardTextObj) {
        discardTextObj.setText(`ОБЩИЙ СБРОС\n(${discardPileData.length})\n[Нажми]`);
    }
}

function showNotification(scene, msg) {
    const note = scene.add.text(512, 230, msg, {
        fontSize: '16px', fill: '#ffeb3b', backgroundColor: '#000',
        padding: { x: 12, y: 6 }, fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(1500);

    scene.tweens.add({
        targets: note, alpha: 0, y: 195, duration: 2600,
        onComplete: () => note.destroy()
    });
}

function createButton(scene, x, y, w, h, color, text, cb) {
    const c = scene.add.container(x, y).setSize(w, h);
    const bg = scene.add.graphics()
        .fillStyle(color, 1)
        .lineStyle(2, 0xffffff, 0.8)
        .fillRoundedRect(-w / 2, -h / 2, w, h, 6)
        .strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
    c.add([bg, scene.add.text(0, 0, text, { fontSize: '12px', fill: '#fff', fontStyle: 'bold', align: 'center' }).setOrigin(0.5)]);
    c.setInteractive({ useHandCursor: true }).on('pointerdown', (pointer) => {
        if (pointer.leftButtonDown()) cb();
    });
    return c;
}

function createCardVisual(scene, x, y, data, isDraggable) {
    const c = scene.add.container(x, y).setSize(95, 125);
    c.cardData = data;
    const bg = scene.add.graphics()
        .fillStyle(data.color || 0x555555, 1)
        .lineStyle(2, 0xffffff, 1)
        .fillRoundedRect(-47, -62, 95, 125, 6)
        .strokeRoundedRect(-47, -62, 95, 125, 6);
    const title = scene.add.text(0, -40, data.name, {
        fontSize: '11px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 85 }, align: 'center'
    }).setOrigin(0.5);

    let middleStr = '';
    if (data.cardCategory === 'Character') {
        middleStr = `Стиль:\n${data.style || '-'}`;
    } else if (data.damage !== undefined) {
        middleStr = `DMG: ${data.damage}\n[${data.target || '-'}]`;
    }

    const stats = scene.add.text(0, 8, middleStr, {
        fontSize: '11px', fill: '#ffeb3b', fontStyle: 'bold', align: 'center'
    }).setOrigin(0.5);
    const type = scene.add.text(0, 46, `${data.cardCategory || ''}`, { fontSize: '10px', fill: '#ddd' }).setOrigin(0.5);
    c.add([bg, title, stats, type]);

    c.setInteractive({ useHandCursor: isDraggable });
    if (isDraggable) scene.input.setDraggable(c);

    c.on('pointerdown', (pointer) => {
        if (pointer.rightButtonDown()) openCardZoom(scene, data);
    });

    scene.children.bringToTop(c);
    return c;
}

// Окно реактивной защиты при получении атаки регулярным приёмом
function openDefenseModal(scene, attackCard) {
    const overlay = scene.add.container(0, 0).setDepth(2500);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.85).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const title = scene.add.text(512, 160, `СОПЕРНИК ПРОВОДИТ: ${attackCard.name.toUpperCase()}`, {
        fontSize: '22px', fill: '#ff5555', fontStyle: 'bold'
    }).setOrigin(0.5);

    const sub = scene.add.text(512, 200, `Урон: ${attackCard.damage} в [${attackCard.target}]. Сбрось любую карту с руки для защиты:`, {
        fontSize: '16px', fill: '#fff'
    }).setOrigin(0.5);

    overlay.add([bg, blocker, title, sub]);

    // Отображаем карты руки для выбора сброса
    playerHand.forEach((cData, idx) => {
        const x = 512 - ((playerHand.length - 1) * 60) + (idx * 120);
        const cardBtn = createCardVisual(scene, x, 350, cData, false);
        cardBtn.setInteractive({ useHandCursor: true });
        cardBtn.on('pointerdown', (pointer) => {
            if (!pointer.leftButtonDown()) return;
            // Удаляем выбранную карту из руки и отправляем в сброс
            playerHand.splice(idx, 1);
            discardPileData.push(cData);
            renderPlayerHand();
            updateDiscardText();
            overlay.destroy();
            sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: true, discardedCard: cData });
            showNotification(scene, `Атака заблокирована сбросом «${cData.name}»!`);
        });
        overlay.add(cardBtn);
    });

    // Кнопка "Принять удар" (не сбрасывать карту)
    const takeHitBtn = createButton(scene, 512, 500, 240, 48, 0x800808, 'ПРИНЯТЬ УДАР (БЕЗ ЗАЩИТЫ)', () => {
        overlay.destroy();
        sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: false });
    });
    overlay.add(takeHitBtn);
}

function openCardZoom(scene, data) {
    const overlay = scene.add.container(0, 0).setDepth(3000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.82).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const cardBg = scene.add.graphics()
        .fillStyle(data.color || 0x33333d, 1)
        .lineStyle(4, 0xd4af37, 1)
        .fillRoundedRect(512 - 140, 384 - 190, 280, 380, 14)
        .strokeRoundedRect(512 - 140, 384 - 190, 280, 380, 14);

    const title = scene.add.text(512, 235, data.name, {
        fontSize: '22px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 250 }, align: 'center'
    }).setOrigin(0.5);

    const category = scene.add.text(512, 275, `[ ${data.cardCategory || 'Карта'} ]`, {
        fontSize: '15px', fill: '#ddd'
    }).setOrigin(0.5);

    let details = [];
    if (data.style) details.push(`Стиль: ${data.style}`);
    if (data.damage !== undefined) details.push(`Урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.type) details.push(`Тип: ${data.type}`);
    if (data.condition) details.push(`Условие: ${data.condition}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detailsText = scene.add.text(512, 390, details.join('\n\n') || 'Нет доп. описания', {
        fontSize: '16px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 245 }, lineSpacing: 6
    }).setOrigin(0.5);

    const hint = scene.add.text(512, 600, 'Нажми в любое место, чтобы закрыть', { fontSize: '14px', fill: '#aaa' }).setOrigin(0.5);
    blocker.on('pointerdown', () => overlay.destroy());
    overlay.add([bg, blocker, cardBg, title, category, detailsText, hint]);
}

function createZone(scene, x, y, w, h, color, title) {
    scene.add.graphics()
        .fillStyle(color, 0.3)
        .lineStyle(2, color, 1)
        .fillRoundedRect(x - w / 2, y - h / 2, w, h, 4)
        .strokeRoundedRect(x - w / 2, y - h / 2, w, h, 4);
    if (title) {
        scene.add.text(x, y, title, { fontSize: '12px', fill: '#fff', align: 'center', opacity: 0.6 }).setOrigin(0.5);
    }
    return new Phaser.Geom.Rectangle(x - w / 2, y - h / 2, w, h);
}

function formatStatusString(state) {
    const fatigue = getFatigue(state);
    const bleed = state.bleeding ? 'КРОВЬ: ДА (+1)' : 'КРОВЬ: НЕТ';
    const l1 = `УСТАЛОСТЬ: ${fatigue}  |  МОМЕНТУМ: ${state.momentum}/10  |  ${bleed}`;
    const l2 = `ЧАСТИ (HP / Травмы):  Голова: ${state.parts.head} (${state.injuries.head}/3)  |  Тело: ${state.parts.body} (${state.injuries.body}/3)  |  Руки: ${state.parts.arms} (${state.injuries.arms}/3)  |  Ноги: ${state.parts.legs} (${state.injuries.legs}/3)`;
    return `${l1}\n${l2}`;
}

function initStatusPanels(scene) {
    const style = { fontSize: '13px', fill: '#00ffcc', fontStyle: 'bold', backgroundColor: '#111116', padding: { x: 10, y: 6 }, align: 'center', lineSpacing: 4 };
    opponentStatusTextObj = scene.add.text(565, 38, formatStatusString(opponentState), style).setOrigin(0.5);
    playerStatusTextObj = scene.add.text(565, 550, formatStatusString(playerState), style).setOrigin(0.5);
}

function updateStatusPanels() {
    if (opponentStatusTextObj) opponentStatusTextObj.setText(formatStatusString(opponentState));
    if (playerStatusTextObj) playerStatusTextObj.setText(formatStatusString(playerState));
}

function openDiscardViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(2000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 60, `КАРТЫ В СБРОСЕ (${discardPileData.length})`, { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);

    overlay.add([bg, blocker, title]);

    if (discardPileData.length === 0) {
        overlay.add(scene.add.text(512, 350, 'Сброс пока пуст', { fontSize: '18px', fill: '#aaa' }).setOrigin(0.5));
    } else {
        discardPileData.forEach((cData, idx) => {
            const col = idx % 7;
            const row = Math.floor(idx / 7);
            overlay.add(createCardVisual(scene, 160 + col * 115, 180 + row * 145, cData, false));
        });
    }

    const closeBtn = createButton(scene, 512, 700, 180, 44, 0xc77d1e, 'ЗАКРЫТЬ', () => overlay.destroy());
    overlay.add(closeBtn);
}

function showMatchOverModal(scene, title, reason) {
    const overlay = scene.add.container(0, 0).setDepth(4000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.9).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const t1 = scene.add.text(512, 320, title, { fontSize: '34px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    const t2 = scene.add.text(512, 380, reason, { fontSize: '18px', fill: '#fff', align: 'center' }).setOrigin(0.5);
    overlay.add([bg, blocker, t1, t2]);
}
