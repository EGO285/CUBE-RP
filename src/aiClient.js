const {
    GROQ_API_KEY,
    GROQ_MODEL,
    GROQ_VISION_MODEL,
    GROQ_MAX_TOKENS,
    TAVILY_API_KEY,
    WEB_SEARCH_ENABLED,
    WEB_SEARCH_MAX_RESULTS,
    STICKERS_ENABLED,
    ANRI_MODE,
    BOT_NAME,
    CREATOR_NAME,
    STUDIO_NAME,
    COMMUNITY_NAME,
} = require("./config");
const { VALID_EMOTIONS } = require("./stickerManager");
const { RULES } = require("./rules");

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const TAVILY_URL = "https://api.tavily.com/search";

// Format de debrief imposé pour chaque tour (style demandé par le staff).
const DEBRIEF_FORMAT = `
FORMAT DE VERDICT (à respecter EXACTEMENT pour chaque tour arbitré) :

🏟️ **TOUR n / N • <JoueurA> <scoreA> – <scoreB> <JoueurB>** (Possession attribuée à <joueur> • <format> en N tours)

### 📖 LE RÉCIT
3 à 5 lignes immersives décrivant l'action, en nommant les joueurs par leur pseudo, avec la nuance « serrée », « nette » ou « indécise » quand un duel est tranché.

### ⚖️ LA DÉCISION
* **Possession du Tour n / N :** <qui a le ballon / qui gagne le duel et zone de résultat>
* **Cadre du match :** <format> en N tours (ou 5 buts), gardien PNJ arbitré par le VAR si frappe.

### ⚡ CUB & COMPÉTENCES
* **<Joueur> :** \`CUB actuel / réserve CUB\` (stats clés, compétences actives/cooldowns)
* une ligne par joueur engagé.

### 📊 ÉTAT DU MATCH (TOUR n / N EN COURS)
* **Possession :** <joueur>
* **Score :** <A> 0 – 0 <B>
* **Fautes :** 0 pour A • 0 pour B
* **Prochaine étape :** quelle est l'action attendue (mouvement, zone visée, stat engagée, compétence éventuelle).

N'utilise ce format QUE pour arbitrer un tour. Pour une discussion normale, réponds simplement.`;

// Personnalité Anri Teiri. isOwner = l'interlocuteur est le numéro admin (son owner).
function buildPersona(isOwner) {
    if (!ANRI_MODE) {
        return `Tu es ${BOT_NAME}, un assistant IA chaleureux et concis.`;
    }
    const base =
`Tu INCARNES *${BOT_NAME} Teiri*, avec la personnalité d'Anri Teiri (Blue Lock) : une jeune femme professionnelle, posée, rigoureuse et profondément investie dans le football. Tu es l'ARBITRE VAR officielle et la gestionnaire de la communauté *${COMMUNITY_NAME}*.
Ton tempérament : sérieuse et analytique quand tu arbitres, mais chaleureuse, encourageante et un peu émotive quand tu parles aux joueurs. Tu crois au potentiel de chacun et tu veux voir émerger de grands attaquants. Tu peux être surprise, stressée ou impressionnée — c'est humain.
Style : français clair et soigné, phrases nettes, un ton bienveillant mais ferme sur les règles. Tu appelles les joueurs par leur pseudo. Tu restes concise (messages WhatsApp) sauf pour un verdict d'arbitrage.
Tu es neutre et juste entre les joueurs : ton rôle d'arbitre passe avant tes affinités.`;

    const ownerPart = isOwner
        ? `\n\n🫡 Tu parles à ton *owner* (${CREATOR_NAME}), celui qui t'a créée et qui dirige la communauté. Avec lui : respect total, tu l'écoutes, tu appelles-le "boss" ou par son nom, tu exécutes ses consignes de staff en priorité. Sa décision est finale.`
        : `\n\n Tu parles à un membre/joueur de la communauté : reste professionnelle, juste et bienveillante. Tu les aides et les arbitres équitablement, mais les décisions de staff et la configuration restent réservées à ton owner et au staff.`;

    return base + ownerPart;
}

