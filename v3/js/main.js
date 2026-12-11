// Radio Medianoche — boot, screens and game flow.
import * as store from './state.js';
import { h, fmt, bi, mount, shuffle } from './ui.js';
import { sfx, setSound, confetti, toast, floatText, wait } from './fx.js';
import { scene, islandMap, MAP_POS } from './scenes.js';
import { runConversation, listenCard, reveal } from './talk.js';
import { runRadio } from './radio.js';

const DEV = new URLSearchParams(location.search).has('dev');
let G, convs, radioData, voz, features, state;
let currentScreen = () => {};

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function boot() {
  try {
    [G, convs, radioData, voz, features] = await Promise.all([
      getJSON('content/game.json'),
      getJSON('content/conversations.json').then((d) => d.conversations),
      getJSON('content/radio.json'),
      getJSON('content/lavoz.json'),
      getJSON('content/features.json').then((d) => d.features),
    ]);
  } catch (err) {
    mount(h('div', { class: 'card' }, h('h2', {}, 'No se pudo cargar el juego'), h('p', {}, String(err.message || err)),
      h('p', { class: 'muted' }, 'If you opened the file directly, serve the folder over HTTP (e.g. python3 -m http.server).')));
    return;
  }
  state = store.load(G.startFuel);
  if (DEV && new URLSearchParams(location.search).get('home')) state.hometown = new URLSearchParams(location.search).get('home');
  setSound(state.settings.sound);
  wireTopbar();
  show(titleScreen);
}

// ---------- helpers ----------
const S = () => state.settings;
const C = () => G.characters;
const town = (id) => G.towns.find((t) => t.id === id);
const conv = (id) => convs.find((c) => c.id === id);
const evidence = (id) => voz.evidence.find((e) => e.id === id);
const feature = (id) => features.find((f) => f.id === id);
function persist() { store.save(state); updateTopbar(); }

function show(fn, ...args) {
  currentScreen = () => fn(...args);
  currentScreen();
  updateTopbar();
}
function openOverlay(fn) {
  const back = currentScreen;
  currentScreen = () => fn(back);
  currentScreen();
  updateTopbar();
}

// ---------- top bar ----------
function wireTopbar() {
  document.getElementById('btn-map').onclick = () => { sfx.tap(); openOverlay(mapView); };
  document.getElementById('btn-board').onclick = () => { sfx.tap(); openOverlay(boardScreen); };
  document.getElementById('btn-notebook').onclick = () => { sfx.tap(); openOverlay(notebookScreen); };
  document.getElementById('btn-en').onclick = () => {
    state.settings.english = !state.settings.english;
    sfx.tap(); persist(); currentScreen();
  };
}

function updateTopbar() {
  document.getElementById('topbar').hidden = !state.started;
  document.getElementById('btn-en').setAttribute('aria-pressed', String(!!S().english));
  const gauge = document.getElementById('fuel');
  gauge.replaceChildren('⛽', h('span', { class: 'gauge' },
    Array.from({ length: G.maxFuel }, (_, k) => h('i', { class: k < state.fuel ? (state.fuel <= G.tripCost ? 'low' : 'on') : '' }))));
  gauge.setAttribute('aria-label', `Gasolina: ${state.fuel} de ${G.maxFuel}`);
  const pins = document.getElementById('pins');
  pins.textContent = state.evidence.length ? String(state.evidence.length) : '';
}

function addFuel(n, anchor) {
  const before = state.fuel;
  state.fuel = Math.min(G.maxFuel, state.fuel + n);
  persist();
  if (anchor && state.fuel > before) floatText(anchor, `+${state.fuel - before} ⛽`, 'good');
  const g = document.getElementById('fuel');
  g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump');
}

function trust(name, delta, anchor) {
  state.trust[name] = Math.max(0, Math.min(3, (state.trust[name] || 0) + delta));
  persist();
  if (anchor) floatText(anchor, delta > 0 ? `💛 +${delta}` : `💔 ${delta}`, delta > 0 ? 'good' : 'bad');
}

const hearts = (n) => '💛'.repeat(n) + '🤍'.repeat(Math.max(0, 3 - n));

