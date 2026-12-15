// Hired workers (made-up characters, never real staff). Each has a job:
//   register: rings up customers and serves slices
//   dough:    starts orders at the dough station
//   line:     sauce, cheese and toppings on the make line
//   oven:     bakes, and pulls YOUR pies out of the oven when they're done (onto the landing shelf)
//   cutting:  cuts, finishes and boxes/plates; also cuts your baked pies waiting on the shelf
//   server:   seats dining-room customers and brings their food to the table
//   any:      does whatever needs doing
// When no one has the job for the next step, the worker keeps going with it, so orders never get stuck.
// Pay: $10 a day, +$2.50 for every day after day 1. Max 10 people working, counting you.
import * as THREE from 'three';
import { pizza, item, isSide } from './data.js';
import { makeReadyPie, autoCut, missingToppings, addToppings } from './pie.js';
import { HOST_SPOT, MENU_STAND, WAITER_IDLE, DINING_ENTRY, DINING_EXIT, stepNpc, routeTo, routeBack } from './customers.js';
import { SPOT, AISLE_X, KITCHEN_Z, BAR, PIZZA_COUNTER, SLICE_CASE_MAX } from './room.js';
import { workerType } from './talk.js';

export const MAX_STAFF = 10; // including the player (Gama: 10 max)
export const wageFor = (day) => 10 + 2.5 * (Math.max(1, day) - 1);
export const ROLES = [
  { id: 'any', name: 'Any job' },
  { id: 'register', name: 'Cash register' },
  { id: 'dough', name: 'Dough' },
  { id: 'line', name: 'Make line' },
  { id: 'oven', name: 'Oven' },
  { id: 'cutting', name: 'Cutting' },
  { id: 'server', name: 'Waiter' },
];
export const roleName = (id) => ROLES.find((r) => r.id === id)?.name ?? id;

export const NAMES = ['Sal', 'Gina', 'Marco', 'Tess', 'Rudy', 'Nina', 'Leo', 'Bea', 'Vinny', 'Dot'];
const SHIRTS = ['#b3201c', '#2f5d8a', '#3f7a4a', '#6b4c9a', '#d6a228', '#1f7a7a', '#e07b39', '#444b55', '#8a2f3c', '#5a6a7a'];
// Where workers stand. Staff areas: the aisle behind the bar (x = AISLE_X) and the kitchen lane
// (z = KITCHEN_Z). Ways out to the customer side: around the front end of the bar, or through the
// gap at the east end of the pizza counter.
const KSTAND = SPOT.dough.z + 1.05; // in front of the back-wall stations
const PSTAND = PIZZA_COUNTER.z0 - 0.55; // behind the pizza counter
const SPOTS = {
  dough: [SPOT.dough.x + 0.1, KSTAND], make: [SPOT.make.x, KSTAND], oven: [SPOT.oven.x, KSTAND + 0.2], shelf: [SPOT.shelf.x, KSTAND],
  finish: [SPOT.finish.x, PSTAND], cut: [SPOT.cut.x, PSTAND], slice: [SPOT.slice.x, PSTAND],
  box: [AISLE_X, SPOT.box.z], register: [AISLE_X, SPOT.register.z], pass: [AISLE_X, SPOT.pass.z],
};
const FRONT_GAP = { inner: [AISLE_X, BAR.z1 + 0.75], outer: [BAR.x1 + 0.5, BAR.z1 + 1.0] };
const BACK_GAP = { inner: [PIZZA_COUNTER.x1 + 0.3, KITCHEN_Z], outer: [PIZZA_COUNTER.x1 + 0.3, PIZZA_COUNTER.z1 + 0.35] };
const inKitchen = (x, z) => z < PIZZA_COUNTER.z0 - 0.1;
export const behindCounter = (x, z) => inKitchen(x, z) || (x < BAR.x0 && z < BAR.z1 + 0.3);
const lane = ([x, z]) => (inKitchen(x, z) ? [x, KITCHEN_Z] : [AISLE_X, z]);
// a path between two staff-side points (aisle <-> kitchen through the corner)
function staffPath(a, b) {
  const same = inKitchen(...a) === inKitchen(...b);
  return same ? [lane(a), lane(b), b] : [lane(a), [AISLE_X, KITCHEN_Z], lane(b), b];
}
// which way out to the customer side: the back gap for the back of the room, else the front
const gapFor = (z) => (z < -4.5 ? BACK_GAP : FRONT_GAP);
const HOME = { register: 'register', dough: 'dough', line: 'make', oven: 'oven', cutting: 'cut' };
// production steps: where, how long, and whose job it is
const STAGES = {
  dough: { at: 'dough', time: 14, role: 'dough' },
  line: { at: 'make', time: 12, role: 'line' },
  oven: { at: 'oven', time: 3, role: 'oven' }, // slide it in
  bake: { at: 'oven', time: 0, role: 'nobody' }, // bakes by itself (the oven has 3 decks)
  pull: { at: 'oven', time: 1.5, role: 'oven' }, // take it out on time
  cutting: { at: 'cut', time: 9, role: 'cutting' },
  serve: { at: 'box', time: 2.5, role: 'cutting' },
};

