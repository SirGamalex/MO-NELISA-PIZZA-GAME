// Hired workers (made-up characters, never real staff). Each has a job:
//   register: rings up customers and serves slices
//   dough:    starts orders at the dough station
//   line:     sauce, cheese and toppings on the make line
//   oven:     bakes, and pulls YOUR pies out of the oven when they're done (onto the landing shelf)
//   cutting:  cuts, finishes and boxes/plates; also cuts your baked pies waiting on the shelf
//   server:   seats dining-room customers and brings their food to the table
//   any:      does whatever needs doing
// When no one has the job for the next step, the worker keeps going with it, so orders never get stuck.
// Pay: $10 a day, +$2.50 for every day after day 1. Max 5 people working, counting you.
import * as THREE from 'three';
import { pizza, item, isSide } from './data.js';
import { makeReadyPie, autoCut } from './pie.js';
import { HOST_SPOT, blockedByPlayer } from './customers.js';

export const MAX_STAFF = 5; // including the player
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

export const NAMES = ['Sal', 'Gina', 'Marco', 'Tess', 'Rudy', 'Nina', 'Leo', 'Bea'];
const SHIRTS = ['#b3201c', '#2f5d8a', '#3f7a4a', '#6b4c9a'];
const WALK_Z = -3.1;
const GAP_X = -6.6; // walk-through at the left end of the counter, by the dining room
const SPOTS = {
  dough: [-4.6, -3.6], make: [-1, -3.6], oven: [3.3, -3.4], finish: [0, -2.75], cut: [1.2, -2.75],
  box: [2.4, -2.75], pass: [-5.6, -2.75], register: [-3.6, -2.75], slice: [4.6, -2.75], shelf: [1.35, -3.6],
};
const HOME = { register: 'register', dough: 'dough', line: 'make', oven: 'oven', cutting: 'cut' };
// production steps: where, how long, and whose job it is
const STAGES = {
  dough: { at: 'dough', time: 14, role: 'dough' },
  line: { at: 'make', time: 12, role: 'line' },
  oven: { at: 'oven', time: 24, role: 'oven' },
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
        group.position.set(-2 + i * 1.2, 0, WALK_Z);
        this.game.scene.add(group);
        this.list[i] = { name: NAMES[i % NAMES.length], group, job: null, path: [], wait: 0, t: 0 };
      }
      const w = this.list[i];
      if (w.role !== s.role) this.drop(w);
      w.role = s.role;
    });
    this.game.customers.hasServer = this.list.some((w) => w.role === 'server');
  }

  drop(w) {
    if (w.job?.order?.pipe) w.job.order.pipe.by = null;
    if (w.job?.diner) w.job.diner.claimed = false;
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
    for (const w of this.list) this.drop(w);
  }

  covered(role) {
    return this.list.some((w) => w.role === role || w.role === 'any');
  }

  walk(w, points) {
    w.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  }

  goTo(w, spot) {
    const [x, z] = SPOTS[spot];
    const p = w.group.position;
    // coming back from the customer side? go through the gap by the dining room first
    const pre = p.z > -2.2 ? [[GAP_X, p.z], [GAP_X, WALK_Z]] : [[p.x, WALK_Z]];
    this.walk(w, [...pre, [x, WALK_Z], [x, z]]);
  }

  // behind the counter -> customer side, through the gap by the dining room
  toFloor(w, points) {
    const p = w.group.position;
    const pre = p.z < -2.2 ? [[p.x, WALK_Z], [GAP_X, WALK_Z], [GAP_X, 0.4]] : [];
    this.walk(w, [...pre, ...points]);
  }

  can(w, role) {
    return w.role === role || w.role === 'any';
  }

  pickJob(w) {
    const g = this.game;
    const o = g.orders;
    const mine = new Set(this.list.flatMap((x) => [x.job?.order?.id]).filter(Boolean));

    // waiter: seat diners, bring food to tables (a non-waiter only helps when nobody is a waiter)
    if (w.role === 'server' || (w.role === 'any' && !this.list.some((x) => x.role === 'server'))) {
      const deliver = o.list.find((x) => x.awaitingDelivery && !x.deliverBy);
      if (deliver) { deliver.deliverBy = w.name; return { kind: 'deliver', order: deliver, phase: 0 }; }
      if (w.role === 'server') {
        const diner = g.customers.list.find((c) => c.state === 'host' && !c.claimed);
        if (diner) { diner.claimed = true; return { kind: 'seat', diner, phase: 0 }; }
      }
    }
    if (w.role === 'server') return null;

    // register: ring up customers, serve slices
    if (this.can(w, 'register')) {
      const wait = w.role === 'register' ? 1.5 : 4;
      const line = o.atRegister.find((x) => !mine.has(x.id) && x.patience - x.timeLeft > wait);
      if (line && g.active?.id !== 'register') return { kind: 'register', order: line, steps: ['register'] };
      const sl = o.open.find((x) => x.type === 'slice' && !mine.has(x.id) && g.sliceCase.stock.some((s) => s.pizzaId === x.pizzaId && s.slices > 0));
      if (sl) return { kind: 'slice', order: sl, steps: ['slice'] };
    }

    // oven: pull your pies out when they're done
    if (this.can(w, 'oven')) {
      // head over early and wait so it comes out right on time
      const deck = g.oven.decks.findIndex((p) => p && p.bake >= 0.75 && !p.pulling);
      const freeSlot = g.shelf.slots.findIndex((x) => !x);
      if (deck >= 0 && freeSlot >= 0) { const pie = g.oven.decks[deck]; pie.pulling = true; return { kind: 'pull', deck, want: pie, steps: ['oven', 'shelf'] }; }
    }
    // cutting: cut your baked pies waiting on the shelf
    if (this.can(w, 'cutting')) {
      const i = g.shelf.slots.findIndex((p) => p && p.kind === 'pie' && p.baked && p.slices() === 0 && !p.cutting);
      if (i >= 0) { const pie = g.shelf.slots[i]; pie.cutting = true; return { kind: 'cutreal', pie, steps: ['shelf', 'cut', 'shelf'] }; }
    }

    // production line: take the next step of an order
    for (const x of o.open) {
      if (!x.pipe || x.pipe.by) continue;
      if (this.can(w, STAGES[x.pipe.stage].role)) { x.pipe.by = w.name; return { kind: 'pipe', order: x }; }
    }
    // start a new order nobody is working on
    if (this.can(w, 'dough')) {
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
    if (j.kind === 'seat') { this.toFloor(w, [[HOST_SPOT.x + 0.5, HOST_SPOT.z]]); w.wait = 0.5; return; }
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
    for (const w of this.list) {
      w.t += dt;
      const p = w.group.position;
      let walking = false;
      while (w.path.length && w.path[0].distanceTo(p) < 0.05) w.path.shift();
      if (w.path.length) {
        const to = w.path[0].clone().sub(p);
        const d = to.length();
        walking = true;
        to.normalize();
        if (!blockedByPlayer(w, p, to, this.game.bodyPos, dt)) p.addScaledVector(to, Math.min(d, dt * 1.8));
        w.group.rotation.y = Math.atan2(to.x, to.z);
      }
      w.group.children.forEach((m) => {
        if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(w.t * 8 + m.userData.leg * 30) * 0.4 : 0;
      });
      if (walking) continue;

      if (!w.job) {
        w.job = this.pickJob(w);
        if (w.job) { w.home = false; this.startJob(w); }
        else if (w.role === 'server' && p.z < -2.2) this.toFloor(w, [[-6.2, 0.9]]); // waiters stand by the dining room
        else if (w.role !== 'server' && w.role !== 'any' && !w.home) { w.home = true; this.goTo(w, HOME[w.role]); } // wait at their station
        continue;
      }
      // order gone (walked out / finished by you)?
      const o = w.job.order;
      if (o && w.job.kind !== 'deliver' && o.status !== (w.job.kind === 'register' ? 'register' : 'open')) {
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
    const order = pie ? ['dough', 'line', 'oven', 'cutting', 'serve'] : ['dough', 'oven', 'cutting', 'serve'];
    return order[order.indexOf(o.pipe.stage) + 1];
  }

  step(w) {
    const g = this.game;
    const j = w.job;
    if (j.kind === 'pipe') {
      const o = j.order;
      if (o.pipe.stage === 'serve') {
        g.serveByWorker(o, w.name);
        this.drop(w);
        return;
      }
      const next = this.nextStage(o);
      o.pipe.stage = next;
      // hand off to whoever has that job; if nobody does, keep going
      const role = STAGES[next].role;
      if (!this.can(w, role) && this.list.some((x) => x !== w && (x.role === role || x.role === 'any'))) {
        o.pipe.by = null;
        w.job = null;
        w.group.userData.carry.visible = false;
        return;
      }
      o.pipe.by = w.name;
      this.startStage(w);
      return;
    }
    if (j.kind === 'seat') {
      const c = j.diner;
      if (j.phase === 0) {
        if (c.state === 'host') {
          g.customers.seat(c);
          const t = g.customers.tablePos(c);
          this.walk(w, [[-7.2, 0.35], [t.x + 1.2, t.z]]);
          j.phase = 1;
          w.wait = 1;
          return;
        }
      }
      this.walk(w, [[-7.2, 0.35], [-6.2, 0.9]]);
      w.job = null;
      return;
    }
    if (j.kind === 'deliver') {
      const o = j.order;
      const c = o.customer;
      if (j.phase === 0) {
        w.group.userData.carry.visible = true;
        if (c && c.state === 'host') g.customers.seat(c);
        const t = c && c.table != null ? g.customers.tablePos(c) : new THREE.Vector3(-9.2, 0, -1.2);
        this.toFloor(w, [[-7.2, 0.35], [t.x + 1.2, t.z]]);
        j.phase = 1;
        w.wait = 1;
        return;
      }
      o.awaitingDelivery = false;
      if (c) g.customers.leave(c, true); // starts eating
      w.group.userData.carry.visible = false;
      this.walk(w, [[-7.2, 0.35], [-6.2, 0.9]]);
      w.job = null;
      return;
    }
    // simple step lists
    const step = j.steps[j.stepIndex];
    if (step === 'dough' || step === 'oven') w.group.userData.carry.visible = true;
    if (j.kind === 'register') g.orders.ringUp(j.order);
    if (j.kind === 'slice') {
      const s = g.sliceCase.stock.find((x) => x.pizzaId === j.order.pizzaId && x.slices > 0);
      if (s) g.sliceCase.serve(j.order, s);
    }
    if (j.kind === 'pull' && step === 'oven') {
      if (g.oven.decks[j.deck] === j.want && j.want.bake < 0.97) { w.wait = 0.1; return; } // not done yet
      const pie = g.oven.decks[j.deck] === j.want ? j.want : null; // you may have pulled it yourself
      j.want.pulling = false;
      if (pie) { g.oven.decks[j.deck] = null; pie.baked = true; j.pie = pie; pie.group.visible = false; }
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
      if (step === 'cut' && pie && pie.slices() === 0) {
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

  label(w) {
    const j = w.job;
    if (!j) return 'waiting for work';
    switch (j.kind) {
      case 'register': return 'at the register';
      case 'slice': return 'serving a slice';
      case 'restock': return 'restocking slices';
      case 'pull': return 'pulling a pie from the oven';
      case 'cutreal': return 'cutting a pie';
      case 'seat': return 'seating a table';
      case 'deliver': return 'bringing food to a table';
      default: return `${j.order.pipe?.stage ?? ''} · ${item(j.order.pizzaId).name}`;
    }
  }
}
