let peer = null;
let conn = null;
let isMyTurn = false;
let gameScene = null;

// Конфигурация с надежными STUN-серверами Google для обхода блокировок и NAT
const peerConfig = {
    debug: 2,
    config: {
        iceServers: [
            { urls: 'stun:https://google.com' },
            { urls: 'stun:https://google.com' },
            { urls: 'stun:https://google.com' }
        ]
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const btnCreate = document.getElementById('btn-create-room');
    const btnJoin = document.getElementById('btn-join-room');
    const roomInput = document.getElementById('room-id-input');
    const statusMsg = document.getElementById('status-msg');

    btnCreate.addEventListener('click', () => {
        const shortId = 'wrestle-' + Math.floor(1000 + Math.random() * 9000);
        statusMsg.innerText = 'Создание комнаты...';
        peer = new Peer(shortId, peerConfig);
        
        peer.on('open', (id) => {
            statusMsg.innerHTML = `ID комнаты: <b style="font-size:18px; color:#fff;">${id}</b><br>Ждем подключения друга...`;
            btnCreate.disabled = true;
        });

        peer.on('connection', (connection) => {
            conn = connection;
            isMyTurn = true;
            setupNetworkHandlers();
            launchPhaserScene();
        });

        peer.on('error', (err) => { 
            statusMsg.innerText = 'Ошибка: ' + err.type + ' (пробуй другой сервер)'; 
            console.error(err);
        });
    });

    btnJoin.addEventListener('click', () => {
        const targetId = roomInput.value.trim();
        if (!targetId) return statusMsg.innerText = 'Введи ID комнаты!';
        statusMsg.innerText = 'Подключение к ' + targetId + '...';

        peer = new Peer(peerConfig);
        peer.on('open', () => {
            conn = peer.connect(targetId);
            conn.on('open', () => {
                isMyTurn = false;
                setupNetworkHandlers();
                launchPhaserScene();
            });
        });

        peer.on('error', (err) => { 
            statusMsg.innerText = 'Ошибка: ' + err.type; 
            console.error(err);
        });
    });
});

function setupNetworkHandlers() {
    conn.on('data', (data) => {
        if (!gameScene) return;
        if (data.type === 'PLAY_CARD') {
            const targetX = data.zone === 'ring' ? 512 : 140;
            createCardVisual(gameScene, targetX, 370, data.cardData, false);
        } else if (data.type === 'DRAW_HARDCORE') {
            showNotification(gameScene, 'Соперник взял карту из Хардкор-колоды!');
        } else if (data.type === 'END_TURN') {
            isMyTurn = true;
            updateTurnIndicator();
            showNotification(gameScene, 'ТВОЙ ХОД!');
        }
    });
    conn.on('close', () => alert('Соперник отключился!'));
}

function sendNetworkData(payload) {
    if (conn && conn.open) conn.send(payload);
}
