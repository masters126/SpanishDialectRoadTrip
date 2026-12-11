// Boot, screen router and game flow.
import * as store from './state.js';
import { h, fmt, bi, mount } from './ui.js';
import { renderEncounter, clearSession } from './engine.js';
import { runSort, runMatch, stopMinigame } from './minigames.js';
import { sfx, setSound, confetti, toast, countUp, floatText } from './fx.js';

const DEV = new URLSearchParams(location.search).has('dev');

let route, features, minigames, shop, state;
let currentScreen = () => {};
let shownMoney = null;

async function getJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

async function boot() {
  try {
    route = await getJSON('content/route.json');
    features = (await getJSON('content/features.json')).features;
    minigames = (await getJSON('content/minigames.json')).games;
    shop = await getJSON('content/shop.json');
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
  setSound(state.settings.sound);
  wireTopbar();
  show(titleScreen);
}

// ---------- helpers ----------
const S = () => state.settings;
const region = () => route.regions[state.regionIndex];
const feature = (id) => features.find((f) => f.id === id);
const game = (id) => minigames.find((g) => g.id === id);
const starsText = (n, max = 3) => '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));
function persist() { store.save(state); updateTopbar(); checkAchievements(); }

function show(screenFn, ...args) {
  stopMinigame();
  currentScreen = () => screenFn(...args);
  currentScreen();
  updateTopbar();
}

function regionStars(r) {
  const ids = [...r.encounters.map((e) => e.id), r.minigame];
  return { got: ids.reduce((n, id) => n + (state.stars[id] || 0), 0), max: ids.length * 3 };
}

function speakersOf(r) {
  return [...new Set(r.encounters.flatMap((e) => e.lines.map((l) => l.speaker)).filter((n) => n !== 'Tú'))];
}

// ---------- achievements ----------
const ACHIEVEMENTS = [
  { id: 'primer-sello', emoji: '🛂', name: 'Primer sello', desc: 'Completa tu primera región.', test: (s) => s.completed.length >= 1 },
  { id: 'racha-5', emoji: '🔥', name: 'En racha', desc: 'Acierta 5 encuentros seguidos a la primera.', test: (s) => s.bestStreak >= 5 },
  { id: 'racha-10', emoji: '☄️', name: 'Imparable', desc: 'Acierta 10 encuentros seguidos a la primera.', test: (s) => s.bestStreak >= 10 },
  { id: 'perfecta', emoji: '🌟', name: 'Región perfecta', desc: 'Consigue todas las estrellas de una región.', test: (s) => route.regions.some((r) => { const x = regionStars(r); return x.got === x.max; }) },
  { id: 'hucha', emoji: '🐷', name: 'Hucha llena', desc: 'Llega a tener 200 💰.', test: (s) => s.money >= 200 },
  { id: 'coleccionista', emoji: '🧳', name: 'Coleccionista', desc: 'Consigue todos los recuerdos.', test: (s) => shop.souvenirs.every((x) => s.souvenirs.includes(x.id)) },
  { id: 'cuaderno', emoji: '📓', name: 'Cuaderno completo', desc: 'Descubre todos los rasgos.', test: (s) => features.every((f) => s.unlocked.includes(f.id)) },
  { id: 'independiente', emoji: '📵', name: 'Sin llamar a casa', desc: 'Termina el viaje sin quedarte sin dinero.', test: (s) => s.finished && s.stats.callsHome === 0 },
  { id: 'detective', emoji: '🕵️', name: 'Detective', desc: 'Consigue 15 aciertos en el modo detective.', test: (s) => s.arcadeBest >= 15 },
];

function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (!state.achievements.includes(a.id) && a.test(state)) {
      state.achievements.push(a.id);
      store.save(state);
      setTimeout(() => {
        sfx.fanfare();
        toast([h('strong', {}, `${a.emoji} ¡Logro desbloqueado!`), h('br'), a.name]);
      }, 600);
    }
  }
}