function makeMesh(i) {
  const g = new THREE.Group();
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  for (const x of [-0.09, 0.09]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.78, 0.15), lam('#2b2f3a'));
    l.position.set(x, 0.39, 0);
    l.userData.leg = x;
    g.add(l);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.62, 8), lam(SHIRTS[i % SHIRTS.length]));
  body.position.y = 1.08;
  g.add(body);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.6, 0.02), lam('#f7f7f4'));
  apron.position.set(0, 0.95, 0.21);
  g.add(apron);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), lam(['#f1d3b6', '#b07a52', '#d9a77c', '#7d5236'][i % 4]));
  head.position.y = 1.55;
  g.add(head);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 10), lam('#ffffff'));
  hat.position.y = 1.68;
  g.add(hat);
  const carry = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16), lam('#d8a85a'));
  carry.position.set(0, 1.0, 0.35);
  carry.visible = false;
  g.add(carry);
  g.userData.carry = carry;
  return g;
}

export class Workers {
  constructor(game) {
    this.game = game;
    this.list = [];
  }

  // staff: [{ role }]
  setStaff(staff) {
    while (this.list.length > staff.length) this.list.pop().group.removeFromParent();
    staff.forEach((s, i) => {
      if (!this.list[i]) {
        const group = makeMesh(i);
        group.position.set(AISLE_X, 0, -6.2 + i * 0.65);
        this.game.scene.add(group);
        this.list[i] = { name: NAMES[i % NAMES.length], group, job: null, path: [], wait: 0, t: 0, kind: 'worker', type: workerType(i) };
      }
      const w = this.list[i];
      if (w.role !== s.role) this.drop(w);
      w.role = s.role;
    });
    this.game.customers.hasServer = this.list.some((w) => w.role === 'server');
  }

  drop(w) {
    if (w.job?.order?.pipe && w.job.kind === 'pipe') w.job.order.pipe.by = null;
    if (w.job?.diner) { w.job.diner.claimed = false; w.job.diner.menuBy = null; }
    if (w.job?.food) this.setDown(w.job.food, w);
    if (w.job?.to) w.job.to.reserved = false;
    if (w.job?.kind === 'deliver') w.job.order.deliverBy = null;
    if (w.job?.want) w.job.want.pulling = false;
    if (w.job?.kind === 'cutreal') w.job.pie.cutting = false;
    if (w.job?.pie && w.job.kind === 'pull' && !w.job.pie.group.visible) {
      // was carrying a pie from the oven: set it on the shelf (or back in the oven)
      const g = this.game, i = g.shelf.slots.findIndex((x) => !x);
      w.job.pie.group.visible = true;
      if (i >= 0) g.shelf.place(i, w.job.pie);
    }
    w.job = null;
    w.path = [];
    w.home = false;
    w.group.userData.carry.visible = false;
  }

  reset() {
    for (const w of this.list) {
      if (w.job?.food) w.job.food = null; // the day's food was already cleared
      this.drop(w);
      w.reserved = false;
    }
  }

  // food workers are carrying (so the game can clean it up)
  foods() {
    return this.list.map((w) => w.job?.food).filter(Boolean);
  }

  covered(role) {
    return this.list.some((w) => w.role === role || w.role === 'any');
  }

  walk(w, points) {
    w.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  }

  goTo(w, spot) {
    this.walkStaff(w, SPOTS[spot]);
  }

