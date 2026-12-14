// Generic, made-up low-poly customers (never real staff or real people).
import * as THREE from 'three';
import { ROOM, COUNTER } from './room.js';

const SKIN = ['#f1d3b6', '#d9a77c', '#b07a52', '#7d5236', '#4f3323', '#f6dcc6'];
const SHIRT = ['#2f5d8a', '#8a2f3c', '#3f7a4a', '#d6a228', '#6b4c9a', '#e07b39', '#444b55', '#c9d3dc', '#1f7a7a'];
const PANTS = ['#2b2f3a', '#4a3a2a', '#5a6a7a', '#1d1d1d', '#7a6a55'];
const HAIR = ['#1a1209', '#4a2e16', '#8a5a2b', '#c9a15a', '#8a8a8a', '#2a1a10'];
const pick = (a) => a[(Math.random() * a.length) | 0];
const lam = (c) => new THREE.MeshLambertMaterial({ color: c });

export const DOOR = new THREE.Vector3(1.5, 0, ROOM.maxZ - 0.4);
const SLOTS = [-1.9, -0.6, 0.7, 2.0, 3.2];
export const SLICE_SPOT = 4.6;
export const REGISTER_X = -3.6;
const WAIT_Z = COUNTER.z1 + 1.1;

export class Customers {
  constructor(scene, fountainSpot) {
    this.scene = scene;
    this.list = [];
    this.fountain = fountainSpot;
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
    g.position.copy(DOOR);
    this.scene.add(g);
    const c = { group: g, bubble, order, target: new THREE.Vector3(), state: 'queue', t: 0, slotX: null };
    this.list.push(c);
    this.layoutQueue();
    return c;
  }

  // customers line up at the register until they are rung up
  layoutQueue() {
    const q = this.list.filter((c) => c.state === 'queue');
    q.forEach((c, i) => c.target.set(REGISTER_X + i * 0.15, 0, WAIT_Z - 0.35 + i * 0.75));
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
    c.slotX = c.order.type === 'slice' ? SLICE_SPOT : this.freeSlot();
    c.target.set(c.slotX, 0, WAIT_Z);
    this.layoutQueue();
  }

  freeSlot() {
    const taken = this.list.filter((c) => c.state !== 'leaving' && c.slotX != null).map((c) => c.slotX);
    const free = SLOTS.filter((x) => !taken.includes(x));
    return free.length ? pick(free) : pick(SLOTS) + (Math.random() - 0.5) * 0.4;
  }

  leave(c, happy) {
    if (happy && c.order.soda && !c.refilled) {
      // free refill on the way out (good for this visit only)
      c.refilled = true;
      c.state = 'refill';
      c.target.copy(this.fountain).add(new THREE.Vector3(0, 0, (Math.random() - 0.5) * 0.6));
      return;
    }
    const wasQueued = c.state === 'queue';
    c.state = 'leaving';
    c.happy = happy;
    if (wasQueued) this.layoutQueue();
    c.target = DOOR.clone().add(new THREE.Vector3(0, 0, 1.5));
    c.bubble.material.color.set(happy ? '#3fbf5a' : '#d23c2c');
  }

  update(dt, camera) {
    for (const c of [...this.list]) {
      c.t += dt;
      const p = c.group.position;
      const to = c.target.clone().sub(p);
      to.y = 0;
      const dist = to.length();
      const walking = dist > 0.05;
      if (walking) {
        to.normalize();
        p.addScaledVector(to, Math.min(dist, dt * 1.3));
        c.group.rotation.y = Math.atan2(to.x, to.z);
      } else if (c.state === 'walking_in') {
        c.state = 'waiting';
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
      if (c.state === 'waiting' || (c.state === 'queue' && !walking)) c.group.rotation.y = Math.PI; // face the counter
      // legs swing
      c.group.children.forEach((m) => {
        if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(c.t * 8 + m.userData.leg * 30) * 0.4 : 0;
      });
      // patience bar faces the camera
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
