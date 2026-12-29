let mqttClient = null;
let roomTopic = '';
let myClientId = 'player_' + Math.random().toString(36).substring(2, 9);
let isConnectedToMatch = false;
let isRoomHost = false;
let isMyTurn = false;
let gameScene = null;
let isGameLaunched = false;

const brokerHost = new Array('broker', 'emqx', 'io').join('.');
const brokerUrl = 'wss://' + brokerHost + ':8084/mqtt';

function generateShortRoomId() {
    return 'WCG-' + Math.floor(1000 + Math.random() * 9000);
}

function safeLaunchGame(statusMsg) {
    if (isGameLaunched) return;
    try { isGameLaunched = true; launchPhaserScene(); }
    catch (err) { isGameLaunched = false; if (statusMsg) statusMsg.innerText = 'Ошибка запуска: ' + err.message; }
}

document.addEventListener('DOMContentLoaded', () => {
    const statusMsg = document.getElementById('status-msg');

    document.getElementById('btn-copy-id').addEventListener('click', (e) => {
        const val = document.getElementById('host-room-id').value;
        if (!val) return;
        navigator.clipboard.writeText(val).then(() => { e.target.innerText = 'Готово!'; setTimeout(() => { e.target.innerText = 'Копировать'; }, 1500); });
    });

    document.getElementById('btn-paste-id').addEventListener('click', () => {
        navigator.clipboard.readText().then((t) => { document.getElementById('guest-room-input').value = t.trim().toUpperCase(); });
    });

    document.getElementById('btn-create-room').addEventListener('click', () => {
        if (typeof mqtt === 'undefined') { statusMsg.innerText = 'Сеть не загрузилась. Проверь интернет.'; return; }
        if (mqttClient) mqttClient.end(true);
        isRoomHost = true; isMyTurn = false; isConnectedToMatch = false; isGameLaunched = false;

        const roomId = generateShortRoomId();
        roomTopic = 'wcg_game_room_v1/' + roomId;
        statusMsg.innerText = 'Подключение к игровому каналу...';

        mqttClient = mqtt.connect(brokerUrl, { clientId: myClientId, clean: true });
        mqttClient.on('connect', () => {
            mqttClient.subscribe(roomTopic, (err) => {
                if (!err) {
                    document.getElementById('host-room-block').style.display = 'flex';
                    document.getElementById('host-room-id').value = roomId;
                    statusMsg.innerText = 'Комната создана! Отправь код другу и жди входа...';
                }
            });
        });
        mqttClient.on('message', (topic, message) => handleIncomingMessage(message, statusMsg));
        mqttClient.on('error', (err) => { statusMsg.innerText = 'Ошибка канала: ' + err.message; });
    });

    document.getElementById('btn-guest-join').addEventListener('click', () => {
        const targetId = document.getElementById('guest-room-input').value.trim().toUpperCase();
        if (!targetId) { statusMsg.innerText = 'Введи код комнаты Хоста!'; return; }
        if (typeof mqtt === 'undefined') { statusMsg.innerText = 'Сеть не загрузилась.'; return; }

        if (mqttClient) mqttClient.end(true);
        isRoomHost = false; isMyTurn = false; isConnectedToMatch = false; isGameLaunched = false;
        roomTopic = 'wcg_game_room_v1/' + targetId;
        statusMsg.innerText = 'Подключение к комнате ' + targetId + '...';

        mqttClient = mqtt.connect(brokerUrl, { clientId: myClientId, clean: true });
        mqttClient.on('connect', () => {
            mqttClient.subscribe(roomTopic, (err) => {
                if (!err) { sendNetworkData({ type: 'HANDSHAKE_JOIN' }); statusMsg.innerText = 'Запрос отправлен Хосту...'; }
            });
        });
        mqttClient.on('message', (topic, message) => handleIncomingMessage(message, statusMsg));
        mqttClient.on('error', (err) => { statusMsg.innerText = 'Ошибка входа: ' + err.message; });
    });
});