  // to a point behind the counters, coming back in from the customer side if needed
  walkStaff(w, to) {
    const p = w.group.position;
    if (behindCounter(p.x, p.z)) return this.walk(w, staffPath([p.x, p.z], to));
    const gap = p.x > DINING_ENTRY[0] ? null : gapFor(p.z);
    const pre = gap ? [gap.outer, gap.inner] : [DINING_EXIT, FRONT_GAP.outer, FRONT_GAP.inner];
    const inner = pre[pre.length - 1];
    this.walk(w, [...pre, ...staffPath(inner, to).slice(1)]);
  }

  // behind the counter -> customer side, around the bar or through the kitchen gap
  toFloor(w, points) {
    const p = w.group.position;
    if (!behindCounter(p.x, p.z)) return this.walk(w, points);
    const gap = gapFor(points[0][1]);
    this.walk(w, [...staffPath([p.x, p.z], gap.inner), gap.outer, ...points]);
  }

  // walk up beside someone (behind the counter or out on the floor)
  walkBeside(w, p) {
    const me = w.group.position;
    if (!behindCounter(p.x, p.z)) return this.toFloor(w, [[p.x + (p.x > 1.5 ? -0.6 : 0.6), p.z]]);
    const spot = inKitchen(p.x, p.z) ? [p.x + (p.x > me.x ? -0.6 : 0.6), p.z] : [p.x, p.z + (p.z > me.z ? -0.6 : 0.6)];
    this.walkStaff(w, spot);
  }

  can(w, role) {
    return w.role === role || w.role === 'any';
  }

  // "Any job" workers leave your own job to you
  canHelp(w, role) {
    return w.role === role || (w.role === 'any' && this.game.myRole !== role);
  }

  pickJob(w) {
    const g = this.game;
    const o = g.orders;
    const mine = new Set(this.list.flatMap((x) => [x.job?.order?.id]).filter(Boolean));

    // waiter: seat diners, bring food to tables (a non-waiter only helps when nobody is a waiter)
    if (w.role === 'server' || (w.role === 'any' && this.game.myRole !== 'server' && !this.list.some((x) => x.role === 'server'))) {
      const deliver = o.list.find((x) => x.awaitingDelivery && !x.deliverBy);
      if (deliver) { deliver.deliverBy = w.name; return { kind: 'deliver', order: deliver, phase: 0 }; }
      if (w.role === 'server') {
        const diner = g.customers.list.find((c) => c.state === 'host' && !c.claimed);
        if (diner) { diner.claimed = true; return { kind: 'seat', diner, phase: 0 }; }
        // grab a menu from the host stand and bring it to a table that just sat down
        const needs = g.customers.list.find((c) => c.state === 'seated' && c.order.status === 'seating' && !c.hasMenu && !c.menuBy);
        if (needs) { needs.menuBy = w.name; return { kind: 'menu', diner: needs, phase: 0 }; }
      }
    }
    if (w.role === 'server') return null;

    // register: ring up customers, serve slices
    if (this.canHelp(w, 'register')) {
      const cup = o.list.find((x) => x.needsCup && x.status !== 'gone' && !mine.has(x.id));
      if (cup && g.active?.id !== 'register') return { kind: 'cup', order: cup, steps: ['register'] };
      const wait = w.role === 'register' ? 1.5 : 4;
      const line = o.atRegister.find((x) => !mine.has(x.id) && x.patience - x.timeLeft > wait);
      if (line && g.active?.id !== 'register') return { kind: 'register', order: line, steps: ['register'] };
      const sl = o.open.find((x) => x.type === 'slice' && !mine.has(x.id) && g.sliceCase.stock.some((s) => s.pizzaId === x.pizzaId && s.slices > 0));
      if (sl) return { kind: 'slice', order: sl, steps: ['slice'] };
    }

    // oven: pull your pies out when they're done
    if (this.canHelp(w, 'oven')) {
      // head over early and wait so it comes out right on time
      const deck = g.oven.decks.findIndex((p) => p && p.bake >= 0.75 && !p.pulling);
      const freeSlot = g.shelf.slots.findIndex((x) => !x);
      if (deck >= 0 && freeSlot >= 0) { const pie = g.oven.decks[deck]; pie.pulling = true; return { kind: 'pull', deck, want: pie, steps: ['oven', 'shelf'] }; }
    }
    // cutting: cut your baked pies waiting on the shelf
    if (this.canHelp(w, 'cutting')) {
      const i = g.shelf.slots.findIndex((p) => p && p.kind === 'pie' && p.baked && !p.cuts.length && !p.cutting && !p.pulling);
      if (i >= 0) { const pie = g.shelf.slots[i]; pie.cutting = true; return { kind: 'cutreal', pie, steps: ['shelf', 'cut', 'shelf'] }; }
    }

    // production line: take the next step of an order
    for (const x of o.open) {
      if (!x.pipe || x.pipe.by || x.pipe.stage === 'bake') continue;
      const role = STAGES[x.pipe.stage].role;
      // my job, or nobody here does that job: take it
      if (this.can(w, role) || !this.list.some((y) => this.can(y, role))) { x.pipe.by = w.name; return { kind: 'pipe', order: x }; }
    }
    // start a new order nobody is working on
    if (this.canHelp(w, 'dough')) {
      const taken = new Set(g.piesInPlay().map((p) => p.orderId).filter(Boolean));
      const make = o.open.find((x) => (x.type === 'togo' || x.type === 'dine') && !x.pipe && !taken.has(x.id));
      if (make) {
        make.pipe = { stage: 'dough', by: w.name };
        return { kind: 'pipe', order: make };
      }
      // keep the slice case stocked with cheese and pepperoni
      const caseIds = g.sliceCase.stock.map((s) => s.pizzaId);
      const needs = ['neapolitan', 'pepperoni'].find((id) => !caseIds.includes(id) && pizza(id));
      if (needs && g.sliceCase.stock.length < 3 && !this.list.some((x) => x.job?.kind === 'restock')) {
        return { kind: 'restock', pizzaId: needs, steps: ['dough', 'make', 'oven', 'cut', 'slice'] };
      }
    }
    return null;
  }

