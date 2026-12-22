let pc = null;
let dataChannel = null;
let isMyTurn = false;
let gameScene = null;
let isGameLaunched = false;

// Сборка адресов нескольких надежных STUN-серверов для пробития NAT между разными сетями
const stun1 = ['stun', 'l', 'google', 'com'].join('.');
const stun2 = ['stun', 'cloudflare', 'com'].join('.');
const stun3 = ['global', 'stun', 'twilio', 'com'].join('.');

const rtcConfig = {
    iceServers: [
        { urls: 'stun:' + stun1 + ':19302' },
        { urls: 'stun:' + stun2 + ':3478' },
        { urls: 'stun:' + stun3 + ':3478' }
    ]
};

// Очистка строки от пробелов и переносов строк, которые добавляют мессенджеры
function cleanCodeString(raw) {
    return String(raw || '').replace(/[\s\r\n]+/g, '');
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
        if (statusMsg) statusMsg.innerText = 'Разреши доступ к буферу или вставь через Ctrl+V';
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
        setTimeout(resolve, 3500);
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

    // --- ЛОГИКА ХОСТА ---
    document.getElementById('btn-create-room').addEventListener('click', async () => {
        try {
            statusMsg.innerText = 'Сбор сетевых маршрутов (до 3.5 сек)...';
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
            statusMsg.innerText = 'Код готов! Нажми «Копировать» и отправь другу (не обновляй страницу).';
        } catch (err) {
            statusMsg.innerText = 'Ошибка создания: ' + err.message;
        }
    });

    document.getElementById('btn-host-connect').addEventListener('click', async () => {
        const answerCode = cleanCodeString(document.getElementById('host-answer-in').value);
        if (!answerCode) return statusMsg.innerText = 'Вставь ответный код друга!';
        if (!pc) return statusMsg.innerText = 'Сначала нажми «1. Создать матч (Хост)»!';
        if (pc.signalingState !== 'have-local-offer') {
            return statusMsg.innerText = 'Соединение уже обрабатывается или устарело. Создай матч заново.';
        }

        try {
            statusMsg.innerText = 'Установка прямого P2P-соединения...';
            const answerDesc = JSON.parse(atob(answerCode));
            if (answerDesc.type !== 'answer') {
                return statusMsg.innerText = 'Ошибка: ты вставил код приглашения вместо кода ответа!';
            }
            await pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
        } catch (err) {
            statusMsg.innerText = 'Ошибка кода ответа: ' + err.message;
        }
    });

    // --- ЛОГИКА ГОСТЯ ---
    document.getElementById('btn-guest-join').addEventListener('click', async () => {
        const offerCode = cleanCodeString(document.getElementById('guest-offer-in').value);
        if (!offerCode) return statusMsg.innerText = 'Вставь код от Хоста!';
        statusMsg.innerText = 'Обработка приглашения (до 3.5 сек)...';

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
            if (offerDesc.type !== 'offer') {
                return statusMsg.innerText = 'Ошибка: это не код приглашения Хоста!';
            }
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
        if (statusMsg) {
            if (state === 'failed') {
                statusMsg.innerText = 'Ошибка P2P (failed): жёсткий NAT у одного из игроков. Попробуйте поменяться ролями (Хост/Гость).';
            } else {
                statusMsg.innerText = 'Статус P2P: ' + state;
            }
        }
        if ((state === 'connected' || state === 'completed') && dataChannel && dataChannel.readyState === 'open') {
            safeLaunchGame(statusMsg);
        }
    };

    if (dataChannel.readyState === 'open') {
        safeLaunchGame(statusMsg);
    } else {
        dataChannel.onopen = () => safeLaunchGame(statusMsg);
    }

    dataChannel.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (!gameScene) return;

        if (data.type === 'ATTACK_DECLARED') {
            const cardObj = createCardVisual(gameScene, 512, 370, data.cardData, false);
            addCardToRing(cardObj);
            playCardShowcaseAnimation(gameScene, data.cardData, () => {
                if (data.cardData.cardCategory === 'Move') {
                    openDefenseModal(gameScene, data.cardData);
                }
            });
        } else if (data.type === 'REMOVE_FINISHERS_FROM_RING') {
            removeFinishersFromRing();
        }

        } else if (data.type === 'DEFENSE_RESPONSE') {
            if (data.discardedCard) {
                discardPileData.push(data.discardedCard);
                updateDiscardText();
            }
            if (pendingAttackCard) {
                resolveAttackOnAttackerSide(pendingAttackCard, data.blocked);
            }
        } else if (data.type === 'SYNC_STATE') {
            opponentState = data.senderState;
            playerState = data.receiverState;
            opponentHandCount = data.senderHandCount;
            if (data.discardPile) {
                discardPileData = data.discardPile;
                updateDiscardText();
            }
            updateAllUI();
        } else if (data.type === 'END_TURN') {
            clearRingToDiscard();
            isMyTurn = true;
            canAttemptPin = false;
            canAttemptFinisherPin = false;
            pinAttemptedThisTurn = false;
            drawMovesToFive();
            updateAllUI();
            showNotification(gameScene, 'ТВОЙ ХОД! Добор до 5 карт.');
        } else if (data.type === 'LOG_EVENT') {
            if (data.addToLog) addBattleLog(`[Соперник] ${data.msg}`, false);
        } else if (data.type === 'KO_NO_DQ_PENALTY') {
            playerHand.forEach(c => discardPileData.push(c));
            playerHand = [];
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
    if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify(payload));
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
