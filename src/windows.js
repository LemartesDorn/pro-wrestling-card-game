let styleSelectOverlay = null;

function openStyleSelectionModal(scene) {
    styleSelectOverlay = scene.add.container(0, 0).setDepth(3500);
    const bg = scene.add.graphics().fillStyle(0x121216, 0.96).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 70, 'ВЫБЕРИ СТИЛЬ СВОЕГО РЕСТЛЕРА', { fontSize: '26px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    const waitText = scene.add.text(512, 680, '', { fontSize: '18px', fill: '#00ffcc', fontStyle: 'bold' }).setOrigin(0.5);

    styleSelectOverlay.add(new Array(bg, blocker, title, waitText));

    WRESTLING_STYLES_LIST.forEach((st, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 232 + col * 280;
        const y = 210 + row * 150;
        const modStr = formatCharacterStyles(st);
        const btnLabel = `${st.name.toUpperCase()}\n\n[ ${modStr} ]`;

        const cardBtn = createButton(scene, x, y, 250, 120, 0x1b4965, btnLabel, () => {
            if (myStyleSelected) return;
            myStyleSelected = true;
            myCharacterData = { name: myCharacterData.name, styleName: st.name, styles: st.styles };
            sendNetworkData({ type: 'STYLE_SELECTED', charData: myCharacterData });

            if (opponentStyleSelected) closeStyleSelectionModal();
            else waitText.setText(`Ты выбрал: ${st.name} (${modStr}). Ожидание выбора соперника...`);
        });
        styleSelectOverlay.add(cardBtn);
    });

    scene.children.bringToTop(styleSelectOverlay);
}

function closeStyleSelectionModal() {
    if (styleSelectOverlay) { styleSelectOverlay.destroy(); styleSelectOverlay = null; }
    refreshCharacterCards();
    renderPlayerHand();
    updateAllUI();
    addBattleLog(`Стили выбраны: Ты [${myCharacterData.styleName}] vs Соперник [${opponentCharacterData.styleName}]`, false);
    showNotification(gameScene, isMyTurn ? 'МАТЧ НАЧАЛСЯ! ТВОЙ ХОД!' : 'МАТЧ НАЧАЛСЯ! ХОД СОПЕРНИКА...');
}

function openBattleLogViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(2800);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.9).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 55, 'ЛОГ БОЯ (ПОСЛЕДНИЕ СОБЫТИЯ)', { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    const logContent = battleLog.slice(-18).join('\n') || 'Бой только начался, событий пока нет.';
    const logTextObj = scene.add.text(100, 105, logContent, { fontSize: '14px', fill: '#e2e8f0', lineSpacing: 8, wordWrap: { width: 824 } });
    overlay.add(new Array(bg, blocker, title, logTextObj, createButton(scene, 512, 705, 180, 44, 0xc77d1e, 'ЗАКРЫТЬ', () => overlay.destroy())));
    scene.children.bringToTop(overlay);
}

function openCardZoom(scene, data) {
    const overlay = scene.add.container(0, 0).setDepth(3000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.82).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const cardGroup = scene.add.container(512, 384).setScale(0.4);
    const cardBg = scene.add.graphics().fillStyle(data.color || 0x33333d, 1).lineStyle(4, 0xd4af37, 1)
        .fillRoundedRect(-140, -190, 280, 380, 14).strokeRoundedRect(-140, -190, 280, 380, 14);
    const title = scene.add.text(0, -149, data.name, { fontSize: '22px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 250 }, align: 'center' }).setOrigin(0.5);
    const cat = scene.add.text(0, -109, `[ ${data.cardCategory || 'Карта'} ]`, { fontSize: '15px', fill: '#ddd' }).setOrigin(0.5);

    const details = new Array();
    if (data.styleName) details.push(`Архетип: ${data.styleName}`);
    if (data.styles) details.push(`Доступные стили: ${formatCharacterStyles(data)}`);
    if (data.style) details.push(`Стиль приёма: ${data.style}`);
    if (data.damage !== undefined) details.push(`Базовый урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detText = scene.add.text(0, 6, details.join('\n\n') || 'Нет доп. описания', { fontSize: '16px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 245 }, lineSpacing: 6 }).setOrigin(0.5);
    cardGroup.add(new Array(cardBg, title, cat, detText));
    const hint = scene.add.text(512, 600, 'Нажми в любое место, чтобы закрыть', { fontSize: '14px', fill: '#aaa' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, cardGroup, hint));
    scene.children.bringToTop(overlay);

    scene.tweens.add({ targets: cardGroup, scaleX: 1, scaleY: 1, duration: 150, ease: 'Back.easeOut' });
    blocker.on('pointerdown', () => {
        blocker.disableInteractive();
        scene.tweens.add({ targets: cardGroup, scaleX: 0.3, scaleY: 0.3, alpha: 0, duration: 130, onComplete: () => overlay.destroy() });
    });
}

function openDiscardViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(2000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 60, `КАРТЫ В СБРОСЕ (${discardPileData.length})`, { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, title));

    const discVisuals = new Array();
    if (discardPileData.length === 0) {
        overlay.add(scene.add.text(512, 350, 'Сброс пока пуст', { fontSize: '18px', fill: '#aaa' }).setOrigin(0.5));
    } else {
        discardPileData.forEach((cData, idx) => {
            const col = idx % 7;
            const row = Math.floor(idx / 7);
            const baseX = 160 + col * 115;
            const baseY = 180 + row * 145;
            const cObj = createCardVisual(scene, baseX, baseY, cData, false);
            cObj.baseX = baseX;
            cObj.baseY = baseY;
            cObj.row = row;
            cObj.setInteractive({ useHandCursor: true });

            cObj.on('pointerover', () => {
                discVisuals.forEach((item, i) => {
                    if (!item || !item.active) return;
                    scene.tweens.killTweensOf(item);
                    if (i === idx) {
                        overlay.bringToTop(item);
                        scene.tweens.add({ targets: item, x: item.baseX, y: item.baseY - 14, scaleX: 1.24, scaleY: 1.24, duration: 120, ease: 'Power2' });
                    } else if (item.row === row) {
                        const offset = i < idx ? -22 : 22;
                        scene.tweens.add({ targets: item, x: item.baseX + offset, y: item.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
                    } else {
                        scene.tweens.add({ targets: item, x: item.baseX, y: item.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
                    }
                });
            });

            cObj.on('pointerout', () => {
                discVisuals.forEach(item => {
                    if (!item || !item.active) return;
                    scene.tweens.killTweensOf(item);
                    scene.tweens.add({ targets: item, x: item.baseX, y: item.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
                });
            });

            overlay.add(cObj);
            discVisuals.push(cObj);
        });
    }
    overlay.add(createButton(scene, 512, 700, 180, 44, 0xc77d1e, 'ЗАКРЫТЬ', () => overlay.destroy()));
    scene.children.bringToTop(overlay);
}

function showMatchOverModal(scene, title, reason) {
    const overlay = scene.add.container(0, 0).setDepth(4000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.9).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const t1 = scene.add.text(512, 320, title, { fontSize: '34px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    const t2 = scene.add.text(512, 380, reason, { fontSize: '18px', fill: '#fff', align: 'center' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, t1, t2));
    scene.children.bringToTop(overlay);
}
