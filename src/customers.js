// Generic, made-up low-poly customers (never real staff or real people).
import * as THREE from 'three';
import { ROOM, BAR, PIZZA_COUNTER, SPOT, OUTDOOR_TABLES, DINING_TABLES, DINING_AISLE_X, MENU_STAND_POS } from './room.js';

const SKIN = ['#f1d3b6', '#d9a77c', '#b07a52', '#7d5236', '#4f3323', '#f6dcc6'];
const SHIRT = ['#2f5d8a', '#8a2f3c', '#3f7a4a', '#d6a228', '#6b4c9a', '#e07b39', '#444b55', '#c9d3dc', '#1f7a7a'];
const PANTS = ['#2b2f3a', '#4a3a2a', '#5a6a7a', '#1d1d1d', '#7a6a55'];
const HAIR = ['#1a1209', '#4a2e16', '#8a5a2b', '#c9a15a', '#8a8a8a', '#2a1a10'];
// Everyone is solid: people step around each other (and you). If they're stuck for a couple of
// seconds they squeeze past, so nobody can get jammed forever.
const NPC_GAP = 0.5; // centre-to-centre distance two people keep
const PLAYER_GAP = 0.62;
const _side = new THREE.Vector3();
let TALK = null;
export const setTalk = (t) => { TALK = t; };
let blocker = null;
function clear(npc, x, z, from, others) {
  for (const o of others) {
    if (o.pos === npc.group.position) continue;
    const gap = o.player ? PLAYER_GAP : NPC_GAP;
    const dNew = Math.hypot(x - o.pos.x, z - o.pos.z);
    if (dNew < gap && dNew < Math.hypot(from.x - o.pos.x, from.z - o.pos.z) - 1e-4) { blocker = o; return false; }
  }
  return true;
}
const _away = new THREE.Vector3();
// the person in the way hears "Behind!" and steps aside (if they're just standing there)
function askToMove(npc, o, dir) {
  const other = o.npc;
  if (!other || other.path?.length) return;
  if (other.kind === 'customer' && other.group.position.distanceTo(other.target) > 0.05) return; // walking, they'll clear
  if (TALK) TALK.exchange(npc, npc.kind === 'worker' ? 'behind' : 'blocked', other, 'makeway', 0.7);
  if ((other.movedT || 0) > 0) return;
  // step to the side of the walker's path
  const op = other.group.position;
  _away.set(-dir.z, 0, dir.x);
  if (_away.dot(op.clone().sub(npc.group.position)) < 0) _away.negate();
  const nx = op.x + _away.x * 0.45, nz = op.z + _away.z * 0.45;
  // stay in your area: workers behind the counters keep to the aisle or the kitchen lane
  let x = nx, z = nz;
  if (other.kind === 'worker') {
    if (op.z < PIZZA_COUNTER.z0 - 0.1) z = Math.min(PIZZA_COUNTER.z0 - 0.35, Math.max(ROOM.minZ + 1.15, nz));
    else if (op.x < BAR.x0) x = Math.min(BAR.x0 - 0.2, Math.max(ROOM.minX + 0.9, nx));
  }
  op.set(op.x + (x - op.x) * 0.5, 0, op.z + (z - op.z) * 0.5);
  other.movedT = 1.2;
}
// move npc toward its target by up to `len`, stepping around people; returns true if it moved
export function stepNpc(npc, p, dir, len, others, dt) {
  if (npc.movedT > 0) npc.movedT -= dt;
  if (clear(npc, p.x + dir.x * len, p.z + dir.z * len, p, others)) {
    p.addScaledVector(dir, len);
    npc.blockT = 0;
    return true;
  }
  const b = blocker;
  if ((npc.blockT || 0) > 0.25 && b && !b.player) askToMove(npc, b, dir);
  if ((npc.blockT || 0) > 0.6 && b?.player && TALK) TALK.react(npc, npc.kind === 'worker' ? 'behind' : 'blocked', { cooldown: 5 });
  if ((npc.blockT || 0) > 2) { p.addScaledVector(dir, len); npc.blockT += dt; return true; } // squeeze past
  // try to step around them (keep to the right first)
  for (const a of [-0.9, 0.9, -1.6, 1.6]) {
    _side.copy(dir).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a);
    if (clear(npc, p.x + _side.x * len * 0.8, p.z + _side.z * len * 0.8, p, others)) {
      p.addScaledVector(_side, len * 0.8);
      npc.blockT = (npc.blockT || 0) + dt * 0.5; // dancing around still counts as stuck
      return true;
    }
  }
  npc.blockT = (npc.blockT || 0) + dt;
  return false;
}