  startJob(w) {
    const j = w.job;
    if (j.kind === 'pipe') return this.startStage(w);
    if (j.kind === 'real') return this.startReal(w);
    if (j.kind === 'handoff') return this.startHandoff(w);
    if (j.kind === 'seat') { this.toFloor(w, [[HOST_SPOT.x + 0.5, HOST_SPOT.z - 0.4]]); w.wait = 0.5; return; }
    if (j.kind === 'menu') { this.toFloor(w, [[MENU_STAND[0] - 0.5, MENU_STAND[1]]]); w.wait = 1; return; }
    if (j.kind === 'deliver') { this.goTo(w, 'pass'); w.wait = 1.5; return; }
    j.stepIndex = 0;
    this.goTo(w, j.steps[0]);
    w.wait = j.kind === 'pull' ? 0.3 : j.steps[0] === 'register' || j.steps[0] === 'slice' ? 2 : 3;
  }

  startStage(w) {
    const o = w.job.order;
    const st = STAGES[o.pipe.stage];
    const at = o.pipe.stage === 'serve' ? (o.type === 'dine' ? 'pass' : 'box') : st.at;
    this.goTo(w, at);
    w.wait = st.time;
    w.group.userData.carry.visible = o.pipe.stage !== 'dough';
  }

  update(dt) {
    for (const o of this.game.orders.open) {
      if (o.pipe?.stage === 'bake' && (o.pipe.bakeT -= dt) <= 0) o.pipe.stage = 'pull';
    }
    for (const w of this.list) {
      w.t += dt;
      const p = w.group.position;
      let walking = false;
      while (w.path.length && w.path[0].distanceTo(p) < 0.05) w.path.shift();
      // someone is standing on my spot: close enough, work from right next to them
      if (w.path.length === 1 && (w.blockT || 0) > 0.5 && w.path[0].distanceTo(p) < 0.75) { w.path.shift(); w.blockT = 0; }
      if (w.path.length) {
        const to = w.path[0].clone().sub(p);
        const d = to.length();
        walking = true;
        to.normalize();
        stepNpc(w, p, to, Math.min(d, dt * 1.8), this.game.people(), dt);
        w.group.rotation.y = Math.atan2(to.x, to.z);
      }
      w.group.children.forEach((m) => {
        if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(w.t * 8 + m.userData.leg * 30) * 0.4 : 0;
      });
      if (walking) continue;

      if (!w.job && w.reserved) {
        // someone is bringing them something: turn to face them
        continue;
      }
      if (!w.job) {
        w.job = this.pickJob(w);
        if (w.job) { w.home = false; this.startJob(w); }
        else if (w.role === 'server' && behindCounter(p.x, p.z)) this.toFloor(w, [WAITER_IDLE]); // waiters stand by the dining room
        else if (w.role !== 'server' && w.role !== 'any' && !w.home) { w.home = true; this.goTo(w, HOME[w.role]); } // wait at their station
        continue;
      }
      // the oven worker drops a line ticket to pull YOUR pie before it burns
      if (w.role === 'oven' && w.job.kind === 'pipe' && !w.job.carrying
        && this.game.oven.decks.some((pie) => pie && pie.bake >= 0.85 && !pie.pulling) && this.game.shelf.slots.some((x) => !x)) {
        this.drop(w);
        continue;
      }
      // order gone (walked out / finished by you)?
      const o = w.job.order;
      if (o && w.job.kind === 'cup' && !o.needsCup) { this.drop(w); continue; }
      if (o && w.job.kind !== 'deliver' && w.job.kind !== 'cup' && o.status !== (w.job.kind === 'register' ? 'register' : 'open')) {
        this.drop(w);
        continue;
      }
      w.wait -= dt;
      if (w.wait > 0) continue;
      this.step(w);
    }
  }

