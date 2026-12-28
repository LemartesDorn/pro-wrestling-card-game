function playCardShowcaseAnimation(scene, data, onComplete) {
    const showcase = scene.add.container(512, 370).setDepth(2400).setScale(0.35);
    const cardBg = scene.add.graphics().fillStyle(data.color || 0x33333d, 1).lineStyle(4, 0xd4af37, 1)
        .fillRoundedRect(-130, -175, 260, 350, 14).strokeRoundedRect(-130, -175, 260, 350, 14);
    const title = scene.add.text(0, -135, data.name, { fontSize: '20px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 230 }, align: 'center' }).setOrigin(0.5);
    const cat = scene.add.text(0, -95, `[ ${data.hcType || data.cardCategory || 'Карта'} ]`, { fontSize: '14px', fill: '#ddd' }).setOrigin(0.5);

    const details = new Array();
    if (data.style) details.push(`Стиль: ${data.style}`);
    if (data.damage !== undefined) details.push(`Урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detText = scene.add.text(0, 10, details.join('\n\n') || '', { fontSize: '15px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 225 }, lineSpacing: 6 }).setOrigin(0.5);
    showcase.add(new Array(cardBg, title, cat, detText));
    scene.children.bringToTop(showcase);

    scene.tweens.add({
        targets: showcase, scaleX: 1, scaleY: 1, duration: 120, ease: 'Back.easeOut',
        onComplete: () => {
            scene.time.delayedCall(650, () => {
                scene.tweens.add({
                    targets: showcase, scaleX: 0.35, scaleY: 0.35, alpha: 0, duration: 120,
                    onComplete: () => { showcase.destroy(); if (onComplete) onComplete(); }
                });
            });
        }
    });
}

function openTargetSelectModal(scene, weaponData, onTargetChosen) {
    const overlay = scene.add.container(0, 0).setDepth(2650);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.85).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 220, `ВЫБЕРИ ЦЕЛЬ ДЛЯ ОРУЖИЯ: ${weaponData.name.toUpperCase()}`, { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, title));

    const parts = new Array(
        { code: 'head', label: 'ГОЛОВА' }, { code: 'body', label: 'ТЕЛО' },
        { code: 'arms', label: 'РУКИ' }, { code: 'legs', label: 'НОГИ' }
    );
    parts.forEach((p, idx) => {
        const x = 272 + idx * 160;
        overlay.add(createButton(scene, x, 340, 140, 56, 0x800808, p.label, () => {
            overlay.destroy();
            onTargetChosen(p.code);
        }));
    });
    scene.children.bringToTop(overlay);
}

function openHardcoreDrawDiscardModal(scene, onPaid) {
    const overlay = scene.add.container(0, 0).setDepth(2600);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 150, 'ВЗЯТЬ КАРТУ ИЗ ХАРДКОР-КОЛОДЫ', { fontSize: '22px', fill: '#e63946', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = scene.add.text(512, 195, 'Выбери 2 карты с руки для сброса в качестве платы:', { fontSize: '16px', fill: '#fff' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, title, sub));

    const selected = new Array();
    const visuals = new Array();
    const spacing = Math.min(115, 760 / Math.max(1, playerHand.length));

    function updateFan(hoveredIdx) {
        visuals.forEach((c, i) => {
            if (!c || !c.active) return;
            scene.tweens.killTweensOf(c);
            const isSel = selected.indexOf(i) !== -1;
            const targetY = isSel ? 315 : (i === hoveredIdx ? 325 : 345);
            const sc = isSel ? 1.15 : (i === hoveredIdx ? 1.24 : 1);
            let offX = (hoveredIdx !== -1 && i !== hoveredIdx) ? (i < hoveredIdx ? -25 : 25) : 0;
            if (i === hoveredIdx || isSel) overlay.bringToTop(c);
            scene.tweens.add({ targets: c, x: c.baseX + offX, y: targetY, scaleX: sc, scaleY: sc, duration: 120, ease: 'Power2' });
        });
    }

    playerHand.forEach((cData, idx) => {
        const baseX = 512 - ((playerHand.length - 1) * spacing) / 2 + (idx * spacing);
        const cardBtn = createCardVisual(scene, baseX, 345, cData, false);
        cardBtn.baseX = baseX;
        cardBtn.setInteractive({ useHandCursor: true });
        cardBtn.on('pointerover', () => updateFan(idx));
        cardBtn.on('pointerout', () => updateFan(-1));
        cardBtn.on('pointerdown', (p) => {
            if (!p.leftButtonDown()) return;
            const pos = selected.indexOf(idx);
            if (pos !== -1) selected.splice(pos, 1);
            else if (selected.length < 2) selected.push(idx);
            updateFan(idx);
        });
        overlay.add(cardBtn); visuals.push(cardBtn);
    });

    overlay.add(createButton(scene, 380, 505, 220, 46, 0x2e7d32, 'СБРОСИТЬ И ВЗЯТЬ', () => {
        if (selected.length !== 2) return showNotification(scene, 'Выбери ровно 2 карты!');
        selected.sort((a, b) => b - a);
        selected.forEach(i => {
            const rem = playerHand.splice(i, 1)[0];
            discardPileData.push(rem);
            animateCardToDiscard(scene, rem, 512, 345);
        });
        updateDiscardText();
        overlay.destroy();
        onPaid();
    }));

    overlay.add(createButton(scene, 640, 505, 180, 46, 0x4a5568, 'ОТМЕНА', () => overlay.destroy()));
    scene.children.bringToTop(overlay);
}
