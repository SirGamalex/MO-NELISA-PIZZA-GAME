// Orders: counter customers (pay at the register, then wait for a pie, slice or knots)
// and dining-room tickets.
import * as THREE from 'three';
import { menuForDay, sidesForDay, pizza, item, orderPrice, money, SODA } from './data.js';

export const DAY_LENGTH = 420; // seconds of real time per shift
// Customers are patient (Gama asked for longer waits).
const MERCH = [['T-shirt', 25], ['hat', 20], ['mug', 15], ['hoodie', 45]];
export const PATIENCE = { register: 150, togo: 480, dine: 540, slice: 200 };
const MAX_OPEN = 3; // with no workers; every worker adds a little more
// Gama (2026-12-15): never more than 10 customers at once, even in a rush; 7 outside rushes
const CAP_RUSH = 10, CAP_NORMAL = 7;
// rushes, as a fraction of the shift (11 AM - 9 PM): lunch ~12:00-1:30, dinner ~6:00-7:30
const RUSHES = [{ name: 'Lunch rush', from: 0.1, to: 0.25 }, { name: 'Dinner rush', from: 0.7, to: 0.85 }];

let nextOrderId = 1;

export class Orders {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.auto = true; // false in the tutorial
    this.reset(1);
  }

  reset(day) {
    this.day = day;
    this.time = 0;
    this.nextSpawn = 5;
    this.rushName = null;
    for (const o of this.list) this.removeTicket(o);
    this.list = [];
    this.stats = { served: 0, missed: 0, earned: 0, tips: 0, stars: 0, pies: 0, slices: 0, knots: 0, refunds: 0, sodas: 0 };
    this.menu = menuForDay(day);
    this.sides = sidesForDay(day);
  }

  // orders being worked on (rung up / printed, not finished)
  get open() {
    return this.list.filter((o) => o.status === 'open');
  }

  // customers standing at the register (not still walking in)
  get atRegister() {
    return this.list.filter((o) => o.status === 'register' && o.customer?.state !== 'entering');
  }

  get active() {
    return this.list.filter((o) => o.status === 'open' || o.status === 'register' || o.status === 'seating');
  }

  get dayOver() {
    return this.time >= DAY_LENGTH;
  }

  update(dt) {
    if (this.game.mp?.guest) return; // in a friend's shop their game runs the orders
    if (this.auto) {
      this.time += dt;
      if (!this.dayOver) {
        this.nextSpawn -= dt;
        const staff = this.game.workers.list.length;
        const f = this.time / DAY_LENGTH;
        const rush = RUSHES.find((r) => f >= r.from && f < r.to);
        if (rush && this.rushName !== rush.name) {
          this.rushName = rush.name;
          this.game.hud.toast(`${rush.name}! Here they come...`, 'bad');
        } else if (!rush) this.rushName = null;
        if (this.nextSpawn <= 0) {
          const maxOpen = Math.min(rush ? CAP_RUSH : CAP_NORMAL, MAX_OPEN + staff * 2 + (rush ? 3 : 0));
          const here = () => Math.max(this.active.length, this.game.customers?.list?.filter((c) => c.state !== 'leaving').length ?? 0);
          // more workers = more customers; rushes bring groups through the door at once
          const group = rush ? 1 + Math.floor(Math.random() * Math.min(3, 1 + staff)) : staff >= 2 && Math.random() < 0.25 ? 2 : 1;
          for (let k = 0; k < group && here() < maxOpen; k++) this.spawn();
          const busy = 1 - Math.min(0.35, this.day * 0.04);
          this.nextSpawn = ((34 + Math.random() * 26) * busy) / (1 + staff * 0.45) / (rush ? 1.5 : 1) / (this.game.shops?.customerBoost ?? 1) / (this.game.cities?.customerBoost ?? 1);
        }
      }
    }
    // waiting too long for a paid cup: they want their money back
    for (const o of this.list) {
      if (!o.needsCup || o.status === 'gone') continue;
      o.cupT += dt;
      if (o.cupT > 90) {
        o.needsCup = false;
        const refund = SODA.price.cup;
        this.game.addMoney(-refund);
        this.stats.earned -= refund;
        this.stats.refunds += refund;
        if (o.status === 'done' && o.customer) this.game.customers.leave(o.customer, false);
        else if (o.customer) { o.customer.filled = true; this.game.customers.toCounter(o.customer); } // still wants their food
        this.game.hud.toast(`#${o.id} never got a cup (refunded ${money(refund)}).`, 'bad');
      }
    }
    for (const o of this.active) {
      if (o.patience === Infinity) continue;
      o.timeLeft -= o.status === 'seating' ? dt * 0.4 : dt; // diners waiting to be seated / for a menu are more patient
      if (o.timeLeft <= 0) this.expire(o);
    }
  }

  // pick a random order; options can force type / item (tutorial, tests)
  spawn(opts = {}) {
    const slicey = this.menu.filter((p) => p.price.slice != null);
    let type = opts.type;
    let id = opts.pizzaId;
    if (!type) {
      const r = Math.random();
      type = r < 0.34 ? 'togo' : r < 0.64 ? 'dine' : r < 0.9 ? 'slice' : 'soda';
      if (type === 'slice' && !slicey.length) type = 'togo';
    }
    if (type === 'soda') id = SODA.id;
    if (!id) {
      if (type !== 'slice' && this.sides.length && Math.random() < 0.15) {
        id = this.sides[(Math.random() * this.sides.length) | 0].id;
      } else if (type === 'slice') {
        const inCase = this.game.sliceCase.stock.filter((s) => s.slices > 0).map((s) => pizza(s.pizzaId)).filter((x) => x.price.slice != null);
        id = (inCase.length && Math.random() < 0.7 ? inCase[(Math.random() * inCase.length) | 0] : slicey[(Math.random() * slicey.length) | 0]).id;
      } else {
        // newer pies show up a bit more often so they get practiced
        const weights = this.menu.map((x) => (x.unlockDay === this.day ? 2 : 1));
        let t = Math.random() * weights.reduce((a, b) => a + b, 0);
        id = this.menu[weights.findIndex((w) => (t -= w) < 0)].id;
      }
    }
    const counter = type !== 'dine';
    const patience = opts.patience ?? (counter ? PATIENCE.register : PATIENCE.dine) * (this.game.shops?.patienceBoost ?? 1);
    const soda = type === 'soda' || (counter && (opts.soda ?? Math.random() < 0.25));
    const o = { id: nextOrderId++, type, pizzaId: id, soda, patience, timeLeft: patience, status: counter ? 'register' : 'seating', customer: null, paid: 0 };
    this.list.push(o);
    o.customer = this.game.customers.spawn(o);
    // dining room: they get seated and handed a menu first; the ticket prints once they've ordered
    const name = item(id).name;
    this.game.hud.toast(type === 'dine' ? 'Guests for the dining room are coming in.' : 'A customer is at the register.');
    this.game.audio?.ding();
    return o;
  }

  // ring up a counter customer: they pay now and wait for their food
  ringUp(o) {
    if (this.game.mp?.guest) { this.game.mp.intent('ringUp', o); o.status = 'pending'; return; } // the host's game rings it up
    const price = orderPrice(o);
    o.paid = price;
    if (o.type === 'soda') {
      // just a cup: they fill it themselves and refill as much as they want this visit
      o.status = 'done';
      this.stats.served++;
      this.stats.earned += price;
      this.stats.sodas = (this.stats.sodas || 0) + 1;
      this.game.addMoney(price);
      o.needsCup = true;
      o.cupT = 0;
      this.game.hud.toast(`Sold a soda cup: ${money(price)}. Hand them a cup!`, 'good');
      this.game.audio?.cash();
      return;
    }
    if (o.soda) { this.stats.sodas = (this.stats.sodas || 0) + 1; o.needsCup = true; o.cupT = 0; }
    o.status = 'open';
    const p = o.patience === Infinity ? Infinity : (o.type === 'slice' ? PATIENCE.slice : PATIENCE.togo) * (this.game.shops?.patienceBoost ?? 1);
    o.patience = p;
    o.timeLeft = p;
    this.stats.earned += price;
    this.game.addMoney(price);
    if (o.customer && !o.needsCup) this.game.customers.toCounter(o.customer);
    this.game.hud.toast(`Rang up ${item(o.pizzaId).name}${o.type === 'slice' ? ' slice' : ''}${o.soda ? ' + soda (hand them a cup!)' : ''}: ${money(price)}`, 'good');
    this.game.audio?.cash();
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
    const words = item(o.pizzaId).name.split(' ');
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

  // a seated guest read the menu and ordered: the ticket prints
  printDine(o) {
    if (o.status !== 'seating' || this.game.mp?.guest) return;
    o.status = 'open';
    this.addTicket(o);
    this.game.hud.toast(`Dining room ticket: ${item(o.pizzaId).name}`);
    this.game.audio?.ding();
  }

  // hand a paid soda customer their empty cup; they go fill it at the fountain
  giveCup(o, by) {
    if (!o.needsCup) return;
    if (this.game.mp?.guest) { this.game.mp.intent('cup', o); o.needsCup = false; return; }
    o.needsCup = false;
    const c = o.customer;
    if (c && c.state !== 'leaving') this.game.customers.toCounter(c);
    this.game.audio?.thud();
    if (by) this.game.hud.toast(`${by} handed #${o.id} a cup.`);
  }

  expire(o) {
    const refund = o.paid;
    o.status = 'gone';
    this.stats.missed++;
    if (refund) {
      this.game.addMoney(-refund);
      this.stats.earned -= refund;
      this.stats.refunds += refund;
    }
    if (o.customer) this.game.customers.leave(o.customer, false);
    this.removeTicket(o);
    this.game.hud.toast(`${item(o.pizzaId).name} customer walked out${refund ? ` (refunded ${money(refund)})` : ''}.`, 'bad');
  }

  // pay: money for this order now (dining room pays on delivery), tip: extra
  complete(o, pay, tip, stars, delivered = false) {
    if (this.game.mp?.guest) { this.game.mp.intent('complete', o, { pay, tip, stars, delivered }); o.status = 'done'; return; }
    o.status = 'done';
    this.stats.served++;
    // MO'NELISA Gelato: customers add dessert to pies and knots
    const dessert = pay > 0 && o.type !== 'slice' && o.type !== 'soda' ? this.game.shops?.dessertBonus ?? 0 : 0;
    if (dessert) { pay += dessert; this.game.addMoney(dessert); }
    // a book from the library next door: +10% tips today
    const tipBoost = this.game.shops?.tipBoost ?? 1;
    if (tip > 0 && tipBoost > 1) { const extra = +(tip * (tipBoost - 1)).toFixed(2); tip += extra; this.game.addMoney(extra); }
    // merch rack upgrade: happy customers sometimes buy a shirt, hat or mug
    if (stars > 0 && this.game.save.upgrades?.includes('merch') && Math.random() < 0.25) {
      const m = MERCH[(Math.random() * MERCH.length) | 0];
      pay += m[1]; this.game.addMoney(m[1]); this.stats.merch = (this.stats.merch || 0) + m[1];
      this.game.hud.toast(`#${o.id} also bought a MO'NELISA ${m[0]}: +${money(m[1])}`, 'good');
    }
    this.stats.earned += pay;
    this.stats.tips += tip;
    this.stats.stars += stars;
    if (o.type === 'slice') this.stats.slices++;
    else if (pizza(o.pizzaId)) this.stats.pies++;
    else this.stats.knots++;
    // with a waiter on, dining-room food waits at the pass until they carry it to the table
    if (o.type === 'dine' && o.customer && stars > 0 && !delivered && this.game.workers.list.some((w) => w.role === 'server')) o.awaitingDelivery = true;
    else if (o.customer) this.game.customers.leave(o.customer, stars > 0);
    this.removeTicket(o);
  }

  // in-game time in minutes after midnight (11:00 AM to 9:00 PM)
  minutes() {
    return 11 * 60 + (Math.min(this.time, DAY_LENGTH) / DAY_LENGTH) * 600;
  }

  clock() {
    const mins = this.minutes();
    const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
    const hh = ((h + 11) % 12) + 1;
    return `${hh}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }
}
