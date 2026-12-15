// A pie in progress: its state (for scoring) and its 3D look.
// Pie-local coords: u, v in [-1, 1] across the pie. Round radius R, square half-size S.
import * as THREE from 'three';
import { ingredient } from './data.js';

export const R = 0.23; // 18" round, in meters
export const S = 0.22; // 18" square pan, half size
const N = 36; // stretch resolution (angles)
const GRID = 32; // coverage grid
const CANVAS = 256;
const DOUGH = new THREE.Color('#f0e0bf');
const GOLD = new THREE.Color('#d39a4c');
const BURNT = new THREE.Color('#2e1a0c');

let nextId = 1;
const geoCache = {};
function pieceGeo(shape, size) {
  const key = shape + size;
  if (geoCache[key]) return geoCache[key];
  let g;
  switch (shape) {
    case 'disc': g = new THREE.CylinderGeometry(size / 2, size / 2, 0.006, 12); break;
    case 'blob': g = new THREE.SphereGeometry(size / 2, 8, 6); g.scale(1, 0.45, 1); break;
    case 'ball': g = new THREE.SphereGeometry(size / 2, 8, 6); break;
    case 'lump': g = new THREE.DodecahedronGeometry(size / 2); g.scale(1, 0.6, 1); break;
    case 'square': g = new THREE.BoxGeometry(size, 0.008, size * 0.8); break;
    case 'strip': g = new THREE.BoxGeometry(size, 0.008, size * 0.3); break;
    case 'leaf': g = new THREE.SphereGeometry(size / 2, 8, 4); g.scale(1, 0.12, 0.5); break;
    case 'ring': g = new THREE.TorusGeometry(size / 2, size / 5, 6, 10); g.rotateX(Math.PI / 2); break;
    default: g = new THREE.SphereGeometry(size / 2, 6, 4);
  }
  geoCache[key] = g;
  return g;
}