// ---------- top bar ----------
function wireTopbar() {
  document.getElementById('btn-home').onclick = () => { sfx.tap(); show(mapScreen); };
  document.getElementById('btn-notebook').onclick = () => { sfx.tap(); openOverlay(notebookScreen); };
  document.getElementById('btn-bag').onclick = () => { sfx.tap(); openOverlay(bagScreen); };
  document.getElementById('btn-en').onclick = () => {
    state.settings.english = !state.settings.english;
    sfx.tap();
    persist();
    currentScreen();
  };
}

// Notebook/bag/settings remember where to go back to.
function openOverlay(screenFn) {
  stopMinigame();
  const back = currentScreen;
  currentScreen = () => screenFn(back);
  currentScreen();
  updateTopbar();
}

function updateTopbar() {
  const bar = document.getElementById('topbar');
  bar.hidden = !state.started;
  document.getElementById('btn-en').setAttribute('aria-pressed', String(!!state.settings.english));
  const moneyEl = document.getElementById('money');
  if (shownMoney !== state.money) {
    const wrap = document.getElementById('wallet');
    if (shownMoney != null && state.money !== shownMoney) {
      wrap.classList.remove('bump'); void wrap.offsetWidth; wrap.classList.add('bump');
    }
    countUp(moneyEl, shownMoney ?? state.money, state.money);
    shownMoney = state.money;
  }
  document.getElementById('wallet').setAttribute('aria-label', `Dinero: ${state.money}`);
  const st = document.getElementById('streak');
  st.textContent = state.streak >= 2 ? `🔥${state.streak}` : '';
  st.hidden = state.streak < 2;
}

// ---------- title ----------
function titleScreen() {
  const all = [...features, ...minigames, ...route.regions.flatMap((r) => r.encounters)];
  const unreviewed = all.filter((x) => x.reviewed === false).length;
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'road', 'aria-hidden': 'true' }, h('span', { class: 'van-drive' }, '🚐'), h('span', { class: 'cactus' }, '🌵'), h('span', { class: 'palm' }, '🌴')),
    h('h1', { class: 'logo' }, 'Spanish Dialect', h('br'), h('span', {}, 'Road Trip')),
    bi('p', 'Un viaje por los dialectos del español.', 'A road trip through the dialects of Spanish.', S()),
    h('button', { class: 'btn big', type: 'button', onclick: startOrContinue },
      state.started ? (state.finished ? '🗺️ Ver mi viaje' : '▶ Continuar el viaje') : '▶ Empezar el viaje'),
    state.finished ? h('button', { class: 'btn secondary', type: 'button', onclick: () => show(arcadeIntro) }, '🕵️ Modo detective') : null,
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(settingsScreen) }, '⚙️ Ajustes'),
    !store.canSave() ? h('p', { class: 'muted' }, 'Tu navegador no permite guardar el progreso (¿modo privado?).') : null,
    DEV ? h('div', { class: 'card dev' },
      h('p', {}, h('strong', {}, 'Modo revisión'), ` · ${unreviewed} de ${all.length} elementos sin revisar (reviewed: false).`),
      h('button', { class: 'btn secondary', type: 'button', onclick: () => show(reviewScreen) }, '🔍 Revisar contenido'),
    ) : null,
    h('p', { class: 'muted' }, h('small', {}, 'v2 · ', h('a', { href: '../' }, 'otras versiones'))),
  ));
}

function startOrContinue() {
  sfx.tap();
  state.started = true;
  persist();
  show(mapScreen);
}