const pick = (a) => a[(Math.random() * a.length) | 0];
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });

export const DOOR = new THREE.Vector3(1.5, 0, ROOM.maxZ - 0.4);
// places to wait for take-out food, in two rows facing the bar (so nobody stands inside anybody)
const SLOTS = [];
for (const x of [BAR.x1 + 1.45, BAR.x1 + 2.1]) for (let z = -6.6; z <= -0.5; z += 0.65) SLOTS.push({ x: +x.toFixed(2), z: +z.toFixed(2), face: -Math.PI / 2 });
export const SLICE_SPOT = SPOT.slice.x;
const SLICE_Z = PIZZA_COUNTER.z1 + 0.55;
// the register line runs from the register toward the front, beside the bar
const REG = { x: BAR.x1 + 0.55, z: SPOT.register.z };
// dining room: diners wait just inside the front, by the glass door to the dining room
export const HOST_SPOT = new THREE.Vector3(1.4, 0, 0.55);
// with no waiter working, diners wait this long for YOU to seat them / bring a menu before doing it themselves
const SELF_SERVE = 30;
export const MENU_STAND = MENU_STAND_POS; // host stand with a stack of menus, by the dining-room door
export const DINING_EXIT = [1.85, 0.3]; // pizzeria side of the dining-room door
export const DINING_ENTRY = [2.95, 0.3]; // dining-room side of it
export const WAITER_IDLE = [1.3, -1.9];
// dining room tables, then the outdoor patio tables (last)
export const TABLES = [...DINING_TABLES, ...OUTDOOR_TABLES.map(([x, z]) => [x, z, 'out'])];
const IN_DOOR = new THREE.Vector3(1.5, 0, ROOM.maxZ - 0.7); // just inside the front door
const OUT_DOOR = new THREE.Vector3(1.5, 0, ROOM.maxZ + 0.8); // just outside it
const outdoors = (i) => TABLES[i]?.[2] === 'out';
const PATIO_LANE = ROOM.maxZ + 2.0; // between the outdoor tables and the fence
const GATE = new THREE.Vector3(1.5, 0, ROOM.maxZ + 3.3); // the patio opening, on the sidewalk
const farAway = () => new THREE.Vector3(Math.random() < 0.5 ? -11 : 11, 0, ROOM.maxZ + 3.4); // down the sidewalk

// walking routes between the customer side of the shop and a table (for waiters)
export function routeTo(i, who = 'waiter') {
  const [tx, tz] = TABLES[i];
  if (!outdoors(i)) {
    // through the glass door, down the centre aisle, along the row, to the chair
    const sx = tx + (who === 'waiter' ? 1.2 : 0.7);
    const pts = [DINING_EXIT, DINING_ENTRY, [DINING_AISLE_X, 0.2], [DINING_AISLE_X, tz + 1.2], [sx, tz + 1.2], [sx, tz]];
    return pts;
  }
  // along the patio first so nobody cuts through the building corner
  // the walking lane on the patio is between the tables and the fence, so nobody walks through seated guests
  const end = who === 'waiter' ? [tx - 0.55, tz + 0.55] : [tx + 0.55, tz];
  return [[IN_DOOR.x, IN_DOOR.z], [OUT_DOOR.x, OUT_DOOR.z], [OUT_DOOR.x, PATIO_LANE], [end[0], PATIO_LANE], end];
}
export function routeBack(i) {
  const [tx, tz] = TABLES[i];
  if (!outdoors(i)) return [[tx + 1.2, tz + 1.2], [DINING_AISLE_X, tz + 1.2], [DINING_AISLE_X, 0.2], DINING_ENTRY, DINING_EXIT, WAITER_IDLE];
  return [[tx - 0.55, PATIO_LANE], [OUT_DOOR.x, PATIO_LANE], [OUT_DOOR.x, OUT_DOOR.z], [IN_DOOR.x, IN_DOOR.z], WAITER_IDLE];
}

