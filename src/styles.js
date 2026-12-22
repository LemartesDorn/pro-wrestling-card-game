const WRESTLING_STYLES_LIST = new Array(
    { id: 'luchador', name: 'Luchador', styles: { A: 2, T: 0 } },
    { id: 'high_flyer', name: 'High-Flyer', styles: { A: 1, T: 0, S: 0 } },
    { id: 'technician', name: 'Technician', styles: { A: 0, T: 1, S: 0 } },
    { id: 'all_rounder', name: 'All Rounder', styles: { A: 0, T: 0, P: 0, S: 0 } },
    { id: 'powerhouse', name: 'Powerhouse', styles: { T: 0, P: 1, S: 0 } },
    { id: 'strong_style', name: 'Strong Style', styles: { T: 1, P: 0, S: 0 } },
    { id: 'hardcore', name: 'Hardcore', styles: { A: 0, T: 1, P: 0 } },
    { id: 'submission', name: 'Submission Specialist', styles: { T: 0, S: 1 } },
    { id: 'strongman', name: 'Strongman', styles: { T: 0, P: 2 } }
);

let myCharacterData = { name: 'Игрок 1', styleName: 'Не выбран', styles: {} };
let opponentCharacterData = { name: 'Соперник', styleName: 'Не выбран', styles: {} };
let myStyleSelected = false;
let opponentStyleSelected = false;

function normalizeStyleCode(raw) {
    if (!raw) return null;
    const s = String(raw).trim().toUpperCase();
    if (s.startsWith('A')) return 'A';
    if (s.startsWith('T')) return 'T';
    if (s.startsWith('P')) return 'P';
    if (s.startsWith('S')) return 'S';
    return null;
}

function canWrestlerUseMove(charData, cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return true;
    const moveStyle = normalizeStyleCode(cardData.style);
    if (!moveStyle) return true;
    const allowed = (charData && charData.styles) ? charData.styles : {};
    return allowed[moveStyle] !== undefined;
}

function getStyleDamageBonus(charData, cardData) {
    if (!cardData || cardData.cardCategory !== 'Move') return 0;
    const moveStyle = normalizeStyleCode(cardData.style);
    if (!moveStyle) return 0;
    const allowed = (charData && charData.styles) ? charData.styles : {};
    return Number(allowed[moveStyle]) || 0;
}

function formatCharacterStyles(charData) {
    const allowed = (charData && charData.styles) ? charData.styles : {};
    const keys = Object.keys(allowed);
    if (keys.length === 0) return '-';
    return keys.map(k => (allowed[k] > 0 ? `${k}+${allowed[k]}` : k)).join(', ');
}