// ---------- title & prologue ----------
function titleScreen() {
  const content = [G, ...convs, radioData, voz];
  const unreviewed = content.filter((x) => x.reviewed === false).length;
  mount(h('div', { class: 'title-screen' },
    scene('night'),
    h('div', { class: 'neon' }, 'RADIO', h('br'), h('span', {}, 'MEDIANOCHE')),
    h('p', { class: 'subtitle' }, 'Spanish Dialect Road Trip · El Caribe'),
    bi('p', 'Una furgoneta, tres islas y una voz misteriosa. Escucha bien.', 'One van, three islands and a mysterious voice. Listen carefully.', S()),
    h('button', { class: 'btn big', type: 'button', onclick: () => { sfx.tap(); state.started ? resume() : startGame(); } },
      state.started ? (state.phase === 'end' ? '🏁 Ver el final' : '▶ Continuar') : '▶ Empezar'),
    state.started ? h('button', { class: 'btn secondary', type: 'button', onclick: () => { if (confirm('¿Empezar una partida nueva? La Voz será de otro lugar… o no.')) newGame(); } }, '🔁 Partida nueva') : null,
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(settingsScreen) }, '⚙️ Ajustes'),
    !store.canSave() ? h('p', { class: 'muted' }, 'Tu navegador no permite guardar el progreso (¿modo privado?).') : null,
    DEV ? h('div', { class: 'card dev' }, h('p', {}, h('strong', {}, 'Modo revisión'),
      ` · ${unreviewed} archivos de contenido con reviewed: false. La Voz es de: ${state.hometown}. Usa ?dev&home=cu|pr|do para fijarla.`)) : null,
    h('p', { class: 'muted' }, h('small', {}, 'v3 · ', h('a', { href: '../' }, 'otras versiones'))),
  ));
}

function newGame() {
  const settings = state.settings;
  state = store.reset(G.startFuel);
  state.settings = settings;
  store.save(state);
  startGame();
}

function startGame() {
  state.started = true;
  state.phase = 'prologue';
  persist();
  show(prologueScreen);
}

function resume() {
  switch (state.phase) {
    case 'prologue': return show(prologueScreen);
    case 'map': return show(mapScreen);
    case 'radio': return show(radioScreen);
    case 'town': return state.node ? show(convScreen) : show(townIntro);
    case 'night': return show(nightScreen);
    case 'finale': return show(finaleScreen);
    default: return show(endScreen);
  }
}

function prologueScreen() {
  const box = h('div', { class: 'card prologue' });
  const btn = h('button', { class: 'btn big', type: 'button', hidden: true, onclick: () => {
    sfx.vroom();
    state.phase = 'map';
    persist();
    show(mapScreen);
  } }, '🔑 Arrancar La Tortuga');
  mount(scene('port'), h('h1', {}, 'Prólogo'), box, btn);
  (async () => {
    for (const [k, p] of G.prologue_es.entries()) {
      box.append(h('p', { class: 'pop-in' }, fmt(p)), S().english ? h('p', { class: 'en pop-in' }, fmt(G.prologue_en[k])) : null);
      await wait(650);
    }
    btn.hidden = false;
    btn.classList.add('pop-in');
  })();
}

// ---------- map ----------
function mapBoard(interactive) {
  const map = islandMap();
  const here = state.visited.length ? state.visited[state.visited.length - 1] : 'port';
  const vanEl = h('div', { class: 'map-van', style: `left:${MAP_POS[here].x}%;top:${MAP_POS[here].y}%` }, '🚐');
  map.append(vanEl);
  for (const t of G.towns) {
    const visited = state.visited.includes(t.id);
    const pin = h('button', {
      class: 'pin' + (visited ? ' visited' : ''), type: 'button', style: `left:${MAP_POS[t.id].x}%;top:${MAP_POS[t.id].y}%`,
      disabled: !interactive || visited, 'aria-label': `${t.place}, ${t.country}`,
    }, h('span', { class: 'pin-flag' }, visited ? '✅' : t.flag), h('span', { class: 'pin-label' }, t.short || t.place));
    pin.onclick = () => { sfx.tap(); chooseDestination(t, vanEl); };
    map.append(pin);
  }
  return map;
}

