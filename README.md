# Spanish Dialect Road Trip — an interactive game about dialects of Spanish

A mobile-friendly browser game. You road-trip across the Spanish-speaking world and, in each region, have to
understand real dialect features (vosotros, seseo/distinción, /s/ aspiration, yeísmo, regional vocabulary…) to get
through short story encounters and keep the trip going.

**Play:** https://masters126.github.io/SpanishDialectRoadTrip/ (once GitHub Pages is enabled; see below)

## Versions
Every version lives in its own folder and stays playable forever:

| Folder | Contents |
| --- | --- |
| [`v1/`](v1/) | España (centro-norte) → México (centro) → El Caribe (Cuba, Puerto Rico, R. D.). 15 encounters, 26 notebook features. |

Each version saves progress in the browser's localStorage under its own key (`sdrt:v1:save`, `sdrt:v2:save`, …),
so playing a new version never touches an old version's save.

## How to play
- Each region starts with a budget (100). A wrong answer costs 20 and you can try again.
- If you run out, you "call home": the region restarts with a full budget, and everything already in your
  **Cuaderno** (notebook) stays unlocked. There is no game over.
- Top bar: 🗺️ route map · budget · **EN** (English help on/off) · 📓 notebook · ⚙️ settings (IPA on/off, reset).
- Progress is saved automatically after every answer.

## Editing the content (no coding needed)
All text lives in plain JSON files in `v1/content/`:

| File | What it holds |
| --- | --- |
| `route.json` | Region order, intros, starting budget, cost of a wrong answer |
| `features.json` | The notebook entries: each dialect feature with description, examples, IPA, notes |
| `spain.json`, `mexico.json`, `caribbean.json` | The encounters for each region |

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
node tools/validate.mjs v1
```

## Adding a new version
1. Copy the latest folder: `cp -r v1 v2`
2. In `v2/js/state.js`, change `SAVE_KEY` to `'sdrt:v2:save'`.
3. Add v2 to the list in the root `index.html`, point the "¡Jugar!" link at `v2/`, and add a row to the table above.

## Deploying to GitHub Pages
In the repository: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
The site uses only relative paths and has no build step. The `.nojekyll` file tells Pages to serve the files as they are.

## Tech
Plain HTML, CSS and JavaScript modules, with no libraries, no build step and no external requests.
`v1/js/main.js` (screens and flow), `engine.js` (encounters), `state.js` (save/load), `ui.js` (DOM helpers).
