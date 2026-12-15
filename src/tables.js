// Rearrange the tables in the shops you own in Point Lookout, between days (end-of-day screen).
// A top-down plan of the shop: drag tables around, add or remove them, then Done.
// Saved per shop in save.layouts[lotId] = [{ dx, d }]: dx = metres from the middle (left/right),
// d = metres in from the front wall.
import { PROPERTIES, BUSINESSES } from './shops.js';

export const MAX_TABLES = 6;

export function defaultTables(id) {
  return PROPERTIES[id] ? [{ dx: -2.2, d: 2.4 }, { dx: 2.2, d: 2.4 }] : [];
}

// where tables may go in a lot: away from the side walls, the front door and the counter at the back
export function tableBounds(lot) {
  const W = lot.x1 - lot.x0, D = lot.z1 - lot.z0;
  const side = BUSINESSES[lot.id] ? 1.4 : 0.8; // businesses have shelves along the walls
  return { minDx: -W / 2 + side, maxDx: W / 2 - side, minD: 1.2, maxD: D - 2.6 };
}

// rot: quarter turns (0 = chairs front and back, 1 = 90°, 2 = 180°, 3 = 270°; turning again is 360° = 0)
export function clampTable(lot, t) {
  const b = tableBounds(lot);
  return { dx: Math.max(b.minDx, Math.min(b.maxDx, t.dx)), d: Math.max(b.minD, Math.min(b.maxD, t.d)), rot: ((t.rot | 0) % 4 + 4) % 4 };
}

// where the two chairs of a table go, in plan metres (dx, d), for its turn
export function chairOffsets(rot) {
  const k = ((rot | 0) % 4 + 4) % 4;
  // 0: chairs toward the door and the counter; 90°: left/right; 180° and 270° are the same chairs swapped
  return k % 2 === 0 ? [[0, -0.6], [0, 0.6]] : [[-0.6, 0], [0.6, 0]];
}

export class TableEditor {
  constructor(game) {
    this.game = game;
    this.panel = this.makePanel();
    this.lotId = null;
    this.drag = -1;
  }

  ownedLots() {
    return this.game.shops.lots.filter((l) => this.game.shops.owns(l.id));
  }

  tablesFor(id) {
    return this.game.save.layouts?.[id] ?? defaultTables(id);
  }