export class Pie {
  constructor({ base, targetPizzaId = null, orderId = null, personal = false }) {
    this.id = nextId++;
    this.kind = 'pie';
    this.base = base; // 'dough_ball' | 'gf_dough' | 'pan'
    this.shape = base === 'pan' ? 'square' : 'round';
    this.personal = personal; // 10" pie
    const k = personal ? 10 / 18 : 1;
    this.R = R * k;
    this.S = S * k;
    this.targetPizzaId = targetPizzaId;
    this.orderId = orderId;
    this.floured = false;
    this.pressed = false;
    this.centerFirst = null;
    this.stretchDone = false;
    this.rimDamage = 0; // 0..1
    this.radius = new Float32Array(N).fill(0.3);
    this.events = []; // first use of each ingredient: {ing, phase}
    this.grids = new Map(); // paint coverage
    this.counts = new Map(); // pieces
    this.mess = 0;
    this.bake = 0;
    this.baked = false; // has been in and out of the oven
    this.cuts = [];
    this.pieceList = []; // every topping piece {i, u, v, p} so the pie can be sent to other players
    this.tintables = [];

    this.group = new THREE.Group();
    const doughColor = base === 'gf_dough' ? new THREE.Color('#e3cfa0') : DOUGH.clone();
    this.doughMat = new THREE.MeshStandardMaterial({ color: doughColor.clone(), roughness: 0.85 });
    this.doughMat.userData.base = doughColor.clone();
    this.tintables.push({ mat: this.doughMat, strength: 1 });
    if (this.shape === 'square') this.buildPan();
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(personal ? 0.055 : 0.075, 14, 10), this.doughMat);
    this.ball.scale.y = 0.6;
    this.ball.position.y = 0.03;
    this.group.add(this.ball);
  }

  get size() {
    return this.shape === 'square' ? this.S : this.R;
  }

  // ---------- dough ----------
  buildPan() {
    const pan = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: '#1d1d1d', metalness: 0.6, roughness: 0.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2 * this.S + 0.03, 0.006, 2 * this.S + 0.03), m);
    base.position.y = 0.003;
    pan.add(base);
    for (const [x, z, w, d] of [[0, this.S + 0.015, 2 * this.S + 0.03, 0.006], [0, -this.S - 0.015, 2 * this.S + 0.03, 0.006], [this.S + 0.015, 0, 0.006, 2 * this.S + 0.03], [-this.S - 0.015, 0, 0.006, 2 * this.S + 0.03]]) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), m);
      e.position.set(x, 0.0175, z);
      pan.add(e);
    }
    this.pan = pan;
    this.group.add(pan);
  }

  edge(a) {
    if (this.shape === 'round') return 1;
    return 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
  }

  flour() {
    this.floured = true;
    const c = this.base === 'gf_dough' ? '#ecdcb4' : '#f6ecd6';
    this.doughMat.color.set(c);
    this.doughMat.userData.base = new THREE.Color(c);
  }

  // first press: returns message
  press(u, v) {
    const d = Math.hypot(u, v);
    this.pressed = true;
    this.centerFirst = d < 0.3;
    this.radius.fill(0.45);
    this.group.remove(this.ball);
    this.buildStretchMesh();
    return this.centerFirst ? 'Pressed the middle first. Now work it outward.' : 'You pressed the edge first. The pizza maker presses the middle first!';
  }

  buildStretchMesh() {
    const pos = new Float32Array((N * 2 + 1) * 3);
    const idx = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(0, 1 + j, 1 + i); // top fan
      idx.push(1 + i, 1 + j, 1 + N + i, 1 + j, 1 + N + j, 1 + N + i); // side
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.stretchMesh = new THREE.Mesh(g, this.doughMat);
    this.group.add(this.stretchMesh);
    this.updateStretchMesh();
  }

  updateStretchMesh() {
    const pos = this.stretchMesh.geometry.attributes.position;
    const h = 0.014 + (1 - this.avgStretch()) * 0.02;
    pos.setXYZ(0, 0, h + 0.006, 0);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = this.radius[i] * this.edge(a) * this.size;
      pos.setXYZ(1 + i, Math.cos(a) * r, h, Math.sin(a) * r);
      pos.setXYZ(1 + N + i, Math.cos(a) * r, 0.004, Math.sin(a) * r);
    }
    pos.needsUpdate = true;
    this.stretchMesh.geometry.computeVertexNormals();
    this.stretchMesh.geometry.computeBoundingSphere();
  }

  avgStretch() {
    let s = 0;
    for (const r of this.radius) s += r;
    return s / N;
  }

  minStretch() {
    return Math.min(...this.radius);
  }

  // drag while stretching. u,v pie-local. Returns event string or null.
  stretch(u, v) {
    if (!this.pressed || this.stretchDone) return null;
    const a = Math.atan2(v, u);
    const d = Math.hypot(u, v) / this.edge(a);
    let event = null;
    if (d > 0.97) {
      this.rimDamage = Math.min(1, this.rimDamage + 0.02);
      event = 'rim';
    }
    const ai = ((Math.round((a / (Math.PI * 2)) * N) % N) + N) % N;
    for (let k = -3; k <= 3; k++) {
      const i = (ai + k + N) % N;
      const fall = 1 - Math.abs(k) / 4;
      const target = Math.min(1, d + 0.05);
      if (d > this.radius[i] - 0.15 && target > this.radius[i]) {
        this.radius[i] = Math.min(target, this.radius[i] + 0.035 * fall);
      }
    }
    if (this.minStretch() >= 0.93) this.finishStretch();
    else this.updateStretchMesh();
    return event;
  }

  finishStretch() {
    this.stretchDone = true;
    this.group.remove(this.stretchMesh);
    const rimMat = this.doughMat;
    if (this.shape === 'round') {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(this.R, this.R, 0.012, 40), this.doughMat);
      disc.position.y = 0.006;
      this.group.add(disc);
      const rimTube = 0.02 * (1 - this.rimDamage * 0.7);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(this.R - rimTube, rimTube, 8, 40), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.014;
      this.group.add(rim);
    } else {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2 * this.S, 0.02, 2 * this.S), this.doughMat);
      slab.position.y = 0.012;
      this.group.add(slab);
      const t = 0.03 * (1 - this.rimDamage * 0.7);
      for (const [x, z, w, d] of [[0, this.S - t / 2, 2 * this.S, t], [0, -this.S + t / 2, 2 * this.S, t], [this.S - t / 2, 0, t, 2 * this.S], [-this.S + t / 2, 0, t, 2 * this.S]]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), rimMat);
        e.position.set(x, 0.02, z);
        this.group.add(e);
      }
    }
    // paint surface
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = CANVAS;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.topMat = new THREE.MeshStandardMaterial({ map: this.texture, transparent: true, roughness: 0.7, depthWrite: false });
    this.topMat.userData.base = new THREE.Color('#ffffff');
    this.tintables.push({ mat: this.topMat, strength: 0.55 });
    const geo = this.shape === 'round' ? new THREE.CircleGeometry(this.R, 48) : new THREE.PlaneGeometry(2 * this.S, 2 * this.S);
    this.top = new THREE.Mesh(geo, this.topMat);
    this.top.rotation.x = -Math.PI / 2;
    this.top.position.y = this.shape === 'round' ? 0.0135 : 0.027;
    this.top.renderOrder = 2;
    this.group.add(this.top);
    this.pieces = new THREE.Group();
    this.group.add(this.pieces);
  }

  get topY() {
    return this.shape === 'round' ? 0.0135 : 0.027;
  }

  // ---------- toppings ----------
  inside(u, v) {
    return this.shape === 'round' ? Math.hypot(u, v) < 0.86 : Math.max(Math.abs(u), Math.abs(v)) < 0.86;
  }
  onRim(u, v) {
    const d = this.shape === 'round' ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
    return d >= 0.86 && d <= 1.0;
  }

  noteUse(ingId, phase) {
    if (!this.events.find((e) => e.ing === ingId)) this.events.push({ ing: ingId, phase });
  }

  paint(ingId, u, v, phase) {
    if (!this.stretchDone) return;
    const ing = ingredient(ingId);
    const d = this.shape === 'round' ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
    if (d > 1.02) return;
    this.noteUse(ingId, phase);
    const isRim = ing.style === 'rim';
    const brush = ing.brush ?? (isRim ? 0.09 : ing.kind === 'sauce' ? 0.14 : 0.12);
    if (!isRim && ing.kind !== 'finish' && d > 0.95) this.mess = Math.min(1, this.mess + 0.01);
    // draw
    const g = this.ctx;
    const px = ((u + 1) / 2) * CANVAS, py = ((v + 1) / 2) * CANVAS, pr = (brush / 2) * CANVAS;
    g.save();
    if (this.shape === 'round') {
      g.beginPath();
      g.arc(CANVAS / 2, CANVAS / 2, CANVAS / 2, 0, Math.PI * 2);
      g.clip();
    }
    if (ing.kind === 'cheese' || ing.id === 'parm_shavings' || ing.id === 'sesame_crust') {
      g.fillStyle = ing.color;
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * pr;
        const len = 2 + Math.random() * 5;
        g.save();
        g.translate(px + Math.cos(a) * r, py + Math.sin(a) * r);
        g.rotate(Math.random() * Math.PI);
        g.fillRect(-len / 2, -1, len, 2);
        g.restore();
      }
    } else {
      g.globalAlpha = ing.kind === 'sauce' ? 0.55 : 0.8;
      g.fillStyle = ing.color;
      g.beginPath();
      g.arc(px, py, pr, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    this.texture.needsUpdate = true;
    // coverage
    if (!this.grids.has(ingId)) this.grids.set(ingId, new Uint8Array(GRID * GRID));
    const grid = this.grids.get(ingId);
    const cr = (brush / 2) * (GRID / 2);
    const cx = ((u + 1) / 2) * GRID, cy = ((v + 1) / 2) * GRID;
    for (let y = Math.floor(cy - cr); y <= Math.ceil(cy + cr); y++) {
      for (let x = Math.floor(cx - cr); x <= Math.ceil(cx + cr); x++) {
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= cr + 0.5) grid[y * GRID + x] = 1;
      }
    }
  }

  coverage(ingId) {
    const grid = this.grids.get(ingId);
    if (!grid) return 0;
    const rim = ingredient(ingId).style === 'rim';
    let hit = 0, total = 0;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const u = ((x + 0.5) / GRID) * 2 - 1, v = ((y + 0.5) / GRID) * 2 - 1;
        const inMask = rim ? this.onRim(u, v) : this.inside(u, v);
        if (!inMask) continue;
        total++;
        if (grid[y * GRID + x]) hit++;
      }
    }
    return total ? hit / total : 0;
  }

  addPiece(ingId, u, v, phase) {
    if (!this.stretchDone) return false;
    const d = this.shape === 'round' ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
    if (d > 0.9) return false;
    const ing = ingredient(ingId);
    this.noteUse(ingId, phase);
    const base = new THREE.Color(ing.color);
    const m = new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.7 });
    m.userData.base = base;
    if (phase === 'pre') this.tintables.push({ mat: m, strength: 0.5 });
    const mesh = new THREE.Mesh(pieceGeo(ing.shape, ing.size), m);
    if (this.personal) mesh.scale.setScalar(0.7);
    const layer = this.events.findIndex((e) => e.ing === ingId);
    mesh.position.set(u * this.size, this.topY + 0.004 + layer * 0.0015, v * this.size);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.pieces.add(mesh);
    this.counts.set(ingId, (this.counts.get(ingId) || 0) + 1);
    this.pieceList.push({ i: ingId, u: +u.toFixed(3), v: +v.toFixed(3), p: phase });
    return true;
  }

  amount(ingId) {
    const ing = ingredient(ingId);
    return ing.style === 'pieces' ? this.counts.get(ingId) || 0 : this.coverage(ingId);
  }

  // fraction of the recipe minimum reached (0..1)
  amountScore(ingId) {
    const ing = ingredient(ingId);
    return Math.min(1, this.amount(ingId) / ing.min);
  }

  usedIngredients() {
    return this.events.map((e) => e.ing);
  }

  // ---------- oven ----------
  setBake(b) {
    this.bake = b;
    const g = Math.min(1, b);
    const burnt = Math.max(0, Math.min(1, (b - 1.15) / 0.45));
    for (const { mat, strength } of this.tintables) {
      const c = mat.userData.base.clone();
      const mult = new THREE.Color(1, 1, 1).lerp(GOLD, g * strength);
      c.multiply(mult);
      c.lerp(BURNT, burnt * strength);
      mat.color.copy(c);
    }
  }

  // ---------- cutting ----------
  // returns {ok, msg}
  addCut(a, b) {
    const dx = b.u - a.u, dv = b.v - a.v;
    const len = Math.hypot(dx, dv);
    if (len < 1.2) return { ok: false, msg: 'Drag the wheel all the way across the pie.' };
    const ang = Math.atan2(dv, dx);
    let line;
    if (this.shape === 'round') {
      // distance from center to the line
      const dist = Math.abs(a.u * dv - a.v * dx) / len;
      if (dist > 0.2) return { ok: false, msg: 'Round pies are cut through the middle.' };
      const norm = ((ang % Math.PI) + Math.PI) % Math.PI;
      if (this.cuts.some((c) => Math.min(Math.abs(c.ang - norm), Math.PI - Math.abs(c.ang - norm)) < 0.25)) return { ok: false, msg: 'Already cut there.' };
      line = { ang: norm };
    } else {
      const horiz = Math.abs(Math.sin(ang)) < 0.3, vert = Math.abs(Math.cos(ang)) < 0.3;
      if (!horiz && !vert) return { ok: false, msg: 'Square pies are cut in straight rows.' };
      const dir = horiz ? 'h' : 'v';
      const off = horiz ? (a.v + b.v) / 2 : (a.u + b.u) / 2;
      if (this.cuts.some((c) => c.dir === dir && Math.abs(c.off - off) < 0.2)) return { ok: false, msg: 'Already cut there.' };
      line = { dir, off };
    }
    this.cuts.push(line);
    this.drawCut(line);
    return { ok: true, msg: `Cut ${this.cuts.length}` };
  }

  drawCut(line) {
    const m = new THREE.MeshBasicMaterial({ color: '#4a2a14' });
    const y = this.topY + 0.012;
    let mesh;
    if (this.shape === 'round') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(2 * this.R, 0.002, 0.004), m);
      mesh.rotation.y = -line.ang;
      mesh.position.y = y;
    } else {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(line.dir === 'h' ? 2 * this.S : 0.004, 0.002, line.dir === 'h' ? 0.004 : 2 * this.S), m);
      mesh.position.set(line.dir === 'v' ? line.off * this.S : 0, y, line.dir === 'h' ? line.off * this.S : 0);
    }
    this.group.add(mesh);
  }

  slices() {
    if (this.shape === 'round') return this.cuts.length * 2;
    const h = this.cuts.filter((c) => c.dir === 'h').length, v = this.cuts.filter((c) => c.dir === 'v').length;
    return (h + 1) * (v + 1);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      if (o.material && o.material !== this.doughMat) o.material.dispose?.();
    });
    this.texture?.dispose();
  }
}

