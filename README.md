# ⚽ Anri — Arbitre VAR de CUBE STRIKE RP

Bot WhatsApp incarnant **Anri Teiri** (Blue Lock), arbitre VAR et gestionnaire de la communauté **CUBE STRIKE RP**.
Développée par **EGO ATLAS**. Moteur IA **Groq** + recherche web **Tavily**, session **Upstash** (pas de rescan QR), stickers par émotion, et **tout le règlement Cube Strike intégré à la racine**.

## Ce qu'elle fait
- **Arbitre les duels/matchs** selon le règlement Cube Strike (stats, composites, zones de résultat, gardien, CUB, fautes…).
- **Demande la fiche de chaque joueur avant un duel**, lit les stats, appelle les joueurs par leur **pseudo**.
- **Chronomètre chaque tour** (1v1 = 7 min, 2v2 = 10, 3v3 = 15) et ferme la fenêtre à l'expiration.
- **Rend un debrief** par tour dans le style officiel (Stade → Récit → Décision → CUB & compétences → État du match → prochaine étape).
- **Discute** (chatbot) et **cherche sur le web** (sources).
- Réagit avec un **sticker d'Anri** à chaque message.
- Connaît le règlement : `!regles` ou pose-lui une question précise.

## Commandes d'arbitrage
```
!match 1v1 PseudoA PseudoB   → prépare le match (Anri demande les fiches)
!go                          → lance le Tour 1 (fenêtre de 7 min en 1v1)
!tour                        → tour suivant
!score  /  !etat             → état du match
!possession <pseudo>         → ajuster la possession
!finmatch                    → clôturer
```
Pour l'arbitrage d'un tour : les joueurs postent leurs pavés et **taguent Anri** ; elle tranche d'après les fiches + le règlement.

## Autres commandes
`!menu`, `!regles`, `!whoami`, `!reset`, `!grouphelp` (gestion de groupe : kick, mute, tagall, antilink, warn…).

## Déploiement (Render)
1. Pousse le dossier sur **GitHub**.
2. Render → **New + → Web Service → Docker/Node** (le `render.yaml` fait le reste).
3. Variables secrètes à mettre : `GROQ_API_KEY`, `TAVILY_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.
4. Scanne le QR (une seule fois — ensuite la session est gardée dans Upstash).
5. `!whoami` → récupère ton `@lid` et le lid du bot ; mets ton identifiant dans `OWNER_LIDS`.
6. Passe le bot **admin** du groupe pour les commandes de modération.

> ⚠️ **Deux bots, un seul Upstash ?** Anri et PROTECTOR doivent utiliser des bases Upstash **différentes**, ou au minimum des `SESSION_KEY` distincts (déjà fait : `baileys:session:cubestrike`). L'idéal reste **une base Upstash par bot**.

## Important — portée de l'arbitrage
Anri applique le règlement via l'IA (lecture des pavés, choix des stats, récit, verdict au bon format) et affiche ses tirages. Comme le règlement lui-même le précise, **le staff garde le dernier mot** et valide les décisions sensibles. Pour un calcul 100 % déterministe (composites, d30, CUB, banque) un moteur de règles en code pourra être ajouté plus tard — la base est prête (`assets/cube_strike_rules.md`).

---
_Anri — CUBE STRIKE RP, développée par EGO ATLAS._ ⚽