  makePanel() {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.id = 'tables-panel';
    el.innerHTML = `<div class="panel tables"><h2>Rearrange tables</h2>
      <p class="tables-pick buttons"></p>
      <p class="tables-hint">Drag a table to move it. Click one, then Turn 90° (or press R) to turn it 90°, 180°, 270° or all the way round. The front door is at the bottom, the counter at the top.</p>
      <canvas width="420" height="300"></canvas>
      <div class="buttons"><button class="tables-turn">Turn 90°</button><button class="tables-add">Add a table</button><button class="tables-remove">Remove a table</button><button class="tables-reset">Reset</button></div>
      <div class="buttons"><button class="big tables-done">Done</button></div></div>`;
    document.body.appendChild(el);
    this.canvas = el.querySelector('canvas');
    el.querySelector('.tables-pick').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.lot) { this.lotId = b.dataset.lot; this.render(); }
    });
    el.querySelector('.tables-add').addEventListener('click', () => this.add());
    el.querySelector('.tables-turn').addEventListener('click', () => this.turn());
    addEventListener('keydown', (e) => { if (e.code === 'KeyR' && el.style.display === 'flex') this.turn(); });
    el.querySelector('.tables-remove').addEventListener('click', () => this.remove());
    el.querySelector('.tables-reset').addEventListener('click', () => this.set(defaultTables(this.lotId)));
    el.querySelector('.tables-done').addEventListener('click', () => this.close());
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      const p = this.toPlan(e);
      const list = this.tablesFor(this.lotId);
      this.drag = list.findIndex((t) => Math.hypot(t.dx - p.dx, t.d - p.d) < 0.6);
      if (this.drag >= 0) { this.selected = this.drag; c.setPointerCapture(e.pointerId); this.render(); }
    });
    c.addEventListener('pointermove', (e) => {
      if (this.drag < 0) return;
      const list = [...this.tablesFor(this.lotId)];
      list[this.drag] = clampTable(this.lot(), { ...this.toPlan(e), rot: list[this.drag].rot });
      this.set(list, false);
    });
    c.addEventListener('pointerup', () => { if (this.drag >= 0) { this.drag = -1; this.set(this.tablesFor(this.lotId)); } });
    return el;
  }

  lot() { return this.game.shops.lots.find((l) => l.id === this.lotId); }

  // plan geometry: front wall at the bottom of the canvas
  frame() {
    const lot = this.lot();
    const W = lot.x1 - lot.x0, D = lot.z1 - lot.z0;
    const px = Math.min(34, (this.canvas.width - 20) / W, (this.canvas.height - 44) / D); // pixels per metre
    const ox = (this.canvas.width - W * px) / 2, oy = (this.canvas.height - D * px) / 2;
    return { W, D, ox, oy, px };
  }

  toPlan(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * this.canvas.width, y = ((e.clientY - r.top) / r.height) * this.canvas.height;
    const f = this.frame();
    return { dx: (x - f.ox) / f.px - f.W / 2, d: f.D - (y - f.oy) / f.px };
  }

  set(list, save = true) {
    const s = this.game.save;
    s.layouts = { ...(s.layouts || {}), [this.lotId]: list.map((t) => ({ dx: +t.dx.toFixed(2), d: +t.d.toFixed(2), rot: ((t.rot | 0) % 4 + 4) % 4 })) };
    if (save) { this.game.persist(); this.game.shops.dress(this.lot()); }
    this.render();
  }

  add() {
    const list = this.tablesFor(this.lotId);
    if (list.length >= MAX_TABLES) return;
    const b = tableBounds(this.lot());
    // first free spot on a rough grid
    for (let d = b.minD + 0.6; d <= b.maxD; d += 1.4) for (let dx = b.minDx; dx <= b.maxDx; dx += 1.4) {
      if (list.every((t) => Math.hypot(t.dx - dx, t.d - d) > 1.3)) return this.set([...list, { dx, d }]);
    }
    this.set([...list, { dx: 0, d: (b.minD + b.maxD) / 2 }]);
  }

  // turn the picked table a quarter turn (the last one added if none is picked)
  turn() {
    const list = [...this.tablesFor(this.lotId)];
    if (!list.length) return;
    const i = this.selected != null && this.selected < list.length ? this.selected : list.length - 1;
    this.selected = i;
    list[i] = { ...list[i], rot: ((list[i].rot | 0) + 1) % 4 };
    this.set(list);
  }

  remove() {
    const list = this.tablesFor(this.lotId);
    if (list.length) this.set(list.slice(0, -1));
  }

  render() {
    const lots = this.ownedLots();
    const pick = this.panel.querySelector('.tables-pick');
    pick.innerHTML = lots.map((l) => `<button data-lot="${l.id}" class="${l.id === this.lotId ? 'picked' : ''}">${PROPERTIES[l.id]?.becomes ?? BUSINESSES[l.id]?.name}</button>`).join('');
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.lotId) return;
    const f = this.frame(), lot = this.lot(), b = tableBounds(lot), PX = f.px;
    // floor and walls
    ctx.fillStyle = '#d8c8ae'; ctx.fillRect(f.ox, f.oy, f.W * PX, f.D * PX);
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 4; ctx.strokeRect(f.ox, f.oy, f.W * PX, f.D * PX);
    // front door (bottom) and counter (top)
    ctx.fillStyle = '#d8c8ae'; ctx.fillRect(f.ox + (f.W / 2 - 0.65) * PX, f.oy + f.D * PX - 3, 1.3 * PX, 6);
    ctx.fillStyle = '#6a5040'; const cw = Math.min(4, f.W - 2);
    ctx.fillRect(f.ox + (f.W - cw) / 2 * PX, f.oy + 0.7 * PX, cw * PX, 0.6 * PX);
    ctx.fillStyle = '#333'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('counter', this.canvas.width / 2, f.oy + 0.7 * PX - 4);
    ctx.fillText('front door', this.canvas.width / 2, f.oy + f.D * PX + 14);
    // allowed area
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#8a7560'; ctx.lineWidth = 1;
    ctx.strokeRect(f.ox + (f.W / 2 + b.minDx) * PX, f.oy + (f.D - b.maxD) * PX, (b.maxDx - b.minDx) * PX, (b.maxD - b.minD) * PX);
    ctx.setLineDash([]);
    // tables with chairs
    this.tablesFor(this.lotId).forEach((t, i) => {
      const x = f.ox + (f.W / 2 + t.dx) * PX, y = f.oy + (f.D - t.d) * PX;
      ctx.fillStyle = '#222';
      for (const [cx, cd] of chairOffsets(t.rot)) ctx.fillRect(x + cx * PX - 0.2 * PX, y - cd * PX - 0.2 * PX, 0.4 * PX, 0.4 * PX);
      ctx.fillStyle = '#c42a22'; ctx.fillRect(x - 0.4 * PX, y - 0.4 * PX, 0.8 * PX, 0.8 * PX);
      if (i === this.selected) { ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 3; ctx.strokeRect(x - 0.5 * PX, y - 0.5 * PX, PX, PX); }
      // a little mark showing which way it's turned
      ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${((t.rot | 0) % 4) * 90}°`, x, y + 3);
    });
    this.panel.querySelector('.tables-add').disabled = this.tablesFor(this.lotId).length >= MAX_TABLES;
  }

  // opened from the end-of-day screen: that screen comes back after Done
  show(prev) {
    const lots = this.ownedLots();
    if (!lots.length) { this.game.hud.toast('Buy one of the shops next door first, then you can arrange its tables.', 'bad'); return; }
    this.prev = prev;
    if (prev) prev.style.display = 'none';
    if (!lots.some((l) => l.id === this.lotId)) this.lotId = lots[0].id;
    this.panel.style.display = 'flex';
    this.render();
  }

  close() {
    this.panel.style.display = 'none';
    if (this.prev) this.prev.style.display = 'flex';
    this.prev = null;
  }
}
