function playCardShowcaseAnimation(scene, data, onComplete) {
    const showcase = scene.add.container(512, 370).setDepth(2400).setScale(0.35);

    const cardBg = scene.add.graphics()
        .fillStyle(data.color || 0x33333d, 1)
        .lineStyle(4, 0xd4af37, 1)
        .fillRoundedRect(-130, -175, 260, 350, 14)
        .strokeRoundedRect(-130, -175, 260, 350, 14);

    const title = scene.add.text(0, -135, data.name, {
        fontSize: '20px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 230 }, align: 'center'
    }).setOrigin(0.5);

    const cat = scene.add.text(0, -95, `[ ${data.cardCategory || 'Карта'} ]`, {
        fontSize: '14px', fill: '#ddd'
    }).setOrigin(0.5);

    const details = new Array();
    if (data.damage !== undefined) details.push(`Урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detText = scene.add.text(0, 10, details.join('\n\n') || '', {
        fontSize: '16px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 225 }, lineSpacing: 6
    }).setOrigin(0.5);

    showcase.add(new Array(cardBg, title, cat, detText));
    scene.children.bringToTop(showcase);

    scene.tweens.add({
        targets: showcase,
        scaleX: 1, scaleY: 1,
        duration: 120,
        ease: 'Back.easeOut',
        onComplete: () => {
            scene.time.delayedCall(650, () => {
                scene.tweens.add({
                    targets: showcase,
                    scaleX: 0.35, scaleY: 0.35, alpha: 0,
                    duration: 120,
                    onComplete: () => {
                        showcase.destroy();
                        if (onComplete) onComplete();
                    }
                });
            });
        }
    });
}

function openDefenseModal(scene, attackCard) {
    const overlay = scene.add.container(0, 0).setDepth(2500);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.85).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const dmgTokens = playerState.damageTokens || { head: 0, body: 0, arms: 0, legs: 0 };
    const rawTargets = Array.isArray(attackCard.target) ? attackCard.target : String(attackCard.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const baseDmg = Number(attackCard.damage) || 0;
    const hitSummary = targets.map(p => `${baseDmg + (dmgTokens[p] || 0)} в ${PART_NAMES_RU[p]}`).join(', ');

    const title = scene.add.text(512, 160, `СОПЕРНИК ПРОВОДИТ: ${attackCard.name.toUpperCase()}`, {
        fontSize: '22px', fill: '#ff5555', fontStyle: 'bold'
    }).setOrigin(0.5);
    const sub = scene.add.text(512, 200, 'Сбрось любую карту с руки для защиты, либо прими удар:', {
        fontSize: '16px', fill: '#fff'
    }).setOrigin(0.5);

    overlay.add(new Array(bg, blocker, title, sub));

    const defVisuals = new Array();
    const spacing = Math.min(115, 760 / Math.max(1, playerHand.length));

    playerHand.forEach((cData, idx) => {
        const baseX = 512 - ((playerHand.length - 1) * spacing) / 2 + (idx * spacing);
        const baseY = 350;
        const cardBtn = createCardVisual(scene, baseX, baseY, cData, false);
        cardBtn.baseX = baseX;
        cardBtn.baseY = baseY;
        cardBtn.setInteractive({ useHandCursor: true });

        cardBtn.on('pointerover', () => {
            defVisuals.forEach((c, i) => {
                if (!c || !c.active) return;
                scene.tweens.killTweensOf(c);
                if (i === idx) {
                    overlay.bringToTop(c);
                    scene.tweens.add({ targets: c, x: c.baseX, y: c.baseY - 22, scaleX: 1.25, scaleY: 1.25, duration: 120, ease: 'Power2' });
                } else {
                    const offset = i < idx ? -26 : 26;
                    scene.tweens.add({ targets: c, x: c.baseX + offset, y: c.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
                }
            });
        });

        cardBtn.on('pointerout', () => {
            defVisuals.forEach((c) => {
                if (!c || !c.active) return;
                scene.tweens.killTweensOf(c);
                scene.tweens.add({ targets: c, x: c.baseX, y: c.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' });
            });
        });

        cardBtn.on('pointerdown', (p) => {
            if (!p.leftButtonDown()) return;
            playerHand.splice(idx, 1);
            discardPileData.push(cData);
            renderPlayerHand();
            updateDiscardText();
            overlay.destroy();
            sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: true, discardedCard: cData });
            showNotification(scene, `Атака заблокирована сбросом «${cData.name}»!`);
        });

        overlay.add(cardBtn);
        defVisuals.push(cardBtn);
    });

    const btnText = `ПРИНЯТЬ УДАР (${hitSummary || baseDmg})`;
    overlay.add(createButton(scene, 512, 500, 320, 48, 0x800808, btnText, () => {
        overlay.destroy();
        sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: false });
    }));

    scene.children.bringToTop(overlay);
}

function openBattleLogViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(2800);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.9).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 55, 'ЛОГ БОЯ (ПОСЛЕДНИЕ СОБЫТИЯ)', { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);

    const recentLogs = battleLog.slice(-18);
    const logContent = recentLogs.length > 0 ? recentLogs.join('\n') : 'Бой только начался, событий пока нет.';
    const logTextObj = scene.add.text(100, 105, logContent, { fontSize: '14px', fill: '#e2e8f0', lineSpacing: 8, wordWrap: { width: 824 } });

    overlay.add(new Array(bg, blocker, title, logTextObj));
    overlay.add(createButton(scene, 512, 705, 180, 44, 0xc77d1e, 'ЗАКРЫТЬ', () => overlay.destroy()));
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
    if (data.style) details.push(`Стиль: ${data.style}`);
    if (data.damage !== undefined) details.push(`Урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.type) details.push(`Тип: ${data.type}`);
    if (data.condition) details.push(`Условие: ${data.condition}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detText = scene.add.text(0, 6, details.join('\n\n') || 'Нет доп. описания', { fontSize: '16px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 245 }, lineSpacing: 6 }).setOrigin(0.5);
    cardGroup.add(new Array(cardBg, title, cat, detText));

    const hint = scene.add.text(512, 600, 'Нажми в любое место, чтобы закрыть', { fontSize: '14px', fill: '#aaa' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, cardGroup, hint));
    scene.children.bringToTop(overlay);

    scene.tweens.add({ targets: cardGroup, scaleX: 1, scaleY: 1, duration: 150, ease: 'Back.easeOut' });

    blocker.on('pointerdown', () => {
        blocker.disableInteractive();
        scene.tweens.add({
            targets: cardGroup, scaleX: 0.3, scaleY: 0.3, alpha: 0, duration: 130,
            onComplete: () => overlay.destroy()
        });
    });
}

function openDiscardViewer(scene) {
    const overlay = scene.add.container(0, 0).setDepth(2000);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();
    const title = scene.add.text(512, 60, `КАРТЫ В СБРОСЕ (${discardPileData.length})`, { fontSize: '22px', fill: '#d4af37', fontStyle: 'bold' }).setOrigin(0.5);

    overlay.add(new Array(bg, blocker, title));
    if (discardPileData.length === 0) {
        overlay.add(scene.add.text(512, 350, 'Сброс пока пуст', { fontSize: '18px', fill: '#aaa' }).setOrigin(0.5));
    } else {
        discardPileData.forEach((cData, idx) => {
            overlay.add(createCardVisual(scene, 160 + (idx % 7) * 115, 180 + Math.floor(idx / 7) * 145, cData, false));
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
