// Charge le règlement Cube Strike RP (à la racine du comportement du bot).
const fs = require("fs");
const path = require("path");

let RULES = "";
try {
    RULES = fs.readFileSync(path.join(__dirname, "..", "assets", "cube_strike_rules.md"), "utf8");
} catch (e) {
    RULES = "(Règlement Cube Strike introuvable — préviens le staff.)";
    console.error("[rules] chargement échoué:", e.message);
}

module.exports = { RULES };
