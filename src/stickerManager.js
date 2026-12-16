const fs = require("fs");
const path = require("path");
const { STICKERS_ENABLED, STICKER_PROBABILITY } = require("./config");

const STICKERS_DIR = path.join(__dirname, "..", "assets", "stickers");
const F = (n) => `clean_s${n}.webp`;

// Catalogue émotionnel d'Anri Teiri (30 stickers). Clés choisies pour un arbitre analytique.
const STICKER_CATALOG = {
    neutre:       [F("00"), F("14"), F("16")],
    determinee:   [F("10"), F("22")],
    intense:      [F("11")],
    surprise:     [F("03"), F("27")],
    choc:         [F("06"), F("12"), F("13")],
    panique:      [F("01")],
    agacee:       [F("02")],
    reflexion:    [F("05"), F("09"), F("07")],
    analyse:      [F("17"), F("08")],
    enthousiaste: [F("04"), F("21")],
    contente:     [F("19"), F("20"), F("24")],
    fiere:        [F("15"), F("25")],
    annonce:      [F("18")],
    inquiete:     [F("23")],
    triste:       [F("26"), F("28")],
    colere:       [F("29")],
};

const VALID_EMOTIONS = Object.keys(STICKER_CATALOG);
const lastStickerByChat = new Map();

function pickStickerBuffer(emotion, chatId) {
    if (!STICKERS_ENABLED) return null;
    if (Math.random() > STICKER_PROBABILITY) return null;

    let key = emotion && STICKER_CATALOG[emotion] ? emotion : "neutre";
    let candidates = STICKER_CATALOG[key].filter((f) => fs.existsSync(path.join(STICKERS_DIR, f)));
    if (!candidates.length) {
        candidates = Object.values(STICKER_CATALOG).flat().filter((f) => fs.existsSync(path.join(STICKERS_DIR, f)));
    }
    if (!candidates.length) return null;

    const lastUsed = lastStickerByChat.get(chatId);
    const pool = candidates.length > 1 ? candidates.filter((f) => f !== lastUsed) : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    lastStickerByChat.set(chatId, chosen);
    return fs.readFileSync(path.join(STICKERS_DIR, chosen));
}

module.exports = { STICKER_CATALOG, VALID_EMOTIONS, pickStickerBuffer };
