// Progress lives in localStorage: 3 save slots, each with its own username.
const SLOT_KEY = (i) => `monelisa-pizza-slot-${i}`;
const OLD_KEY = 'monelisa-pizza-save-v1';
export const SLOTS = 3;

export const DEFAULT_SAVE = { version: 2, name: 'Pizza Maker', day: 1, money: 0, bestDay: 0, totalServed: 0, tutorialDone: false, drawings: [], owned: [], cities: [], location: 'home', upgrades: [], offers: {}, haggle: {}, branchStaff: {}, layouts: {}, cityStaff: {}, settings: { sensitivity: 1, volume: 0.25, padSensitivity: 1 } };

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function normalize(s) {
  return { ...DEFAULT_SAVE, ...s, settings: { ...DEFAULT_SAVE.settings, ...(s.settings || {}) } };
}

// move a save from the first version into slot 1
function migrate() {
  const old = read(OLD_KEY);
  if (old && !read(SLOT_KEY(0))) {
    try {
      localStorage.setItem(SLOT_KEY(0), JSON.stringify(normalize(old)));
      localStorage.removeItem(OLD_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function listSlots() {
  migrate();
  return Array.from({ length: SLOTS }, (_, i) => {
    const s = read(SLOT_KEY(i));
    return s ? normalize(s) : null;
  });
}

export function loadSlot(i) {
  const s = read(SLOT_KEY(i));
  return s ? normalize(s) : null;
}

export function newSave(name) {
  const s = structuredClone(DEFAULT_SAVE);
  s.name = (name || '').trim().slice(0, 20) || 'Pizza Maker';
  return s;
}

export function saveSlot(i, state) {
  if (i == null) return;
  try {
    localStorage.setItem(SLOT_KEY(i), JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep playing */
  }
}

export function wipeSlot(i) {
  try {
    localStorage.removeItem(SLOT_KEY(i));
  } catch {
    /* ignore */
  }
}
