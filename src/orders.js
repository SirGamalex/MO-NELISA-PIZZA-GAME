// Orders: counter customers (take-out pies, slices) and dining-room tickets.
import * as THREE from 'three';
import { menuForDay, pizza } from './data.js';

export const DAY_LENGTH = 360; // seconds of real time per shift
const PATIENCE = { togo: 260, dine: 300, slice: 80 };
const MAX_OPEN = 4;

let nextOrderId = 1;

export class Orders {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.reset(1);
  }

  reset(day) {
    this.day = day;
    this.time = 0;
    this.nextSpawn = 4;
    for (const o of this.list) this.removeTicket(o);
    this.list = [];
    this.stats = { served: 0, missed: 0, earned: 0, tips: 0, stars: 0, pies: 0, slices: 0 };
    this.menu = menuForDay(day);
  }

  get open() {
    return this.list.filter((o) => o.status === 'open');
  }

  get dayOver() {
    return this.time >= DAY_LENGTH;
  }

  update(dt) {
    this.time += dt;
    if (!this.dayOver) {
      this.nextSpawn -= dt;
      if (this.nextSpawn <= 0) {
        if (this.open.length < MAX_OPEN) this.spawn();
        const busy = 1 - Math.min(0.4, this.day * 0.05);
        this.nextSpawn = (28 + Math.random() * 22) * busy;
      }
    }
    for (const o of this.open) {
      o.timeLeft -= dt;
      if (o.timeLeft <= 0) this.expire(o);
    }
  }

  spawn() {
    const slicey = this.menu.filter((p) => p.price.slice != null);
    const r = Math.random();
    let type = r < 0.4 ? 'togo' : r < 0.75 ? 'dine' : 'slice';
    if (type === 'slice' && !slicey.length) type = 'togo';
    let p;
    if (type === 'slice') {
      const inCase = this.game.sliceCase.stock.filter((s) => s.slices > 0).map((s) => pizza(s.pizzaId)).filter((x) => x.price.slice != null);
      p = inCase.length && Math.random() < 0.65 ? inCase[(Math.random() * inCase.length) | 0] : slicey[(Math.random() * slicey.length) | 0];
    } else {
      // newer pies show up a bit more often so they get practiced
      const weights = this.menu.map((x) => (x.unlockDay === this.day ? 2 : 1));
      let t = Math.random() * weights.reduce((a, b) => a + b, 0);
      p = this.menu[weights.findIndex((w) => (t -= w) < 0)];
    }
    const o = { id: nextOrderId++, type, pizzaId: p.id, patience: PATIENCE[type], timeLeft: PATIENCE[type], status: 'open', customer: null };
    if (type !== 'dine') o.customer = this.game.customers.spawn(o);
    else this.addTicket(o);
    this.list.push(o);
    this.game.hud.toast(type === 'dine' ? `Dining room ticket: ${p.name}` : type === 'slice' ? `Slice customer wants: ${p.name}` : `Take-out order: ${p.name}`);
    this.game.audio?.ding();
    return o;
  }

  addTicket(o) {
    const rail = this.game.room.props.ticketRail;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 128, 160);
    g.fillStyle = '#222'; g.font = 'bold 16px monospace';
    g.fillText(`#${o.id} DINING`, 8, 24);
    g.font = '14px monospace';
    const words = pizza(o.pizzaId).name.split(' ');
    let line = '', y = 52;
    for (const w of words) {
      if ((line + w).length > 13) { g.fillText(line, 8, y); y += 18; line = ''; }
      line += w + ' ';
    }
    g.fillText(line, 8, y);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    m.rotation.y = Math.PI; // readable from behind the counter
    o.ticketMesh = m;
    rail.add(m);
    this.layoutTickets();
  }

  removeTicket(o) {
    if (o.ticketMesh) {
      o.ticketMesh.removeFromParent();
      o.ticketMesh.material.map.dispose();
      o.ticketMesh = null;
      this.layoutTickets();
    }
  }

  layoutTickets() {
    const t = this.list.filter((o) => o.ticketMesh);
    t.forEach((o, i) => o.ticketMesh.position.set(0.7 - i * 0.2, -0.12, 0));
  }

  expire(o) {
    o.status = 'gone';
    this.stats.missed++;
    if (o.customer) this.game.customers.leave(o.customer, false);
    this.removeTicket(o);
    this.game.hud.toast(`${pizza(o.pizzaId).name} order walked out.`, 'bad');
  }

  complete(o, pay, tip, stars) {
    o.status = 'done';
    this.stats.served++;
    this.stats.earned += pay;
    this.stats.tips += tip;
    this.stats.stars += stars;
    if (o.type === 'slice') this.stats.slices++;
    else this.stats.pies++;
    if (o.customer) this.game.customers.leave(o.customer, stars > 0);
    this.removeTicket(o);
  }

  clock() {
    // 11:00 AM to 9:00 PM
    const mins = 11 * 60 + (Math.min(this.time, DAY_LENGTH) / DAY_LENGTH) * 600;
    const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
    const hh = ((h + 11) % 12) + 1;
    return `${hh}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }
}
