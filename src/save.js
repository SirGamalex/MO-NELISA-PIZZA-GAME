// Progress lives in localStorage.
const KEY = 'monelisa-pizza-save-v1';

export const DEFAULT_SAVE = { version: 1, day: 1, money: 0, bestDay: 0, totalServed: 0, settings: { sensitivity: 1, volume: 0.25 } };

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return { ...DEFAULT_SAVE, ...s, settings: { ...DEFAULT_SAVE.settings, ...(s.settings || {}) } };
  } catch {
    return null;
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep playing */
  }
}

export function wipe() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
