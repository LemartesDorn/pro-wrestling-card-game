let chainWrestlingActive = false;
let myChainChoiceCount = null;
let myChainDiscardedCards = null;
let oppChainChoiceCount = null;
let oppChainDiscardedCards = null;
let chainOverlayObj = null;

function startChainWrestlingPhase() {
    chainWrestlingActive = true;
    isMyTurn = false;
    myChainChoiceCount = null;
    myChainDiscardedCards = null;
    oppChainChoiceCount = null;
    oppChainDiscardedCards = null;
    updateAllUI();
    openChainWrestlingModal(gameScene);
}

function openChainWrestlingModal(scene) {
    if (chainOverlayObj) { chainOverlayObj.destroy(); chainOverlayObj = null; }

    const overlay = scene.add.container(0, 0).setDepth(3400);
    chainOverlayObj = overlay;

    const bg = scene.add.graphics().fillStyle(0x121216, 0.94).fillRect(0, 0, 1024, 768);
    const blocker = scene.add.zone(512, 384, 1024, 768).setInteractive();

    const title = scene.add.text(512, 130, 'ЧЕЙН-РЕСТЛИНГ: БОРЬБА ЗА ИНИЦИАТИВУ', {
        fontSize: '24px', fill: '#d4af37', fontStyle: 'bold'
    }).setOrigin(0.5);

    const sub = scene.add.text(512, 175, 'Выбери от 0 до 5 карт для сброса. Кто сбросит больше — получит первый ход\nи стартовый моментум, равный разнице сброшенных карт!', {
        fontSize: '15px', fill: '#e2e8f0', align: 'center', lineSpacing: 5
    }).setOrigin(0.5);

    const waitTxt = scene.add.text(512, 575, '', {
        fontSize: '17px', fill: '#00ffcc', fontStyle: 'bold'
    }).setOrigin(0.5);

    overlay.add(new Array(bg, blocker, title, sub, waitTxt));

    const selectedIndices = new Array();
    const cardVisuals = new Array();
    const spacing = Math.min(115, 760 / Math.max(1, playerHand.length));

    function updateChainFan(hoveredIdx) {
        cardVisuals.forEach((c, i) => {
            if (!c || !c.active) return;
            scene.tweens.killTweensOf(c);
            const isSel = selectedIndices.indexOf(i) !== -1;
            const targetY = isSel ? 310 : (i === hoveredIdx ? 320 : 345);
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

        cardBtn.on('pointerover', () => { if (myChainChoiceCount === null) updateChainFan(idx); });
        cardBtn.on('pointerout', () => { if (myChainChoiceCount === null) updateChainFan(-1); });
        cardBtn.on('pointerdown', (p) => {
            if (!p.leftButtonDown() || myChainChoiceCount !== null) return;
            const pos = selectedIndices.indexOf(idx);
            if (pos !== -1) selectedIndices.splice(pos, 1);
            else selectedIndices.push(idx);
            updateChainFan(idx);
            confirmBtn.list[1].setText(`ПОДТВЕРДИТЬ (СБРОСИТЬ ${selectedIndices.length})`);
        });
        overlay.add(cardBtn);
        cardVisuals.push(cardBtn);
    });

    const confirmBtn = createButton(scene, 512, 505, 290, 48, 0x2e7d32, 'ПОДТВЕРДИТЬ (СБРОСИТЬ 0)', () => {
        if (myChainChoiceCount !== null) return;

        selectedIndices.sort((a, b) => b - a);
        const discarded = new Array();
        selectedIndices.forEach(i => {
            const rem = playerHand.splice(i, 1)[0];
            discarded.push(rem);
        });

        myChainChoiceCount = discarded.length;
        myChainDiscardedCards = discarded;
        renderPlayerHand();

        sendNetworkData({
            type: 'CHAIN_WRESTLING_CHOICE',
            count: myChainChoiceCount,
            discardedCards: myChainDiscardedCards
        });

        if (oppChainChoiceCount !== null) {
            resolveChainWrestlingOutcome();
        } else {
            waitTxt.setText(`Ты выбрал сбросить ${myChainChoiceCount} карт. Ожидание соперника...`);
        }
    });

    overlay.add(confirmBtn);
    scene.children.bringToTop(overlay);
}

function handleOpponentChainChoice(count, discardedCards) {
    oppChainChoiceCount = Number(count) || 0;
    oppChainDiscardedCards = discardedCards || new Array();
    if (myChainChoiceCount !== null) {
        resolveChainWrestlingOutcome();
    }
}

function resolveChainWrestlingOutcome() {
    if (chainOverlayObj) { chainOverlayObj.destroy(); chainOverlayObj = null; }

    // Переносим сброшенные карты обоих игроков в общий сброс с анимацией
    (myChainDiscardedCards || new Array()).forEach(c => {
        discardPileData.push(c);
        animateCardToDiscard(gameScene, c, 545, 690);
    });
    (oppChainDiscardedCards || new Array()).forEach(c => {
        discardPileData.push(c);
        animateCardToDiscard(gameScene, c, 565, 125);
    });
    updateDiscardText();

    const myN = myChainChoiceCount;
    const oppN = oppChainChoiceCount;
    addBattleLog(`Чейн-рестлинг: Ты сбросил ${myN} карт, Соперник — ${oppN} карт`, false);

    // Ничья: оба добирают до 5 карт и переигрывают фазу
    if (myN === oppN) {
        showNotification(gameScene, `НИЧЬЯ В ЧЕЙН-РЕСТЛИНГЕ (${myN} = ${oppN})! Добор до 5 карт и переигровка!`);
        addBattleLog('Ничья в чейн-рестлинге — переигровка с добором до 5 карт', false);
        drawMovesToFive(true);
        renderPlayerHand();
        syncGameState();
        setTimeout(() => startChainWrestlingPhase(), 1100);
        return;
    }

    // Определяем победителя
    chainWrestlingActive = false;
    const diff = Math.abs(myN - oppN);

    if (myN > oppN) {
        isMyTurn = true;
        playerState.momentum = Math.min(10, playerState.momentum + diff);
        const msg = `ТЫ ВЫИГРАЛ ЧЕЙН-РЕСТЛИНГ (${myN} против ${oppN})! Твой первый ход и +${diff} моментума!`;
        showNotification(gameScene, msg);
        addBattleLog(msg, false);
    } else {
        isMyTurn = false;
        opponentState.momentum = Math.min(10, opponentState.momentum + diff);
        const msg = `СОПЕРНИК ВЫИГРАЛ ЧЕЙН-РЕСТЛИНГ (${oppN} против ${myN})! Он ходит первым с +${diff} моментума.`;
        showNotification(gameScene, msg);
        addBattleLog(msg, false);
    }

    updateAllUI();
    syncGameState();
}
