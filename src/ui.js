function createCardVisual(scene, x, y, data, isDraggable) {
    const c = scene.add.container(x, y).setSize(95, 125);
    c.cardData = data;
    const isUsable = canWrestlerUseMove(myCharacterData, data);

    const bg = scene.add.graphics()
        .fillStyle(data.color || 0x555555, 1).lineStyle(2, isUsable ? 0xffffff : 0x777777, 1)
        .fillRoundedRect(-47, -62, 95, 125, 6)
        .strokeRoundedRect(-47, -62, 95, 125, 6);

    const titleText = data.cardCategory === 'Character' ? (data.styleName || data.name) : data.name;
    const title = scene.add.text(0, -40, titleText, { fontSize: '11px', fill: '#fff', fontStyle: 'bold', wordWrap: { width: 85 }, align: 'center' }).setOrigin(0.5);

    let mid = '';
    if (data.cardCategory === 'Character') {
        mid = `${formatCharacterStyles(data)}`;
    } else if (data.damage !== undefined) {
        const styleTag = data.style ? ` [${data.style}]` : '';
        mid = `DMG: ${data.damage}${styleTag}\n[${data.target || '-'}]`;
    }

    const stats = scene.add.text(0, 8, mid, { fontSize: '11px', fill: '#ffeb3b', fontStyle: 'bold', align: 'center', wordWrap: { width: 86 } }).setOrigin(0.5);
    const typeLabel = data.cardCategory === 'Character' ? (data.ownerLabel || 'Character') : (isUsable ? `${data.cardCategory || ''}` : 'ЧУЖОЙ СТИЛЬ');
    const type = scene.add.text(0, 46, typeLabel, { fontSize: '9px', fill: isUsable ? '#ddd' : '#ff6b6b' }).setOrigin(0.5);
    c.add(new Array(bg, title, stats, type));

    if (!isUsable && isDraggable) c.setAlpha(0.6);

    c.setInteractive({ useHandCursor: isDraggable });
    if (isDraggable) scene.input.setDraggable(c);
    c.on('pointerdown', (p) => { if (p.rightButtonDown()) openCardZoom(scene, data); });

    scene.children.bringToTop(c);
    return c;
}