export class Customers {
  constructor(scene, fountainSpot) {
    this.scene = scene;
    this.list = [];
    this.fountain = fountainSpot;
    this.hasServer = false; // set by the game when a waiter is working
    this.tablesTaken = new Set();
  }

  giveMenu(c) {
    if (c.hasMenu) return;
    c.hasMenu = true;
    c.readT = 0;
    this.giveMenuProp(c, true);
  }

  giveMenuProp(c, on) {
    if (!c.menuProp) {
      c.menuProp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.02), new THREE.MeshLambertMaterial({ color: '#7a1a14' }));
      c.menuProp.position.set(0, 1.25, 0.25);
      c.menuProp.rotation.x = -0.5;
      c.group.add(c.menuProp);
    }
    c.menuProp.visible = on;
  }

  clear() {
    for (const c of this.list) { c.group.removeFromParent(); c.plate?.removeFromParent(); }
    this.list = [];
    this.tablesTaken.clear();
  }

  freeTable() {
    return TABLES.findIndex((_, k) => !this.tablesTaken.has(k));
  }

  // diners waiting to be seated line up by the doorway
  layoutHost() {
    this.list.filter((c) => c.state === 'host').forEach((c, i) => c.target.set(HOST_SPOT.x - i * 0.6, 0, HOST_SPOT.z));
  }

  // walk a diner (and their waiter, if any) to a table
  seat(c) {
    if (c.state !== 'host') return false;
    const i = this.freeTable();
    if (i < 0) return false; // every table is full: keep waiting
    this.tablesTaken.add(i);
    c.table = i;
    const [first, ...rest] = routeTo(i, 'guest').map(([x, z]) => new THREE.Vector3(x, 0, z));
    c.target = first;
    c.path = rest;
    c.state = 'to_table';
    this.layoutHost();
    return true;
  }

  tablePos(c) {
    const [tx, tz] = TABLES[c.table ?? 0];
    return new THREE.Vector3(tx, 0, tz);
  }

  spawn(order) {
    const g = new THREE.Group();
    const h = 0.9 + Math.random() * 0.12;
    const legs = lam(pick(PANTS));
    for (const x of [-0.09, 0.09]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.8 * h, 0.15), legs);
      l.position.set(x, 0.4 * h, 0);
      l.userData.leg = x;
      g.add(l);
    }
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.65 * h, 8), lam(pick(SHIRT)));
    body.position.y = 0.8 * h + 0.32 * h;
    g.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), lam(pick(SKIN)));
    head.position.y = 1.62 * h;
    g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(pick(HAIR)));
    hair.position.y = 1.65 * h;
    g.add(hair);
    // patience bubble
    const bubble = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.05), new THREE.MeshBasicMaterial({ color: '#3fbf5a' }));
    bubble.position.y = 1.95 * h;
    g.add(bubble);
    this.scene.add(g);
    const dine = order.type === 'dine';
    const c = { kind: 'customer', group: g, bubble, order, target: dine ? HOST_SPOT.clone() : new THREE.Vector3(), state: dine ? 'host' : 'queue', t: 0, slotX: null, path: [] };
    this.list.push(c);
    // walk in from down the sidewalk, through the front door
    g.position.copy(farAway());
    c.after = c.state;
    c.state = 'entering';
    // keep right: come in on the left half of the door, leave on the right half
    c.target = GATE.clone().setX(1.27);
    c.path = [OUT_DOOR.clone().setX(1.27), IN_DOOR.clone().setX(1.27)];
    c.sayArrive = 1 + Math.random() * 2;
    return c;
  }

  // customers line up at the register until they are rung up
  layoutQueue() {
    const q = this.list.filter((c) => c.state === 'queue');
    q.forEach((c, i) => c.target.set(REG.x + Math.min(i, 4) * 0.08, 0, REG.z + i * 0.72));
  }

  // after paying, go wait by the counter (or by the slice case)
  toCounter(c) {
    if (c.order.soda && !c.filled) {
      // grab their $5 cup and fill it first
      c.state = 'to_soda';
      c.target.copy(this.fountain).add(new THREE.Vector3(0, 0, (Math.random() - 0.5) * 0.6));
      this.layoutQueue();
      return;
    }
    c.state = 'walking_in';
    const slot = c.order.type === 'slice' ? { x: SLICE_SPOT + (this.list.filter((x) => x.slotX === SLICE_SPOT && x !== c && x.state !== 'leaving').length % 3) * 0.55 - 0.55, z: SLICE_Z, face: Math.PI } : this.freeSlot();
    c.slotX = c.order.type === 'slice' ? SLICE_SPOT : slot.x;
    c.slot = slot;
    c.target.set(slot.x, 0, slot.z);
    this.layoutQueue();
  }

  freeSlot() {
    const taken = this.list.filter((c) => c.state !== 'leaving' && c.slot).map((c) => c.slot);
    const free = SLOTS.filter((s) => !taken.includes(s));
    const s = pick(SLOTS);
    return free.length ? pick(free) : { x: s.x + 0.65, z: s.z, face: s.face }; // packed: stand further back
  }

  leave(c, happy) {
    if (c.order.type === 'dine' && happy && c.state === 'host') this.seat(c);
    if (c.order.type === 'dine' && happy && (c.state === 'seated' || c.state === 'to_table')) {
      // enjoy the pie first
      c.state = 'eating';
      c.eatT = 0;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.03, 16), new THREE.MeshLambertMaterial({ color: '#d8a85a' }));
      plate.position.copy(this.tablePos(c)).add(outdoors(c.table) ? new THREE.Vector3(0.1, 1.09, 0) : new THREE.Vector3(0.25, 0.8, 0));
      this.scene.add(plate);
      c.plate = plate;
      return;
    }
    if (happy && c.order.soda && !c.refilled) {
      // free refill on the way out (good for this visit only)
      c.refilled = true;
      c.state = 'refill';
      c.target.copy(this.fountain).add(new THREE.Vector3(0, 0, (Math.random() - 0.5) * 0.6));
      return;
    }
    c.wasEntering = c.state === 'entering';
    const wasQueued = c.state === 'queue';
    const wasHost = c.state === 'host';
    c.state = 'leaving';
    c.slot = null;
    if (wasHost) this.layoutHost();
    c.happy = happy;
    if (wasQueued) this.layoutQueue();
    const out = [IN_DOOR.clone().setX(1.73), OUT_DOOR.clone().setX(1.73), GATE.clone().setX(1.73), farAway()];
    if (c.table != null) {
      this.tablesTaken.delete(c.table);
      c.plate?.removeFromParent();
      if (outdoors(c.table)) { c.target = new THREE.Vector3(TABLES[c.table][0] + 0.55, 0, PATIO_LANE); c.path = [new THREE.Vector3(1.73, 0, PATIO_LANE), GATE.clone().setX(1.73), farAway()]; }
      else {
        const [tx, tz] = TABLES[c.table];
        const back = [[tx + 0.7, tz + 1.2], [DINING_AISLE_X, tz + 1.2], [DINING_AISLE_X, 0.2], DINING_ENTRY, DINING_EXIT, [1.73, 1.2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
        c.target = back.shift();
        c.path = [...back, ...out];
      }
    } else if (c.wasEntering) {
      c.target = GATE.clone().setX(1.73);
      c.path = [farAway()];
    } else {
      c.target = out[0];
      c.path = out.slice(1);
    }
    c.bubble.material.color.set(happy ? '#3fbf5a' : '#d23c2c');
    TALK?.react(c, happy ? 'happy' : 'angry', { cooldown: 0, chance: happy ? 0.5 : 0.9 });
  }

  update(dt, camera, body = camera.position, people = []) {
    const others = [{ pos: body, player: true }, ...people,
      ...this.list.filter((c) => c.state !== 'leaving').map((c) => ({ pos: c.group.position, npc: c }))];
    for (const c of [...this.list]) {
      c.t += dt;
      const p = c.group.position;
      const to = c.target.clone().sub(p);
      to.y = 0;
      const dist = to.length();
      if (dist <= 0.05 && c.path?.length) {
        c.target = c.path.shift();
        continue;
      }
      const walking = dist > 0.05;
      if (walking) {
        to.normalize();
        stepNpc(c, p, to, Math.min(dist, dt * 1.3), others, dt);
        c.group.rotation.y = Math.atan2(to.x, to.z);
      } else if (c.state === 'entering') {
        c.state = c.after;
        if (c.state === 'queue') this.layoutQueue();
        else this.layoutHost();
      } else if (c.state === 'walking_in') {
        c.state = 'waiting';
      } else if (c.state === 'host') {
        c.hostT = (c.hostT || 0) + dt;
        if (!this.hasServer && c.hostT > SELF_SERVE) this.seat(c); // nobody seated them for a long time: they seat themselves
      } else if (c.state === 'to_table') {
        c.state = 'seated';
        c.menuT = 0;
        TALK?.react(c, 'seated', { chance: 0.4 });
      } else if (c.state === 'eating') {
        c.eatT += dt;
        if (c.eatT > 12) { c.state = 'done_eating'; this.leave(c, true); }
      } else if (c.state === 'to_soda' || c.state === 'refill') {
        c.fillT = (c.fillT || 0) + dt;
        c.group.rotation.y = Math.PI / 2; // face the fountain
        if (c.fillT > 2.5) {
          c.fillT = 0;
          c.filled = true;
          if (!c.cup) {
            c.cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.12, 8), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
            c.cup.position.set(0.24, 1.0, 0.05);
            c.group.add(c.cup);
          }
          if (c.state === 'refill' || c.order.type === 'soda') { c.refilled = true; c.state = 'x'; this.leave(c, true); }
          else this.toCounter(c);
        }
      } else if (c.state === 'leaving') {
        this.scene.remove(c.group);
        this.list.splice(this.list.indexOf(c), 1);
        continue;
      }
      if (c.state === 'waiting') c.group.rotation.y = c.slot?.face ?? Math.PI; // face the counter
      if (c.state === 'queue' && !walking) c.group.rotation.y = -Math.PI / 2; // face the register
      if ((c.state === 'seated' || c.state === 'eating') && !walking) c.group.rotation.y = -Math.PI / 2; // face the table
      // menus: a waiter hands them one (or they grab one themselves if nobody's waiting tables)
      if (c.state === 'seated' && c.order.status === 'seating') {
        if (c.hasMenu) {
          c.readT = (c.readT || 0) + dt;
          if (c.readT > 6) { this.giveMenuProp(c, false); this.onOrdered?.(c.order); }
        } else if (!this.hasServer && (c.menuT += dt) > SELF_SERVE) this.giveMenu(c); // nobody brought one: they grab it themselves
      }
      // a little menu floats over diners who need seating or a menu (so you can spot them)
      const wants = (c.state === 'host' && (c.hostT || 0) > 0.5) || (c.state === 'seated' && c.order.status === 'seating' && !c.hasMenu);
      if (wants && !c.wantIcon) {
        c.wantIcon = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.03), new THREE.MeshBasicMaterial({ color: '#c41e1e' }));
        c.wantIcon.position.y = 2.2;
        c.group.add(c.wantIcon);
      }
      if (c.wantIcon) { c.wantIcon.visible = wants; c.wantIcon.position.y = 2.2 + Math.sin(c.t * 4) * 0.05; c.wantIcon.rotation.y += dt * 2; }
      // chatter
      if (c.sayArrive > 0 && (c.sayArrive -= dt) <= 0) TALK?.react(c, 'arrive', { chance: 0.45 });
      const left = c.order.timeLeft / c.order.patience;
      if (left < 0.3 && !c.saidLong && c.state !== 'leaving' && c.order.status !== 'done') { c.saidLong = true; TALK?.react(c, 'waitLong', { cooldown: 0 }); }
      // legs swing
      c.group.children.forEach((m) => {
        if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(c.t * 8 + m.userData.leg * 30) * 0.4 : 0;
      });
      // patience bar faces the camera
      c.bubble.visible = c.state !== 'eating';
      if (c.state !== 'leaving') {
        const frac = Math.max(0, c.order.timeLeft / c.order.patience);
        c.bubble.scale.x = Math.max(0.02, frac);
        c.bubble.material.color.set(frac > 0.5 ? '#3fbf5a' : frac > 0.25 ? '#e6b422' : '#d23c2c');
      }
      c.bubble.quaternion.copy(camera.quaternion);
      c.bubble.quaternion.premultiply(c.group.quaternion.clone().invert());
    }
  }
}
