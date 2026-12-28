function showDiceRollAnimation(scene, rollData, sync = true) {
    if (!scene || !rollData) return;

    if (sync) {
        sendNetworkData({ type: 'DICE_ANIMATION', rollData: rollData });
    }

    const { label, raw, penalty, total, isSuccess, isCritFail } = rollData;
    const container = scene.add.container(512, 310).setDepth(3800).setScale(0.3);

    // Подложка и многоугольник d20
    const panelBg = scene.add.graphics()
        .fillStyle(0x111118, 0.94)
        .lineStyle(3, 0xd4af37, 1)
        .fillRoundedRect(-155, -85, 310, 170, 12)
        .strokeRoundedRect(-155, -85, 310, 170, 12);

    const hex = scene.add.graphics();
    drawD20Shape(hex, 0x2b6cb0, 0xffffff);

    const titleTxt = scene.add.text(0, -64, label || 'БРОСОК D20', {
        fontSize: '13px', fill: '#d4af37', fontStyle: 'bold'
    }).setOrigin(0.5);

    const numTxt = scene.add.text(0, -4, '20', {
        fontSize: '28px', fill: '#ffffff', fontStyle: 'bold'
    }).setOrigin(0.5);

    const subTxt = scene.add.text(0, 62, 'Бросаем кубик...', {
        fontSize: '13px', fill: '#cbd5e0', fontStyle: 'bold'
    }).setOrigin(0.5);

    container.add(new Array(panelBg, hex, titleTxt, numTxt, subTxt));
    scene.children.bringToTop(container);

    // Плавное появление
    scene.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 140, ease: 'Back.easeOut' });

    // Имитация перекатывания граней (12 тиков по 55 мс)
    let ticks = 0;
    const spinTimer = scene.time.addEvent({
        delay: 55,
        repeat: 11,
        callback: () => {
            ticks++;
            const rnd = Math.floor(Math.random() * 20) + 1;
            numTxt.setText(String(rnd));
            hex.angle = (ticks % 2 === 0) ? 12 : -12;

            if (ticks >= 12) {
                hex.angle = 0;
                const finalColor = isCritFail ? 0x9b111e : (isSuccess ? 0x2e7d32 : 0xb83227);
                drawD20Shape(hex, finalColor, 0xffeb3b);
                numTxt.setText(String(total));

                const penNote = penalty > 0 ? ` (${raw} + ${penalty} травм)` : '';
                const resNote = isCritFail ? 'КРИТ. РЕВЕРС!' : (isSuccess ? 'УСПЕХ!' : 'НЕУДАЧА');
                subTxt.setText(`${resNote}${penNote}`);
                subTxt.setFill(isSuccess ? '#68d391' : '#fc8181');

                // Удерживаем результат 1.3 сек и плавно убираем
                scene.time.delayedCall(1300, () => {
                    scene.tweens.add({
                        targets: container, scaleX: 0.4, scaleY: 0.4, alpha: 0, duration: 180,
                        onComplete: () => container.destroy()
                    });
                });
            }
        }
    });
}

function drawD20Shape(gfx, fillColor, strokeColor) {
    gfx.clear();
    gfx.fillStyle(fillColor, 1);
    gfx.lineStyle(3, strokeColor, 1);
    const pts = new Array();
    for (let i = 0; i < 6; i++) {
        const rad = (Math.PI / 180) * (60 * i - 30);
        pts.push({ x: Math.cos(rad) * 42, y: Math.sin(rad) * 42 - 4 });
    }
    gfx.fillPoints(pts, true);
    gfx.strokePoints(pts, true);
}