// ---------- map ----------
function mapScreen() {
  const list = h('ol', { class: 'route' });
  const van = h('div', { class: 'van', 'aria-hidden': 'true' }, '🚐');
  list.append(van);
  const stops = [];
  route.regions.forEach((r, i) => {
    const done = state.completed.includes(r.id);
    const current = !state.finished && i === state.regionIndex;
    const rs = regionStars(r);
    const li = h('li', { class: done ? 'done' : current ? 'current' : 'locked' },
      h('div', { class: 'stop', 'aria-hidden': 'true' }, r.emoji),
      h('div', {},
        h('strong', {}, r.name_es), S().english ? h('span', { class: 'en' }, ` ${r.name_en}`) : null,
        h('div', { class: 'muted' }, r.place_es),
        done ? h('div', {}, h('span', { class: 'stamp' }, '✓ sellado'), ' ', h('span', { class: 'stars small' }, `★ ${rs.got}/${rs.max}`)) : null,
        current && state.stage === 'encounters' && state.encounterIndex > 0
          ? h('div', { class: 'muted' }, `Encuentro ${Math.min(state.encounterIndex + 1, r.encounters.length)} de ${r.encounters.length}`) : null,
        current && state.stage === 'minigame' ? h('div', { class: 'muted' }, `🎮 Te falta el reto: ${game(r.minigame).title_es}`) : null,
        current && state.stage === 'shop' ? h('div', { class: 'muted' }, '🛍️ Tienda de recuerdos') : null,
      ),
    );
    stops.push(li);
    list.append(li);
  });
  const label = state.finished ? '🏁 Fin del viaje'
    : state.stage === 'intro' ? `Ir a ${region().name_es} →`
      : state.stage === 'shop' ? '🛍️ Ir a la tienda →' : 'Seguir →';
  mount(
    h('h1', {}, '🗺️ Ruta del viaje'),
    bi('p', 'Recorre el mundo hispanohablante y aprende a entender a la gente de cada lugar.',
      'Travel the Spanish-speaking world and learn to understand the people in each place.', S()),
    list,
    h('button', { class: 'btn big', type: 'button', onclick: () => { sfx.tap(); state.finished ? show(endScreen) : continueTrip(); } }, label),
    state.finished ? h('button', { class: 'btn secondary', type: 'button', onclick: () => show(arcadeIntro) }, '🕵️ Modo detective') : null,
  );

  // Park the van at the current stop; drive it there if we just left a region.
  const target = state.finished ? route.regions.length - 1 : state.regionIndex;
  const place = (i) => { const s = stops[i]; return s.offsetTop + s.offsetHeight / 2 - 18; };
  if (state.vanFrom != null && state.vanFrom !== target) {
    van.style.top = place(state.vanFrom) + 'px';
    state.vanFrom = null;
    store.save(state);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      van.classList.add('driving');
      van.style.top = place(target) + 'px';
      sfx.vroom();
    }));
  } else {
    van.style.top = place(target) + 'px';
  }
}

function continueTrip() {
  const r = region();
  if (state.stage === 'intro') return show(introScreen);
  if (state.stage === 'encounters') {
    if (state.money <= 0) return show(callHomeScreen);
    if (state.encounterIndex >= r.encounters.length) { state.stage = 'minigame'; persist(); return show(minigameIntro); }
    return playCurrent();
  }
  if (state.stage === 'minigame') return show(minigameIntro);
  if (state.stage === 'shop') return show(shopScreen);
}

function introScreen() {
  const r = region();
  mount(
    h('p', { class: 'muted' }, `Parada ${state.regionIndex + 1} de ${route.regions.length}`),
    h('h1', { class: 'region-title' }, h('span', { class: 'big-emoji' }, r.emoji), ' ', r.name_es),
    h('p', { class: 'muted' }, r.place_es),
    h('div', { class: 'card' }, bi('p', r.intro_es, r.intro_en, S())),
    h('div', { class: 'card' },
      h('h3', {}, '👥 Vas a conocer a…'),
      h('div', { class: 'cast' }, speakersOf(r).map((n) => h('span', { class: 'cast-member' },
        h('span', { class: 'avatar' }, route.characters[n] || '🙂'), n))),
    ),
    h('div', { class: 'card' },
      h('h3', {}, '👂 Presta atención a…'),
      h('div', {}, r.features.map((id) => h('span', { class: 'tag' }, feature(id)?.name_es || id))),
    ),
    h('div', { class: 'card rules' },
      h('p', {}, `✓ Acierto: +${route.rightReward} 💰, y más con racha 🔥`),
      h('p', {}, `✗ Error: −${route.wrongCost} 💰`),
      h('p', {}, `🎮 Al final: un reto de ${game(r.minigame).title_es}`),
    ),
    h('button', { class: 'btn big', type: 'button', onclick: () => {
      sfx.tap();
      state.stage = 'encounters';
      persist();
      playCurrent();
    } }, '¡Vamos! →'),
  );
}

