// Boot, screen router and game flow.
import * as store from './state.js';
import { h, fmt, bi, mount } from './ui.js';
import { renderEncounter, clearSession } from './engine.js';

const DEV = new URLSearchParams(location.search).has('dev');

let route, features, state;
let currentScreen = () => {};

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function boot() {
  try {
    route = await getJSON('content/route.json');
    features = (await getJSON('content/features.json')).features;
    for (const r of route.regions) {
      r.encounters = (await getJSON(`content/${r.file}`)).encounters;
    }
  } catch (err) {
    mount(h('div', { class: 'card' },
      h('h2', {}, 'No se pudo cargar el juego'),
      h('p', {}, String(err.message || err)),
      h('p', { class: 'muted' }, 'If you opened the file directly, serve the folder over HTTP (e.g. python3 -m http.server).')));
    return;
  }
  state = store.load(route.startBudget);
  wireTopbar();
  show(titleScreen);
}

// ---------- helpers ----------
const S = () => state.settings;
const region = () => route.regions[state.regionIndex];
const feature = (id) => features.find((f) => f.id === id);
function persist() { store.save(state); updateTopbar(); }

function show(screenFn, ...args) {
  currentScreen = () => screenFn(...args);
  currentScreen();
  updateTopbar();
}

// ---------- top bar ----------
function wireTopbar() {
  document.getElementById('btn-home').onclick = () => show(mapScreen);
  document.getElementById('btn-notebook').onclick = () => openOverlay(notebookScreen);
  document.getElementById('btn-settings').onclick = () => openOverlay(settingsScreen);
  document.getElementById('btn-en').onclick = () => {
    state.settings.english = !state.settings.english;
    persist();
    currentScreen();
  };
}

// Notebook/settings remember where to go back to.
function openOverlay(screenFn) {
  const back = currentScreen;
  currentScreen = () => screenFn(back);
  currentScreen();
  updateTopbar();
}

function updateTopbar() {
  const bar = document.getElementById('topbar');
  bar.hidden = !state.started;
  document.getElementById('btn-en').setAttribute('aria-pressed', String(!!state.settings.english));
  const r = region();
  const b = document.getElementById('budget');
  if (state.finished || !r) { b.textContent = '🏁'; return; }
  const pct = Math.max(0, Math.min(100, (state.budget / route.startBudget) * 100));
  b.replaceChildren(
    `💰 ${state.budget} ${r.currency}`,
    h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })),
  );
  b.setAttribute('aria-label', `Presupuesto: ${state.budget} ${r.currency}`);
}

// ---------- screens ----------
function titleScreen() {
  const all = [...features, ...route.regions.flatMap((r) => r.encounters)];
  const unreviewed = all.filter((x) => x.reviewed === false).length;
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji', 'aria-hidden': 'true' }, '🚐🗺️'),
    h('h1', {}, 'Spanish Dialect Road Trip'),
    bi('p', 'Un viaje por los dialectos del español.', 'A road trip through the dialects of Spanish.', S()),
    h('button', { class: 'btn', type: 'button', onclick: startOrContinue },
      state.started ? 'Continuar el viaje' : 'Empezar el viaje'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(settingsScreen) }, '⚙️ Ajustes'),
    !store.canSave() ? h('p', { class: 'muted' }, 'Tu navegador no permite guardar el progreso (¿modo privado?).') : null,
    DEV ? h('div', { class: 'card dev' },
      h('p', {}, h('strong', {}, 'Modo revisión'), ` · ${unreviewed} de ${all.length} elementos sin revisar (reviewed: false).`),
      h('button', { class: 'btn secondary', type: 'button', onclick: () => show(reviewScreen) }, '🔍 Revisar contenido'),
    ) : null,
    h('p', { class: 'muted' }, h('small', {}, 'v1 · ', h('a', { href: '../' }, 'otras versiones'))),
  ));
}

function startOrContinue() {
  state.started = true;
  persist();
  show(mapScreen);
}

function mapScreen() {
  const list = h('ol', { class: 'route' });
  route.regions.forEach((r, i) => {
    const done = state.completed.includes(r.id);
    const current = !state.finished && i === state.regionIndex;
    list.append(h('li', { class: done ? 'done' : current ? 'current' : 'locked' },
      h('div', { class: 'stop', 'aria-hidden': 'true' }, r.emoji),
      h('div', {},
        h('strong', {}, r.name_es), S().english ? h('span', { class: 'en' }, ` ${r.name_en}`) : null,
        h('div', { class: 'muted' }, r.place_es),
        done ? h('span', { class: 'stamp' }, '✓ sellado') : null,
        current && state.encounterIndex > 0
          ? h('div', { class: 'muted' }, `Encuentro ${Math.min(state.encounterIndex + 1, r.encounters.length)} de ${r.encounters.length}`) : null,
      ),
    ));
  });
  mount(
    h('h1', {}, '🗺️ Ruta del viaje'),
    bi('p', 'Recorre el mundo hispanohablante y aprende a entender a la gente de cada lugar.',
      'Travel the Spanish-speaking world and learn to understand the people in each place.', S()),
    list,
    state.finished
      ? h('button', { class: 'btn', type: 'button', onclick: () => show(endScreen) }, '🏁 Fin del viaje')
      : h('button', { class: 'btn', type: 'button', onclick: continueTrip },
        state.encounterIndex === 0 ? `Ir a ${region().name_es} →` : 'Seguir →'),
  );
}