// ---------- sending a pie to another player (multiplayer) ----------
const toB64 = (u8) => btoa(String.fromCharCode(...u8));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function serializePie(p) {
  return {
    base: p.base, t: p.targetPizzaId, o: p.orderId, per: p.personal, fl: p.floured, pr: p.pressed, cf: p.centerFirst,
    sd: p.stretchDone, rd: p.rimDamage, r: [...p.radius].map((x) => +x.toFixed(3)), ev: p.events, mess: p.mess,
    bake: p.bake, bk: p.baked, cuts: p.cuts, pcs: p.pieceList,
    g: Object.fromEntries([...p.grids].map(([k, v]) => [k, toB64(v)])),
    img: p.stretchDone && p.canvas ? p.canvas.toDataURL('image/png') : null,
  };
}

export function deserializePie(d) {
  const p = new Pie({ base: d.base, targetPizzaId: d.t, orderId: d.o, personal: d.per });
  if (d.fl) p.flour();
  p.rimDamage = d.rd || 0;
  if (d.pr) {
    p.press(0, 0);
    p.centerFirst = d.cf;
    p.radius.set(d.r);
    if (d.sd) p.finishStretch(); else p.updateStretchMesh();
  }
  if (d.sd) {
    for (const pc of d.pcs || []) p.addPiece(pc.i, pc.u, pc.v, pc.p);
    for (const [k, v] of Object.entries(d.g || {})) p.grids.set(k, fromB64(v));
    if (typeof d.img === 'string' && d.img.startsWith('data:image/png;base64,')) { // only a picture made by the game
      const im = new Image();
      im.onload = () => { p.ctx.drawImage(im, 0, 0); p.texture.needsUpdate = true; };
      im.src = d.img;
    }
    for (const c of d.cuts || []) { p.cuts.push(c); p.drawCut(c); }
  }
  p.events = d.ev || [];
  p.mess = d.mess || 0;
  p.baked = !!d.bk;
  p.setBake(d.bake || 0);
  return p;
}

