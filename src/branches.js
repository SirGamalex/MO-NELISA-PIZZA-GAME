// Your other shops in Point Lookout (the storefronts and businesses you bought).
// Each one can have its own crew (separate from the pizzeria's). With a crew, customers walk in
// off the sidewalk, buy something at the counter and leave. More crew = more customers.
// Each shop's sales minus its crew's wages are added at the end of the day.
import * as THREE from 'three';
import { PROPERTIES, BUSINESSES } from './shops.js';

export const BRANCH_WAGE = 10; // per worker per day
// what one customer spends at each place (made-up)
const SALE = { lavender: 6, beige: 5, blue: 9, white: 12, brick: 15, clambar: 14, pharmacy: 9, library: 2 };
const SHIRTS = ['#c41e1e', '#1d3557', '#2a9d8f', '#e76f51', '#6d597a'];
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const CLOTHES = ['#457b9d', '#e9c46a', '#f4a261', '#90be6d', '#b5838d', '#577590', '#f28482', '#4d908e'];

const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
export function person(shirt, skin, apron = false) {
  const g = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 8), lam('#2b2d42'));
  legs.position.y = 0.4; g.add(legs);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.65, 8), lam(shirt));
  body.position.y = 1.15; g.add(body);
  if (apron) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.02), lam('#f4f1ea')); a.position.set(0, 1.05, 0.22); g.add(a); }
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), lam(skin));
  head.position.y = 1.65; g.add(head);
  return g;
}

