let peer = null;
let conn = null;
let isMyTurn = false;
let gameScene = null;
let isGameLaunched = false;

const stun1 = new Array('stun', 'l', 'google', 'com').join('.');
const turnHost = new Array('openrelay', 'metered', 'ca').join('.');

const peerConfig = {
    debug: 1,
    config: {
        iceServers: new Array(
            { urls: 'stun:' + stun1 + ':19302' },
            { urls: 'turn:' + turnHost + ':80', username: 'openrelayproject', credential: 'openrelayproject' },
            { urls: 'turn:' + turnHost + ':443', username: 'openrelayproject', credential: 'openrelayproject' }
        )
    }
};

function generateShortRoomId() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return 'WCG-' + num;
}

function safeLaunchGame(statusMsg) {
    if (isGameLaunched) return;
    try {
        isGameLaunched = true;
        launchPhaserScene();
    } catch (err) {
        isGameLaunched = false;
        if (statusMsg) statusMsg.innerText = 'Ошибка запуска игры: ' + err.message;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const statusMsg = document.getElementById('status-msg');

    document.getElementById('btn-copy-id').addEventListener('click', (e) => {
        const val = document.getElementById('host-room-id').value;
        if (!val) return;
        navigator.clipboard.writeText(val).then(() => {
            e.target.innerText = 'Готово!';
            setTimeout(() => { e.target.innerText = 'Копировать'; }, 1500);
        });
    });

    document.getElementById('btn-paste-id').addEventListener('click', () => {
        navigator.clipboard.readText().then((t) => {
            document.getElementById('guest-room-input').value = t.trim().toUpperCase();
        });
    });

    // --- СОЗДАНИЕ КОМНАТЫ (ХОСТ) ---
    document.getElementById('btn-create-room').addEventListener('click', () => {
        if (peer) peer.destroy();
        isMyTurn = true;
        isGameLaunched = false;
        const roomId = generateShortRoomId();
        statusMsg.innerText = 'Подключение к серверу комнат...';

        peer = new Peer(roomId, peerConfig);

        peer.on('open', (id) => {
            document.getElementById('host-room-block').style.display = 'flex';
            document.getElementById('host-room-id').value = id;
            statusMsg.innerText = 'Комната создана! Отправь код другу и жди подключения...';
        });

        peer.on('connection', (connection) => {
            conn = connection;
            statusMsg.innerText = 'Соперник найден! Запуск стола...';
            setupConnectionHandlers(statusMsg);
        });

        peer.on('error', (err) => {
            statusMsg.innerText = 'Ошибка сети: ' + err.type;
        });
    });

    // --- ВХОД В КОМНАТУ (ГОСТЬ) ---
    document.getElementById('btn-guest-join').addEventListener('click', () => {
        const targetId = document.getElementById('guest-room-input').value.trim().toUpperCase();
        if (!targetId) { statusMsg.innerText = 'Введи код комнаты Хоста!'; return; }

        if (peer) peer.destroy();
        isMyTurn = false;
        isGameLaunched = false;
        statusMsg.innerText = 'Поиск комнаты ' + targetId + '...';

        peer = new Peer(peerConfig);

        peer.on('open', () => {
            conn = peer.connect(targetId, { reliable: true });
            setupConnectionHandlers(statusMsg);
        });

        peer.on('error', (err) => {
            statusMsg.innerText = 'Не удалось войти: ' + err.type;
        });
    });
});

function setupConnectionHandlers(statusMsg) {
    conn.on('open', () => {
        safeLaunchGame(statusMsg);
    });

    conn.on('data', (data) => {
        if (!gameScene) return;

        if (data.type === 'STYLE_SELECTED') {
            opponentCharacterData = data.charData;
            opponentStyleSelected = true;
            if (myStyleSelected) closeStyleSelectionModal();
        } else if (data.type === 'ATTACK_DECLARED') {
            playCardShowcaseAnimation(gameScene, data.cardData, () => {
                const cardObj = createCardVisual(gameScene, 512, 370, data.cardData, false);
                addCardToRing(cardObj);
                if (data.cardData.cardCategory === 'Move') openDefenseModal(gameScene, data.cardData);
            });
        } else if (data.type === 'REMOVE_FINISHERS_FROM_RING') {
            removeFinishersFromRing();
        } else if (data.type === 'DEFENSE_RESPONSE') {
            if (data.discardedCard) {
                discardPileData.push(data.discardedCard);
                updateDiscardText();
                animateCardToDiscard(gameScene, data.discardedCard, 565, 125);
            }
            if (pendingAttackCard) resolveAttackOnAttackerSide(pendingAttackCard, data.blocked);
        } else if (data.type === 'SYNC_STATE') {
            opponentState = data.senderState;
            playerState = data.receiverState;
            opponentHandCount = data.senderHandCount;
            if (data.discardPile) { discardPileData = data.discardPile; updateDiscardText(); }
            updateAllUI();
        } else if (data.type === 'END_TURN') {
            clearRingToDiscard();
            isMyTurn = true;
            canAttemptPin = false;
            pinAttemptedThisTurn = false;
            canAttemptFinisherPin = false;
            drawMovesToFive();
            updateAllUI();
            showNotification(gameScene, 'ТВОЙ ХОД! Добор до 5 карт.');
        } else if (data.type === 'LOG_EVENT') {
            if (data.addToLog) addBattleLog('[Соперник] ' + data.msg, false);
        } else if (data.type === 'KO_NO_DQ_PENALTY') {
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = new Array();
            playerState.momentum = 0;
            renderPlayerHand();
            updateDiscardText();
            syncGameState();
        } else if (data.type === 'MATCH_OVER') {
            showMatchOverModal(gameScene, 'МАТЧ ОКОНЧЕН', data.reason);
        }
    });

    conn.on('close', () => alert('Соперник отключился от матча!'));
}

function sendNetworkData(payload) {
    if (conn && conn.open) {
        conn.send(payload);
    }
}

function syncGameState() {
    sendNetworkData({
        type: 'SYNC_STATE',
        senderState: playerState,
        receiverState: opponentState,
        senderHandCount: playerHand.length,
        discardPile: discardPileData
    });
}
