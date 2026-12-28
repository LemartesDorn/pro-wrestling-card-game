function showDiceRollAnimation(scene, rollData, sync = true) {
    if (!scene || !rollData) return;

    if (sync) {
        sendNetworkData({ type: 'DICE_ANIMATION', rollData: rollData });
    }

    const { label, raw, penalty, total, targetBase, targetBonus, isSuccess, isCritFail } = rollData;
    const container = scene.add.container(512, 310).setDepth(3800).setScale(0.3);

    const panelBg = scene.add.graphics()
        .fillStyle(0x111118, 0.96)
        .lineStyle(3, 0xd4af37, 1)
        .fillRoundedRect(-185, -105, 370, 210, 14)
        .strokeRoundedRect(-185, -105, 370, 210, 14);

    const hex = scene.add.graphics();
    drawD20Shape(hex, 0x2b6cb0, 0xffffff, -12);

    const titleTxt = scene.add.text(0, -84, label || 'БРОСОК D20', {
        fontSize: '13px', fill: '#d4af37', fontStyle: 'bold'
    }).setOrigin(0.5);

    const numTxt = scene.add.text(0, -12, '20', {
        fontSize: '28px', fill: '#ffffff', fontStyle: 'bold'
    }).setOrigin(0.5);

    // Строка раздельных модификаторов (порог и штрафы)
    const modParts = new Array();
    if (targetBase !== undefined) modParts.push(`Порог: ${targetBase}`);
    if (targetBonus > 0) modParts.push(`Бонус: +${targetBonus}`);
    if (penalty > 0) modParts.push(`Травмы: +${penalty}`);
    const modString = modParts.length > 0 ? modParts.join('  |  ') : 'Без модификаторов';

    const modsTxt = scene.add.text(0, 48, modString, {
        fontSize: '12px', fill: '#ffeb3b', fontStyle: 'bold', backgroundColor: '#1e1e28', padding: { x: 8, y: 3 }
    }).setOrigin(0.5);

    const statusTxt = scene.add.text(0, 80, 'Бросок кубика...', {
        fontSize: '14px', fill: '#cbd5e0', fontStyle: 'bold'
    }).setOrigin(0.5);

    container.add(new Array(panelBg, hex, titleTxt, numTxt, modsTxt, statusTxt));
    scene.children.bringToTop(container);

    scene.tweens.add({ targets: container, scaleX: 1, scaleY: 1, duration: 140, ease: 'Back.easeOut' });

    // Фаза 1: Крутим кубик и останавливаемся на ЧИСТОМ значении (raw)
    let ticks = 0;
    scene.time.addEvent({
        delay: 50,
        repeat: 10,
        callback: () => {
            ticks++;
            const rnd = Math.floor(Math.random() * 20) + 1;
            numTxt.setText(String(rnd));
            hex.angle = (ticks % 2 === 0) ? 14 : -14;

            if (ticks >= 11) {
                hex.angle = 0;
                numTxt.setText(String(raw));
                statusTxt.setText(penalty > 0 ? `Чистый бросок: ${raw}...` : 'Проверка результата...');

                // Фаза 2 (через 450 мс): Применяем модификатор травм прямо на кубике (как в BG3)
                scene.time.delayedCall(450, () => {
                    if (penalty > 0) {
                        numTxt.setText(String(total));
                        numTxt.setFill('#ff9800');
                        scene.tweens.add({ targets: numTxt, scaleX: 1.35, scaleY: 1.35, duration: 120, yoyo: true });
                    }

                    // Фаза 3 (ещё через 350 мс): Финальный вердикт (Успех / Неудача)
                    scene.time.delayedCall(penalty > 0 ? 350 : 100, () => {
                        const finalColor = isCritFail ? 0x9b111e : (isSuccess ? 0x2e7d32 : 0xb83227);
                        drawD20Shape(hex, finalColor, 0xffeb3b, -12);
                        numTxt.setFill('#ffffff');

                        const resNote = isCritFail ? 'КРИТИЧЕСКИЙ РЕВЕРС!' : (isSuccess ? 'УСПЕХ!' : 'НЕУДАЧА');
                        statusTxt.setText(`${resNote} (Итог: ${total})`);
                        statusTxt.setFill(isSuccess ? '#68d391' : '#fc8181');

                        scene.time.delayedCall(1250, () => {
                            scene.tweens.add({
                                targets: container, scaleX: 0.4, scaleY: 0.4, alpha: 0, duration: 180,
                                onComplete: () => container.destroy()
                            });
                        });
                    });
                });
            }
        }
    });
}

function drawD20Shape(gfx, fillColor, strokeColor, offsetY = 0) {
    gfx.clear();
    gfx.fillStyle(fillColor, 1);
    gfx.lineStyle(3, strokeColor, 1);
    const pts = new Array();
    for (let i = 0; i < 6; i++) {
        const rad = (Math.PI / 180) * (60 * i - 30);
        pts.push({ x: Math.cos(rad) * 40, y: Math.sin(rad) * 40 + offsetY });
    }
    gfx.fillPoints(pts, true);
    gfx.strokePoints(pts, true);
}
