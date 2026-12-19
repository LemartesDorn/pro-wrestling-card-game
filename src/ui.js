function updateTurnIndicator() {
    if (!turnTextObj) return;
    turnTextObj.setText(isMyTurn ? 'СЕЙЧАС ТВОЙ ХОД' : 'ХОД СОПЕРНИКА...');
    turnTextObj.setFill(isMyTurn ? '#00ff66' : '#ff5555');
}

function showNotification(scene, msg) {
    const note = scene.add.text(512, 230, msg, {
        fontSize: '18px', fill: '#ffeb3b', backgroundColor: '#000',
        padding: { x: 12, y: 6 }, fontStyle: 'bold'
    }).setOrigin(0.5);

    scene.tweens.add({
        targets: note, alpha: 0, y: 200, duration: 2000,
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
    c.add([bg, scene.add.text(0, 0, text, { fontSize: '13px', fill: '#fff', fontStyle: 'bold' }).setOrigin(0.5)]);
    c.setInteractive({ useHandCursor: true }).on('pointerdown', cb);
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
    const stats = scene.add.text(0, 8, data.damage !== undefined ? `DMG: ${data.damage}\n[${data.target || '-'}]` : '', {
        fontSize: '11px', fill: '#ffeb3b', fontStyle: 'bold', align: 'center'
    }).setOrigin(0.5);
    const type = scene.add.text(0, 46, `${data.cardCategory || ''}`, { fontSize: '10px', fill: '#ddd' }).setOrigin(0.5);
    c.add([bg, title, stats, type]);

    if (isDraggable) {
        c.setInteractive({ useHandCursor: true });
        scene.input.setDraggable(c);
    }
    scene.children.bringToTop(c);
    return c;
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

function createStatusPanel(scene, x, y, state) {
    const bleed = state.bleeding ? 'КРОВЬ: ДА' : 'КРОВЬ: НЕТ';
    const l1 = `${state.name} [${state.style}] | ОБЩЕЕ HP: ${state.totalHp} | МОМЕНТУМ: ${state.momentum}/10 | ${bleed}`;
    const l2 = `ЧАСТИ (HP / Травмы):  Голова: ${state.parts.head} (${state.injuries.head}/3)  |  Тело: ${state.parts.body} (${state.injuries.body}/3)  |  Руки: ${state.parts.arms} (${state.injuries.arms}/3)  |  Ноги: ${state.parts.legs} (${state.injuries.legs}/3)`;
    scene.add.text(x, y, `${l1}\n${l2}`, {
        fontSize: '13px', fill: '#00ffcc', fontStyle: 'bold',
        backgroundColor: '#111116', padding: { x: 10, y: 6 }, align: 'center', lineSpacing: 4
    }).setOrigin(0.5);
}

function openDiscardViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(1000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 60, `КАРТЫ В СБРОСЕ (${discardPileData.length})`, {
        fontSize: '22px', fill: '#d4af37', fontStyle: 'bold'
    }).setOrigin(0.5);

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

    const closeBtn = scene.add.container(512, 700).setSize(180, 44);
    const btnBg = scene.add.graphics().fillStyle(0xc77d1e, 1).fillRoundedRect(-90, -22, 180, 44, 6);
    const btnTxt = scene.add.text(0, 0, 'ЗАКРЫТЬ', { fontSize: '15px', fill: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    closeBtn.add([btnBg, btnTxt]).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerdown', () => overlay.destroy());
    overlay.add(closeBtn);
}