function continueTrip() {
  const r = region();
  if (state.budget <= 0) return show(callHomeScreen);
  if (state.encounterIndex >= r.encounters.length) return finishRegion();
  if (state.encounterIndex === 0) return show(introScreen);
  playCurrent();
}

function introScreen() {
  const r = region();
  mount(
    h('p', { class: 'muted' }, `Parada ${state.regionIndex + 1} de ${route.regions.length}`),
    h('h1', {}, `${r.emoji} ${r.name_es}`),
    h('p', { class: 'muted' }, r.place_es),
    h('div', { class: 'card' }, bi('p', r.intro_es, r.intro_en, S())),
    h('div', { class: 'card' },
      h('h3', {}, '👂 Presta atención a…'),
      h('div', {}, r.features.map((id) => h('span', { class: 'tag' }, feature(id)?.name_es || id))),
    ),
    h('p', { class: 'muted' }, `Presupuesto: ${state.budget} ${r.currency}. Cada error cuesta ${route.wrongCost} ${r.currency}.`),
    h('button', { class: 'btn', type: 'button', onclick: playCurrent }, '¡Vamos! →'),
  );
}

function playCurrent() {
  const r = region();
  const enc = r.encounters[state.encounterIndex];
  show(encounterScreen, r, enc, state.encounterIndex);
}

function encounterScreen(r, enc, index) {
  renderEncounter({ state, features, settings: S(), cost: route.wrongCost }, {
    region: r, encounter: enc, number: index + 1, total: r.encounters.length, preview: false,
    onWrong() {
      state.budget = Math.max(0, state.budget - route.wrongCost);
      state.stats.wrong++;
      persist();
      return state.budget <= 0;
    },
    onRight() {
      state.stats.correct++;
      for (const id of enc.features || []) if (!state.unlocked.includes(id)) state.unlocked.push(id);
      state.encounterIndex = index + 1;
      persist();
    },
    onContinue() {
      clearSession();
      if (state.encounterIndex >= r.encounters.length) finishRegion();
      else playCurrent();
    },
    onCallHome() { show(callHomeScreen); },
  });
}

function callHomeScreen() {
  const r = region();
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji', 'aria-hidden': 'true' }, '📞'),
    h('h1', {}, 'Llamas a casa…'),
    bi('p', 'Tu familia te manda un poco de dinero para seguir el viaje. Vuelves a empezar esta región con el presupuesto completo. Todo lo que aprendiste sigue en tu cuaderno.',
      'Your family wires you some money so you can keep going. You restart this region with a full budget. Everything you learned stays in your notebook.', S()),
    h('button', { class: 'btn', type: 'button', onclick: () => {
      state.budget = route.startBudget;
      state.encounterIndex = 0;
      state.stats.callsHome++;
      clearSession();
      persist();
      show(introScreen);
    } }, `Volver a ${r.name_es} →`),
  ));
}

function finishRegion() {
  const r = region();
  if (!state.completed.includes(r.id)) state.completed.push(r.id);
  state.regionIndex++;
  state.encounterIndex = 0;
  state.budget = route.startBudget;
  if (state.regionIndex >= route.regions.length) {
    state.finished = true;
    state.regionIndex = route.regions.length - 1;
  }
  persist();
  show(summaryScreen, r);
}

function summaryScreen(r) {
  const learned = r.features.filter((id) => state.unlocked.includes(id)).map(feature).filter(Boolean);
  mount(
    h('div', { class: 'title-screen' },
      h('div', { class: 'emoji', 'aria-hidden': 'true' }, r.emoji),
      h('h1', {}, `¡${r.name_es} completado!`),
      h('span', { class: 'stamp' }, `✓ ${r.name_es}`),
    ),
    h('div', { class: 'card' },
      h('h3', {}, '📓 Lo que has aprendido'),
      h('ul', {}, learned.map((f) => h('li', {}, f.name_es))),
    ),
    h('button', { class: 'btn', type: 'button', onclick: () => show(state.finished ? endScreen : mapScreen) },
      state.finished ? 'Terminar el viaje 🏁' : 'Siguiente parada →'),
  );
}