export class Branches {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.shops.group.add(this.group); // hidden with the town when you work in another city
    this.crews = {}; // lotId -> [worker meshes]
    this.people = []; // customers walking around the other shops
    this.reset();
  }

  get shops() { return this.game.shops; }
  name(id) { return PROPERTIES[id]?.becomes ?? BUSINESSES[id]?.name ?? id; }
  // bigger shops can have a bigger crew: about one worker per 2.5 m of storefront (3 to 6)
  maxCrew(id) {
    const lot = this.shops.lots.find((l) => l.id === id);
    return lot ? Math.max(3, Math.min(6, Math.round((lot.x1 - lot.x0) / 2.5))) : 4;
  }
  crew(id) { return this.game.save?.branchStaff?.[id] || 0; }

  hire(id, delta) {
    const s = this.game.save;
    if (!this.shops.owns(id)) return;
    const n = Math.max(0, Math.min(this.maxCrew(id), this.crew(id) + delta));
    s.branchStaff = { ...(s.branchStaff || {}), [id]: n };
    this.game.persist();
    this.layout();
  }

  // a new day: clear today's customers and counts
  reset() {
    for (const p of this.people) p.mesh.removeFromParent();
    this.people = [];
    this.sales = {}; // lotId -> customers today
    this.timers = {};
    this.layout();
  }

  // geometry helpers for a lot
  spots(lot) {
    const south = lot.face === 'south';
    const fz = south ? lot.z1 : lot.z0, bz = south ? lot.z0 : lot.z1, s = south ? 1 : -1;
    const mx = (lot.x0 + lot.x1) / 2;
    return { s, mx, south, out: new THREE.Vector3(mx, 0, fz + s * 1.6), door: new THREE.Vector3(mx, 0, fz - s * 0.6), counterZ: bz + s * 1.75, staffZ: bz + s * 0.55 };
  }

  // put each crew behind its shop's counter
  layout() {
    for (const list of Object.values(this.crews)) for (const m of list) m.removeFromParent();
    this.crews = {};
    for (const lot of this.shops?.lots || []) {
      const n = this.shops.owns(lot.id) ? this.crew(lot.id) : 0;
      if (!n) continue;
      const sp = this.spots(lot);
      const busy = BUSINESSES[lot.id]; // the old owner stands in the middle of a business: spread around them
      this.crews[lot.id] = [];
      for (let i = 0; i < n; i++) {
        const m = person(SHIRTS[(i + lot.id.length) % SHIRTS.length], SKIN[(i * 3 + lot.id.length) % SKIN.length], true);
        const off = (busy ? [-1.0, 1.0, -1.6, 1.6, -2.2, 2.2] : [-0.5, 0.5, -1.3, 1.3, -2.0, 2.0])[i] ?? 0;
        m.position.set(sp.mx + off, 0, sp.staffZ);
        m.rotation.y = sp.south ? 0 : Math.PI;
        m.userData.phase = i * 1.7;
        lot.group.add(m); // shown only where the shop is (Point Lookout or a city's town)
        this.crews[lot.id].push(m);
      }
    }
  }

  update(dt) {
    const t = performance.now() / 1000;
    for (const list of Object.values(this.crews)) for (const m of list) m.position.y = Math.abs(Math.sin(t * 2 + m.userData.phase)) * 0.03;
    for (const lot of this.shops.lots) {
      const n = this.shops.owns(lot.id) ? this.crew(lot.id) : 0;
      if (!n || this.game.orders.dayOver) continue;
      this.timers[lot.id] = (this.timers[lot.id] ?? 4 + Math.random() * 8) - dt;
      const inside = this.people.filter((p) => p.lot === lot).length;
      if (this.timers[lot.id] <= 0 && inside < 2 + n) {
        this.timers[lot.id] = (22 + Math.random() * 16) / n;
        this.spawn(lot, n);
      }
    }
    for (const p of [...this.people]) this.step(p, dt);
  }

  spawn(lot, n) {
    const sp = this.spots(lot);
    const mesh = person(CLOTHES[(Math.random() * CLOTHES.length) | 0], SKIN[(Math.random() * SKIN.length) | 0]);
    const start = sp.out.clone().add(new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * 4, 0, 0));
    mesh.position.copy(start);
    lot.group.add(mesh);
    const at = new THREE.Vector3(sp.mx + (Math.random() - 0.5) * Math.min(2.4, n * 0.9), 0, sp.counterZ);
    this.people.push({ mesh, lot, path: [sp.out.clone(), sp.door.clone(), at], back: [sp.door.clone(), sp.out.clone(), start], wait: 3 + Math.random() * 4 / n, state: 'in' });
  }

  step(p, dt) {
    const target = p.path[0];
    if (target) {
      const pos = p.mesh.position;
      const d = target.clone().sub(pos); d.y = 0;
      const len = d.length(), sp = 1.3 * dt;
      if (len <= sp) { pos.copy(target); p.path.shift(); }
      else { pos.addScaledVector(d.normalize(), sp); p.mesh.rotation.y = Math.atan2(d.x, d.z); }
      return;
    }
    if (p.state === 'in') {
      p.wait -= dt;
      if (p.wait > 0) return;
      this.sales[p.lot.id] = (this.sales[p.lot.id] || 0) + 1; // bought something
      // about half of them sit down at a free table for a bit (wherever you arranged the tables)
      const spots = (p.lot.tableSpots || []).filter((t) => !this.people.some((q) => q.seat === t));
      if (spots.length && Math.random() < 0.5) {
        const t = spots[(Math.random() * spots.length) | 0];
        p.seat = t;
        const ch = t.chairs?.[(Math.random() * t.chairs.length) | 0] || { x: t.x, z: t.z + 0.6 };
        p.path = [new THREE.Vector3(ch.x, 0, ch.z)];
        p.state = 'sit';
        p.wait = 8 + Math.random() * 8;
        return;
      }
      p.state = 'out';
      p.path = p.back;
      return;
    }
    if (p.state === 'sit') {
      if (p.seat) p.mesh.rotation.y = Math.atan2(p.seat.x - p.mesh.position.x, p.seat.z - p.mesh.position.z); // face the table
      p.mesh.position.y = -0.32; // sitting on the stool
      p.wait -= dt;
      if (p.wait > 0) return;
      p.mesh.position.y = 0;
      p.seat = null;
      p.state = 'out';
      p.path = p.back;
      return;
    }
    p.mesh.removeFromParent();
    this.people.splice(this.people.indexOf(p), 1);
  }

  // end of day: each shop with a crew adds its sales minus that crew's wages
  dailyIncome() {
    const lines = [];
    for (const lot of this.shops.lots) {
      const n = this.shops.owns(lot.id) ? this.crew(lot.id) : 0;
      if (!n) continue;
      const c = this.sales[lot.id] || 0;
      lines.push([`${this.name(lot.id)}: crew of ${n}, ${c} customer${c === 1 ? '' : 's'} (minus ${n * BRANCH_WAGE} wages)`, c * (SALE[lot.id] || PROPERTIES[lot.id]?.sale || 5) - n * BRANCH_WAGE]);
    }
    return lines;
  }
}
