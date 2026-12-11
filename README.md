# Spanish Dialect Road Trip — an interactive game about dialects of Spanish

A mobile-friendly browser game. You road-trip across the Spanish-speaking world and, in each region, have to
understand real dialect features (vosotros, seseo/distinción, /s/ aspiration, yeísmo, regional vocabulary…) to get
through short story encounters and keep the trip going.

**Play:** https://masters126.github.io/SpanishDialectRoadTrip/ (once GitHub Pages is enabled; see below)

## Versions
Every version lives in its own folder and stays playable forever:

| Folder | Contents |
| --- | --- |
| [`v2/`](v2/) | **Latest.** v1 plus game feel: money you earn and spend, streaks, 1–3 stars, chat-style dialogue with characters, a timed minigame at the end of each region, passport stamps, a souvenir shop with power-ups, achievements, sound effects and an arcade "Modo detective". |
| [`v1/`](v1/) | MVP: España (centro-norte) → México (centro) → El Caribe (Cuba, Puerto Rico, R. D.). 15 encounters, 26 notebook features. |

Each version saves progress in the browser's localStorage under its own key (`sdrt:v1:save`, `sdrt:v2:save`, …),
so playing a new version never touches an old version's save.

## How to play (v2)
- **Money 💰:** start with 100. A right answer earns 10. Getting it on the first try builds a **streak 🔥**, which adds
  +5 per level (up to +15). A wrong answer costs 20 and resets the streak. Each encounter gives 1–3 **stars**.
- **Run out of money?** You "call home", get 60, and carry on where you were. There is no game over.
- **End-of-region challenge:** each region finishes with a timed minigame. Mistakes cost seconds.
  - Spain: *¿Con [θ] o con [s]?*
  - Mexico: *Traductor de bolsillo*, matching Spain words to Mexico words.
  - Caribbean: *Detective de dialectos*, which region is this sentence from?
- **Passport stamp + shop:** after the challenge you get a stamp and visit a souvenir shop. Buy
  🧭 *Guía de bolsillo* (crosses out a wrong answer) or 🛟 *Seguro de viaje* (your next mistake is free), or
  collectible souvenirs for your 🧳 suitcase.
- **Achievements** 🏅 and an endless **Modo detective** (60 s, high score) unlock as you play.
- Top bar: 🗺️ route map · 💰 money and 🔥 streak · **EN** (English help) · 📓 notebook · 🧳 suitcase (items, souvenirs,
  achievements, ⚙️ settings: sound, IPA, reset).
- Progress is saved automatically.

## Editing the content (no coding needed)
All text lives in plain JSON files in each version's `content/` folder (e.g. `v2/content/`):

| File | What it holds |
| --- | --- |
| `route.json` | Region order, intros, money rules (reward, cost, streak bonus), character avatars, each region's minigame |
| `features.json` | The notebook entries: each dialect feature with description, examples, IPA, notes |
| `spain.json`, `mexico.json`, `caribbean.json` | The encounters for each region |
| `minigames.json` (v2) | The minigames: `sort` games (items + categories) and `match` games (word pairs) |
| `shop.json` (v2) | Power-ups and souvenirs with prices |

You can edit them directly on GitHub (pencil icon). A few rules:
- Keep the quotes and commas valid JSON. Run `node tools/validate.mjs` (or just open the game) to check.
- `*asterisks*` make text italic, e.g. `"Se usa *vosotros*."` No other formatting is interpreted.
- Every item has `"reviewed": false` until a human has checked it. Change it to `true` once you've checked it.

### Encounter fields
```jsonc
{
  "id": "es-02-terraza",            // unique id
  "place": "La Habana, Cuba",       // optional: overrides the region's place name in the header
  "title": "En la terraza",
  "setting_es": "...", "setting_en": "...",
  "features": ["vosotros"],         // notebook entries unlocked when solved (ids from features.json)
  "lines": [                        // what the locals say
    { "speaker": "Camarero",        // "Tú" is shown as the player's own bubble
      "text": "¿Qué *vais* a tomar?",
      "hint": "…",                  // optional "👂 sounds like" line, always shown
      "ipa": "[ˈke βajs a toˈmaɾ]",  // optional, shown when IPA is on
      "en": "What are you having?" }  // optional, shown when English help is on
  ],
  "question": {
    "type": "respond | interpret | identify",
    "prompt_es": "...", "prompt_en": "...",
    "options": [                    // shown in random order; exactly one has "correct": true
      { "text": "...", "en": "...", "correct": true, "feedback_es": "...", "feedback_en": "..." }
    ]
  },
  "explanation_es": "...", "explanation_en": "...",   // shown after the right answer
  "reviewed": false
}
```

### Review mode
Open the game with `?dev` at the end of the address (e.g. `…/v1/?dev`). The title screen then shows how many items
are still `reviewed: false`, and **Revisar contenido** lets you play any encounter directly without spending budget
or changing your save. In review mode the notebook shows every entry.

## Running locally
The game loads its JSON with `fetch`, so it needs to be served over HTTP (opening `index.html` as a file won't work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/ and check the content with:

```bash
node tools/validate.mjs v2
```

## Adding a new version
1. Copy the latest folder: `cp -r v2 v3`
2. In `v3/js/state.js`, change `SAVE_KEY` to `'sdrt:v3:save'`.
3. Add v3 to the list in the root `index.html`, point the "¡Jugar!" link at `v3/`, and add a row to the table above.

## Deploying to GitHub Pages
In the repository: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
The site uses only relative paths and has no build step. The `.nojekyll` file tells Pages to serve the files as they are.

## Tech
Plain HTML, CSS and JavaScript modules, with no libraries, no build step and no external requests.
`main.js` (screens and flow), `engine.js` (encounters), `state.js` (save/load), `ui.js` (DOM helpers), and in v2
`minigames.js` (timed games) and `fx.js` (synthesized sound effects, confetti and other animations, with no audio files).
Animations respect the device's "reduce motion" setting.
