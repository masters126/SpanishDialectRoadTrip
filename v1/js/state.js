// Game state and localStorage persistence.
// Each version keeps its own save key so a new version never touches an old one's saves.
const SAVE_KEY = 'sdrt:v1:save';
const SCHEMA_VERSION = 1;

export function defaultState(startBudget) {
  return {
    schemaVersion: SCHEMA_VERSION,
    started: false,
    regionIndex: 0,      // index into route.regions
    encounterIndex: 0,   // index into the current region's encounters
    budget: startBudget,
    completed: [],       // region ids with a stamp
    unlocked: [],        // feature ids in the Cuaderno
    finished: false,
    stats: { correct: 0, wrong: 0, callsHome: 0 },
    settings: { english: false, ipa: false },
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

export function load(startBudget) {
  const fresh = defaultState(startBudget);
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

export function reset(startBudget) {
  const s = storage();
  if (s) s.removeItem(SAVE_KEY);
  return defaultState(startBudget);
}