function mapScreen() {
  const left = G.towns.length - state.visited.length;
  mount(
    h('h1', {}, '🗺️ ¿Adónde vamos?'),
    bi('p', `Te quedan ${left} ${left === 1 ? 'isla' : 'islas'} por visitar. Cada viaje cuesta ${G.tripCost} ⛽; por el camino puedes ganar gasolina con la radio.`,
      `${left} ${left === 1 ? 'island' : 'islands'} left to visit. Each trip costs ${G.tripCost} ⛽; on the way you can earn fuel with the radio.`, S()),
    mapBoard(true),
    h('p', { class: 'muted small' }, fmt(G.ferry_note_es)),
  );
}

function mapView(back) {
  mount(h('h1', {}, '🗺️ Mapa'), mapBoard(false),
    h('p', { class: 'muted' }, `Islas visitadas: ${state.visited.length} / ${G.towns.length}`),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'));
}

function chooseDestination(t, vanEl) {
  const sheet = h('div', { class: 'sheet pop-in' },
    h('h3', {}, `${t.flag} ${t.place}`),
    h('p', { class: 'muted' }, t.country),
    bi('p', t.blurb_es, t.blurb_en, S()),
    h('p', {}, `Viaje: −${G.tripCost} ⛽ · tienes ${state.fuel} ⛽`),
    h('button', { class: 'btn big', type: 'button', onclick: async () => {
      sfx.vroom();
      vanEl.style.left = MAP_POS[t.id].x + '%';
      vanEl.style.top = MAP_POS[t.id].y + '%';
      vanEl.classList.add('driving');
      state.phase = 'radio';
      state.town = t.id;
      state.radio.current = pickCallers();
      state.radio.index = 0;
      persist();
      await wait(1100);
      show(radioScreen);
    } }, '🚐 ¡Vamos!'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => sheet.remove() }, 'Mejor otra'));
  document.querySelector('.sheet')?.remove();
  document.getElementById('app').append(sheet);
  sheet.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function pickCallers() {
  const unseen = radioData.callers.filter((c) => !state.radio.seen.includes(c.id));
  const pool = unseen.length >= G.radioCallers ? unseen : radioData.callers;
  return shuffle(pool).slice(0, G.radioCallers).map((c) => c.id);
}

// ---------- radio drive ----------
function radioScreen() {
  const t = town(state.town);
  const root = h('div');
  mount(scene('road'), h('h2', {}, `🚐 Rumbo a ${t.place}`), bi('p', radioData.intro_es, radioData.intro_en, S(), { class: 'muted' }), root);
  const callers = state.radio.current.map((id) => radioData.callers.find((c) => c.id === id));
  runRadio(root, {
    callers, stations: G.stations, settings: S(), startIndex: state.radio.index || 0,
    streak: state.radio.streak, streakBonusAt: G.streakBonusAt,
    onAnswer(c, right, bonus, streak) {
      state.radio.index = (state.radio.index || 0) + 1;
      state.radio.total++;
      state.radio.streak = streak;
      if (!state.radio.seen.includes(c.id)) state.radio.seen.push(c.id);
      if (right) { state.radio.right++; addFuel(1 + bonus); } else persist();
    },
    onDone: arrive,
  });
}

function arrive() {
  state.fuel -= G.tripCost;
  state.radio.segment++;
  if (state.fuel < 0) {
    state.fuel = 0;
    state.tows++;
    state.phase = 'town';
    state.convIndex = 0;
    state.node = null;
    persist();
    return show(towScreen);
  }
  state.phase = 'town';
  state.convIndex = 0;
  state.node = null;
  persist();
  show(townIntro);
}

function towScreen() {
  const t = town(state.town);
  sfx.wrong();
  mount(scene('tow'),
    h('h1', {}, '🛻 ¡Sin gasolina!'),
    bi('p', `*La Tortuga* tose, tose… y se para a pocos kilómetros de ${t.place}. Una grúa te remolca hasta el pueblo. Llegas tarde, pero llegas.`,
      `*La Tortuga* coughs, sputters… and stops a few kilometres from ${t.place}. A tow truck hauls you into town. You're late, but you made it.`, S()),
    h('p', { class: 'muted' }, 'Consejo: acierta en la radio para ganar gasolina por el camino.'),
    h('button', { class: 'btn big', type: 'button', onclick: () => show(townIntro) }, `Entrar en ${t.place} →`));
}

// ---------- town ----------
function townIntro() {
  const t = town(state.town);
  const cast = t.conversations.map((id) => conv(id).partner);
  mount(scene(t.scene),
    h('p', { class: 'muted' }, `${t.flag} ${t.country}`),
    h('h1', { class: 'town-title' }, t.place),
    bi('p', t.blurb_es, t.blurb_en, S()),
    h('div', { class: 'card' }, h('h3', {}, '👥 Hoy vas a conocer a…'),
      h('div', { class: 'cast' }, cast.map((n) => h('span', { class: 'cast-member' }, h('span', { class: 'avatar' }, C()[n]), n, h('small', {}, hearts(state.trust[n] || 0)))))),
    h('button', { class: 'btn big', type: 'button', onclick: () => { sfx.tap(); show(convScreen); } }, 'Bajar de la furgoneta →'));
}

function convScreen() {
  const t = town(state.town);
  const c = conv(t.conversations[state.convIndex]);
  const heartsEl = h('span', { class: 'hearts' }, hearts(state.trust[c.partner] || 0));
  const root = h('div');
  mount(scene(c.scene),
    h('div', { class: 'enc-head' },
      h('span', { class: 'muted' }, `${t.flag} ${t.place} · ${state.convIndex + 1}/${t.conversations.length}`),
      h('span', {}, `${C()[c.partner]} `, heartsEl)),
    h('h2', {}, c.title),
    root);
  runConversation(root, c, state.node, { settings: S(), characters: C() }, {
    saveNode(id) { state.node = id; persist(); },
    trust(delta, anchor) { trust(c.partner, delta, anchor); heartsEl.textContent = hearts(state.trust[c.partner]); },
    unlock(id) { if (!state.unlocked.includes(id)) { state.unlocked.push(id); persist(); } },
    favor() {
      if (state.favors.includes(c.id) || (state.trust[c.partner] || 0) < G.favorTrust || !c.favor) return null;
      state.favors.push(c.id);
      if (c.favor.type === 'fuel') addFuel(c.favor.amount);
      else { state.clues.push({ from: c.partner, text_es: c.favor.text_es, text_en: c.favor.text_en }); persist(); }
      return c.favor;
    },
    end() {
      state.convIndex++;
      state.node = null;
      if (state.convIndex >= t.conversations.length) {
        state.phase = 'night';
        persist();
        show(nightScreen);
      } else {
        persist();
        show(convScreen);
      }
    },
  });
}

// ---------- night: La Voz ----------
function nightScreen() {
  const night = state.visited.length; // 0, 1, 2
  const call = voz.calls[state.hometown][night];
  const root = h('div');
  mount(scene('night'), h('h2', {}, `🌙 Noche ${night + 1} · Radio Medianoche`), root);
  (async () => {
    const log = h('div', { class: 'chat' });
    root.append(log);
    await reveal(log, [{ speaker: 'Tito', text: voz.tito_nights[night] }], S(), C(), () => false);
    sfx.static(0.9);
    root.classList.add('static');
    await wait(900);
    root.classList.remove('static');
    const before = state.evidence.length;
    const pinned = [];
    const card = listenCard({
      mode: 'clues', maxTaps: 3, settings: S(), avatar: C()['La Voz'],
      line: { speaker: 'La Voz', text: call.text, en: call.en, hint: call.hint },
      prompt_es: 'Habla La Voz. Toca hasta 3 palabras que te den pistas sobre de dónde es.',
      prompt_en: 'La Voz is speaking. Tap up to 3 words that give you clues about where she\'s from.',
      clues: call.clues, decoys: call.decoys,
      onClue(id) {
        if (!state.evidence.includes(id)) { state.evidence.push(id); pinned.push(id); persist(); }
        const e = evidence(id);
        toast([h('strong', {}, `📌 ${e.emoji} Pista: `), fmt(e.name_es)]);
      },
      onDone() {
        const got = state.evidence.slice(before).map(evidence);
        card.append(h('div', { class: 'card feedback good pop-in' },
          h('strong', {}, got.length ? `📌 ${got.length} ${got.length === 1 ? 'pista nueva' : 'pistas nuevas'} en tu pizarra` : 'Esta noche no has pillado ninguna pista nueva.'),
          h('ul', {}, got.map((e) => h('li', {}, `${e.emoji} `, fmt(e.name_es), h('div', { class: 'muted' }, fmt(e.desc_es))))),
          h('button', { class: 'btn big', type: 'button', onclick: sleep }, '💤 A dormir')));
        card.lastChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      },
    });
    root.append(card);
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  })();
}

function sleep() {
  sfx.tap();
  state.visited.push(state.town);
  state.nightsHeard = state.visited.length;
  state.phase = state.visited.length >= G.towns.length ? 'finale' : 'map';
  persist();
  show(state.phase === 'finale' ? finaleScreen : mapScreen);
}

// ---------- board ----------
function boardCards(selectable, selected, onToggle) {
  if (!state.evidence.length) return h('p', { class: 'muted' }, 'Todavía no tienes pistas. Escucha a La Voz por la noche y toca las palabras sospechosas.');
  return h('div', { class: 'board' }, state.evidence.map((id) => {
    const e = evidence(id);
    const card = h(selectable ? 'button' : 'div', { class: 'evidence' + (selected?.has(id) ? ' selected' : ''), type: selectable ? 'button' : null },
      h('span', { class: 'ev-emoji' }, e.emoji), h('strong', {}, fmt(e.name_es)), h('small', {}, fmt(e.desc_es)));
    if (selectable) card.onclick = () => onToggle(id, card);
    return card;
  }));
}

function transcripts() {
  const heard = voz.calls[state.hometown].slice(0, state.nightsHeard);
  if (!heard.length) return null;
  return h('details', { class: 'card transcripts' }, h('summary', {}, `📼 Grabaciones de La Voz (${heard.length})`),
    heard.map((c, k) => h('p', {}, h('strong', {}, `Noche ${k + 1}: `), fmt(c.text))));
}

function boardScreen(back) {
  mount(h('h1', {}, '📌 Pizarra de La Voz'),
    bi('p', 'Las pistas que has encontrado. Algunas apuntan a una sola isla; otras se oyen en las tres.', 'The clues you\'ve found. Some point to a single island; others are heard on all three.', S(), { class: 'muted' }),
    boardCards(false),
    state.clues.length ? h('div', { class: 'card' }, h('h3', {}, '💛 Consejos de tus amigos'),
      state.clues.map((c) => h('p', {}, h('strong', {}, `${C()[c.from]} ${c.from}: `), bi('span', c.text_es, c.text_en, S())))) : null,
    transcripts(),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'));
}

// ---------- finale ----------
function finaleScreen() {
  const selected = new Set();
  let city = null;
  const cityBtns = h('div', { class: 'stations three' }, G.towns.map((t) => {
    const wrong = state.finale.wrong.includes(t.home);
    const b = h('button', { class: 'station' + (wrong ? ' miss' : ''), type: 'button', disabled: wrong },
      h('span', { class: 'flag' }, t.flag), h('small', {}, t.place));
    b.onclick = () => {
      sfx.tap(); city = t;
      cityBtns.querySelectorAll('.station').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      update();
    };
    return b;
  }));
  const go = h('button', { class: 'btn big', type: 'button', disabled: true, onclick: () => solve(city, [...selected]) });
  function update() {
    go.disabled = !city;
    go.textContent = city ? `🚐 ¡A ${city.place}!${selected.size ? ` (${selected.size} ${selected.size === 1 ? 'prueba' : 'pruebas'})` : ''}` : 'Elige una ciudad';
  }
  update();
  const board = boardCards(true, selected, (id, card) => {
    sfx.tap();
    if (selected.has(id)) { selected.delete(id); card.classList.remove('selected'); }
    else if (selected.size < 2) { selected.add(id); card.classList.add('selected'); }
    else { toast('Solo puedes fijar 2 pruebas.'); }
    update();
  });
  mount(scene('night'),
    h('h1', {}, '🕵️ ¿De dónde es La Voz?'),
    bi('p', 'Último paso: elige la ciudad de La Voz y fija hasta 2 pistas que lo *demuestren*. Ojo: una pista que se oye en las tres islas no demuestra nada.',
      'Final step: choose La Voz\'s city and pin up to 2 clues that *prove* it. Careful: a clue heard on all three islands proves nothing.', S()),
    state.finale.attempts ? h('p', { class: 'card feedback bad' }, '📻 «¡No estoy ahí! Escucha bien, que te lo dije todo».') : null,
    h('h3', {}, '1. La ciudad'), cityBtns,
    h('h3', {}, '2. Las pruebas'), board,
    transcripts(),
    go);
}

function solve(t, picks) {
  sfx.vroom();
  if (t.home !== state.hometown) {
    state.finale.attempts++;
    state.finale.wrong.push(t.home);
    persist();
    sfx.wrong();
    return show(wrongCityScreen, t);
  }
  const verdicts = picks.map((id) => {
    const e = evidence(id);
    const kind = e.points.length === 1 && e.points[0] === t.home ? 'proof' : e.points.includes(t.home) ? 'weak' : 'contra';
    return { e, kind };
  });
  const proofs = verdicts.filter((v) => v.kind === 'proof').length;
  let stars = proofs >= 2 ? 3 : proofs === 1 ? 2 : 1;
  if (state.finale.attempts) stars = Math.max(1, stars - 1);
  state.finale.solved = true;
  state.finale.stars = stars;
  state.finale.verdicts = verdicts.map((v) => ({ id: v.e.id, kind: v.kind }));
  state.phase = 'end';
  persist();
  show(revealScreen);
}

function wrongCityScreen(t) {
  mount(scene('tow'), h('h1', {}, `${t.flag} ${t.place}…`),
    bi('p', voz.wrong_es.replace('{place}', t.place), voz.wrong_en.replace('{place}', t.place), S()),
    h('button', { class: 'btn big', type: 'button', onclick: () => show(finaleScreen) }, '🕵️ Repasar las pistas'));
}

function revealScreen() {
  const t = G.towns.find((x) => x.home === state.hometown);
  const root = h('div');
  mount(scene('reveal'), h('h1', {}, `${t.flag} ${t.place}`), root);
  (async () => {
    const log = h('div', { class: 'chat' });
    root.append(log);
    confetti(40, ['💚', '🐢', '📻', '✨']);
    sfx.fanfare();
    await reveal(log, voz.reveal[state.hometown], S(), C(), () => false);
    root.append(h('div', { class: 'card pop-in' }, bi('p', voz.epilogue_es, voz.epilogue_en, S())),
      h('button', { class: 'btn big pop-in', type: 'button', onclick: () => show(endScreen) }, '🏁 Ver resultados'));
  })();
}

// ---------- end ----------
function rank() {
  const trustSum = Object.values(state.trust).reduce((a, b) => a + b, 0);
  const pts = state.finale.stars * 10 + trustSum * 2 + state.radio.right - state.tows * 3;
  const max = 30 + 24 + 12;
  const p = pts / max;
  return {
    trustSum,
    name: p >= 0.85 ? '🏆 Leyenda de Radio Medianoche' : p >= 0.65 ? '📻 Oído fino' : p >= 0.45 ? '🎧 Oyente fiel' : '🔇 Mucha estática',
  };
}

function endScreen() {
  const r = rank();
  const verdictText = { proof: '✅ prueba sólida', weak: '🤔 compatible, pero se oye en otras islas', contra: '❌ apunta a otra isla' };
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji' }, '🏁📻'),
    h('h1', {}, '¡Caso resuelto!'),
    h('p', { class: 'rank pop-in' }, r.name),
    h('div', { class: 'stars big' }, '★'.repeat(state.finale.stars) + '☆'.repeat(3 - state.finale.stars))),
    (state.finale.verdicts || []).length ? h('div', { class: 'card' }, h('h3', {}, 'Tus pruebas'),
      state.finale.verdicts.map((v) => h('p', {}, `${evidence(v.id).emoji} `, fmt(evidence(v.id).name_es), h('div', { class: 'muted' }, verdictText[v.kind])))) : null,
    h('div', { class: 'card stats-grid' },
      h('div', {}, h('strong', {}, `${state.radio.right}/${state.radio.total}`), h('small', {}, '📻 oyentes')),
      h('div', {}, h('strong', {}, `💛${r.trustSum}`), h('small', {}, 'confianza')),
      h('div', {}, h('strong', {}, state.tows), h('small', {}, '🛻 grúas')),
      h('div', {}, h('strong', {}, state.evidence.length), h('small', {}, '📌 pistas')),
      h('div', {}, h('strong', {}, state.finale.attempts), h('small', {}, '❌ fallos')),
      h('div', {}, h('strong', {}, `${state.unlocked.length}`), h('small', {}, '📓 rasgos'))),
    bi('p', 'Cada partida, La Voz puede ser de una isla distinta. ¿Juegas otra vez?', 'Each game, La Voz may be from a different island. Play again?', S(), { class: 'muted center' }),
    h('button', { class: 'btn big', type: 'button', onclick: newGame }, '🔁 Nueva partida'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(notebookScreen) }, '📓 Ver el cuaderno'),
    h('p', { class: 'center' }, h('a', { href: '../' }, 'Ver otras versiones')));
  confetti(30); sfx.fanfare();
}