function handleIncomingMessage(rawMessage, statusMsg) {
    let packet = null;
    try { packet = JSON.parse(rawMessage.toString()); } catch (e) { return; }
    if (!packet || packet.senderId === myClientId) return;
    const data = packet.payload;

    if (data.type === 'HANDSHAKE_JOIN' && isRoomHost && !isConnectedToMatch) {
        isConnectedToMatch = true; sendNetworkData({ type: 'HANDSHAKE_ACCEPT' }); safeLaunchGame(statusMsg); return;
    }
    if (data.type === 'HANDSHAKE_ACCEPT' && !isRoomHost && !isConnectedToMatch) {
        isConnectedToMatch = true; safeLaunchGame(statusMsg); return;
    }
    if (!gameScene) return;

    if (data.type === 'STYLE_SELECTED') {
        opponentCharacterData = data.charData; opponentStyleSelected = true;
        if (myStyleSelected) closeStyleSelectionModal();
    } else if (data.type === 'CHAIN_WRESTLING_CHOICE') {
        handleOpponentChainChoice(data.count, data.discardedCards);
    } else if (data.type === 'DEPLOY_EFFECT_ITEM') {
        deployCardToEffectZone(data.item, false);
    } else if (data.type === 'STAGE_HAZARD') {
        stageHazardOntoRing(data.itemUid, false);
        const hItem = stagedRingHazards[stagedRingHazards.length - 1];
        if (hItem) addCardToRing(createCardVisual(gameScene, 512, 370, hItem, false));
    } else if (data.type === 'RESOLVE_STAGED_HAZARDS') {
        resolveStagedHazardsAfterAttack(data.wasSuccess, false);
    } else if (data.type === 'CONSUME_WEAPON_USE') {
        const wIdx = activeEffectZoneItems.findIndex(x => x.uid === data.uid);
        if (wIdx !== -1) {
            activeEffectZoneItems[wIdx].currentUses -= 1;
            if (activeEffectZoneItems[wIdx].currentUses <= 0) discardPileData.push(activeEffectZoneItems.splice(wIdx, 1)[0]);
            renderEffectZone(); updateDiscardText();
        }
    } else if (data.type === 'ATTACK_DECLARED') {
        playCardShowcaseAnimation(gameScene, data.cardData, () => {
            addCardToRing(createCardVisual(gameScene, 512, 370, data.cardData, false));
            const needsDefense = (data.cardData.cardCategory === 'Move' || data.cardData.cardCategory === 'Hardcore') && !data.cardData.unblockableSuplex;
            if (needsDefense) {
                openDefenseModal(gameScene, data.cardData);
            } else if (data.cardData.unblockableSuplex) {
                showNotification(gameScene, `Серия суплексов (+${data.cardData.suplexChainBonus})! Защититься сбросом нельзя!`);
            }
        });
    } else if (data.type === 'BMF_DISCARD_HAND') {
        playerHand.forEach(c => { discardPileData.push(c); animateCardToDiscard(gameScene, c, 545, 690); });
        playerHand = new Array(); renderPlayerHand(); updateDiscardText();
        showNotification(gameScene, 'Эффект приёма заставил тебя сбросить всю руку!');
    } else if (data.type === 'SUBMISSION_ESCAPE_PROMPT') {
        openSubmissionEscapeModal(gameScene, data.cardData, data.round);
    } else if (data.type === 'SUBMISSION_ESCAPE_RESPONSE') {
        if (data.discardedCards && data.discardedCards.length > 0) {
            data.discardedCards.forEach(c => { discardPileData.push(c); animateCardToDiscard(gameScene, c, 565, 125); });
            updateDiscardText();
        }
        rollSubmissionCheck(data.escaped);
    } else if (data.type === 'REMOVE_FINISHERS_FROM_RING') {
        removeFinishersFromRing();
    } else if (data.type === 'DEFENSE_RESPONSE') {
        if (data.discardedCard) {
            discardPileData.push(data.discardedCard); updateDiscardText();
            animateCardToDiscard(gameScene, data.discardedCard, 565, 125);
        }
        if (pendingAttackCard) resolveAttackOnAttackerSide(pendingAttackCard, data.blocked);
    } else if (data.type === 'SYNC_STATE') {
        opponentState = data.senderState; playerState = data.receiverState; opponentHandCount = data.senderHandCount;
        if (data.discardPile) { discardPileData = data.discardPile; updateDiscardText(); }
        updateAllUI();
    } else if (data.type === 'END_TURN') {
        clearRingToDiscard(); resetTurnStyleCounts(); resetSuplexChain(); consecutiveChairHits = 0;
        isMyTurn = true; canAttemptPin = false;
        pinAttemptedThisTurn = false; canAttemptFinisherPin = false; canAttemptSuperPin = false;
        drawMovesToFive(); updateAllUI();
        showNotification(gameScene, 'ТВОЙ ХОД! Добор до 5 карт.');
    } else if (data.type === 'LOG_EVENT') {
        if (data.addToLog) addBattleLog('[Соперник] ' + data.msg, false);
    } else if (data.type === 'KO_NO_DQ_PENALTY' || data.type === 'SUBMISSION_NO_WIN_PENALTY') {
        playerHand.forEach(c => discardPileData.push(c)); playerHand = new Array(); playerState.momentum = 0;
        renderPlayerHand(); updateDiscardText(); syncGameState();
    } else if (data.type === 'DICE_ANIMATION') {
        showDiceRollAnimation(gameScene, data.rollData, false);
    } else if (data.type === 'MATCH_OVER') {
        showMatchOverModal(gameScene, 'МАТЧ ОКОНЧЕН', data.reason);
    }
}

function sendNetworkData(payload) {
    if (mqttClient && mqttClient.connected && roomTopic) {
        mqttClient.publish(roomTopic, JSON.stringify({ senderId: myClientId, payload: payload }));
    }
}

function syncGameState() {
    sendNetworkData({
        type: 'SYNC_STATE', senderState: playerState, receiverState: opponentState,
        senderHandCount: playerHand.length, discardPile: discardPileData
    });
}
