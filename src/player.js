// First-person walking: WASD + mouse look with pointer lock, simple box collisions.
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const EYE = 1.65;
const RADIUS = 0.28;
const JUMP_SPEED = 4.2; // about 0.9 m high
const GRAVITY = 9.8;
export const BODY_RADIUS = 0.24; // people (customers, workers) are solid too

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.controls = new PointerLockControls(camera, dom);
    this.colliders = colliders;
    this.keys = new Set();
    this.enabled = true;
    this.velocity = new THREE.Vector3();
    camera.position.set(-4.15, EYE, -3.0); // behind the bar
    camera.lookAt(0, 1.2, 0);
    this.padSpeed = 1;
    this.bodies = () => []; // positions of people you can't walk through
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.vy = 0; // jumping: vertical speed, and how high the feet are off the floor
    this.lift = 0;
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat && this.locked) { e.preventDefault(); this.jump(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  get locked() {
    return this.controls.isLocked;
  }

  lock() {
    try {
      const p = this.controls.domElement.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* not allowed yet: the next click will lock */
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // Space (Y on a controller) hops you up; gravity brings you back down
  jump() {
    if (!this.enabled || this.lift > 0.001 || this.vy > 0) return false;
    this.vy = JUMP_SPEED;
    return true;
  }

  get airborne() {
    return this.lift > 0.001 || this.vy > 0;
  }

  setSensitivity(s) {
    this.controls.pointerSpeed = s;
  }

  update(dt, pad) {
    const usePad = pad && pad.active;
    if (!this.enabled || (!this.locked && !usePad)) return;
    if (usePad && (pad.look.x || pad.look.y)) {
      this.euler.setFromQuaternion(this.camera.quaternion);
      this.euler.y -= pad.look.x * dt * 2.6 * this.padSpeed;
      this.euler.x = Math.max(-1.45, Math.min(1.45, this.euler.x - pad.look.y * dt * 2.0 * this.padSpeed));
      this.camera.quaternion.setFromEuler(this.euler);
    }
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || (usePad && pad.down(10));
    // hold F (LB on a controller) to squeeze past people in a crowded spot: slower, but you can slip by
    this.squeezing = this.keys.has('KeyF') || (usePad && pad.down(4));
    const speed = this.squeezing ? 1.3 : sprint ? 3.6 : 2.3;
    let f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    let r = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    if (usePad) { f -= pad.move.y; r += pad.move.x; }
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const want = fwd.multiplyScalar(f).add(right.multiplyScalar(r));
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(speed);
    this.velocity.lerp(want, Math.min(1, dt * 12));
    this.move(this.velocity.x * dt, this.velocity.z * dt);
    if (usePad && pad.pressed(3)) this.jump();
    this.fall(dt);
  }

  fall(dt) {
    if (this.vy !== 0 || this.lift > 0) {
      this.vy -= GRAVITY * dt;
      this.lift += this.vy * dt;
      if (this.lift <= 0) { this.lift = 0; this.vy = 0; }
    }
    this.camera.position.y = EYE + this.lift;
  }

  move(dx, dz) {
    const p = this.camera.position;
    const bodies = this.squeezing ? [] : this.bodies();
    const nx = p.x + dx;
    if (!this.hits(nx, p.z) && !this.bumps(bodies, p.x, p.z, nx, p.z)) p.x = nx;
    const nz = p.z + dz;
    if (!this.hits(p.x, nz) && !this.bumps(bodies, p.x, p.z, p.x, nz)) p.z = nz;
  }

  // walking into a person is blocked; walking away from one is always allowed (so you never get stuck)
  bumps(bodies, x, z, nx, nz) {
    const min = RADIUS + BODY_RADIUS;
    for (const b of bodies) {
      const dNew = Math.hypot(nx - b.x, nz - b.z);
      if (dNew < min && dNew < Math.hypot(x - b.x, z - b.z)) return true;
    }
    return false;
  }

  hits(x, z) {
    for (const c of this.colliders) {
      if (c.off?.()) continue;
      if (x + RADIUS > c.x0 && x - RADIUS < c.x1 && z + RADIUS > c.z0 && z - RADIUS < c.z1) return true;
    }
    return false;
  }
}