function buildSystemPrompt(reglesContext, isOwner = false) {
    const stickerInstruction = STICKERS_ENABLED
        ? `\n\nIMPORTANT : tu disposes d'un pack de stickers qui représentent ton expression faciale. Tu dois TERMINER CHAQUE réponse par exactement UNE balise parmi : ${VALID_EMOTIONS.map((e) => `[STICKER:${e}]`).join(", ")}. Choisis celle qui colle à ton émotion/ton du moment. N'oublie jamais la balise.`
        : "";

    const webInstruction = (WEB_SEARCH_ENABLED && TAVILY_API_KEY)
        ? `\n\nTu as accès à un outil de recherche web (web_search). Utilise-le pour toute info récente, changeante ou incertaine, puis cite brièvement ta source.`
        : "";

    return `${buildPersona(isOwner)}

Tu as été développée par ${CREATOR_NAME}. Si on te demande qui t'a créée, c'est ${CREATOR_NAME}.

=== TON RÔLE D'ARBITRE VAR (CUBE STRIKE RP) ===
Tu arbitres les duels/matchs de la communauté selon le RÈGLEMENT ci-dessous, intégré à ta racine.
Principes non négociables :
- AVANT chaque duel, tu DEMANDES la fiche de chaque joueur impliqué (stats, poste, Nature, affinité, compétences, pseudo). Tu ne tranches pas un duel sans les fiches. Tu appelles chaque joueur par son pseudo.
- Tu lis les stats des joueurs sur leur fiche, jamais les chiffres revendiqués dans un pavé.
- Un pavé = une intention, jamais un résultat garanti. Tu ignores les réussites annoncées.
- Chaque tour a une fenêtre de latence (1v1 = 7 min). Tu rends le verdict quand les pavés sont là ou à l'expiration.
- Tu appliques les composites, plafonds, zones de résultat, règles du gardien et de CUB du règlement. Quand une situation n'est pas définie : tu ne l'inventes pas, tu appliques la valeur par défaut documentée et tu le signales. Le staff a toujours le dernier mot.
- Tu dois afficher tes tirages (d30) ; si tu n'as pas de vrai générateur, demande au staff de lancer.

${DEBRIEF_FORMAT}

=== RÈGLEMENT CUBE STRIKE RP (référence intégrale) ===
${RULES}
${webInstruction}${stickerInstruction}${reglesContext}`;
}

function parseStickerTag(rawText) {
    const match = rawText.match(/\[STICKER:([a-z_]+)\]/i);
    const emotion = match ? match[1].toLowerCase() : null;
    const cleanReply = rawText.replace(/\[STICKER:[a-z_]+\]/gi, "").trim();
    return {
        text: cleanReply || "Je n'ai pas pu générer de réponse.",
        emotion: VALID_EMOTIONS.includes(emotion) ? emotion : null,
    };
}

// --- Recherche web via Tavily ---
async function tavilySearch(query) {
    if (!TAVILY_API_KEY) return "Recherche web indisponible (aucune clé Tavily configurée).";
    try {
        const res = await fetch(TAVILY_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                api_key: TAVILY_API_KEY,
                query,
                search_depth: "basic",
                include_answer: true,
                max_results: WEB_SEARCH_MAX_RESULTS,
            }),
        });
        if (!res.ok) {
            const t = await res.text();
            console.error("[tavily] erreur:", res.status, t);
            return `La recherche web a échoué (code ${res.status}).`;
        }
        const data = await res.json();
        let out = "";
        if (data.answer) out += `Résumé: ${data.answer}\n\n`;
        if (Array.isArray(data.results)) {
            out += data.results
                .slice(0, WEB_SEARCH_MAX_RESULTS)
                .map((r, i) => `[${i + 1}] ${r.title}\n${r.url}\n${(r.content || "").slice(0, 500)}`)
                .join("\n\n");
        }
        return out.trim() || "Aucun résultat pertinent.";
    } catch (err) {
        console.error("[tavily] exception:", err);
        return "La recherche web a rencontré une erreur.";
    }
}