function playCurrent() {
  const r = region();
  const enc = r.encounters[state.encounterIndex];
  show(encounterScreen, r, enc, state.encounterIndex);
}

function encounterScreen(r, enc, index) {
  renderEncounter({ state, features, settings: S(), characters: route.characters }, {
    region: r, encounter: enc, number: index + 1, total: r.encounters.length, preview: false,
    pistas: () => state.inventory.pista,
    usePista() {
      if (state.inventory.pista <= 0) return false;
      state.inventory.pista--;
      persist();
      return true;
    },
    onWrong() {
      state.stats.wrong++;
      if (state.inventory.seguro > 0) {
        state.inventory.seguro--;
        persist();
        return { cost: 0, insured: true, out: false };
      }
      state.money = Math.max(0, state.money - route.wrongCost);
      state.streak = 0;
      persist();
      return { cost: route.wrongCost, insured: false, out: state.money <= 0 };
    },
    onRight(misses) {
      state.stats.correct++;
      const stars = misses === 0 ? 3 : misses === 1 ? 2 : 1;
      let reward;
      if (misses === 0) {
        state.streak++;
        state.bestStreak = Math.max(state.bestStreak, state.streak);
        reward = route.rightReward + Math.min((state.streak - 1) * route.streakBonus, route.maxStreakBonus);
      } else {
        reward = Math.round(route.rightReward / 2);
      }
      state.money += reward;
      state.stats.earned += reward;
      state.stars[enc.id] = Math.max(state.stars[enc.id] || 0, stars);
      for (const id of enc.features || []) if (!state.unlocked.includes(id)) state.unlocked.push(id);
      state.encounterIndex = index + 1;
      if (state.encounterIndex >= r.encounters.length) state.stage = 'minigame';
      persist();
      return { reward, stars, streak: misses === 0 ? state.streak : 0 };
    },
    onContinue() {
      clearSession();
      if (state.stage === 'minigame') show(minigameIntro);
      else playCurrent();
    },
    onCallHome() { show(callHomeScreen); },
  });
}

function callHomeScreen() {
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji ring', 'aria-hidden': 'true' }, '📞'),
    h('h1', {}, 'Llamas a casa…'),
    bi('p', `—¿Otra vez sin dinero? Bueno, te mandamos ${route.callHomeAmount} 💰. ¡Y come bien!`,
      `"Out of money again? OK, we're sending you ${route.callHomeAmount} 💰. And eat properly!"`, S()),
    bi('p', 'Sigues el viaje donde lo dejaste. Tu racha vuelve a empezar.',
      'You continue where you left off. Your streak starts over.', S(), { class: 'muted' }),
    h('button', { class: 'btn big', type: 'button', onclick: () => {
      state.money = route.callHomeAmount;
      state.streak = 0;
      state.stats.callsHome++;
      clearSession();
      persist();
      sfx.coin();
      playCurrent();
    } }, '💸 Gracias, ¡sigo!'),
  ));
}

// ---------- minigames ----------
function minigameIntro() {
  const r = region();
  const g = game(r.minigame);
  const played = state.minigameBest[g.id] != null;
  mount(
    h('p', { class: 'muted' }, `${r.emoji} Reto final de ${r.name_es}`),
    h('h1', {}, `${g.emoji} ${g.title_es}`),
    h('div', { class: 'card' }, bi('p', g.intro_es, g.intro_en, S())),
    h('p', { class: 'muted' }, `⏱️ ${g.seconds} segundos. Cada error te quita tiempo.`),
    played ? h('p', { class: 'muted' }, `Tu mejor resultado: ${state.minigameBest[g.id]}`) : null,
    h('button', { class: 'btn big', type: 'button', onclick: () => playMinigame(g) }, '🎮 ¡A jugar!'),
  );
}

function playMinigame(g) {
  sfx.tap();
  stopMinigame();
  currentScreen = () => minigameIntro();
  const onFinish = (res) => {
    const outcome = applyMinigameResult(g, res);
    show(minigameResults, g, res, outcome);
    if (outcome.stars === 3 || outcome.record) { confetti(30); sfx.fanfare(); } else sfx.coin();
  };
  if (g.type === 'sort') runSort(g, S(), { onFinish });
  else runMatch(g, S(), { onFinish });
}

