const STYLE_NAMES_RU = {
    A: 'Acrobatic (A)',
    T: 'Technical (T)',
    P: 'Power (P)',
    S: 'Submission (S)'
};

let myCharacterData = { name: 'Рестлер 1', styleName: 'All-Rounder', styles: { A: 1, T: 1, P: 0, S: 0 } };
let opponentCharacterData = { name: 'Рестлер 2', styleName: 'Luchador', styles: { A: 2, T: 0 } };

function normalizeStyleCode(raw) {
    if (!raw) return null;
    const s = String(raw).trim().toUpperCase();
    if (s.startsWith('A')) return 'A';
    if (s.startsWith('T')) return 'T';
    if (s.startsWith('P')) return 'P';
    if (s.startsWith('S')) return 'S';
    return null;
}

// Проверка: может ли персонаж провести этот приём
function canWrestlerUseMove(charData, cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return true;
    const moveStyle = normalizeStyleCode(cardData.style);
    if (!moveStyle) return true; // Приёмы без стиля (например, будущие Signature) доступны всем
    const allowed = (charData && charData.styles) ? charData.styles : {};
    return allowed[moveStyle] !== undefined;
}

// Получение числового бонуса к урону от стиля персонажа
function getStyleDamageBonus(charData, cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return 0;
    const moveStyle = normalizeStyleCode(cardData.style);
    if (!moveStyle) return 0;
    const allowed = (charData && charData.styles) ? charData.styles : {};
    return Number(allowed[moveStyle]) || 0;
}

// Форматирование списка стилей для карточки персонажа (например: "A+2, T")
function formatCharacterStyles(charData) {
    const allowed = (charData && charData.styles) ? charData.styles : {};
    const keys = Object.keys(allowed);
    if (keys.length === 0) return '-';
    return keys.map(k => (allowed[k] > 0 ? `${k}+${allowed[k]}` : k)).join(', ');
}