  nextStage(o) {
    const pie = !isSide(o.pizzaId);
    const order = pie ? ['dough', 'line', 'oven', 'bake', 'pull', 'cutting', 'serve'] : ['dough', 'oven', 'bake', 'pull', 'cutting', 'serve'];
    return order[order.indexOf(o.pipe.stage) + 1];
  }

  step(w) {
    const g = this.game;
    const j = w.job;
    if (j.kind === 'real') return this.stepReal(w);
    if (j.kind === 'handoff') return this.stepHandoff(w);
    if (j.kind === 'pipe') {
      const o = j.order;
      if (j.carrying) {
        // carried it over to the next station: leave it there for whoever has that job
        j.carrying = false;
        o.pipe.by = null;
        const to = this.list.find((x) => x !== w && x.role === STAGES[o.pipe.stage].role);
        if (to) g.talk.exchange(w, 'give', to, 'take');
        w.job = null;
        w.group.userData.carry.visible = false;
        return;
      }
      if (o.pipe.stage === 'serve') {
        g.serveByWorker(o, w.name);
        this.drop(w);
        return;
      }
      if (o.pipe.stage === 'pull') g.talk.react(w, 'pull', { chance: 0.6 });
      const next = this.nextStage(o);
      o.pipe.stage = next;
      if (next === 'bake') {
        // in the oven: it bakes by itself while I go do something else
        o.pipe.bakeT = isSide(o.pizzaId) ? 16 : pizza(o.pizzaId)?.shape === 'square' ? 30 : 20;
        o.pipe.by = null;
        w.job = null;
        w.group.userData.carry.visible = false;
        return;
      }
      // hand off to whoever has that job: carry it over to their station first
      const role = STAGES[next].role;
      if (!this.can(w, role) && this.list.some((x) => x !== w && (x.role === role || x.role === 'any'))) {
        j.carrying = true;
        const at = next === 'serve' ? (o.type === 'dine' ? 'pass' : 'box') : STAGES[next].at;
        this.goTo(w, at);
        w.wait = 0.6;
        w.group.userData.carry.visible = true;
        return;
      }
      o.pipe.by = w.name;
      this.startStage(w);
      return;
    }
    if (j.kind === 'seat') {
      const c = j.diner;
      if (j.phase === 0) {
        if (c.state === 'host' && g.customers.freeTable() < 0) { c.claimed = false; w.job = null; return; } // no free table yet
        if (c.state === 'host') {
          g.customers.seat(c);
          this.walk(w, routeTo(c.table));
          j.phase = 1;
          w.wait = 1;
          return;
        }
      }
      this.walk(w, c.table != null ? routeBack(c.table) : [WAITER_IDLE]);
      w.job = null;
      return;
    }
    if (j.kind === 'menu') {
      const c = j.diner;
      if (j.phase === 0) {
        if (c.state !== 'seated' || c.table == null) { c.menuBy = null; w.job = null; return; }
        w.group.userData.carry.visible = true;
        this.walk(w, routeTo(c.table));
        j.phase = 1;
        w.wait = 0.8;
        return;
      }
      w.group.userData.carry.visible = false;
      c.menuBy = null;
      if (c.state === 'seated') {
        g.customers.giveMenu(c);
        g.talk.react(w, 'menu', { cooldown: 0 });
      }
      this.walk(w, routeBack(c.table));
      w.job = null;
      return;
    }
    if (j.kind === 'deliver') {
      const o = j.order;
      const c = o.customer;
      if (j.phase === 0) {
        w.group.userData.carry.visible = true;
        if (c && c.state === 'host') g.customers.seat(c);
        this.toFloor(w, c && c.table != null ? routeTo(c.table) : [DINING_EXIT, DINING_ENTRY]);
        j.phase = 1;
        w.wait = 1;
        return;
      }
      o.awaitingDelivery = false;
      if (c) g.customers.leave(c, true); // starts eating
      w.group.userData.carry.visible = false;
      this.walk(w, c && c.table != null ? routeBack(c.table) : [DINING_ENTRY, DINING_EXIT, WAITER_IDLE]);
      w.job = null;
      return;
    }
    // simple step lists
    const step = j.steps[j.stepIndex];
    if (step === 'dough' || step === 'oven') w.group.userData.carry.visible = true;
    if (j.kind === 'register') g.orders.ringUp(j.order);
    if (j.kind === 'cup') { g.orders.giveCup(j.order, w.name); if (j.order.customer) g.talk.exchange(w, 'cup', j.order.customer, 'cup', 1.2); }
    if (j.kind === 'slice') {
      const s = g.sliceCase.stock.find((x) => x.pizzaId === j.order.pizzaId && x.slices > 0);
      if (s) g.sliceCase.serve(j.order, s);
    }
    if (j.kind === 'pull' && step === 'oven') {
      if (g.oven.decks[j.deck] === j.want && j.want.bake < 0.97) { w.wait = 0.1; return; } // not done yet
      const pie = g.oven.decks[j.deck] === j.want ? j.want : null; // you may have pulled it yourself
      j.want.pulling = false;
      if (pie) { g.oven.decks[j.deck] = null; pie.baked = true; j.pie = pie; pie.group.visible = false; }
      if (pie) g.talk.react(w, 'pull', { cooldown: 2 });
      if (pie) g.hud.toast(`${w.name} pulled ${item(pie.targetPizzaId)?.name ?? 'a pie'} out of the oven (${Math.round(pie.bake * 100)}%).`);
    }
    if (j.kind === 'pull' && step === 'shelf' && j.pie) {
      const i = g.shelf.slots.findIndex((x) => !x);
      j.pie.group.visible = true;
      if (i >= 0) g.shelf.place(i, j.pie);
      else g.oven.decks[j.deck] = j.pie; // no room: back in the oven
    }
    if (j.kind === 'cutreal') {
      const pie = g.shelf.slots.includes(j.pie) ? j.pie : null; // you may have picked it up
      if (step === 'cut') j.pie.cutting = false;
      if (step === 'cut' && pie && !pie.cuts.length) {
        autoCut(pie, pizza(pie.targetPizzaId));
        g.hud.toast(`${w.name} cut the ${item(pie.targetPizzaId)?.name ?? 'pie'}. It's on the landing shelf.`);
      }
    }
    if (j.kind === 'restock' && step === 'slice' && g.sliceCase.stock.length < 3) {
      const pie = makeReadyPie(pizza(j.pizzaId));
      g.sliceCase.stock.push({ pizzaId: j.pizzaId, slices: pie.slices(), quality: 0.85, stars: 2, pie });
      g.scene.add(pie.group);
      pie.group.scale.setScalar(0.5);
      g.sliceCase.layout();
      g.hud.toast(`${w.name} put a ${pizza(j.pizzaId).name} pie in the slice case.`);
    }
    j.stepIndex++;
    if (j.stepIndex >= j.steps.length) {
      w.job = null;
      w.group.userData.carry.visible = false;
      return;
    }
    this.goTo(w, j.steps[j.stepIndex]);
    w.wait = { dough: 14, make: 12, oven: 24, cut: 6 }[j.steps[j.stepIndex]] ?? 2.5;
  }