function scoreMinigame(g, res) {
  if (g.type === 'match') {
    const all = res.score === res.total;
    return {
      stars: all && res.mistakes <= 1 ? 3 : all ? 2 : 1,
      reward: res.score * 4 + (all ? res.timeLeft : 0),
    };
  }
  const ratio = res.score / res.total;
  return {
    stars: ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1,
    reward: res.score * 3 + (res.score === res.total ? 15 : 0),
  };
}

function applyMinigameResult(g, res) {
  const { stars, reward } = scoreMinigame(g, res);
  const firstTime = state.minigameBest[g.id] == null;
  const record = !firstTime && res.score > state.minigameBest[g.id];
  state.minigameBest[g.id] = Math.max(state.minigameBest[g.id] ?? 0, res.score);
  state.stars[g.id] = Math.max(state.stars[g.id] || 0, stars);
  // Money only the first time, so replays can't be farmed.
  if (firstTime) { state.money += reward; state.stats.earned += reward; }
  persist();
  return { stars, reward, firstTime, record };
}

function minigameResults(g, res, { stars, reward, firstTime, record }) {
  const r = region();

  const missList = res.misses.length ? h('div', { class: 'card' },
    h('h3', {}, '📝 Para repasar'),
    h('ul', {}, res.misses.slice(0, 8).map((m) => h('li', {},
      m.left ? [`${m.left} = ${m.right}`, S().english && m.en ? h('span', { class: 'en' }, ` ${m.en}`) : null]
        : [fmt(m.text), ' → ', h('strong', {}, g.categories.find((c) => c.id === m.answer).label), ' ',
          m.ipa ? h('span', { class: 'ipa' }, m.ipa) : null,
          m.why_es ? h('div', { class: 'muted' }, fmt(m.why_es)) : null])))) : null;

  const inRegion = !state.completed.includes(r.id) && r.minigame === g.id;
  mount(
    h('div', { class: 'title-screen' },
      h('div', { class: 'emoji' }, g.emoji),
      h('h1', {}, res.score === res.total ? '¡Perfecto!' : stars >= 2 ? '¡Muy bien!' : '¡Buen intento!'),
      h('div', { class: 'stars big pop-in' }, starsText(stars)),
      h('p', { class: 'score-line' }, `✓ ${res.score} / ${res.total}`),
      firstTime ? h('p', { class: 'reward-big' }, `+${reward} 💰`) : record ? h('p', { class: 'reward-big' }, '🏆 ¡Nuevo récord!') : null,
    ),
    missList,
    inRegion ? h('button', { class: 'btn big', type: 'button', onclick: () => finishRegion() }, '🛂 ¡Sellar el pasaporte!') : null,
    h('button', { class: 'btn secondary', type: 'button', onclick: () => playMinigame(g) }, '🔁 Jugar otra vez'),
    !inRegion ? h('button', { class: 'btn', type: 'button', onclick: () => show(mapScreen) }, '← Volver al mapa') : null,
  );
}

function finishRegion() {
  const r = region();
  if (!state.completed.includes(r.id)) state.completed.push(r.id);
  state.stage = 'shop';
  persist();
  show(stampScreen, r);
}

function stampScreen(r) {
  const learned = r.features.filter((id) => state.unlocked.includes(id)).map(feature).filter(Boolean);
  const rs = regionStars(r);
  mount(
    h('div', { class: 'title-screen' },
      h('div', { class: 'passport' },
        h('div', { class: 'passport-title' }, 'PASAPORTE'),
        h('div', { class: 'stamp big-stamp' }, h('span', {}, r.emoji), h('span', {}, r.place_es.split(' · ')[0]), h('small', {}, '✓ visitado')),
      ),
      h('h1', {}, `¡${r.name_es} completado!`),
      h('div', { class: 'stars big' }, `★ ${rs.got} / ${rs.max}`),
    ),
    h('div', { class: 'card' },
      h('h3', {}, '📓 Lo que has aprendido'),
      h('ul', {}, learned.map((f) => h('li', {}, f.name_es))),
    ),
    h('button', { class: 'btn big', type: 'button', onclick: () => { sfx.tap(); show(shopScreen); } }, '🛍️ Tienda de recuerdos →'),
  );
  setTimeout(() => { sfx.stamp(); confetti(36); }, 450);
}