function endScreen() {
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji', 'aria-hidden': 'true' }, '🏁🎉'),
    h('h1', {}, '¡Fin del viaje!'),
    bi('p', 'Has recorrido España, México y el Caribe. Cada variedad del español es igual de válida: ahora entiendes un poco mejor a quienes la hablan.',
      'You have travelled through Spain, Mexico and the Caribbean. Every variety of Spanish is equally valid: now you understand its speakers a little better.', S()),
    h('div', { class: 'card' },
      h('p', {}, `✓ Respuestas acertadas: ${state.stats.correct}`),
      h('p', {}, `✗ Intentos fallidos: ${state.stats.wrong}`),
      h('p', {}, `📞 Llamadas a casa: ${state.stats.callsHome}`),
      h('p', {}, `📓 Rasgos en tu cuaderno: ${state.unlocked.length} de ${features.length}`),
    ),
    h('button', { class: 'btn', type: 'button', onclick: () => openOverlay(notebookScreen) }, '📓 Ver el cuaderno'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => resetGame() }, 'Volver a empezar'),
    h('p', {}, h('a', { href: '../' }, 'Ver otras versiones')),
  ));
}

function notebookScreen(back) {
  const regionName = (id) => route.regions.find((r) => r.id === id)?.name_es || id;
  const items = features.map((f) => {
    const open = DEV || state.unlocked.includes(f.id);
    if (!open) {
      return h('details', { class: 'feature locked' }, h('summary', { onclick: (e) => e.preventDefault() }, '🔒 ???'));
    }
    return h('details', { class: 'feature' + (DEV && f.reviewed === false ? ' dev' : '') },
      h('summary', {}, f.name_es),
      S().english ? h('p', { class: 'en' }, f.name_en) : null,
      h('p', {}, f.regions.map((id) => h('span', { class: 'tag' }, regionName(id)))),
      bi('p', f.description_es, f.description_en, S()),
      (f.examples || []).map((ex) => h('div', { class: 'example card' },
        h('div', {}, fmt(ex.text)),
        ex.hint ? h('div', { class: 'hint' }, '👂 ', fmt(ex.hint)) : null,
        S().ipa && ex.ipa ? h('div', { class: 'ipa' }, ex.ipa) : null,
        S().english && ex.en ? h('div', { class: 'en' }, fmt(ex.en)) : null,
      )),
      f.notes ? h('p', { class: 'muted' }, fmt(f.notes)) : null,
    );
  });
  mount(
    h('h1', {}, '📓 Cuaderno de dialectos'),
    h('p', { class: 'muted' }, `${state.unlocked.length} de ${features.length} rasgos descubiertos`),
    items,
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'),
  );
}

function settingsScreen(back) {
  const toggle = (key, label, sub) => h('label', { class: 'setting' },
    h('span', {}, label, h('br'), h('small', { class: 'muted' }, sub)),
    h('input', { type: 'checkbox', checked: !!state.settings[key], onchange: (e) => {
      state.settings[key] = e.target.checked;
      persist();
    } }),
  );
  mount(
    h('h1', {}, '⚙️ Ajustes'),
    h('div', { class: 'card' },
      toggle('english', 'Ayuda en inglés', 'Muestra traducciones y explicaciones en inglés.'),
      toggle('ipa', 'Transcripción fonética (AFI)', 'Muestra el AFI/IPA de los diálogos y ejemplos.'),
    ),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'),
    h('button', { class: 'btn danger', type: 'button', onclick: () => {
      if (confirm('¿Borrar todo el progreso y empezar de nuevo?')) resetGame();
    } }, 'Borrar progreso'),
  );
}

function resetGame() {
  const settings = state.settings;
  state = store.reset(route.startBudget);
  state.settings = settings;
  store.save(state);
  clearSession();
  show(titleScreen);
}

// ---------- review mode (?dev) ----------
function reviewScreen() {
  mount(
    h('h1', {}, '🔍 Revisar contenido'),
    h('p', { class: 'muted' }, 'Vista previa de cada encuentro. No gasta presupuesto ni cambia tu partida.'),
    route.regions.map((r) => h('div', { class: 'card' },
      h('h3', {}, `${r.emoji} ${r.name_es}`),
      r.encounters.map((enc, i) => h('button', {
        class: 'btn secondary', type: 'button',
        onclick: () => { clearSession(); show(previewScreen, r, enc, i); },
      }, `${i + 1}. ${enc.title}${enc.reviewed === false ? ' ⚠️' : ' ✓'}`)),
    )),
    h('button', { class: 'btn', type: 'button', onclick: () => show(titleScreen) }, '← Volver'),
  );
}

function previewScreen(r, enc, i) {
  renderEncounter({ state, features, settings: S(), cost: route.wrongCost }, {
    region: r, encounter: enc, number: i + 1, total: r.encounters.length, preview: true,
    onWrong: () => false,
    onRight: () => {},
    onContinue: () => { clearSession(); show(reviewScreen); },
    onCallHome: () => {},
  });
}

boot();
