// Game state and localStorage persistence.
// Each version keeps its own save key so a new version never touches an old one's saves.
const SAVE_KEY = 'sdrt:v2:save';
const SCHEMA_VERSION = 1;

export function defaultState(startMoney) {
  return {
    schemaVersion: SCHEMA_VERSION,
    started: false,
    regionIndex: 0,      // index into route.regions
    stage: 'intro',      // intro | encounters | minigame | shop
    encounterIndex: 0,   // index into the current region's encounters
    money: startMoney,
    streak: 0,
    bestStreak: 0,
    stars: {},           // encounter/minigame id -> 1..3 (best)
    completed: [],       // region ids with a stamp
    unlocked: [],        // feature ids in the Cuaderno
    inventory: { pista: 1, seguro: 0 },
    souvenirs: [],
    achievements: [],
    minigameBest: {},    // game id -> best score
    arcadeBest: 0,
    vanFrom: null,       // region index the van drives from on the next map view
    finished: false,
    stats: { correct: 0, wrong: 0, callsHome: 0, earned: 0 },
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

export function load(startMoney) {
  const fresh = defaultState(startMoney);
  const s = storage();
  if (!s) return fresh;
  try {
    const raw = s.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const data = JSON.parse(raw);
    if (!data || data.schemaVersion !== SCHEMA_VERSION) return fresh;
    // Merge so that fields added later get defaults.
    return {
      ...fresh,
      ...data,
      stats: { ...fresh.stats, ...data.stats },
      settings: { ...fresh.settings, ...data.settings },
      inventory: { ...fresh.inventory, ...data.inventory },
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

export function reset(startMoney) {
  const s = storage();
  if (s) s.removeItem(SAVE_KEY);
  return defaultState(startMoney);
}