  // ---------- real food handed between people ----------
  // You (or a worker) can hand real food to a worker. They do their step, then pass it to whoever has the next job.

  // what this food needs next
  nextReal(food) {
    if (!food.stretchDone) return 'stretch';
    if (food.kind === 'pie' && missingToppings(food, pizza(food.targetPizzaId)).length) return 'toppings';
    if (!food.baked) return 'oven';
    if (food.kind === 'pie' && !food.cuts.length) return 'cutting';
    return 'serve';
  }

  orderFor(food) {
    const o = this.game.orders;
    return o.open.find((x) => x.id === food.orderId)
      || o.open.find((x) => x.type !== 'slice' && x.pizzaId === food.targetPizzaId && !x.pipe && !this.foods().some((f) => f !== food && f.orderId === x.id));
  }

  roleFor(stage, food) {
    if (stage === 'stretch') return 'dough';
    if (stage === 'toppings') return 'line';
    if (stage === 'oven') return 'oven';
    if (stage === 'cutting') return 'cutting';
    const o = this.orderFor(food);
    return o?.type === 'dine' && this.list.some((x) => x.role === 'server') ? 'server' : 'cutting';
  }

  carry(w, food) {
    w.group.add(food.group);
    food.group.position.set(0, 1.02, 0.4);
    food.group.rotation.set(0, 0, 0);
    food.group.scale.setScalar(0.45);
    food.group.visible = true;
    w.group.userData.carry.visible = false;
  }