// A finished, cut pie (used to stock the slice case at the start of each day).
export function makeReadyPie(pz) {
  const pie = new Pie({ base: pz.shape === 'square' ? 'pan' : pz.base || 'dough_ball', targetPizzaId: pz.id, personal: pz.size === '10in' });
  pie.flour();
  pie.press(0, 0);
  pie.radius.fill(1);
  pie.finishStretch();
  addToppings(pie, pz);
  pie.setBake(1);
  pie.baked = true;
  autoCut(pie, pz);
  return pie;
}

// recipe toppings (before the oven) that this pie is still missing
export function missingToppings(pie, pz) {
  if (!pz?.recipe || pie.baked) return [];
  return pz.recipe.layers.flat().filter((id) => pie.amountScore(id) < 0.9);
}

// put the recipe's toppings on (only the ones still missing), in recipe order
export function addToppings(pie, pz, only = null) {
  for (const id of pz.recipe.layers.flat()) {
    if (only && !only.includes(id)) continue;
    const ing = ingredient(id);
    if (ing.style === 'pieces') {
      const have = pie.counts.get(id) || 0;
      for (let i = have; i < ing.min + 2; i++) {
        const a = i * 2.39996, r = 0.78 * Math.sqrt((i + 0.5) / (ing.min + 2));
        pie.addPiece(id, Math.cos(a) * r, Math.sin(a) * r, 'pre');
      }
    } else {
      for (let y = -1; y <= 1; y += 0.06) for (let x = -1; x <= 1; x += 0.06) {
        if (ing.style === 'rim' ? pie.onRim(x, y) : pie.inside(x, y)) pie.paint(id, x, y, 'pre');
      }
    }
  }
}

// cut a pie the right way for its recipe (used by workers and the slice case)
export function autoCut(pie, pz) {
  if (pie.shape === 'square') {
    for (const off of [-0.33, 0.33]) pie.addCut({ u: off, v: -1 }, { u: off, v: 1 });
    for (const off of [-0.5, 0, 0.5]) pie.addCut({ u: -1, v: off }, { u: 1, v: off });
  } else {
    const n = (pz?.recipe.cut ?? 8) / 2;
    for (let k = 0; k < n; k++) {
      const a = (k * Math.PI) / n;
      pie.addCut({ u: -Math.cos(a), v: -Math.sin(a) }, { u: Math.cos(a), v: Math.sin(a) });
    }
  }
}
