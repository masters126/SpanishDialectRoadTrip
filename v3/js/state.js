// Game state and localStorage persistence (one save key per version).
const SAVE_KEY = 'sdrt:v3:save';
const SCHEMA_VERSION = 1;
const HOMES = ['cu', 'pr', 'do'];

export function defaultState(startFuel) {
  return {
    schemaVersion: SCHEMA_VERSION,
    started: false,
    hometown: HOMES[Math.floor(Math.random() * HOMES.length)], // La Voz's secret
    phase: 'prologue',   // prologue | map | radio | town | night | finale | end
    town: null,          // current/destination town id
    visited: [],         // town ids, in order
    convIndex: 0,        // which conversation of the town
    node: null,          // current node id inside the conversation
    fuel: startFuel,
    tows: 0,
    trust: {},           // character -> number
    favors: [],          // conversation ids whose favour was granted
    clues: [],           // favour clue texts collected
    evidence: [],        // evidence ids pinned on the board
    nightsHeard: 0,
    radio: { seen: [], right: 0, total: 0, segment: 0, streak: 0 },
    unlocked: [],        // Cuaderno feature ids
    finale: { attempts: 0, solved: false, stars: 0, wrong: [] },
    settings: { english: false, ipa: false, sound: true },
  };
}

let storageOk = true;
function storage() {
  try {
    const k = '__sdrt_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    storageOk = false;
    return null;
  }
}

export function canSave() { return storageOk; }

export function load(startFuel) {
  const fresh = defaultState(startFuel);
  const s = storage();
  if (!s) return fresh;
  try {
    const raw = s.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const data = JSON.parse(raw);
    if (!data || data.schemaVersion !== SCHEMA_VERSION) return fresh;
    return {
      ...fresh,
      ...data,
      radio: { ...fresh.radio, ...data.radio },
      finale: { ...fresh.finale, ...data.finale },
      settings: { ...fresh.settings, ...data.settings },
    };
  } catch {
    return fresh;
  }
}

export function save(state) {
  const s = storage();
  if (!s) return;
  try { s.setItem(SAVE_KEY, JSON.stringify(state)); } catch { storageOk = false; }
}

export function reset(startFuel) {
  const s = storage();
  if (s) s.removeItem(SAVE_KEY);
  return defaultState(startFuel);
}
