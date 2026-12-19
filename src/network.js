let pc = null;
let dataChannel = null;
let isMyTurn = false;
let gameScene = null;

const stunHost = ['stun', 'l', 'google', 'com'].join('.');
const rtcConfig = {
    iceServers: [{ urls: 'stun:' + stunHost + ':19302' }]
};

document.addEventListener('DOMContentLoaded', () => {
    const statusMsg = document.getElementById('status-msg');

    // --- ЛОГИКА ХОСТА ---
    document.getElementById('btn-create-room').addEventListener('click', async () => {
        try {
            statusMsg.innerText = 'Генерация кода приглашения...';
            isMyTurn = true; // Хост всегда ходит первым
            pc = new RTCPeerConnection(rtcConfig);
            dataChannel = pc.createDataChannel('wrestling');
            setupChannelHandlers();

            let isCodeGenerated = false;
            const finalizeOffer = () => {
                if (isCodeGenerated || !pc.localDescription) return;
                isCodeGenerated = true;
                const code = btoa(JSON.stringify(pc.localDescription));
                document.getElementById('host-offer-out').value = code;
                document.getElementById('host-answer-block').style.display = 'block';
                statusMsg.innerText = 'Скопируй верхний код и отправь другу!';
            };

            pc.onicecandidate = (e) => { if (!e.candidate) finalizeOffer(); };

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            setTimeout(finalizeOffer, 1500);
        } catch (err) {
            statusMsg.innerText = 'Ошибка: ' + err.message;
        }
    });

    document.getElementById('btn-host-connect').addEventListener('click', async () => {
        const answerCode = document.getElementById('host-answer-in').value.trim();
        if (!answerCode) return statusMsg.innerText = 'Вставь ответный код друга!';
        try {
            const answerDesc = JSON.parse(atob(answerCode));
            await pc.setRemoteDescription(answerDesc);
        } catch (err) {
            statusMsg.innerText = 'Неверный формат кода!';
        }
    });

    // --- ЛОГИКА ГОСТЯ ---
    document.getElementById('btn-guest-join').addEventListener('click', async () => {
        const offerCode = document.getElementById('guest-offer-in').trim();
        if (!offerCode) return statusMsg.innerText = 'Вставь код от Хоста!';
        statusMsg.innerText = 'Генерация ответа...';

        try {
            isMyTurn = false; // Гость ждет хода Хоста
            pc = new RTCPeerConnection(rtcConfig);
            pc.ondatachannel = (e) => {
                dataChannel = e.channel;
                setupChannelHandlers();
            };

            let isAnswerGenerated = false;
            const finalizeAnswer = () => {
                if (isAnswerGenerated || !pc.localDescription) return;
                isAnswerGenerated = true;
                const code = btoa(JSON.stringify(pc.localDescription));
                const outBox = document.getElementById('guest-answer-out');
                outBox.style.display = 'block';
                outBox.value = code;
                statusMsg.innerText = 'Отправь этот код Хосту и жди старта!';
            };

            pc.onicecandidate = (e) => { if (!e.candidate) finalizeAnswer(); };

            const offerDesc = JSON.parse(atob(offerCode));
            await pc.setRemoteDescription(offerDesc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            setTimeout(finalizeAnswer, 1500);
        } catch (err) {
            statusMsg.innerText = 'Ошибка чтения кода: ' + err.message;
        }
    });
});

function setupChannelHandlers() {
    dataChannel.onopen = () => {
        launchPhaserScene();
    };

    dataChannel.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (!gameScene) return;

        // Соперник переместил карту на Ринг, в Эффекты или в Сброс
        if (data.type === 'PLAY_CARD') {
            let targetX = 512;
            let targetY = 370;
            if (data.zone === 'effects') { targetX = 140; targetY = 370; }
            if (data.zone === 'discard') { targetX = 902; targetY = 460; }

            createCardVisual(gameScene, targetX, targetY, data.cardData, false);
            
            // Если карта ушла из руки соперника (а не со стола), уменьшаем число его карт
            if (data.fromHand) {
                updateOpponentHandCount(-1);
            }
        } 
        // Соперник взял карту из хардкора
        else if (data.type === 'DRAW_HARDCORE') {
            updateOpponentHandCount(1);
            showNotification(gameScene, 'Соперник взял карту из Хардкора!');
        } 
        // Соперник завершил ход
        else if (data.type === 'END_TURN') {
            isMyTurn = true;
            updateTurnIndicator();
            showNotification(gameScene, 'ТВОЙ ХОД!');
        }
    };

    dataChannel.onclose = () => alert('Соперник отключился от матча!');
}

function sendNetworkData(payload) {
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify(payload));
    }
}
