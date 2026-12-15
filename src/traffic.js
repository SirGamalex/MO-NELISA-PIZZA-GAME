// Live traffic in Point Lookout: generic cars driving both ways on Lido Blvd and up and down the cross
// streets that run all the way through (Parkside Dr, Bellmore Ave, Freeport Ave). Cars keep their
// distance, stop for you if you step in front of them, wait at the stop line before crossing Lido Blvd,
// and Lido Blvd cars wait for anyone already crossing. Cars are solid: you can't walk through them.
import * as THREE from 'three';

const COLORS = ['#f2f2f2', '#1f2430', '#8a2f3c', '#c9c9c9', '#2f4f7a', '#5a6b4a', '#d8c9a3', '#b23a2a', '#3d3d3d', '#e8e2d0'];
const LEN = 4.2, WID = 1.8;
const LIDO_SPEED = 9; // m/s, about 20 mph
const SIDE_SPEED = 7;
const ACCEL = 4, BRAKE = 12;
const FADE = 20; // cars shrink away in the last stretch of a cross street, far past where you can walk

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2, ...extra });
const glass = mat('#27313d', { roughness: 0.2 });
const tire = mat('#151515', { roughness: 0.9, metalness: 0 });
const headMat = mat('#fffbe6', { emissive: '#fff3c0', emissiveIntensity: 0.6 });
const tailMat = mat('#c01818', { emissive: '#a00000', emissiveIntensity: 0.5 });
const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12).rotateX(Math.PI / 2);

// a generic low-poly car, pointing along +x
function carMesh(color, k) {
  const g = new THREE.Group();
  const paint = mat(color);
  const tall = k % 4 === 3; // every few cars is a taller SUV
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.BoxGeometry(LEN, tall ? 0.95 : 0.75, WID), paint, 0, tall ? 0.68 : 0.58, 0);
  add(new THREE.BoxGeometry(tall ? 2.9 : 2.2, tall ? 0.75 : 0.6, WID - 0.15), paint, tall ? -0.4 : -0.2, tall ? 1.5 : 1.25, 0);
  add(new THREE.BoxGeometry(tall ? 2.92 : 2.22, tall ? 0.5 : 0.4, WID - 0.1), glass, tall ? -0.4 : -0.2, tall ? 1.55 : 1.27, 0);
  for (const wx of [-1.35, 1.35]) for (const wz of [-0.86, 0.86]) add(wheelGeo, tire, wx, 0.33, wz);
  for (const wz of [-0.6, 0.6]) {
    add(new THREE.BoxGeometry(0.06, 0.16, 0.36), headMat, LEN / 2 + 0.01, 0.7, wz);
    add(new THREE.BoxGeometry(0.06, 0.16, 0.36), tailMat, -LEN / 2 - 0.01, 0.7, wz);
  }
  return g;
}

export class Traffic {
  constructor(town, roads, colliders) {
    this.town = town;
    this.group = new THREE.Group();
    town.add(this.group);
    this.cars = [];
    this.lanes = [];
    const { lidoZ, roadW, streets, southTop, northBot, frontZ } = roads;
    this.roads = roads;
    // Lido Blvd: eastbound on the south side, westbound on the north side (cars drive on the right)
    this.lanes.push({ id: 'lido-east', axis: 'x', dir: 1, fixed: lidoZ + 2.4, from: -250, to: 250, speed: LIDO_SPEED, count: 5 });
    this.lanes.push({ id: 'lido-west', axis: 'x', dir: -1, fixed: lidoZ - 2.2, from: -250, to: 250, speed: LIDO_SPEED, count: 5 });
    // cross streets that run right through: northbound on the east half, southbound on the west half
    this.crossings = [];
    for (const s of streets.filter((s) => s.north)) {
      const range = { from: roads.north - 65, to: roads.south + 65 };
      this.lanes.push({ id: `${s.name}-n`, axis: 'z', dir: -1, fixed: s.x + roadW / 4, ...range, speed: SIDE_SPEED, count: 2, street: s,
        stopAt: southTop + 4.6 }); // stop line south of Lido Blvd
      this.lanes.push({ id: `${s.name}-s`, axis: 'z', dir: 1, fixed: s.x - roadW / 4, ...range, speed: SIDE_SPEED, count: 2, street: s,
        stopAt: frontZ - 0.6 }); // stop line north of the Lido Blvd sidewalk
      this.crossings.push({ x0: s.x - roadW / 2 - 0.5, x1: s.x + roadW / 2 + 0.5, z0: northBot, z1: southTop, x: s.x });
    }
    let k = 0;
    for (const lane of this.lanes) {
      const span = lane.to - lane.from;
      for (let i = 0; i < lane.count; i++) {
        const mesh = carMesh(COLORS[k % COLORS.length], k);
        this.group.add(mesh);
        const car = {
          lane, mesh, s: lane.from + span * ((i + 0.37 * (k % 3) / 3) / lane.count), v: lane.speed * 0.8,
          max: lane.speed * (0.85 + ((k * 37) % 30) / 100), wait: 0, crossed: false,
        };
        car.collider = { x0: 0, x1: 0, z0: 0, z1: 0, off: () => !this.town.visible };
        colliders.push(car.collider);
        this.cars.push(car);
        this.place(car);
        k++;
      }
    }
    this.blockers = () => []; // extra people the cars stop for (set by the game: you, your friends)
  }

