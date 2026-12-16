// ============================================================
//  Moteur de match léger + chronomètre de tour (Cube Strike RP)
//  Anri — arbitre VAR. Powered by EGO ATLAS
// ============================================================
const {
    PREFIX, BOT_NAME,
    TOUR_MINUTES_1V1, TOUR_MINUTES_2V2, TOUR_MINUTES_3V3,
} = require("./config");

// État des matchs en mémoire, par groupe.
const matches = new Map();

function tourMinutes(format) {
    if (format === "2v2") return TOUR_MINUTES_2V2;
    if (format === "3v3") return TOUR_MINUTES_3V3;
    return TOUR_MINUTES_1V1;
}

function scoreLine(m) {
    return `${m.players.join(" & ") || "Équipe A"}  ${m.scoreA} – ${m.scoreB}  ${m.playersB.join(" & ") || "Équipe B"}`;
}

// Renvoie true si une commande de match a été traitée.
async function handleMatchCommand(ctx) {
    const { sock, chatId, text, msg } = ctx;
    const body = (text || "").trim();
    if (!body.startsWith(PREFIX)) return false;
    const parts = body.slice(PREFIX.length).trim().split(/\s+/);
    const cmd = (parts.shift() || "").toLowerCase();
    const args = parts;
    const reply = (t) => sock.sendMessage(chatId, { text: t }, { quoted: msg });

    const MATCH_CMDS = new Set(["match", "tour", "go", "score", "etat", "état", "finmatch", "fin", "possession"]);
    if (!MATCH_CMDS.has(cmd)) return false;

    // ---------- CRÉER UN MATCH ----------
    if (cmd === "match") {
        const format = (args[0] || "1v1").toLowerCase();
        if (!["1v1", "2v2", "3v3"].includes(format)) {
            await reply(`⚠️ Format invalide. Ex : \`${PREFIX}match 1v1 PseudoA PseudoB\``);
            return true;
        }
        const noms = args.slice(1);
        const perSide = format === "1v1" ? 1 : format === "2v2" ? 2 : 3;
        const players = noms.slice(0, perSide);
        const playersB = noms.slice(perSide, perSide * 2);
        matches.set(chatId, {
            format, maxTours: 10, tour: 0,
            players, playersB, scoreA: 0, scoreB: 0,
            possession: null, timer: null, deadline: null,
        });
        const liste = [...players, ...playersB].filter(Boolean).map((p) => `• ${p}`).join("\n") || "(à préciser)";
        await reply(
            `🏟️ *Nouveau match ${format.toUpperCase()} — ${BOT_NAME} arbitre*\n\n` +
            `Joueurs :\n${liste}\n\n` +
            `📋 *Avant de lancer*, envoyez-moi la *fiche de chaque joueur* (stats, poste, Nature, affinité, compétences, pseudo). ` +
            `Je ne peux pas arbitrer un duel sans les fiches.\n\n` +
            `Quand tout est prêt : \`${PREFIX}go\` pour démarrer le Tour 1 (fenêtre de ${tourMinutes(format)} min).`);
        return true;
    }

    const m = matches.get(chatId);

    // ---------- DÉMARRER / TOUR SUIVANT ----------
    if (cmd === "go" || cmd === "tour") {
        if (!m) { await reply(`⚠️ Aucun match en cours. Crée-en un : \`${PREFIX}match 1v1 A B\``); return true; }
        if (m.tour >= m.maxTours) { await reply(`🏁 Le match a atteint ${m.maxTours} tours. Clôture avec \`${PREFIX}finmatch\`.`); return true; }
        m.tour += 1;
        const mins = tourMinutes(m.format);
        m.deadline = Date.now() + mins * 60000;
        if (m.timer) clearTimeout(m.timer);
        m.timer = setTimeout(() => {
            sock.sendMessage(chatId, { text:
                `⏱️ *Fin de la fenêtre du Tour ${m.tour}/${m.maxTours}* (${mins} min écoulées).\n` +
                `Les pavés postés hors délai ne comptent pas. Je rends mon verdict. 🧮` }).catch(() => {});
            m.timer = null;
        }, mins * 60000);
        matches.set(chatId, m);
        await reply(
            `🏟️ *TOUR ${m.tour}/${m.maxTours}* — ${m.format.toUpperCase()}\n` +
            `${scoreLine(m)}\n\n` +
            `⏱️ Fenêtre de *${mins} minutes* ouverte. Postez vos pavés (intention, déplacement, zone, stat engagée, compétence éventuelle).\n` +
            `Taguez-moi avec vos pavés pour que je tranche. GO !`);
        return true;
    }

    // ---------- SCORE / ÉTAT ----------
    if (cmd === "score" || cmd === "etat" || cmd === "état") {
        if (!m) { await reply("⚠️ Aucun match en cours."); return true; }
        const reste = m.deadline ? Math.max(0, Math.round((m.deadline - Date.now()) / 1000)) : 0;
        await reply(
            `📊 *ÉTAT DU MATCH*\n` +
            `Format : ${m.format.toUpperCase()}\n` +
            `Tour : ${m.tour}/${m.maxTours}\n` +
            `Score : ${scoreLine(m)}\n` +
            `Possession : ${m.possession || "—"}\n` +
            (m.timer ? `⏱️ Fenêtre en cours : ~${Math.floor(reste / 60)}m ${reste % 60}s restantes` : `⏸️ Pas de fenêtre ouverte`));
        return true;
    }

    // ---------- POSSESSION (staff ajuste) ----------
    if (cmd === "possession") {
        if (!m) { await reply("⚠️ Aucun match en cours."); return true; }
        m.possession = args.join(" ") || m.possession;
        matches.set(chatId, m);
        await reply(`🔁 Possession : *${m.possession}*`);
        return true;
    }

    // ---------- FIN ----------
    if (cmd === "finmatch" || cmd === "fin") {
        if (!m) { await reply("⚠️ Aucun match en cours."); return true; }
        if (m.timer) clearTimeout(m.timer);
        matches.delete(chatId);
        await reply(`🏁 *Match terminé.*\nScore final : ${scoreLine(m)}\nBeau jeu à tous. 👏`);
        return true;
    }

    return false;
}

// Permet à l'arbitrage IA de connaître le contexte du match courant.
function getMatch(chatId) { return matches.get(chatId) || null; }

module.exports = { handleMatchCommand, getMatch };
