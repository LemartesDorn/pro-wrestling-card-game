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
    // Если карт в руке нет — пропускаем окно защиты и сразу принимаем удар
    if (!playerHand || playerHand.length < 1) {
        showNotification(scene, 'В руке нет карт для защиты — удар проходит!');
        sendNetworkData({ type: 'DEFENSE_RESPONSE', blocked: false });
        return;
    }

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
        cardBtn.baseX = baseX; cardBtn.baseY = 350;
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
            const curX = cardBtn.x; const curY = cardBtn.y;
            playerHand.splice(idx, 1); discardPileData.push(cData);
            renderPlayerHand(); updateDiscardText(); overlay.destroy();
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

function openSubmissionEscapeModal(scene, cardData, round) {
    // Если в руке меньше 2 карт — пропускаем окно выбора и сразу переходим к броску d20
    if (!playerHand || playerHand.length < 2) {
        showNotification(scene, `Раунд ${round}: меньше 2 карт в руке — проверка броском d20!`);
        sendNetworkData({ type: 'SUBMISSION_ESCAPE_RESPONSE', escaped: false });
        return;
    }

    const overlay = scene.add.container(0, 0).setDepth(2550);
    const bg = scene.add.graphics().fillStyle(0x000000, 0.88).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const title = scene.add.text(512, 150, `БОЛЕВОЙ ЗАХВАТ: ${cardData.name.toUpperCase()} (РАУНД ${round}/5)`, { fontSize: '21px', fill: '#ff5555', fontStyle: 'bold' }).setOrigin(0.5);
    const sub = scene.add.text(512, 195, 'Выбери 2 карты для сброса (прервёт захват и завершит ход соперника) или терпи бросок d20:', { fontSize: '15px', fill: '#fff', align: 'center', wordWrap: { width: 750 } }).setOrigin(0.5);
    overlay.add(new Array(bg, blocker, title, sub));

    const selectedIndices = new Array();
    const subVisuals = new Array();
    const spacing = Math.min(115, 760 / Math.max(1, playerHand.length));

    function updateSubCardsFan(hoveredIdx) {
        subVisuals.forEach((c, i) => {
            if (!c || !c.active) return;
            scene.tweens.killTweensOf(c);
            const isSelected = selectedIndices.indexOf(i) !== -1;
            const targetY = isSelected ? 315 : (i === hoveredIdx ? 325 : 345);
            const targetScale = isSelected ? 1.15 : (i === hoveredIdx ? 1.24 : 1);
            let offsetX = 0;
            if (hoveredIdx !== -1 && i !== hoveredIdx) offsetX = i < hoveredIdx ? -25 : 25;
            if (i === hoveredIdx || isSelected) overlay.bringToTop(c);
            scene.tweens.add({ targets: c, x: c.baseX + offsetX, y: targetY, scaleX: targetScale, scaleY: targetScale, duration: 120, ease: 'Power2' });
        });
    }

    playerHand.forEach((cData, idx) => {
        const baseX = 512 - ((playerHand.length - 1) * spacing) / 2 + (idx * spacing);
        const cardBtn = createCardVisual(scene, baseX, 345, cData, false);
        cardBtn.baseX = baseX;
        cardBtn.setInteractive({ useHandCursor: true });

        cardBtn.on('pointerover', () => updateSubCardsFan(idx));
        cardBtn.on('pointerout', () => updateSubCardsFan(-1));
        cardBtn.on('pointerdown', (p) => {
            if (!p.leftButtonDown()) return;
            const pos = selectedIndices.indexOf(idx);
            if (pos !== -1) selectedIndices.splice(pos, 1);
            else if (selectedIndices.length < 2) selectedIndices.push(idx);
            updateSubCardsFan(idx);
        });
        overlay.add(cardBtn);
        subVisuals.push(cardBtn);
    });

    overlay.add(createButton(scene, 370, 505, 240, 46, 0x2e7d32, 'СБРОСИТЬ 2 ВЫБРАННЫЕ', () => {
        if (selectedIndices.length !== 2) return showNotification(scene, 'Выбери ровно 2 карты!');
        selectedIndices.sort((a, b) => b - a);
        const discarded = new Array();
        selectedIndices.forEach(i => {
            const removed = playerHand.splice(i, 1)[0];
            discardPileData.push(removed);
            discarded.push(removed);
            animateCardToDiscard(scene, removed, 512, 345);
        });
        renderPlayerHand();
        updateDiscardText();
        overlay.destroy();
        sendNetworkData({ type: 'SUBMISSION_ESCAPE_RESPONSE', escaped: true, discardedCards: discarded });
    }));

    overlay.add(createButton(scene, 650, 505, 240, 46, 0x800808, 'НЕ СБРАСЫВАТЬ (БРОСОК d20)', () => {
        overlay.destroy();
        sendNetworkData({ type: 'SUBMISSION_ESCAPE_RESPONSE', escaped: false });
    }));

    scene.children.bringToTop(overlay);
}