  // put food down on the landing shelf (or the counter if it's full)
  setDown(food, w) {
    const g = this.game;
    const i = g.shelf.slots.findIndex((x) => !x);
    food.pulling = false;
    if (i >= 0) g.shelf.place(i, food);
    else { g.scene.add(food.group); food.group.position.set(w ? w.group.position.x : 0, 1.08, -1.9); food.group.scale.setScalar(0.5); g.looseFood = [...(g.looseFood || []), food]; }
  }

  // you hand something to a worker
  receive(w, food, from = 'You') {
    if (w.job?.kind === 'pipe') { w.job.order.pipe.by = null; w.job = null; }
    else if (w.job) this.drop(w);
    w.reserved = false;
    this.carry(w, food);
    // look at what the food needs next: do it if it's my job (or nobody has that job), otherwise pass it to whoever does
    const stage = this.nextReal(food);
    w.job = { kind: 'handoff', food, stage, role: this.roleFor(stage, food), waitT: 0 };
    this.startJob(w);
    this.game.talk.react(w, 'take', { cooldown: 0 });
    this.game.hud.toast(`${from} handed ${item(food.targetPizzaId)?.name ?? 'it'} to ${w.name} (${roleName(w.role)}).`);
  }

  startReal(w) {
    const j = w.job;
    const o = this.orderFor(j.food);
    j.order2 = o;
    if (j.stage === 'serve' && o?.type === 'dine' && w.role === 'server') {
      // waiter: carry it straight to the table
      if (o.customer?.state === 'host') this.game.customers.seat(o.customer);
      const c = o.customer;
      this.toFloor(w, c && c.table != null ? routeTo(c.table) : [DINING_EXIT, DINING_ENTRY]);
      j.toTable = true;
      w.wait = 1;
      return;
    }
    const at = { stretch: 'dough', toppings: 'make', oven: 'oven', cutting: 'cut', serve: o?.type === 'dine' ? 'pass' : 'box' }[j.stage];
    this.goTo(w, at);
    w.wait = { stretch: 6, toppings: 8, oven: 1, cutting: 5, serve: 2 }[j.stage];
  }

  stepReal(w) {
    const g = this.game;
    const j = w.job;
    const f = j.food;
    if (j.stage === 'stretch') {
      if (f.kind === 'knots') f.layOut?.(); else f.finishStretch();
    } else if (j.stage === 'toppings') {
      const pz = pizza(f.targetPizzaId);
      const miss = missingToppings(f, pz);
      addToppings(f, pz, miss);
      g.hud.toast(`${w.name} topped the ${pz.name}. Next: the oven.`);
    } else if (j.stage === 'oven') {
      if (j.deck == null) {
        const i = g.oven.decks.findIndex((x) => !x);
        if (i < 0) { w.wait = 1; return; } // oven full: wait for a deck
        j.deck = i;
        g.oven.decks[i] = f;
        f.pulling = true; // nobody else pulls this one
        g.scene.add(f.group);
        f.group.position.set(SPOT.oven.x, g.room.props.ovenDeckYs[i] - 0.1, g.room.props.ovenZ);
        f.group.rotation.set(0, 0, 0);
        f.group.scale.setScalar(1);
        w.wait = 0.2;
        return;
      }
      if (g.oven.decks[j.deck] !== f) { j.food = null; this.drop(w); return; } // you pulled it yourself
      if (f.bake < 0.97) { w.wait = 0.1; return; }
      g.oven.decks[j.deck] = null;
      f.baked = true;
      f.pulling = false;
      this.carry(w, f);
    } else if (j.stage === 'cutting') {
      autoCut(f, pizza(f.targetPizzaId));
    } else if (j.stage === 'serve') {
      this.serveReal(w, f, j.order2, j.toTable);
      w.job = null;
      if (j.toTable) this.walk(w, j.order2?.customer?.table != null ? routeBack(j.order2.customer.table) : [DINING_ENTRY, DINING_EXIT, WAITER_IDLE]);
      return;
    }
    this.passOn(w, f);
  }

