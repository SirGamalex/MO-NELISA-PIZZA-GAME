// Garlic knots: a tray of knots tied from one dough ball. The method here is a guess (inferred).
import * as THREE from 'three';
import { side, ingredient } from './data.js';

const W = 0.2; // half width of the work area on the bench / tray

let nextId = 1;
export class KnotTray {
  constructor({ orderId = null } = {}) {
    this.id = `k${nextId++}`;
    this.kind = 'knots';
    this.base = 'knot_dough';
    this.targetPizzaId = 'garlic_knots';
    this.orderId = orderId;
    this.recipe = side('garlic_knots').recipe;
    this.count = this.recipe.knots;
    this.floured = false;
    this.cuts = [];
    this.tied = [];
    this.stretchDone = false; // "ready for the oven", same flag pies use
    this.bake = 0;
    this.baked = false;
    this.brushed = new Map(); // ingredient -> Set of knot indexes
    this.events = [];
    this.tintables = [];
    this.group = new THREE.Group();
    this.doughMat = new THREE.MeshStandardMaterial({ color: '#f0e0bf', roughness: 0.85 });
    this.doughMat.userData.base = new THREE.Color('#f0e0bf');
    this.tintables.push({ mat: this.doughMat, strength: 1 });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 0.04, 0.006, 2 * W * 0.7 + 0.04), new THREE.MeshStandardMaterial({ color: '#9aa0a6', metalness: 0.6, roughness: 0.4 }));
    tray.position.y = 0.003;
    this.group.add(tray);
    this.log = new THREE.Mesh(new THREE.BoxGeometry(2 * W * 0.9, 0.03, 0.08), this.doughMat);
    this.log.position.y = 0.021;
    this.group.add(this.log);
    this.cutMeshes = [];
    this.knotMeshes = [];
  }

  get size() { return W; }
  get topY() { return 0.03; }

  flour() {
    this.floured = true;
    this.doughMat.color.set('#f6ecd6');
    this.doughMat.userData.base = new THREE.Color('#f6ecd6');
  }

  // positions of the pieces along the log, in u (-0.9..0.9)
  pieceCenters() {
    const xs = [-0.9, ...this.cuts.sort((a, b) => a - b), 0.9];
    const out = [];
    for (let i = 0; i < xs.length - 1; i++) out.push((xs[i] + xs[i + 1]) / 2);
    return out;
  }

  // drag across the log (top to bottom) to cut. Returns message.
  cut(a, b) {
    if (!this.floured) return { ok: false, msg: 'Flour the dough first.' };
    if (this.cuts.length >= this.count - 1) return { ok: false, msg: 'All cut. Now tie each piece.' };
    if (Math.abs(b.v - a.v) < 0.5) return { ok: false, msg: 'Drag across the dough log, top to bottom.' };
    const u = (a.u + b.u) / 2;
    if (Math.abs(u) > 0.85) return { ok: false, msg: 'Cut along the log, not past the ends.' };
    if (this.cuts.some((c) => Math.abs(c - u) < 0.12)) return { ok: false, msg: 'Too close to another cut.' };
    this.cuts.push(u);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.035, 0.09), new THREE.MeshBasicMaterial({ color: '#7a5a3a' }));
    m.position.set(u * W, 0.022, 0);
    this.group.add(m);
    this.cutMeshes.push(m);
    if (this.cuts.length === this.count - 1) return { ok: true, msg: `Cut into ${this.count} pieces. Now click each one to tie it in a knot.` };
    return { ok: true, msg: `Cut ${this.cuts.length}` };
  }

  // click a piece to tie it
  tie(u) {
    if (this.cuts.length < this.count - 1) return { ok: false, msg: `Cut the log into ${this.count} pieces first.` };
    const centers = this.pieceCenters();
    let best = -1, bd = 0.2;
    centers.forEach((c, i) => {
      if (!this.tied.includes(i) && Math.abs(c - u) < bd) { bd = Math.abs(c - u); best = i; }
    });
    if (best < 0) return { ok: false, msg: 'Click an untied piece.' };
    this.tied.push(best);
    if (this.tied.length === this.count) this.layOut();
    else this.drawPartial(centers);
    return { ok: true, msg: this.tied.length === this.count ? 'All tied! Into the oven.' : `Tied ${this.tied.length}/${this.count}` };
  }

  drawPartial(centers) {
    for (const i of this.tied) {
      if (this.knotMeshes[i]) continue;
      const k = this.knotMesh();
      k.position.set(centers[i] * W, 0.035, 0.12 * W * 2);
      this.knotMeshes[i] = k;
    }
  }

  knotMesh() {
    const k = new THREE.Mesh(new THREE.TorusKnotGeometry(0.018, 0.008, 24, 6, 2, 3), this.doughMat);
    k.rotation.x = Math.PI / 2;
    this.group.add(k);
    return k;
  }

  // final layout: 2 rows of 3 on the tray
  layOut() {
    this.group.remove(this.log);
    for (const m of this.cutMeshes) this.group.remove(m);
    for (const k of this.knotMeshes) if (k) this.group.remove(k);
    this.knotMeshes = [];
    for (let i = 0; i < this.count; i++) {
      const k = this.knotMesh();
      const p = this.knotPos(i);
      k.position.set(p.u * W, 0.02, p.v * W);
      this.knotMeshes.push(k);
    }
    this.stretchDone = true;
  }

  knotPos(i) {
    const cols = Math.ceil(this.count / 2);
    return { u: -0.6 + (1.2 * (i % cols)) / Math.max(1, cols - 1), v: i < cols ? -0.3 : 0.3 };
  }

  // brush garlic oil / sprinkle parm over knots after the oven
  brush(ingId, u, v) {
    if (!this.baked) return;
    if (!this.events.find((e) => e.ing === ingId)) this.events.push({ ing: ingId, phase: 'post' });
    if (!this.brushed.has(ingId)) this.brushed.set(ingId, new Set());
    const set = this.brushed.get(ingId);
    const col = new THREE.Color(ingredient(ingId).color);
    for (let i = 0; i < this.count; i++) {
      const p = this.knotPos(i);
      if (Math.hypot(p.u - u, p.v - v) < 0.22 && !set.has(i)) {
        set.add(i);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.8 }));
        dot.scale.y = 0.4;
        dot.position.set(p.u * W + (Math.random() - 0.5) * 0.01, 0.04, p.v * W + (Math.random() - 0.5) * 0.01);
        this.group.add(dot);
      }
    }
  }

  amountScore(ingId) {
    return (this.brushed.get(ingId)?.size || 0) / this.count;
  }

  usedIngredients() { return this.events.map((e) => e.ing); }
  slices() { return 0; }

  setBake(b) {
    this.bake = b;
    const gold = new THREE.Color('#d39a4c'), burnt = new THREE.Color('#2e1a0c');
    const c = this.doughMat.userData.base.clone().multiply(new THREE.Color(1, 1, 1).lerp(gold, Math.min(1, b)));
    c.lerp(burnt, Math.max(0, Math.min(1, (b - 1.15) / 0.45)));
    this.doughMat.color.copy(c);
  }

  dispose() {
    this.group.removeFromParent();
  }
}