// ---------- shop ----------
function shopScreen() {
  const r = region();
  const buy = (price, apply, btn) => {
    if (state.money < price) return;
    state.money -= price;
    apply();
    sfx.coin();
    floatText(btn, `−${price} 💰`, 'bad');
    persist();
    setTimeout(() => currentScreen(), 350);
  };
  const souvenirs = shop.souvenirs.filter((x) => x.region === r.id);
  mount(
    h('h1', {}, '🛍️ Tienda de recuerdos'),
    h('p', { class: 'muted' }, `${r.emoji} ${r.place_es} · Tienes ${state.money} 💰`),
    h('h3', {}, '🎒 Para el viaje'),
    shop.powerups.map((p) => h('div', { class: 'card shop-item' },
      h('div', { class: 'shop-emoji' }, p.emoji),
      h('div', { class: 'shop-info' },
        h('strong', {}, p.name_es), ` (tienes ${state.inventory[p.id] || 0})`,
        bi('div', p.desc_es, p.desc_en, S(), { class: 'muted' })),
      h('button', { class: 'buy', type: 'button', disabled: state.money < p.price,
        onclick: (e) => buy(p.price, () => { state.inventory[p.id] = (state.inventory[p.id] || 0) + 1; }, e.currentTarget) }, `${p.price} 💰`),
    )),
    h('h3', {}, '🎁 Recuerdos'),
    souvenirs.map((x) => {
      const owned = state.souvenirs.includes(x.id);
      return h('div', { class: 'card shop-item' + (owned ? ' owned' : '') },
        h('div', { class: 'shop-emoji' }, x.emoji),
        h('div', { class: 'shop-info' }, h('strong', {}, x.name_es), bi('div', x.desc_es, x.desc_en, S(), { class: 'muted' })),
        owned ? h('span', { class: 'buy owned-tag' }, '✓ En la maleta')
          : h('button', { class: 'buy', type: 'button', disabled: state.money < x.price,
            onclick: (e) => buy(x.price, () => state.souvenirs.push(x.id), e.currentTarget) }, `${x.price} 💰`),
      );
    }),
    h('button', { class: 'btn big', type: 'button', onclick: leaveShop },
      state.regionIndex + 1 >= route.regions.length ? '🏁 Terminar el viaje' : '🚐 ¡A la carretera! →'),
  );
}

function leaveShop() {
  sfx.tap();
  if (state.regionIndex + 1 >= route.regions.length) {
    state.finished = true;
    persist();
    return show(endScreen);
  }
  state.vanFrom = state.regionIndex;
  state.regionIndex++;
  state.stage = 'intro';
  state.encounterIndex = 0;
  persist();
  show(mapScreen);
}

// ---------- end ----------
function rank() {
  const all = route.regions.reduce((a, r) => { const x = regionStars(r); return { got: a.got + x.got, max: a.max + x.max }; }, { got: 0, max: 0 });
  const p = all.got / all.max;
  const name = p >= 0.9 ? '🏆 Leyenda de la carretera' : p >= 0.75 ? '📡 Radar de acentos' : p >= 0.5 ? '🎒 Oído de mochila' : '🗺️ Turista con el mapa al revés';
  return { ...all, name };
}

