let pc = null;
let dataChannel = null;
let isMyTurn = false;
let gameScene = null;
let isGameLaunched = false;

const stun1 = new Array('stun', 'l', 'google', 'com').join('.');
const stun2 = new Array('stun', 'cloudflare', 'com').join('.');
const turnHost = new Array('openrelay', 'metered', 'ca').join('.');

const rtcConfig = {
    iceServers: new Array(
        { urls: 'stun:' + stun1 + ':19302' },
        { urls: 'stun:' + stun2 + ':3478' },
        {
            urls: 'turn:' + turnHost + ':80',
            username: 'openrelayproject',
            credential: 'openrelayproject'
        },
        {
            urls: 'turn:' + turnHost + ':443',
            username: 'openrelayproject',
            credential: 'openrelayproject'
        },
        {
            urls: 'turns:' + turnHost + ':443?transport=tcp',
            username: 'openrelayproject',
            credential: 'openrelayproject'
        }
    ),
    iceCandidatePoolSize: 10
};

function cleanCodeString(raw) {
    return String(raw || '').replace(new RegExp('\\s+', 'g'), '');
}

function copyTextToClipboard(elementId, btnElement) {
    const text = document.getElementById(elementId).value;
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
        const oldText = btnElement.innerText;
        btnElement.innerText = 'Готово!';
        btnElement.style.background = '#2e7d32';
        setTimeout(() => { btnElement.innerText = oldText; btnElement.style.background = '#4a5568'; }, 1500);
    });
}

function pasteTextFromClipboard(elementId, statusMsg) {
    navigator.clipboard.readText().then((text) => {
        document.getElementById(elementId).value = cleanCodeString(text);
        if (statusMsg) statusMsg.innerText = 'Код вставлен из буфера!';
    }).catch(() => {
        if (statusMsg) statusMsg.innerText = 'Вставь код вручную через Ctrl+V';
    });
}

function waitForIceGathering(peerConnection) {
    return new Promise((resolve) => {
        if (peerConnection.iceGatheringState === 'complete') return resolve();
        const checkState = () => {
            if (peerConnection.iceGatheringState === 'complete') {
                peerConnection.removeEventListener('icegatheringstatechange', checkState);
                resolve();
            }
        };
        peerConnection.addEventListener('icegatheringstatechange', checkState);
        setTimeout(resolve, 4000);
    });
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

    document.getElementById('btn-copy-offer').addEventListener('click', (e) => copyTextToClipboard('host-offer-out', e.target));
    document.getElementById('btn-copy-answer').addEventListener('click', (e) => copyTextToClipboard('guest-answer-out', e.target));
    document.getElementById('btn-paste-answer').addEventListener('click', () => pasteTextFromClipboard('host-answer-in', statusMsg));
    document.getElementById('btn-paste-offer').addEventListener('click', () => pasteTextFromClipboard('guest-offer-in', statusMsg));

    document.getElementById('btn-create-room').addEventListener('click', async () => {
        try {
            statusMsg.innerText = 'Сбор маршрутов и TURN-ретрансляторов (до 4 сек)...';
            isMyTurn = true;
            isGameLaunched = false;
            if (pc) pc.close();

            pc = new RTCPeerConnection(rtcConfig);
            dataChannel = pc.createDataChannel('wrestling');
            setupChannelHandlers(statusMsg);

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await waitForIceGathering(pc);

            document.getElementById('host-offer-out').value = btoa(JSON.stringify(pc.localDescription));
            document.getElementById('host-answer-block').style.display = 'block';
            statusMsg.innerText = 'Код готов! Нажми «Копировать» и отправь другу.';
        } catch (err) {
            statusMsg.innerText = 'Ошибка создания: ' + err.message;
        }
    });

    document.getElementById('btn-host-connect').addEventListener('click', async () => {
        const answerCode = cleanCodeString(document.getElementById('host-answer-in').value);
        if (!answerCode) { statusMsg.innerText = 'Вставь ответный код друга!'; return; }
        if (!pc || pc.signalingState !== 'have-local-offer') {
            statusMsg.innerText = 'Создай матч заново (нажми кнопку 1).';
            return;
        }
        try {
            statusMsg.innerText = 'Подключение через P2P / TURN...';
            const answerDesc = JSON.parse(atob(answerCode));
            await pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
        } catch (err) {
            statusMsg.innerText = 'Ошибка кода ответа: ' + err.message;
        }
    });

    document.getElementById('btn-guest-join').addEventListener('click', async () => {
        const offerCode = cleanCodeString(document.getElementById('guest-offer-in').value);
        if (!offerCode) { statusMsg.innerText = 'Вставь код от Хоста!'; return; }
        statusMsg.innerText = 'Сбор ответных маршрутов (до 4 сек)...';

        try {
            isMyTurn = false;
            isGameLaunched = false;
            if (pc) pc.close();

            pc = new RTCPeerConnection(rtcConfig);
            pc.ondatachannel = (e) => {
                dataChannel = e.channel;
                setupChannelHandlers(statusMsg);
            };

            const offerDesc = JSON.parse(atob(offerCode));
            await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await waitForIceGathering(pc);

            document.getElementById('guest-answer-block').style.display = 'flex';
            document.getElementById('guest-answer-out').value = btoa(JSON.stringify(pc.localDescription));
            statusMsg.innerText = 'Ответ готов! Нажми «Копировать» и отправь Хосту.';
        } catch (err) {
            statusMsg.innerText = 'Ошибка кода приглашения: ' + err.message;
        }
    });
});

function setupChannelHandlers(statusMsg) {
    pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (statusMsg) statusMsg.innerText = 'Статус сети: ' + state;
        if ((state === 'connected' || state === 'completed') && dataChannel && dataChannel.readyState === 'open') {
            safeLaunchGame(statusMsg);
        }
    };

    if (dataChannel.readyState === 'open') safeLaunchGame(statusMsg);
    else dataChannel.onopen = () => safeLaunchGame(statusMsg);

    dataChannel.onmessage = (event) => {
        const data = JSON.parse(event.data);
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
    };

    dataChannel.onclose = () => alert('Соперник отключился от матча!');
}

function sendNetworkData(payload) {
    if (dataChannel && dataChannel.readyState === 'open') dataChannel.send(JSON.stringify(payload));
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