  pos(car) {
    const l = car.lane;
    return l.axis === 'x' ? { x: car.s, z: l.fixed } : { x: l.fixed, z: car.s };
  }

  place(car) {
    const l = car.lane, p = this.pos(car);
    car.mesh.position.set(p.x, 0, p.z);
    car.mesh.rotation.y = l.axis === 'x' ? (l.dir > 0 ? 0 : Math.PI) : (l.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    // shrink away near the far ends of the cross streets (well out of where you can walk)
    const edge = Math.min(car.s - l.from, l.to - car.s);
    const sc = l.axis === 'z' ? Math.max(0.01, Math.min(1, edge / FADE)) : 1;
    car.mesh.scale.setScalar(sc);
    const hx = l.axis === 'x' ? LEN / 2 : WID / 2, hz = l.axis === 'x' ? WID / 2 : LEN / 2;
    Object.assign(car.collider, { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz });
  }

  // how far this car may still drive before it has to stop (Infinity = road is clear)
  room(car, people) {
    const l = car.lane, p = this.pos(car);
    let free = Infinity;
    const ahead = (along, lateral, halfW) => {
      if (lateral < halfW && along > -LEN / 2) free = Math.min(free, along - LEN / 2 - 1.2);
    };
    // the car in front in the same lane
    for (const o of this.cars) {
      if (o === car || o.lane !== l) continue;
      let d = (o.s - car.s) * l.dir;
      if (d < 0) d += l.to - l.from;
      if (d < 30) free = Math.min(free, d - LEN - 2.5);
    }
    // people standing in the road
    for (const q of people) {
      const along = l.axis === 'x' ? (q.x - p.x) * l.dir : (q.z - p.z) * l.dir;
      const lateral = l.axis === 'x' ? Math.abs(q.z - p.z) : Math.abs(q.x - p.x);
      if (along < 14) ahead(along, lateral, WID / 2 + 0.7);
    }
    if (l.axis === 'x') {
      // Lido Blvd: wait for any car that's already crossing
      for (const c of this.crossings) {
        const busy = this.cars.some((o) => o.lane.street && o.lane.fixed > c.x0 && o.lane.fixed < c.x1 && o.s > c.z0 - 2.2 && o.s < c.z1 + 2.2);
        if (!busy) continue;
        const edge = l.dir > 0 ? c.x0 - 1 : c.x1 + 1;
        const d = (edge - p.x) * l.dir;
        if (d > -LEN / 2 && d < 25) free = Math.min(free, d - LEN / 2);
      }
    } else if (!car.crossed) {
      // cross street: stop at the line, then go when Lido Blvd is clear
      const d = (l.stopAt - p.z) * l.dir - LEN / 2;
      if (d < -1) car.crossed = true; // already past the line
      else if (d < 30) {
        const s = l.street;
        const clear = car.wait > 1.2 && !this.cars.some((o) => o.lane.axis === 'x' && Math.abs(o.s - s.x) < 26 + o.v);
        if (clear && d < 0.6) car.crossed = true;
        else free = Math.min(free, d);
      }
    }
    return free;
  }

  update(dt) {
    if (!this.town.visible) return;
    const people = this.blockers();
    for (const car of this.cars) {
      const l = car.lane;
      const free = this.room(car, people);
      const stopping = free < car.v * car.v / (2 * BRAKE) + 0.4;
      if (free <= 0.05 || stopping) car.v = Math.max(0, car.v - BRAKE * dt);
      else car.v = Math.min(car.max, car.v + ACCEL * dt);
      car.v = Math.min(car.v, Math.max(0, free) / Math.max(dt, 0.001)); // never drive past where it must stop
      if (car.v < 0.2 && free < 1.5 && l.street && !car.crossed) car.wait += dt;
      car.s += car.v * dt * l.dir;
      // wrap around at the far ends
      if (car.s > l.to) { car.s = l.from; car.crossed = false; car.wait = 0; }
      if (car.s < l.from) { car.s = l.to; car.crossed = false; car.wait = 0; }
      this.place(car);
    }
  }
}