function endScreen() {
  const rk = rank();
  mount(h('div', { class: 'title-screen' },
    h('div', { class: 'emoji', 'aria-hidden': 'true' }, '🏁🎉'),
    h('h1', {}, '¡Fin del viaje!'),
    h('p', { class: 'rank pop-in' }, rk.name),
    h('div', { class: 'stars big' }, `★ ${rk.got} / ${rk.max}`),
    bi('p', 'Has recorrido España, México y el Caribe. Cada variedad del español es igual de válida: ahora entiendes un poco mejor a quienes la hablan.',
      'You have travelled through Spain, Mexico and the Caribbean. Every variety of Spanish is equally valid: now you understand its speakers a little better.', S()),
    h('div', { class: 'card stats-grid' },
      h('div', {}, h('strong', {}, state.stats.correct), h('small', {}, 'aciertos')),
      h('div', {}, h('strong', {}, `🔥${state.bestStreak}`), h('small', {}, 'mejor racha')),
      h('div', {}, h('strong', {}, state.stats.earned), h('small', {}, '💰 ganados')),
      h('div', {}, h('strong', {}, state.stats.callsHome), h('small', {}, '📞 llamadas')),
      h('div', {}, h('strong', {}, `${state.unlocked.length}/${features.length}`), h('small', {}, '📓 rasgos')),
      h('div', {}, h('strong', {}, `${state.souvenirs.length}/${shop.souvenirs.length}`), h('small', {}, '🎁 recuerdos')),
    ),
    h('button', { class: 'btn big', type: 'button', onclick: () => show(arcadeIntro) }, '🕵️ Modo detective'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(bagScreen) }, '🧳 Ver la maleta'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(notebookScreen) }, '📓 Ver el cuaderno'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => { if (confirm('¿Empezar un viaje nuevo? Se borrará el progreso.')) resetGame(); } }, 'Volver a empezar'),
    h('p', {}, h('a', { href: '../' }, 'Ver otras versiones')),
  ));
  setTimeout(() => { confetti(50); sfx.fanfare(); }, 300);
}

// ---------- arcade ----------
function arcadeIntro() {
  const g = game('cb-detective');
  mount(
    h('h1', {}, '🕵️ Modo detective'),
    bi('p', '60 segundos. Frases de todo el viaje. ¿Cuántas puedes clasificar? Cada error te quita 2 segundos.',
      '60 seconds. Sentences from the whole trip. How many can you sort? Each mistake costs 2 seconds.', S()),
    h('p', { class: 'stars big' }, `🏆 Récord: ${state.arcadeBest}`),
    h('button', { class: 'btn big', type: 'button', onclick: () => {
      sfx.tap();
      currentScreen = () => arcadeIntro();
      runSort(g, S(), { endless: true, onFinish: (res) => {
        const record = res.score > state.arcadeBest;
        state.arcadeBest = Math.max(state.arcadeBest, res.score);
        persist();
        show(arcadeResults, res, record);
        if (record) { confetti(40); sfx.fanfare(); } else sfx.coin();
      } });
    } }, '🎮 ¡Empezar!'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => show(mapScreen) }, '← Volver'),
  );
}

function arcadeResults(res, record) {
  mount(
    h('div', { class: 'title-screen' },
      h('div', { class: 'emoji' }, '🕵️'),
      h('h1', {}, record ? '🏆 ¡Nuevo récord!' : '¡Se acabó el tiempo!'),
      h('p', { class: 'score-line' }, `✓ ${res.score} aciertos de ${res.total}`),
      h('p', { class: 'muted' }, `Récord: ${state.arcadeBest}`),
    ),
    res.misses.length ? h('div', { class: 'card' }, h('h3', {}, '📝 Para repasar'),
      h('ul', {}, res.misses.slice(0, 8).map((m) => h('li', {}, fmt(m.text), h('div', { class: 'muted' }, fmt(m.why_es)))))) : null,
    h('button', { class: 'btn big', type: 'button', onclick: () => show(arcadeIntro) }, '🔁 Otra vez'),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => show(mapScreen) }, '← Mapa'),
  );
}

