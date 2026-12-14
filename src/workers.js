// Hired workers (made-up characters, never real staff). They work on their own:
// ring up customers, make orders start to finish, serve slices, and keep the slice case stocked.
// Pay: $10 a day, +$2.50 for every day after day 1. Max 5 people working, counting you.
import * as THREE from 'three';
import { pizza, item, isSide } from './data.js';
import { makeReadyPie } from './pie.js';

export const MAX_STAFF = 5; // including the player
export const wageFor = (day) => 10 + 2.5 * (Math.max(1, day) - 1);

const NAMES = ['Sal', 'Gina', 'Marco', 'Tess', 'Rudy', 'Nina', 'Leo', 'Bea'];
const SHIRTS = ['#b3201c', '#2f5d8a', '#3f7a4a', '#6b4c9a'];
const WALK_Z = -3.1;
const SPOTS = {
  dough: [-4.6, -3.6], make: [-1, -3.6], oven: [3.3, -3.4], finish: [0, -2.75], cut: [1.2, -2.75],
  box: [2.4, -2.75], pass: [-6.0, -2.75], register: [-3.6, -2.75], slice: [4.6, -2.75], shelf: [1.35, -3.6],
};
const TIMES = { dough: 14, make: 12, oven: 24, finish: 9 };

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

  setCount(n) {
    while (this.list.length > n) this.list.pop().group.removeFromParent();
    while (this.list.length < n) {
      const i = this.list.length;
      const group = makeMesh(i);
      group.position.set(-2 + i * 1.2, 0, WALK_Z);
      this.game.scene.add(group);
      this.list.push({ name: NAMES[i % NAMES.length], group, job: null, path: [], wait: 0, t: 0 });
    }
  }

  reset() {
    for (const w of this.list) {
      w.job = null;
      w.path = [];
      w.group.userData.carry.visible = false;
    }
  }

  claimed() {
    return new Set(this.list.map((w) => w.job?.order?.id).filter(Boolean));
  }

  goTo(w, spot) {
    const [x, z] = SPOTS[spot];
    const p = w.group.position;
    w.path = [new THREE.Vector3(p.x, 0, WALK_Z), new THREE.Vector3(x, 0, WALK_Z), new THREE.Vector3(x, 0, z)];
  }

  pickJob(w) {
    const g = this.game;
    const o = g.orders;
    const claimed = this.claimed();
    const playerAt = g.active?.id;
    // 1) ring up customers who have waited a few seconds (unless you are at the register)
    const line = o.atRegister.find((x) => !claimed.has(x.id) && x.patience - x.timeLeft > 4);
    if (line && playerAt !== 'register') return { kind: 'register', order: line, steps: ['register'] };
    // 2) slice customers when the case has their slice
    const sl = o.open.find((x) => x.type === 'slice' && !claimed.has(x.id) && g.sliceCase.stock.some((s) => s.pizzaId === x.pizzaId && s.slices > 0));
    if (sl) return { kind: 'slice', order: sl, steps: ['slice'] };
    // 3) make an order nobody is working on
    const taken = new Set(g.piesInPlay().map((p) => p.orderId).filter(Boolean));
    const make = o.open.find((x) => (x.type === 'togo' || x.type === 'dine') && !claimed.has(x.id) && !taken.has(x.id));
    if (make) {
      const steps = isSide(make.pizzaId) ? ['dough', 'oven', 'finish'] : ['dough', 'make', 'oven', 'finish'];
      steps.push(make.type === 'dine' ? 'pass' : 'box');
      return { kind: 'make', order: make, steps };
    }
    // 4) keep the slice case stocked with cheese and pepperoni
    const caseIds = g.sliceCase.stock.map((s) => s.pizzaId);
    const needs = ['neapolitan', 'pepperoni'].find((id) => !caseIds.includes(id) && pizza(id)) ;
    if (needs && g.sliceCase.stock.length < 3 && !this.list.some((x) => x.job?.kind === 'restock')) {
      return { kind: 'restock', pizzaId: needs, steps: ['dough', 'make', 'oven', 'cut', 'slice'] };
    }
    return null;
  }

  update(dt) {
    for (const w of this.list) {
      w.t += dt;
      const p = w.group.position;
      let walking = false;
      if (w.path.length) {
        const to = w.path[0].clone().sub(p);
        const d = to.length();
        if (d < 0.05) w.path.shift();
        else {
          walking = true;
          to.normalize();
          p.addScaledVector(to, Math.min(d, dt * 1.7));
          w.group.rotation.y = Math.atan2(to.x, to.z);
        }
      }
      w.group.children.forEach((m) => {
        if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(w.t * 8 + m.userData.leg * 30) * 0.4 : 0;
      });
      if (walking) continue;

      if (!w.job) {
        w.job = this.pickJob(w);
        if (w.job) { w.stepIndex = 0; this.goTo(w, w.job.steps[0]); w.wait = this.stepTime(w); }
        continue;
      }
      // job abandoned (order gone)?
      if (w.job.order && w.job.order.status !== (w.job.kind === 'register' ? 'register' : 'open')) {
        w.job = null;
        w.group.userData.carry.visible = false;
        continue;
      }
      w.wait -= dt;
      if (w.wait > 0) continue;
      this.finishStep(w);
    }
  }

  stepTime(w) {
    const s = w.job.steps[w.stepIndex];
    return TIMES[s] ?? 2.5;
  }

  finishStep(w) {
    const g = this.game;
    const job = w.job;
    const step = job.steps[w.stepIndex];
    if (step === 'dough') w.group.userData.carry.visible = true;
    if (job.kind === 'register') g.orders.ringUp(job.order);
    if (job.kind === 'slice') {
      const s = g.sliceCase.stock.find((x) => x.pizzaId === job.order.pizzaId && x.slices > 0);
      if (s) g.sliceCase.serve(job.order, s);
    }
    if (step === 'box' || step === 'pass') g.serveByWorker(job.order, w.name);
    if (job.kind === 'restock' && step === 'slice') {
      if (g.sliceCase.stock.length < 3) {
        const pie = makeReadyPie(pizza(job.pizzaId));
        g.sliceCase.stock.push({ pizzaId: job.pizzaId, slices: pie.slices(), quality: 0.85, stars: 2, pie });
        g.scene.add(pie.group);
        pie.group.scale.setScalar(0.5);
        g.sliceCase.layout();
        g.hud.toast(`${w.name} put a ${pizza(job.pizzaId).name} pie in the slice case.`);
      }
    }
    w.stepIndex++;
    if (w.stepIndex >= job.steps.length) {
      w.job = null;
      w.group.userData.carry.visible = false;
      return;
    }
    this.goTo(w, job.steps[w.stepIndex]);
    w.wait = this.stepTime(w);
  }

  label(w) {
    if (!w.job) return 'idle';
    if (w.job.kind === 'register') return 'at the register';
    if (w.job.kind === 'slice') return 'serving a slice';
    if (w.job.kind === 'restock') return 'restocking slices';
    return `making ${item(w.job.order.pizzaId).name}`;
  }
}
