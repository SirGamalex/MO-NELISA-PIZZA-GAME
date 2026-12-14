// First-person walking: WASD + mouse look with pointer lock, simple box collisions.
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const EYE = 1.65;
const RADIUS = 0.28;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.controls = new PointerLockControls(camera, dom);
    this.colliders = colliders;
    this.keys = new Set();
    this.enabled = true;
    this.velocity = new THREE.Vector3();
    camera.position.set(0, EYE, -2.2);
    camera.lookAt(0, 1.2, 1);
    addEventListener('keydown', (e) => this.keys.add(e.code));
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

  setSensitivity(s) {
    this.controls.pointerSpeed = s;
  }

  update(dt) {
    if (!this.enabled || !this.locked) return;
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3.6 : 2.3;
    const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const r = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const want = fwd.multiplyScalar(f).add(right.multiplyScalar(r));
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed);
    this.velocity.lerp(want, Math.min(1, dt * 12));
    this.move(this.velocity.x * dt, this.velocity.z * dt);
    this.camera.position.y = EYE;
  }

  move(dx, dz) {
    const p = this.camera.position;
    const nx = p.x + dx;
    if (!this.hits(nx, p.z)) p.x = nx;
    const nz = p.z + dz;
    if (!this.hits(p.x, nz)) p.z = nz;
  }

  hits(x, z) {
    for (const c of this.colliders) {
      if (x + RADIUS > c.x0 && x - RADIUS < c.x1 && z + RADIUS > c.z0 && z - RADIUS < c.z1) return true;
    }
    return false;
  }
}
