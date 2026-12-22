function playCardShowcaseAnimation(scene, data, onComplete) {
    const showcase = scene.add.container(512, 370).setDepth(2400).setScale(0.35);
    const cardBg = scene.add.graphics().fillStyle(data.color || 0x33333d, 1).lineStyle(4, 0xd4af37, 1)
        .fillRoundedRect(-130, -175, 260, 350, 14).strokeRoundedRect(-130, -175, 260, 350, 14);
    const title = scene.add.text(0, -135, data.name, { fontSize: '20px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 230 }, align: 'center' }).setOrigin(0.5);
    const cat = scene.add.text(0, -95, `[ ${data.cardCategory || 'Карта'} ]`, { fontSize: '14px', fill: '#ddd' }).setOrigin(0.5);

    const details = new Array();
    if (data.style) details.push(`Стиль: ${data.style}`);
    if (data.damage !== undefined) details.push(`Урон: ${data.damage}`);
    if (data.target) details.push(`Цель: ${data.target}`);
    if (data.effect) details.push(`Эффект: ${data.effect}`);

    const detText = scene.add.text(0, 10, details.join('\n\n') || '', { fontSize: '16px', fill: '#ffeb3b', align: 'center', wordWrap: { width: 225 }, lineSpacing: 6 }).setOrigin(0.5);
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

function openDefenseModal(scene, attackCard) {
    const overlay = scene.add.container(0, 0).setDepth(2500);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.85).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const dmgTokens = playerState.damageTokens || { head: 0, body: 0, arms: 0, legs: 0 };
    const rawTargets = Array.isArray(attackCard.target) ? attackCard.target : String(attackCard.target || '').split(new RegExp('[,/]+'));
    const targets = rawTargets.map(normalizeTargetPart).filter(Boolean);
    const baseDmg = attackCard.effectiveBaseDamage !== undefined ? Number(attackCard.effectiveBaseDamage) : (Number(attackCard.damage) || 0);
    const hitSummary = targets.map(p => `${baseDmg + (dmgTokens[p] || 0)} в ${PART_NAMES_RU[p]}`).join(', ');

    const title = scene.add.text(512, 160, `СОПЕРНИК ПРОВОДИТ: ${attackCard.name.toUpperCase()}`, { fontSize: '22px', fill: '#ff5555', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = scene.add.text(512, 200, 'Сбрось любую карту с руки для защиты, либо прими удар:', { fontSize: '16px', fill: '#fff' }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, title, sub));

    const defVisuals = new Array();
    const spacing = Math.min(115, 760 / Math.max(1, playerHand.length));

    playerHand.forEach((cData, idx) => {
        const baseX = 512 - ((playerHand.length - 1) * spacing) / 2 + (idx * spacing);
        const cardBtn = createCardVisual(scene, baseX, 350, cData, false);
        cardBtn.baseX = baseX; cardBtn.baseY = 350; cardBtn.setAlpha(1);
        cardBtn.setInteractive({ useHandCursor: true });

        cardBtn.on('pointerover', () => {
            defVisuals.forEach((c, i) => {
                if (!c || !c.active) return;
                scene.tweens.killTweensOf(c);
                if (i === idx) { overlay.bringToTop(c); scene.tweens.add({ targets: c, x: c.baseX, y: c.baseY - 22, scaleX: 1.25, scaleY: 1.25, duration: 120, ease: 'Power2' }); }
                else { scene.tweens.add({ targets: c, x: c.baseX + (i < idx ? -26 : 26), y: c.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' }); }
            });
        });
        cardBtn.on('pointerout', () => {
            defVisuals.forEach(c => { if (c && c.active) { scene.tweens.killTweensOf(c); scene.tweens.add({ targets: c, x: c.baseX, y: c.baseY, scaleX: 1, scaleY: 1, duration: 120, ease: 'Power2' }); } });
        });
        cardBtn.on('pointerdown', (p) => {
            if (!p.leftButtonDown()) return;
            const curX = cardBtn.x;
            const curY = cardBtn.y;
            playerHand.splice(idx, 1);
            discardPileData.push(cData);
            renderPlayerHand();
            updateDiscardText();
            overlay.destroy();

            // Запускаем полёт сброшенной карты в сторону зоны сброса
            animateCardToDiscard(scene, cData, curX, curY);
            sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: true, discardedCard: cData });
            showNotification(scene, `Атака заблокирована сбросом «${cData.name}»!`);
        });
        overlay.add(cardBtn); defVisuals.push(cardBtn);
    });

    overlay.add(createButton(scene, 512, 500, 320, 48, 0x800808, `ПРИНЯТЬ УДАР (${hitSummary || baseDmg})`, () => {
        overlay.destroy(); sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: false });
    }));
    scene.children.bringToTop(overlay);
}
