let peer = null;
let conn = null;
let isMyTurn = false;
let gameScene = null;

document.addEventListener('DOMContentLoaded', () => {
    const btnCreate = document.getElementById('btn-create-room');
    const btnJoin = document.getElementById('btn-join-room');
    const roomInput = document.getElementById('room-id-input');
    const statusMsg = document.getElementById('status-msg');

    btnCreate.addEventListener('click', () => {
        const shortId = 'wrestle-' + Math.floor(1000 + Math.random() * 9000);
        statusMsg.innerText = 'Создание комнаты...';
        peer = new Peer(shortId);
        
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

        peer.on('error', (err) => { statusMsg.innerText = 'Ошибка: ' + err.type; });
    });

    btnJoin.addEventListener('click', () => {
        const targetId = roomInput.value.trim();
        if (!targetId) return statusMsg.innerText = 'Введи ID комнаты!';
        statusMsg.innerText = 'Подключение к ' + targetId + '...';

        peer = new Peer();
        peer.on('open', () => {
            conn = peer.connect(targetId);
            conn.on('open', () => {
                isMyTurn = false;
                setupNetworkHandlers();
                launchPhaserScene();
            });
        });

        peer.on('error', (err) => { statusMsg.innerText = 'Ошибка: ' + err.type; });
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
