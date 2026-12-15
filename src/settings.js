// Settings for the whole game (not per save): your name, sound, music, graphics and controls.
// Your name is what friends see in Play with friends. Kept in localStorage under its own key.
const KEY = 'monelisa-settings';

export const GRAPHICS = {
  low: { label: 'Low (fastest)', pixelRatio: 0.6, far: 170, fog: [35, 140] },
  medium: { label: 'Medium', pixelRatio: 1, far: 300, fog: [55, 200] },
  high: { label: 'High (sharpest)', pixelRatio: 2, far: 400, fog: [60, 230] },
};

export const DEFAULTS = { name: '', volume: 0.25, music: 0.12, sensitivity: 1, padSensitivity: 1, graphics: 'high', fov: 68 };

export function loadSettings() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* ignore */ }
  if (!s) {
    // first run with global settings: carry over the controls from the first save that has them
    s = {};
    for (let i = 0; i < 3; i++) {
      try {
        const old = JSON.parse(localStorage.getItem(`monelisa-pizza-slot-${i}`) || 'null');
        if (old?.settings) { Object.assign(s, old.settings); break; }
      } catch { /* ignore */ }
    }
  }
  const out = { ...DEFAULTS, ...s };
  if (!GRAPHICS[out.graphics]) out.graphics = 'high';
  return out;
}

export function storeSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: keep playing */ }
}

export function cleanName(n) {
  return String(n || '').replace(/[<>]/g, '').trim().slice(0, 20);
}