  serveReal(w, f, o, toTable) {
    const g = this.game;
    if (o && o.status === 'open') {
      g.serveFood(f, o, w.name, toTable);
      return;
    }
    // nobody ordered it: cheese/pepperoni-style pies go in the slice case, anything else on the shelf
    const pz = pizza(f.targetPizzaId);
    if (f.kind === 'pie' && pz?.price?.slice && g.sliceCase.stock.length < SLICE_CASE_MAX) {
      g.sliceCase.stock.push({ pizzaId: pz.id, slices: f.slices(), quality: 0.85, stars: 2, pie: f });
      g.scene.add(f.group);
      f.group.scale.setScalar(0.5);
      g.sliceCase.layout();
      g.hud.toast(`${w.name} put the ${pz.name} in the slice case (no order for it).`);
    } else {
      this.setDown(f, w);
      g.hud.toast(`No order for that ${item(f.targetPizzaId)?.name ?? 'food'}. ${w.name} set it on the landing shelf.`);
    }
  }

  // pass the food to whoever has the next job (or keep going if nobody does)
  passOn(w, f) {
    const stage = this.nextReal(f);
    const role = this.roleFor(stage, f);
    w.job = { kind: 'handoff', food: f, stage, role, waitT: 0 };
    this.startHandoff(w);
  }

  findReceiver(w, role) {
    const free = (x) => x !== w && !x.reserved && !x.job;
    return this.list.find((x) => free(x) && x.role === role) || null;
  }

  startHandoff(w) {
    const j = w.job;
    if (w.role === j.role || !this.list.some((x) => x !== w && x.role === j.role)) {
      // it's my job, or nobody has it: do it myself
      w.job = { kind: 'real', food: j.food, stage: j.stage };
      this.startReal(w);
      return;
    }
    const to = this.findReceiver(w, j.role);
    if (to) {
      j.to = to;
      to.reserved = true;
      const p = to.group.position;
      // walk up next to them (behind the counter or out on the floor)
      this.walkBeside(w, p);
      w.wait = 0.4;
    } else {
      w.wait = 0.5; // they're busy: wait a moment and look again
    }
  }

  stepHandoff(w) {
    const j = w.job;
    if (!j.to) {
      j.waitT += 0.5;
      if (j.waitT > 3) { w.job = { kind: 'real', food: j.food, stage: j.stage }; this.startReal(w); return; } // they're too busy: do it myself
      this.startHandoff(w);
      return;
    }
    const to = j.to;
    const p = to.group.position;
    if (p.distanceTo(w.group.position) > 1.0) { // they moved: catch up
      this.walkBeside(w, p);
      w.wait = 0.3;
      return;
    }
    const f = j.food;
    w.job = null;
    to.reserved = false;
    this.game.talk.react(w, 'give', { to, cooldown: 0 });
    this.receive(to, f, w.name);
  }

  label(w) {
    const j = w.job;
    if (!j) return 'waiting for work';
    switch (j.kind) {
      case 'register': return 'at the register';
      case 'cup': return 'handing out a soda cup';
      case 'slice': return 'serving a slice';
      case 'restock': return 'restocking slices';
      case 'pull': return 'pulling a pie from the oven';
      case 'cutreal': return 'cutting a pie';
      case 'seat': return 'seating a table';
      case 'deliver': return 'bringing food to a table';
      case 'menu': return 'bringing menus to a table';
      case 'real': return `${{ stretch: 'stretching', toppings: 'topping', oven: 'baking', cutting: 'cutting', serve: 'serving' }[j.stage]} the ${item(j.food.targetPizzaId)?.name ?? 'pie'} you handed over`;
      case 'handoff': return j.to ? `handing it to ${j.to.name}` : 'waiting to hand it off';
      default: return `${j.carrying ? 'carrying to ' + j.order.pipe.stage : j.order.pipe?.stage ?? ''} · ${item(j.order.pizzaId).name}`;
    }
  }
}