export function evaluateKnots(t) {
  const parts = [];
  const notes = [];
  const add = (label, got, max, note) => { parts.push({ label, got: Math.max(0, Math.min(max, got)), max }); if (note) notes.push(note); };
  add('Floured', t.floured ? 10 : 0, 10);
  add(`Cut into ${t.count}`, ((t.cuts.length + 1) / t.count) * 15, 15);
  add('Tied every knot', (t.tied.length / t.count) * 15, 15, t.tied.length < t.count ? 'Tie every piece.' : null);
  const b = t.bake;
  add('Bake', b >= 0.9 && b <= 1.12 ? 25 : 25 * Math.max(0, 1 - Math.abs(b - 1) / 0.4), 25, b < 0.9 ? 'Underbaked.' : b > 1.12 ? 'Too dark.' : null);
  const fin = t.recipe.finish;
  fin.forEach((id) => add(ingredient(id).name, t.amountScore(id) * (35 / fin.length), 35 / fin.length, t.amountScore(id) < 1 ? `Cover every knot with ${ingredient(id).name.toLowerCase()}.` : null));
  const extra = t.events.filter((e) => !fin.includes(e.ing));
  if (extra.length) { parts[parts.length - 1].got = Math.max(0, parts[parts.length - 1].got - 5); notes.push('Only garlic oil and Parmesan go on the knots.'); }
  const total = parts.reduce((s, p) => s + p.got, 0), max = parts.reduce((s, p) => s + p.max, 0);
  const quality = total / max;
  return { quality, stars: quality >= 0.85 ? 3 : quality >= 0.65 ? 2 : quality >= 0.4 ? 1 : 0, parts, notes };
}
