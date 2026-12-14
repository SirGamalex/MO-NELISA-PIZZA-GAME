// Real sunrise/sunset for Point Lookout, NY on today's date, so the sky outside the windows
// matches the in-game clock (in December it's dark by about 4:30 PM).
import * as THREE from 'three';

const LAT = 40.5923, LON = -73.5828;
const rad = Math.PI / 180;

// minutes east of UTC for New York on this date (handles daylight saving time)
function nyOffset(date) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date);
    const v = Object.fromEntries(parts.map((p) => [p.type, +p.value]));
    const asUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour % 24, v.minute);
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    return -date.getTimezoneOffset();
  }
}

// NOAA approximation; returns local minutes after midnight
export function sunTimes(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.floor((date.getTime() - start) / 864e5);
  const g = (2 * Math.PI / 365) * (doy - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(LAT * rad) * Math.cos(decl)) - Math.tan(LAT * rad) * Math.tan(decl)) / rad;
  const tz = nyOffset(date);
  return { sunrise: 720 - 4 * (LON + ha) - eqt + tz, sunset: 720 - 4 * (LON - ha) - eqt + tz };
}

export const fmt = (mins) => {
  const t = Math.round(mins);
  const h = Math.floor(t / 60), m = t % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

const DAY = new THREE.Color('#9fd0f2'), DUSK = new THREE.Color('#f0a06a'), NIGHT = new THREE.Color('#0c1630');

export class Daylight {
  constructor(scene, props) {
    this.scene = scene;
    this.props = props;
    this.times = sunTimes();
    this.color = new THREE.Color();
  }

  // 1 = full day, 0 = night, for a time in minutes after midnight
  light(mins) {
    const { sunrise, sunset } = this.times;
    const up = THREE.MathUtils.clamp((mins - (sunrise - 25)) / 55, 0, 1);
    const down = THREE.MathUtils.clamp((sunset + 30 - mins) / 60, 0, 1);
    return Math.min(up, down);
  }

  update(mins) {
    const f = this.light(mins);
    const { sunset, sunrise } = this.times;
    const nearDusk = Math.max(0, 1 - Math.min(Math.abs(mins - sunset), Math.abs(mins - sunrise)) / 35);
    this.color.copy(NIGHT).lerp(DAY, f).lerp(DUSK, nearDusk * 0.6 * (1 - Math.abs(f - 0.5) * 1.2));
    this.scene.background = this.color;
    this.scene.fog?.color.copy(this.color);
    this.props.sky?.material.color.copy(this.color);
    if (this.props.sun) this.props.sun.intensity = 0.15 + 0.75 * f;
    if (this.props.hemi) this.props.hemi.intensity = 0.65 + 0.45 * f;
    if (this.props.streetLights) for (const l of this.props.streetLights) l.intensity = (1 - f) * 2.2;
    this.f = f;
  }
}
