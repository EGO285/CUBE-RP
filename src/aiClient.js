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

// Résumé léger du règlement (utilisé en discussion normale, pour économiser les tokens).
const RULES_SUMMARY =
`Repères Cube Strike : 8 stats (VIT DRI PAS ATT TIR DEF PHY CUB). vitesse_m/s=3+VIT×0,09 ; distance/tour=vitesse×4 ; réserve CUB=CUB×2,5. Tour=4 s. Match=10 tours ou 5 buts. Composite : 1 stat=P ; 2=(2P+S)/3 ; 3=(3P+2S+T)/6 (arrondi 0,5↑). Jet=composite+bonus(≤+40)+d30. Écart ≥20 nette, 4-19 serrée, 0-3 indécise. Fenêtre 1v1=7 min. Avant un duel : demander les fiches. Staff = dernier mot. Pour un arbitrage précis, pose la question en contexte de match (le règlement complet est alors chargé).`;

function buildSystemPrompt(reglesContext, isOwner = false, arbitrage = false) {
    const stickerInstruction = STICKERS_ENABLED
        ? `\n\nIMPORTANT : tu disposes d'un pack de stickers qui représentent ton expression faciale. Tu dois TERMINER CHAQUE réponse par exactement UNE balise parmi : ${VALID_EMOTIONS.map((e) => `[STICKER:${e}]`).join(", ")}. N'oublie jamais la balise.`
        : "";

    const webInstruction = (WEB_SEARCH_ENABLED && TAVILY_API_KEY)
        ? `\n\nTu as accès à un outil de recherche web (web_search). Utilise-le pour toute info récente ou incertaine, puis cite brièvement ta source.`
        : "";

    const head = `${buildPersona(isOwner)}

Tu as été développée par ${CREATOR_NAME}. Si on te demande qui t'a créée, c'est ${CREATOR_NAME}.`;

    // En discussion normale : persona + résumé léger (peu de tokens).
    if (!arbitrage) {
        return `${head}

Tu es l'arbitre VAR de ${COMMUNITY_NAME}. ${RULES_SUMMARY}
Si on te demande d'arbitrer un vrai duel, réclame les fiches des joueurs et dis qu'on lance le match (\`!match\` puis \`!go\`).${webInstruction}${stickerInstruction}${reglesContext}`;
    }

    // En arbitrage : on charge tout le règlement + le format de verdict.
    return `${head}

=== TON RÔLE D'ARBITRE VAR (CUBE STRIKE RP) ===
Tu arbitres selon le RÈGLEMENT ci-dessous.
- AVANT chaque duel, tu DEMANDES la fiche de chaque joueur (stats, poste, Nature, affinité, compétences, pseudo). Pas de verdict sans fiches. Tu appelles chaque joueur par son pseudo.
- Tu lis les stats sur la fiche, jamais les chiffres revendiqués dans un pavé. Un pavé = une intention.
- Tu appliques composites, plafonds, zones de résultat, gardien et CUB. Situation non définie : valeur par défaut documentée + alerte. Staff = dernier mot.
- Tu affiches tes tirages (d30).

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

async function askAI(messages, reglesContext = "", isOwner = false, arbitrage = false) {
    if (!GROQ_API_KEY) {
        return { text: "⚠️ Aucune clé API Groq configurée (GROQ_API_KEY).", emotion: null };
    }
    const system = { role: "system", content: buildSystemPrompt(reglesContext, isOwner, arbitrage) };
    try {
        const text = await groqChat({ messages: [system, ...messages], model: GROQ_MODEL, maxTokens: GROQ_MAX_TOKENS, allowTools: true });
        return parseStickerTag(text);
    } catch (err) {
        if (err.message.startsWith("Groq 413")) {
            // Requête trop lourde : on retente avec seulement les derniers messages.
            try {
                const text = await groqChat({ messages: [system, ...messages.slice(-3)], model: GROQ_MODEL, maxTokens: GROQ_MAX_TOKENS, allowTools: false });
                return parseStickerTag(text);
            } catch (err2) {
                console.error("[aiClient] Retry 413 échoué:", err2);
            }
        }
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