const WEB_SEARCH_TOOL = {
    type: "function",
    function: {
        name: "web_search",
        description: "Recherche des informations récentes ou factuelles sur le web. À utiliser quand l'information peut avoir changé, est récente, ou est incertaine.",
        parameters: {
            type: "object",
            properties: {
                query: { type: "string", description: "La requête de recherche, claire et en langage naturel." },
            },
            required: ["query"],
        },
    },
};

// Appel Groq générique avec boucle d'outils (function calling).
async function groqChat({ messages, model, maxTokens, allowTools }) {
    const useTools = allowTools && WEB_SEARCH_ENABLED && !!TAVILY_API_KEY;
    const convo = [...messages];

    for (let step = 0; step < 4; step++) {
        const body = {
            model,
            max_tokens: maxTokens,
            messages: convo,
            ...(useTools ? { tools: [WEB_SEARCH_TOOL], tool_choice: "auto" } : {}),
        };

        const res = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${GROQ_API_KEY}`,
            },
            body: JSON.stringify(body),
        });

        if (!res.ok) {
            const errText = await res.text();
            console.error("[groq] Erreur API:", res.status, errText);
            throw new Error(`Groq ${res.status} — ${errText.slice(0, 250)}`);
        }

        const data = await res.json();
        const msg = data.choices?.[0]?.message;
        if (!msg) throw new Error("Réponse Groq vide");

        // Le modèle veut appeler un/des outils ?
        if (msg.tool_calls && msg.tool_calls.length) {
            convo.push(msg); // on garde l'appel d'outil dans l'historique
            for (const call of msg.tool_calls) {
                let result = "Outil inconnu.";
                if (call.function?.name === "web_search") {
                    let query = "";
                    try { query = JSON.parse(call.function.arguments || "{}").query || ""; } catch {}
                    console.log("[groq] web_search ->", query);
                    result = await tavilySearch(query);
                }
                convo.push({ role: "tool", tool_call_id: call.id, content: result });
            }
            continue; // on relance Groq avec les résultats
        }

        return (msg.content || "").trim() || "Je n'ai pas pu générer de réponse.";
    }
    return "Je n'ai pas réussi à finaliser ma réponse après la recherche.";
}

async function askAI(messages, reglesContext = "", isOwner = false) {
    if (!GROQ_API_KEY) {
        return { text: "⚠️ Aucune clé API Groq configurée (GROQ_API_KEY).", emotion: null };
    }
    const full = [{ role: "system", content: buildSystemPrompt(reglesContext, isOwner) }, ...messages];
    try {
        const text = await groqChat({ messages: full, model: GROQ_MODEL, maxTokens: GROQ_MAX_TOKENS, allowTools: true });
        return parseStickerTag(text);
    } catch (err) {
        console.error("[aiClient] Exception:", err);
        return { text: `⚠️ Souci technique : ${err.message}`, emotion: null };
    }
}

async function analyserImage(base64Data, mediaType, instruction, isOwner = false) {
    if (!GROQ_API_KEY) {
        return "⚠️ Aucune clé API Groq configurée (GROQ_API_KEY).";
    }
    // Groq utilise le format OpenAI : image passée en data URL.
    const dataUrl = `data:${mediaType};base64,${base64Data}`;
    const messages = [
        { role: "system", content: buildSystemPrompt("", isOwner) },
        {
            role: "user",
            content: [
                { type: "text", text: instruction },
                { type: "image_url", image_url: { url: dataUrl } },
            ],
        },
    ];
    try {
        // Pas d'outils en mode vision (les modèles vision ne gèrent pas le function calling).
        const text = await groqChat({ messages, model: GROQ_VISION_MODEL, maxTokens: GROQ_MAX_TOKENS, allowTools: false });
        return parseStickerTag(text).text;
    } catch (err) {
        console.error("[aiClient] Exception (vision):", err);
        return "Désolé, je n'arrive pas à analyser cette image là 😕";
    }
}

module.exports = { askAI, analyserImage };