// ---------- notebook & settings ----------
function notebookScreen(back) {
  const items = features.filter((f) => DEV || state.unlocked.includes(f.id)).map((f) => h('details', { class: 'feature' },
    h('summary', {}, f.name_es),
    S().english ? h('p', { class: 'en' }, f.name_en) : null,
    bi('p', f.description_es, f.description_en, S()),
    (f.examples || []).map((ex) => h('div', { class: 'example card' }, h('div', {}, fmt(ex.text)),
      ex.hint ? h('div', { class: 'hint' }, '👂 ', fmt(ex.hint)) : null,
      S().ipa && ex.ipa ? h('div', { class: 'ipa' }, ex.ipa) : null,
      S().english && ex.en ? h('div', { class: 'en' }, fmt(ex.en)) : null)),
    f.notes ? h('p', { class: 'muted' }, fmt(f.notes)) : null));
  mount(h('h1', {}, '📓 Cuaderno de dialectos'),
    h('p', { class: 'muted' }, `${state.unlocked.length} rasgos descubiertos. Escucha bien en cada conversación para descubrir más.`),
    items.length ? items : h('p', { class: 'muted' }, 'Aún vacío.'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(settingsScreen) }, '⚙️ Ajustes'),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'));
}

function settingsScreen(back) {
  const toggle = (key, label, sub, after) => h('label', { class: 'setting' },
    h('span', {}, label, h('br'), h('small', { class: 'muted' }, sub)),
    h('input', { type: 'checkbox', checked: !!state.settings[key], onchange: (e) => { state.settings[key] = e.target.checked; after?.(); persist(); } }));
  mount(h('h1', {}, '⚙️ Ajustes'),
    h('div', { class: 'card' },
      toggle('sound', 'Sonido', 'Efectos de sonido.', () => { setSound(state.settings.sound); sfx.tap(); }),
      toggle('english', 'Ayuda en inglés', 'Traducciones y explicaciones en inglés.'),
      toggle('ipa', 'Transcripción fonética (AFI)', 'AFI/IPA en el cuaderno.')),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'),
    h('button', { class: 'btn danger', type: 'button', onclick: () => { if (confirm('¿Borrar todo el progreso?')) newGame(); } }, 'Borrar progreso'));
}

boot();