// ---------- bag (suitcase) ----------
function bagScreen(back) {
  mount(
    h('h1', {}, '🧳 Mi maleta'),
    h('div', { class: 'card stats-grid' },
      h('div', {}, h('strong', {}, state.money), h('small', {}, '💰 dinero')),
      h('div', {}, h('strong', {}, `🔥${state.bestStreak}`), h('small', {}, 'mejor racha')),
      h('div', {}, h('strong', {}, state.arcadeBest), h('small', {}, '🕵️ récord')),
    ),
    h('h3', {}, '🎒 Objetos'),
    h('div', { class: 'card' }, shop.powerups.map((p) => h('p', {}, `${p.emoji} ${p.name_es}: `, h('strong', {}, state.inventory[p.id] || 0),
      h('div', { class: 'muted' }, p.desc_es)))),
    h('h3', {}, `🎁 Recuerdos (${state.souvenirs.length}/${shop.souvenirs.length})`),
    h('div', { class: 'souvenir-grid' }, shop.souvenirs.map((x) => {
      const owned = state.souvenirs.includes(x.id);
      return h('div', { class: 'souvenir' + (owned ? '' : ' locked'), title: owned ? x.desc_es : '' },
        h('span', { class: 'shop-emoji' }, owned ? x.emoji : '❔'), h('small', {}, owned ? x.name_es : '???'));
    })),
    h('h3', {}, `🏅 Logros (${state.achievements.length}/${ACHIEVEMENTS.length})`),
    h('div', { class: 'card' }, ACHIEVEMENTS.map((a) => {
      const got = state.achievements.includes(a.id);
      return h('div', { class: 'achievement' + (got ? '' : ' locked') },
        h('span', { class: 'ach-emoji' }, got ? a.emoji : '🔒'),
        h('div', {}, h('strong', {}, a.name), h('div', { class: 'muted' }, a.desc)));
    })),
    h('button', { class: 'btn secondary', type: 'button', onclick: () => openOverlay(settingsScreen) }, '⚙️ Ajustes'),
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'),
  );
}

// ---------- notebook ----------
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
    h('div', { class: 'progress' }, h('i', { style: `width:${(state.unlocked.length / features.length) * 100}%` })),
    h('p', { class: 'muted' }, `${state.unlocked.length} de ${features.length} rasgos descubiertos`),
    items,
    h('button', { class: 'btn', type: 'button', onclick: () => show(back) }, '← Volver'),
  );
}

// ---------- settings ----------
function settingsScreen(back) {
  const toggle = (key, label, sub, after) => h('label', { class: 'setting' },
    h('span', {}, label, h('br'), h('small', { class: 'muted' }, sub)),
    h('input', { type: 'checkbox', checked: !!state.settings[key], onchange: (e) => {
      state.settings[key] = e.target.checked;
      after?.();
      persist();
    } }),
  );
  mount(
    h('h1', {}, '⚙️ Ajustes'),
    h('div', { class: 'card' },
      toggle('sound', 'Sonido', 'Efectos de sonido del juego.', () => { setSound(state.settings.sound); sfx.tap(); }),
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
  shownMoney = null;
  clearSession();
  show(titleScreen);
}

// ---------- review mode (?dev) ----------
function reviewScreen() {
  mount(
    h('h1', {}, '🔍 Revisar contenido'),
    h('p', { class: 'muted' }, 'Vista previa de cada encuentro y minijuego. No cambia tu partida.'),
    route.regions.map((r) => h('div', { class: 'card' },
      h('h3', {}, `${r.emoji} ${r.name_es}`),
      r.encounters.map((enc, i) => h('button', {
        class: 'btn secondary', type: 'button',
        onclick: () => { clearSession(); show(previewScreen, r, enc, i); },
      }, `${i + 1}. ${enc.title}${enc.reviewed === false ? ' ⚠️' : ' ✓'}`)),
      (() => {
        const g = game(r.minigame);
        return h('button', { class: 'btn secondary', type: 'button', onclick: () => {
          stopMinigame();
          const onFinish = () => show(reviewScreen);
          if (g.type === 'sort') runSort(g, S(), { onFinish }); else runMatch(g, S(), { onFinish });
        } }, `🎮 ${g.title_es}${g.reviewed === false ? ' ⚠️' : ' ✓'}`);
      })(),
    )),
    h('button', { class: 'btn', type: 'button', onclick: () => show(titleScreen) }, '← Volver'),
  );
}

function previewScreen(r, enc, i) {
  renderEncounter({ state, features, settings: S(), characters: route.characters }, {
    region: r, encounter: enc, number: i + 1, total: r.encounters.length, preview: true,
    pistas: () => 0, usePista: () => false,
    onWrong: () => ({ cost: 0, insured: false, out: false }),
    onRight: () => ({ reward: 0, stars: 3, streak: 0 }),
    onContinue: () => { clearSession(); show(reviewScreen); },
    onCallHome: () => {},
  });
}

boot();
