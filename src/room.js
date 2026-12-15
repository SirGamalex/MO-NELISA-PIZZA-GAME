// The front pizzeria / bar room, laid out from Gama's walk-through video of MO'NELISA (2026-12-13).
// A long, narrow room: the front door is in the front right corner, a long bar runs down the left
// side (back bar with bottles, mirrors and TVs behind it), the pizza counter with the slice case
// crosses the back, and the oven, make line and dough bench sit behind it along the back wall.
// The right wall has brick wainscot, tall tables, window openings and the glass door to the dining
// room. World axes: +x = east, +z = south (the street). See docs/LAYOUT.md.
import * as THREE from 'three';
import { tex, textSignTexture } from './textures.js';

export const ROOM = { minX: -5.4, maxX: 2.4, minZ: -12, maxZ: 2.6, height: 3.4 };
// the long bar (speckled grey top on cherry wood), running from near the front windows to the back
export const BAR = { x0: -3.6, x1: -2.9, z0: -8.3, z1: 0.6 };
// the pizza counter across the back, with the slice case; the gap past its east end leads into the kitchen
export const PIZZA_COUNTER = { x0: -3.6, x1: 1.0, z0: -8.3, z1: -7.6 };
export const COUNTER = { top: 1.05 };
// back wall of the kitchen: dough bench, oven, landing shelf, make line (left to right)
export const BACK = { top: 0.92, z0: ROOM.minZ, z1: ROOM.minZ + 0.9 };
// staff walkways: the aisle behind the bar, and the kitchen lane in front of the back wall
export const AISLE_X = -4.15;
export const KITCHEN_Z = -9.7;
// the glass door in the right wall into the dining room
export const DOORWAY = { z0: -0.4, z1: 1.0 };
export const DINING = { x0: ROOM.maxX, x1: 8.6 };
// front door (glass, swings open) in the front right corner, and the outdoor patio under the awning
export const FRONT_DOOR = { x0: 1.0, x1: 2.0 };
// the patio runs along the whole front (dining room too) and wraps the east corner onto Bellmore Ave
export const PATIO = { x0: -5.0, x1: 10.0, z1: 2.6 + 2.5, eastZ0: -1.0 };
export const OUTDOOR_TABLES = [[-4.2, 3.9], [-2.2, 3.9], [-0.2, 3.9], [3.4, 3.9], [5.4, 3.9], [7.4, 3.9], [9.3, 0.6]];
// station spots (centres on the counters), shared by the stations, the workers and the customers
const BZ = (BACK.z0 + BACK.z1) / 2, BAR_X = (BAR.x0 + BAR.x1) / 2, PC_Z = (PIZZA_COUNTER.z0 + PIZZA_COUNTER.z1) / 2;
// the slice case holds up to 14 pies (Gama): 3 across, stacked on racks up to 5 high
export const SLICE_CASE_MAX = 14;
export const SPOT = {
  dough: { x: -4.45, z: BZ }, oven: { x: -2.2, z: BZ }, shelf: { x: -0.45, z: BZ }, make: { x: 1.2, z: BZ },
  finish: { x: -2.9, z: PC_Z }, cut: { x: -1.75, z: PC_Z }, slice: { x: -0.25, z: PC_Z },
  box: { x: BAR_X, z: -6.8 }, register: { x: BAR_X, z: -5.0 }, pass: { x: BAR_X, z: -1.2 },
};
// dining room tables (two columns either side of a centre aisle) and the host stand with menus
export const DINING_TABLES = [];
for (const tz of [-1.6, -4.0, -6.4, -8.8, -11.0]) for (const tx of [4.0, 6.9]) DINING_TABLES.push([tx, tz]);
export const DINING_AISLE_X = 5.45;
export const MENU_STAND_POS = [2.15, -1.2];

const mats = {};
function mat(key, make) {
  if (!mats[key]) mats[key] = make();
  return mats[key];
}
const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...opts });

function box(w, h, d, material, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export function buildRoom(scene) {
  const room = new THREE.Group();
  scene.add(room);
  const colliders = []; // {x0,x1,z0,z1}
  const animated = [];
  const props = {};
  const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, H = ROOM.height;
  const CX = (ROOM.minX + ROOM.maxX) / 2, CZ = (ROOM.minZ + ROOM.maxZ) / 2;
  const BW = DINING.x1 - ROOM.minX, BCX = (ROOM.minX + DINING.x1) / 2; // whole building

  const floorMat = std({ map: tex('concrete', 3, 6), roughness: 0.45, color: '#c9895a' });
  const wallMat = mat('wall', () => std({ color: '#f1f1ee' }));
  const brickMat = std({ map: tex('brick', 6, 1) });
  const tinMat = std({ map: tex('tin', 7, 14), roughness: 0.5, metalness: 0.05, emissive: '#77746c', emissiveMap: tex('tin', 7, 14) });
  const speckle = mat('speckle', () => std({ map: tex('speckle', 6, 1), roughness: 0.35 }));
  const cherry = mat('cherry', () => std({ map: tex('cherry', 6, 1), roughness: 0.6 }));
  const darkWood = mat('darkwood', () => std({ color: '#2e1a16', roughness: 0.6 }));
  const steel = mat('steel', () => std({ map: tex('steel', 2, 2), metalness: 0.7, roughness: 0.35 }));
  const white = mat('white', () => std({ color: '#f7f7f4' }));
  const black = mat('black', () => std({ color: '#151515' }));
  const trim = std({ color: '#3a1c14' });
  const glass = new THREE.MeshStandardMaterial({ color: '#a9d6f0', transparent: true, opacity: 0.25, roughness: 0.05, side: THREE.DoubleSide });
  const glassCase = new THREE.MeshStandardMaterial({ color: '#cfeaf5', transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide });
  const blackFrame = std({ color: '#1d1d1d', metalness: 0.3 });

  // Floor (brown stained concrete) & white tin ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(CX, 0, CZ);
  room.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), tinMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(CX, H, CZ);
  room.add(ceil);

  // Walls
  const wainH = 1.0;
  function wall(x, z, len, rotY, opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(len, H - wainH), opts.mat || wallMat);
    upper.position.y = wainH + (H - wainH) / 2;
    g.add(upper);
    if (!opts.noBrick) {
      const bm = brickMat.clone();
      bm.map = brickMat.map.clone();
      bm.map.repeat.set(len / 1.2, 1);
      bm.map.needsUpdate = true;
      const lower = new THREE.Mesh(new THREE.PlaneGeometry(len, wainH), bm);
      lower.position.y = wainH / 2;
      g.add(lower);
      box(len, 0.06, 0.06, trim, 0, wainH, 0.03, g); // dark cap rail
    } else {
      const lower = new THREE.Mesh(new THREE.PlaneGeometry(len, wainH), opts.mat || wallMat);
      lower.position.y = wainH / 2;
      g.add(lower);
    }
    room.add(g);
    return g;
  }
  wall(CX, ROOM.minZ, W, 0, { noBrick: true }); // kitchen back wall
  wall(ROOM.minX, CZ, D, Math.PI / 2, { noBrick: true }); // left wall, behind the back bar
  // right wall: brick wainscot, with the glass door to the dining room near the front
  const rA = DOORWAY.z0 - ROOM.minZ, rB = ROOM.maxZ - DOORWAY.z1;
  wall(ROOM.maxX, ROOM.minZ + rA / 2, rA, -Math.PI / 2);
  wall(ROOM.maxX, DOORWAY.z1 + rB / 2, rB, -Math.PI / 2);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(DOORWAY.z1 - DOORWAY.z0, H - 2.35), wallMat);
  lintel.position.set(ROOM.maxX - 0.01, 2.35 + (H - 2.35) / 2, (DOORWAY.z0 + DOORWAY.z1) / 2);
  lintel.rotation.y = -Math.PI / 2;
  room.add(lintel);
  // white french door, standing open against the wall, with a small chalkboard above
  const fd = new THREE.Group();
  fd.position.set(ROOM.maxX + 0.05, 0, DOORWAY.z0);
  fd.rotation.y = -Math.PI / 2 + 1.35; // swung open into the dining room
  room.add(fd);
  const dlen = DOORWAY.z1 - DOORWAY.z0;
  box(dlen, 0.08, 0.05, white, dlen / 2, 0.04, 0, fd);
  box(dlen, 0.08, 0.05, white, dlen / 2, 2.3, 0, fd);
  box(0.08, 2.3, 0.05, white, 0.04, 1.15, 0, fd);
  box(0.08, 2.3, 0.05, white, dlen - 0.04, 1.15, 0, fd);
  for (let k = 1; k < 5; k++) box(dlen - 0.1, 0.03, 0.04, white, dlen / 2, k * 0.46, 0, fd);
  const fdg = new THREE.Mesh(new THREE.PlaneGeometry(dlen - 0.12, 2.2), glass);
  fdg.position.set(dlen / 2, 1.15, 0);
  fd.add(fdg);
  box(0.05, 0.5, 0.9, trim, ROOM.maxX - 0.03, 2.75, (DOORWAY.z0 + DOORWAY.z1) / 2, room);
  box(0.02, 0.42, 0.8, std({ color: '#26302a' }), ROOM.maxX - 0.06, 2.75, (DOORWAY.z0 + DOORWAY.z1) / 2, room);

  // Front wall: brick wainscot, big windows and a real glass door (x 1.0-2.0) that swings open.
  // Outside matches Street View of 28 Lido Blvd (reference only): white one-storey front, black
  // "MO'NELISA" sign, long red awning over a fenced patio with red chairs and tall tables.
  const DOOR_X0 = FRONT_DOOR.x0, DOOR_X1 = FRONT_DOOR.x1;
  const front = new THREE.Group();
  front.position.z = ROOM.maxZ;
  room.add(front);
  const segs = [[ROOM.minX, DOOR_X0], [DOOR_X1, ROOM.maxX]];
  for (const [x0, x1] of segs) {
    const len = x1 - x0, mid = (x0 + x1) / 2;
    const fbm = brickMat.clone();
    fbm.map = brickMat.map.clone();
    fbm.map.repeat.set(len / 1.2, 1);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(len, wainH), fbm);
    fl.position.set(mid, wainH / 2, 0);
    fl.rotation.y = Math.PI;
    front.add(fl);
    // outside face below the windows: red panel like the patio fence
    box(len, wainH, 0.06, std({ color: '#7d1712' }), mid, wainH / 2, 0.04, front);
  }
  const fu = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 2.6), wallMat);
  fu.position.set(CX, 2.6 + (H - 2.6) / 2, 0);
  fu.rotation.y = Math.PI;
  front.add(fu);
  for (const [x0, x1] of segs) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.6), glass);
    g.position.set((x0 + x1) / 2, 1.8, 0);
    front.add(g);
  }
  for (let x = ROOM.minX; x <= ROOM.maxX + 0.01; x += 1.6) if (x < DOOR_X0 - 0.1 || x > DOOR_X1 + 0.1) box(0.08, 1.6, 0.1, blackFrame, x, 1.8, 0, front);
  box(W, 0.08, 0.12, blackFrame, CX, 2.6, 0, front);
  box(0.1, 2.6, 0.14, blackFrame, DOOR_X0 - 0.05, 1.3, 0, front);
  box(0.1, 2.6, 0.14, blackFrame, DOOR_X1 + 0.05, 1.3, 0, front);
  // the door: glass in a black frame, hinged on the left
  const doorPivot = new THREE.Group();
  doorPivot.position.set(DOOR_X0, 0, 0);
  front.add(doorPivot);
  const doorW = DOOR_X1 - DOOR_X0;
  box(doorW, 0.1, 0.05, blackFrame, doorW / 2, 0.05, 0, doorPivot);
  box(doorW, 0.1, 0.05, blackFrame, doorW / 2, 2.3, 0, doorPivot);
  box(0.06, 2.3, 0.05, blackFrame, 0.03, 1.17, 0, doorPivot);
  box(0.06, 2.3, 0.05, blackFrame, doorW - 0.03, 1.17, 0, doorPivot);
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(doorW - 0.1, 2.15), glass);
  dg.position.set(doorW / 2, 1.17, 0);
  doorPivot.add(dg);
  box(0.04, 0.4, 0.06, std({ color: '#c0c0c0', metalness: 0.8, roughness: 0.3 }), doorW - 0.15, 1.1, 0.06, doorPivot);
  box(doorW + 0.2, 0.3, 0.14, wallMat, doorW / 2, 2.75, 0, doorPivot.parent); // transom
  props.frontDoor = doorPivot;
  // outside face of the wall above the windows (white) and the parapet with the black sign
  const facadeWhite = std({ color: '#ffffff', emissive: '#3c3a36' });
  box(BW + 0.3, H - 2.6 + 0.9, 0.12, white, BCX, 2.6 + (H - 2.6 + 0.9) / 2, 0.1, front);
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.6), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", null, '#151515', '#ffffff') }));
  frontSign.position.set(BCX, 3.75, 0.17);
  front.add(frontSign);

  // ---- OUTSIDE ----
  const outside = new THREE.Group();
  outside.position.z = ROOM.maxZ;
  room.add(outside);
  // the sidewalk, street and neighbourhood are built in town.js
  // outside of the building's other walls and roof (only visible from outside)
  const shell = std({ color: '#ffffff', emissive: '#3c3a36' });
  const bx0 = ROOM.minX - 0.15, bx1 = DINING.x1 + 0.15, bz0 = ROOM.minZ - 0.2, BH = H + 0.9;
  const face = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shell); m.position.set(x, y, z); m.rotation.y = ry; room.add(m); };
  face(bx1 - bx0, BH, (bx0 + bx1) / 2, BH / 2, bz0, Math.PI); // back
  face(ROOM.maxZ - bz0, BH, bx0, BH / 2, (bz0 + ROOM.maxZ) / 2, -Math.PI / 2); // west
  face(ROOM.maxZ - bz0, BH, bx1, BH / 2, (bz0 + ROOM.maxZ) / 2, Math.PI / 2); // east
  const roofTop = new THREE.Mesh(new THREE.PlaneGeometry(bx1 - bx0, ROOM.maxZ - bz0), std({ color: '#8a8a86' }));
  roofTop.rotation.x = -Math.PI / 2;
  roofTop.position.set((bx0 + bx1) / 2, BH, (bz0 + ROOM.maxZ) / 2);
  room.add(roofTop);
  // dining room's street side: white wall with dark windows
  box(DINING.x1 - DINING.x0, BH, 0.1, shell, (DINING.x0 + DINING.x1) / 2, BH / 2, ROOM.maxZ + 0.08, room);
  box(DINING.x1 - DINING.x0, 1.0, 0.06, std({ color: '#7d1712' }), (DINING.x0 + DINING.x1) / 2, 0.5, ROOM.maxZ + 0.15, room);
  for (let x = DINING.x0 + 1.2; x < DINING.x1 - 0.8; x += 2.2) box(1.6, 1.5, 0.05, std({ color: '#2b3440' }), x, 1.7, ROOM.maxZ + 0.15, room);
  // the long red awning over the patio
  const awningMat = std({ color: '#c42a22', side: THREE.DoubleSide });
  const AW0 = PATIO.x0 - 0.2, AW1 = PATIO.x1 + 0.1, AWL = AW1 - AW0, AWM = (AW0 + AW1) / 2;
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(AWL, 2.9), awningMat);
  awn.position.set(AWM, 2.75, 1.4);
  awn.rotation.x = -Math.PI / 2 + 0.2;
  outside.add(awn);
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(AWL, 0.3), awningMat);
  valance.position.set(AWM, 2.32, 2.82);
  outside.add(valance);
  // small white words on the valance, like the real one
  for (const [word, x] of [['pizzeria', AW0 + 1.2], ['italian restaurant', AW1 - 1.6]]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(word.length * 0.09, 0.16), new THREE.MeshBasicMaterial({ map: textSignTexture(word, null, '#c42a22', '#ffffff'), transparent: false }));
    t.position.set(x, 2.32, 2.83);
    outside.add(t);
  }
  // the awning wraps the east corner over the side patio
  const side = new THREE.Mesh(new THREE.PlaneGeometry(PATIO.x1 - DINING.x1, ROOM.maxZ - PATIO.eastZ0 + 0.2), awningMat);
  side.position.set((PATIO.x1 + DINING.x1) / 2, 2.75, (PATIO.eastZ0 - ROOM.maxZ) / 2);
  side.rotation.x = -Math.PI / 2;
  side.position.y = 2.6;
  outside.add(side);
  for (const x of [AW0 + 0.1, 0, 5, AW1 - 0.1]) box(0.06, 2.3, 0.06, blackFrame, x, 1.15, 2.8, outside); // posts
  // patio fence: low red panels with an opening in front of the door
  const fence = std({ color: '#b3201c' });
  const PZ = PATIO.z1 - ROOM.maxZ;
  for (const [x0, x1] of [[PATIO.x0, DOOR_X0 - 0.1], [DOOR_X1 + 0.1, PATIO.x1]]) {
    box(x1 - x0, 0.9, 0.06, fence, (x0 + x1) / 2, 0.45, PZ, outside);
    colliders.push({ x0, x1, z0: PATIO.z1 - 0.05, z1: PATIO.z1 + 0.05 });
  }
  // west end, and the east side running back along Bellmore Ave
  box(0.06, 0.9, PZ, fence, PATIO.x0, 0.45, PZ / 2, outside);
  colliders.push({ x0: PATIO.x0 - 0.05, x1: PATIO.x0 + 0.05, z0: ROOM.maxZ, z1: PATIO.z1 });
  const eastLen = PATIO.z1 - PATIO.eastZ0;
  box(0.06, 0.9, eastLen, fence, PATIO.x1, 0.45, (PATIO.z1 + PATIO.eastZ0) / 2 - ROOM.maxZ, outside);
  colliders.push({ x0: PATIO.x1 - 0.05, x1: PATIO.x1 + 0.05, z0: PATIO.eastZ0, z1: PATIO.z1 });
  const backLen = PATIO.x1 - (DINING.x1 + 0.15);
  box(backLen, 0.9, 0.06, fence, DINING.x1 + 0.15 + backLen / 2, 0.45, PATIO.eastZ0 - ROOM.maxZ, outside);
  colliders.push({ x0: DINING.x1 + 0.15, x1: PATIO.x1, z0: PATIO.eastZ0 - 0.05, z1: PATIO.eastZ0 + 0.05 });
  // (the green chairs that used to sit on the sidewalk here were removed: they blocked the walkway)
  // vent stack on the roof
  box(0.5, 1.0, 0.5, std({ color: '#7a3a2a' }), -2, H + 1.3, ROOM.minZ + 2 - ROOM.maxZ, outside);
  // outdoor seating: tall bistro tables with red chairs
  const chairMat = std({ color: '#e0474c' });
  const topMat = std({ color: '#3a2a22' });
  for (const [tx, tz] of OUTDOOR_TABLES) {
    const z = tz - ROOM.maxZ;
    box(0.07, 1.05, 0.07, blackFrame, tx, 0.52, z, outside);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 18), topMat);
    top.position.set(tx, 1.05, z);
    outside.add(top);
    for (const dx of [-0.55, 0.55]) {
      box(0.38, 0.05, 0.38, chairMat, tx + dx, 0.75, z, outside);
      box(0.05, 0.75, 0.05, chairMat, tx + dx, 0.37, z, outside);
      box(0.05, 0.5, 0.38, chairMat, tx + dx * 1.35, 1.0, z, outside);
    }
    colliders.push({ x0: tx - 0.38, x1: tx + 0.38, z0: tz - 0.38, z1: tz + 0.38 });
  }
  // planters with shrubs by the fence
  const pot = std({ color: '#5a5a5a' }), leaf = std({ color: '#3f7a3a' });
  for (const x of [DOOR_X0 - 0.5, DOOR_X1 + 0.5]) {
    box(0.5, 0.45, 0.5, pot, x, 0.22, PZ - 0.35, outside);
    const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), leaf);
    sh.position.set(x, 0.7, PZ - 0.35);
    outside.add(sh);
  }
  // street lights (they come on after sunset)
  props.streetLights = [];
  for (const x of [-6, 8]) {
    box(0.12, 4.2, 0.12, blackFrame, x, 2.1, 4.1, outside);
    box(0.5, 0.1, 0.25, blackFrame, x, 4.2, 3.95, outside);
    const l = new THREE.PointLight('#ffd9a0', 0, 9, 1.5);
    l.position.set(x, 4.0, 3.9);
    outside.add(l);
    props.streetLights.push(l);
  }
  const patioLight = new THREE.PointLight('#ffe2b0', 0, 8, 1.5);
  patioLight.position.set(0, 2.4, 1.3);
  outside.add(patioLight);
  props.streetLights.push(patioLight);

  // ---- BACK BAR along the left wall: dark wood, coolers, bottles, mirrors, TVs, coffee machines ----
  const BB = { x0: ROOM.minX, x1: ROOM.minX + 0.65, z0: BAR.z0, z1: BAR.z1 + 0.3 };
  const bbLen = BB.z1 - BB.z0, bbMid = (BB.z0 + BB.z1) / 2, bbX = (BB.x0 + BB.x1) / 2;
  box(0.65, BACK.top - 0.04, bbLen, darkWood, bbX, (BACK.top - 0.04) / 2, bbMid, room);
  box(0.7, 0.04, bbLen, speckle, bbX + 0.02, BACK.top - 0.02, bbMid, room);
  // glass-door coolers under the back bar
  for (let z = BB.z0 + 1.2; z < BB.z1 - 1.5; z += 0.75) box(0.02, 0.6, 0.66, std({ color: '#3a4a52', metalness: 0.4, roughness: 0.2 }), BB.x1 + 0.005, 0.42, z, room);
  colliders.push({ x0: BB.x0, x1: BB.x1, z0: BB.z0, z1: BB.z1 });
  // upper cabinets: dark wood frame with mirrors, TVs and X wine racks
  box(0.35, 0.2, bbLen, darkWood, ROOM.minX + 0.18, 3.1, bbMid, room);
  for (let z = BB.z0 + 0.6; z < BB.z1 - 0.3; z += 1.6) box(0.3, 1.9, 0.12, darkWood, ROOM.minX + 0.15, 2.05, z, room);
  const mirror = std({ color: '#c9d3d8', metalness: 0.9, roughness: 0.08 });
  const tv = std({ color: '#0c0d10', roughness: 0.3 });
  const tvTex = textSignTexture("MO'NELISA", 'Italian Restaurant & Pizzeria', '#16202c', '#ffffff');
  let k = 0;
  for (let z = BB.z0 + 1.4; z < BB.z1 - 0.6; z += 1.6, k++) {
    if (k % 2) box(0.04, 1.0, 1.3, mirror, ROOM.minX + 0.03, 2.25, z, room);
    else {
      box(0.06, 0.75, 1.25, tv, ROOM.minX + 0.08, 2.35, z, room);
      // the screen: a placeholder MO'NELISA title card (Gama's idea)
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.65), new THREE.MeshBasicMaterial({ color: '#16202c' }));
      scr.position.set(ROOM.minX + 0.115, 2.35, z);
      scr.rotation.y = Math.PI / 2;
      room.add(scr);
      const card = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.27), new THREE.MeshBasicMaterial({ map: tvTex }));
      card.position.set(ROOM.minX + 0.12, 2.37, z);
      card.rotation.y = Math.PI / 2;
      room.add(card);
      for (const s of [-1, 1]) { const x = box(0.02, 0.02, 1.4, darkWood, ROOM.minX + 0.05, 1.7, z, room); x.rotation.x = s * 0.45; }
    }
  }
  // a shelf of bottles and red mugs
  box(0.25, 0.03, bbLen - 1.5, darkWood, ROOM.minX + 0.14, 1.32, bbMid - 0.5, room);
  const bottleCols = ['#2f5a2a', '#6a3a1a', '#d8d0b8', '#1f3a5a', '#8a1a14', '#c9a24a', '#e6e6e6'];
  for (let z = BB.z0 + 1.0, i = 0; z < BB.z1 - 2.2; z += 0.13, i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.28 + (i % 3) * 0.04, 8), std({ color: bottleCols[i % bottleCols.length], roughness: 0.3 }));
    b.position.set(ROOM.minX + 0.35, BACK.top + 0.16, z);
    room.add(b);
    if (i % 3 === 0) { const m = box(0.08, 0.09, 0.08, std({ color: '#b3201c' }), ROOM.minX + 0.14, 1.39, z, room); m.castShadow = false; }
  }
  // two coffee machines and glass shelves at the front end
  for (const z of [BB.z1 - 1.9, BB.z1 - 1.45]) {
    box(0.35, 0.45, 0.3, std({ color: '#222', metalness: 0.5, roughness: 0.3 }), ROOM.minX + 0.3, BACK.top + 0.22, z, room);
  }
  for (const y of [1.45, 1.8, 2.15, 2.5]) box(0.3, 0.02, 1.1, std({ color: '#5a4038' }), ROOM.minX + 0.16, y, BB.z1 - 0.6, room);
  for (let z = BB.z1 - 1.05; z < BB.z1 - 0.15; z += 0.14) for (const y of [1.47, 1.82]) {
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 8), glassCase);
    gl.position.set(ROOM.minX + 0.16, y + 0.06, z);
    room.add(gl);
  }
  // pizza box stacks, floor to head height, at the kitchen end of the back bar
  const boxMat = mat('pbox', () => std({ color: '#fbfbf8' }));
  for (const [sx, sz, n] of [[ROOM.minX + 0.33, BB.z0 + 0.35, 30], [ROOM.minX + 0.33, BB.z0 + 0.9, 26]]) {
    for (let i = 0; i < n; i++) box(0.5, 0.05, 0.5, boxMat, sx, BACK.top + 0.03 + i * 0.055, sz, room);
  }

  // ---- THE LONG BAR (speckled grey top on cherry wood) ----
  const barLen = BAR.z1 - BAR.z0, barMid = (BAR.z0 + BAR.z1) / 2;
  box(BAR.x1 - BAR.x0, COUNTER.top - 0.05, barLen, cherry, (BAR.x0 + BAR.x1) / 2, (COUNTER.top - 0.05) / 2, barMid, room);
  box(BAR.x1 - BAR.x0 + 0.22, 0.05, barLen + 0.1, speckle, (BAR.x0 + BAR.x1) / 2 + 0.1, COUNTER.top - 0.025, barMid, room);
  // raised panel trim on the customer side
  for (let z = BAR.z0 + 0.6; z < BAR.z1 - 0.3; z += 1.2) box(0.02, 0.6, 0.9, trim, BAR.x1 + 0.01, 0.5, z, room);
  colliders.push({ x0: BAR.x0, x1: BAR.x1 + 0.15, z0: BAR.z0, z1: BAR.z1 });
  // stools: white ladder-back with black seats (none where the register line stands)
  for (let z = BAR.z1 - 0.3; z > BAR.z0 + 0.4; z -= 0.72) if (z > -2.6 || z < -6.0) room.add(makeStool(BAR.x1 + 0.45, z, white, black, Math.PI / 2));

  // ---- PIZZA COUNTER across the back (cherry panels), with the slice case ----
  const pcLen = PIZZA_COUNTER.x1 - PIZZA_COUNTER.x0, pcMid = (PIZZA_COUNTER.x0 + PIZZA_COUNTER.x1) / 2, pcZ = (PIZZA_COUNTER.z0 + PIZZA_COUNTER.z1) / 2;
  box(pcLen, COUNTER.top - 0.05, PIZZA_COUNTER.z1 - PIZZA_COUNTER.z0, cherry, pcMid, (COUNTER.top - 0.05) / 2, pcZ, room);
  box(pcLen + 0.05, 0.05, PIZZA_COUNTER.z1 - PIZZA_COUNTER.z0 + 0.18, speckle, pcMid, COUNTER.top - 0.025, pcZ + 0.06, room);
  for (let x = PIZZA_COUNTER.x0 + 1.4; x < PIZZA_COUNTER.x1 - 0.3; x += 1.1) box(0.85, 0.6, 0.02, trim, x, 0.5, PIZZA_COUNTER.z1 + 0.01, room);
  colliders.push({ x0: PIZZA_COUNTER.x0, x1: PIZZA_COUNTER.x1, z0: PIZZA_COUNTER.z0, z1: PIZZA_COUNTER.z1 + 0.15 });
  const sc = new THREE.Group();
  sc.position.set(SPOT.slice.x, COUNTER.top, SPOT.slice.z);
  room.add(sc);
  box(1.3, 0.04, 0.62, steel, 0, 0.02, 0, sc);
  box(1.3, 0.03, 0.62, steel, 0, 0.5, 0, sc);
  box(1.3, 0.48, 0.01, glassCase, 0, 0.26, 0.31, sc);
  box(1.3, 0.48, 0.01, glassCase, 0, 0.26, -0.31, sc);
  box(0.01, 0.48, 0.62, glassCase, -0.65, 0.26, 0, sc);
  box(0.01, 0.48, 0.62, glassCase, 0.65, 0.26, 0, sc);
  // wire racks inside, so pies can stack up to 5 high (it holds 14)
  for (let k = 1; k <= 4; k++) box(1.26, 0.006, 0.58, glassCase, 0, 0.035 + k * 0.09, 0, sc);
  const caseLight = new THREE.PointLight('#fff1d0', 0.6, 1.5);
  caseLight.position.set(0, 0.45, 0);
  sc.add(caseLight);
  props.sliceCase = sc;
  // the second, taller glass case next to it (cold drinks and desserts)
  const cc = new THREE.Group();
  cc.position.set(PIZZA_COUNTER.x1 - 0.28, COUNTER.top, SPOT.slice.z);
  room.add(cc);
  box(0.5, 0.04, 0.6, steel, 0, 0.02, 0, cc);
  box(0.5, 0.7, 0.6, glassCase, 0, 0.37, 0, cc);
  for (const y of [0.2, 0.45]) for (const x of [-0.12, 0.12]) box(0.12, 0.14, 0.12, std({ color: x < 0 ? '#e8d6b0' : '#8a3a2a' }), x, y, 0, cc);
  // the wooden cutting board on the pizza counter
  box(0.6, 0.025, 0.55, std({ color: '#c89a5a', roughness: 0.8 }), SPOT.cut.x, COUNTER.top + 0.012, SPOT.cut.z, room);
  // ticket rail above the pizza counter
  box(2.2, 0.04, 0.04, steel, -2.2, 2.0, PIZZA_COUNTER.z0 + 0.05, room);
  props.ticketRail = new THREE.Group();
  props.ticketRail.position.set(-3.0, 2.0, PIZZA_COUNTER.z0 + 0.08);
  room.add(props.ticketRail);
  // short wall past the kitchen gap, with the door to the back hallway (restrooms)
  const hallX0 = PIZZA_COUNTER.x1 + 0.6;
  box(ROOM.maxX - hallX0, H, 0.15, wallMat, (hallX0 + ROOM.maxX) / 2, H / 2, PIZZA_COUNTER.z0 - 0.08, room);
  box(0.7, 2.1, 0.04, std({ color: '#2a2a30' }), (hallX0 + ROOM.maxX) / 2, 1.05, PIZZA_COUNTER.z0 + 0.01, room);
  colliders.push({ x0: hallX0, x1: ROOM.maxX, z0: PIZZA_COUNTER.z0 - 0.15, z1: PIZZA_COUNTER.z0 + 0.05 });
  // a MO'NELISA floor mat in front of the pizza counter
  const matMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshStandardMaterial({ map: textSignTexture("MO'NELISA", null, '#262626', '#9a9a9a'), roughness: 1 }));
  matMesh.rotation.x = -Math.PI / 2;
  matMesh.position.set(-1.2, 0.005, PIZZA_COUNTER.z1 + 0.75);
  room.add(matMesh);

  // ---- KITCHEN along the back wall: dough bench, oven, landing shelf, make line ----
  const bz = SPOT.dough.z;
  // dough bench (wood top)
  const db = { x0: ROOM.minX, x1: -3.5 };
  box(db.x1 - db.x0, BACK.top, 0.9, cherry, (db.x0 + db.x1) / 2, BACK.top / 2, bz, room);
  box(db.x1 - db.x0 + 0.03, 0.05, 0.95, std({ color: '#d9c7a1', roughness: 0.7 }), (db.x0 + db.x1) / 2, BACK.top, bz, room);
  props.doughTray = box(0.55, 0.08, 0.38, std({ color: '#3a6ea5' }), ROOM.minX + 0.33, BACK.top + 0.06, bz - 0.2, room);
  for (let i = 0; i < 6; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), std({ color: '#efe2c4' }));
    ball.scale.y = 0.6;
    ball.position.set(ROOM.minX + 0.15 + (i % 3) * 0.18, BACK.top + 0.13, bz - 0.28 + Math.floor(i / 3) * 0.17);
    room.add(ball);
  }
  props.flourBin = box(0.42, 0.12, 0.36, std({ color: '#fbfaf5' }), ROOM.minX + 0.33, BACK.top + 0.06, bz + 0.22, room);
  props.panStack = new THREE.Group();
  for (let i = 0; i < 4; i++) box(0.42, 0.03, 0.42, black, 0, i * 0.035, 0, props.panStack);
  props.panStack.position.set(db.x1 - 0.25, BACK.top + 0.03, bz - 0.2);
  room.add(props.panStack);
  // oven with stainless hood and white subway tile
  const tileMat = std({ map: tex('subway', 5, 2.2), roughness: 0.3 });
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 2.6), tileMat);
  tile.position.set(-0.6, 1.3, ROOM.minZ + 0.01);
  room.add(tile);
  const oven = new THREE.Group();
  oven.position.set(SPOT.oven.x, 0, ROOM.minZ + 0.6);
  room.add(oven);
  box(2.6, 1.75, 1.0, steel, 0, 0.875, 0, oven);
  props.ovenDecks = [];
  const deckYs = [0.45, 0.9, 1.35];
  deckYs.forEach((y, i) => {
    const door = box(2.2, 0.3, 0.04, std({ color: '#2b2b2b', metalness: 0.5, roughness: 0.4 }), 0, y, 0.51, oven);
    door.userData.deck = i;
    box(1.6, 0.03, 0.03, steel, 0, y + 0.1, 0.55, oven); // handle
    props.ovenDecks.push(door);
  });
  props.ovenDeckYs = deckYs;
  props.ovenZ = ROOM.minZ + 0.6;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.7, 1.4), steel);
  hood.position.set(-0.9, 2.65, ROOM.minZ + 0.7);
  room.add(hood);
  // landing shelf between the oven and the make line: set pies down here (2 tiers)
  const sx = SPOT.shelf.x;
  box(0.9, BACK.top, 0.8, steel, sx, BACK.top / 2, bz, room);
  box(0.9, 0.03, 0.5, steel, sx, BACK.top + 0.5, bz - 0.15, room);
  for (const x of [sx - 0.43, sx + 0.43]) box(0.03, 0.5, 0.03, steel, x, BACK.top + 0.25, bz + 0.07, room);
  const heat = new THREE.PointLight('#ffb070', 0.5, 1.2);
  heat.position.set(sx, BACK.top + 0.45, bz);
  room.add(heat);
  props.shelfSlots = [
    new THREE.Vector3(sx - 0.22, BACK.top + 0.01, bz + 0.1), new THREE.Vector3(sx + 0.22, BACK.top + 0.01, bz + 0.1),
    new THREE.Vector3(sx - 0.22, BACK.top + 0.52, bz - 0.15), new THREE.Vector3(sx + 0.22, BACK.top + 0.52, bz - 0.15),
  ];
  // make line: refrigerated prep table with ingredient bins along the back
  const mx0 = sx + 0.45, mx1 = ROOM.maxX;
  box(mx1 - mx0, BACK.top, 0.85, steel, (mx0 + mx1) / 2, BACK.top / 2, bz, room);
  const binCols = ['#b8321f', '#e0794f', '#f4ecc8', '#fbf8ee', '#9e2a1c', '#7b5034', '#3f8f3a', '#2a2a2a', '#c98a3c', '#d8331f'];
  binCols.forEach((c, i) => {
    const x = mx0 + 0.15 + i * ((mx1 - mx0 - 0.3) / (binCols.length - 1));
    box(0.2, 0.1, 0.2, steel, x, BACK.top + 0.05, bz - 0.28, room);
    box(0.17, 0.02, 0.17, std({ color: c }), x, BACK.top + 0.09, bz - 0.28, room);
  });
  colliders.push({ x0: ROOM.minX, x1: ROOM.maxX, z0: ROOM.minZ, z1: BACK.z1 });
  colliders.push({ x0: SPOT.oven.x - 1.3, x1: SPOT.oven.x + 1.3, z0: ROOM.minZ, z1: ROOM.minZ + 1.15 });

  // ---- RIGHT WALL: tall tables, window openings, MO'NELISA lettering, wreath, soda fountain ----
  const woodStool = std({ color: '#5a2a22' });
  for (const tz of [-2.9, -4.5]) {
    const tx = ROOM.maxX - 0.4;
    box(0.6, 0.04, 0.75, std({ color: '#d8d4cc' }), tx, 1.05, tz, room);
    box(0.06, 1.03, 0.06, black, tx, 0.52, tz, room);
    box(0.45, 0.03, 0.45, black, tx, 0.02, tz, room);
    for (const dz of [-0.55, 0.55]) {
      box(0.38, 0.05, 0.38, std({ color: '#c9c4bc' }), tx - 0.05, 0.75, tz + dz, room);
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) box(0.04, 0.75, 0.04, woodStool, tx - 0.05 + lx, 0.37, tz + dz + lz, room);
    }
    colliders.push({ x0: tx - 0.4, x1: ROOM.maxX, z0: tz - 0.4, z1: tz + 0.4 });
  }
  // window openings into the dining room (white-framed, deep sills)
  for (const z of [-1.7, -3.7]) {
    box(0.04, 1.0, 1.0, std({ color: '#e9e4d8' }), ROOM.maxX - 0.02, 1.95, z, room);
    for (const [w, h, dy, dz] of [[1.1, 0.08, 0.5, 0], [1.1, 0.08, -0.5, 0], [0.08, 1.08, 0, 0.53], [0.08, 1.08, 0, -0.53]]) box(0.14, h, w === 1.1 ? w : 0.08, white, ROOM.maxX - 0.07, 1.95 + dy, z + dz, room);
    box(0.1, 0.05, 0.12, std({ color: '#c42a22' }), ROOM.maxX - 0.1, 1.5, z - 0.2, room);
  }
  const letters = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", 'Italian Restaurant & Pizzeria', '#f1f1ee', '#151515') }));
  letters.position.set(ROOM.maxX - 0.02, 2.45, -5.6);
  letters.rotation.y = -Math.PI / 2;
  room.add(letters);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 8, 20), std({ color: '#1f5a2a' }));
  wreath.position.set(ROOM.maxX - 0.16, 2.1, -0.95);
  wreath.rotation.y = Math.PI / 2;
  room.add(wreath);
  box(0.06, 0.18, 0.22, std({ color: '#c41e1e' }), ROOM.maxX - 0.16, 2.38, -0.95, room);
  // cork board by the front door (kids' drawings get pinned here, see kids.js), and the big soda-bottle bin
  box(0.04, 1.05, 1.3, std({ color: '#b98a5a' }), ROOM.maxX - 0.02, 1.8, 1.75, room);
  for (const [h, w, dy, dz] of [[0.05, 1.38, 0.55, 0], [0.05, 1.38, -0.55, 0], [1.15, 0.05, 0, 0.67], [1.15, 0.05, 0, -0.67]]) box(0.05, h, w, darkWood, ROOM.maxX - 0.03, 1.8 + dy, 1.75 + dz, room);
  const kidsSign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: textSignTexture("KIDS' ART", null, '#d62828', '#ffffff') }));
  kidsSign.position.set(ROOM.maxX - 0.06, 2.48, 1.75);
  kidsSign.rotation.y = -Math.PI / 2;
  room.add(kidsSign);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.2, 12), std({ color: '#2a2a2a', roughness: 0.4 }));
  bottle.position.set(ROOM.maxX - 0.3, 0.6, 2.25);
  room.add(bottle);
  box(0.42, 0.18, 0.42, std({ color: '#c41e1e' }), ROOM.maxX - 0.3, 0.5, 2.25, room);
  colliders.push({ x0: ROOM.maxX - 0.55, x1: ROOM.maxX, z0: 2.0, z1: 2.5 });

  // MO'NELISA merch rack (an upgrade you buy; hidden until then): shirts, hats and mugs by the front window
  const merch = new THREE.Group();
  merch.position.set(-1.5, 0, ROOM.maxZ - 0.35);
  merch.visible = false;
  room.add(merch);
  box(1.4, 0.04, 0.04, steel, 0, 1.75, 0, merch);
  for (const x of [-0.68, 0.68]) box(0.04, 1.75, 0.04, steel, x, 0.87, 0, merch);
  const shirtCols = ['#b3201c', '#151515', '#f7f7f4', '#b3201c', '#2f5d8a'];
  shirtCols.forEach((c, i) => box(0.24, 0.42, 0.04, std({ color: c }), -0.52 + i * 0.26, 1.48, 0.02, merch));
  box(1.3, 0.6, 0.35, darkWood, 0, 0.3, -0.05, merch);
  for (let i = 0; i < 4; i++) { const hat = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: i % 2 ? '#151515' : '#b3201c' })); hat.position.set(-0.45 + i * 0.3, 0.62, -0.05); merch.add(hat); }
  for (let i = 0; i < 4; i++) box(0.08, 0.1, 0.08, white, -0.45 + i * 0.3, 0.65, 0.08, merch);
  const merchSign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", 'merch', '#151515', '#ffffff') }));
  merchSign.position.set(0, 2.0, 0.02);
  merchSign.rotation.y = Math.PI;
  merch.add(merchSign);
  props.merchRack = merch;
  colliders.push({ x0: -2.25, x1: -0.75, z0: ROOM.maxZ - 0.6, z1: ROOM.maxZ, off: () => !merch.visible });

  // Soda fountain (customer side, right wall near the back): $5 cup, free refills for that visit
  const fz = -6.5;
  const fountain = new THREE.Group();
  fountain.position.set(ROOM.maxX - 0.45, 0, fz);
  fountain.rotation.y = -Math.PI / 2;
  room.add(fountain);
  box(1.3, 0.9, 0.6, steel, 0, 0.45, 0, fountain); // cabinet
  box(1.2, 0.75, 0.45, std({ color: '#1f2a44' }), 0, 1.3, -0.05, fountain); // dispenser
  const flavorCols = ['#5a2a14', '#c9b8a0', '#7fd36a', '#f39a2a', '#6a3a1a', '#e8d080', '#8a5a2a', '#f4e86a'];
  flavorCols.forEach((c, i) => {
    box(0.11, 0.16, 0.02, std({ color: c, emissive: c, emissiveIntensity: 0.25 }), -0.5 + i * 0.143, 1.45, 0.18, fountain);
    box(0.03, 0.06, 0.04, black, -0.5 + i * 0.143, 1.0, 0.16, fountain);
  });
  for (let i = 0; i < 6; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.13, 10), white);
    cup.position.set(0.5, 0.97 + i * 0.03, 0.1);
    fountain.add(cup);
  }
  const fsign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.28), new THREE.MeshBasicMaterial({ map: textSignTexture('SODA $5', 'free refills today', '#1f2a44') }));
  fsign.position.set(0, 1.85, 0.2);
  fountain.add(fsign);
  colliders.push({ x0: ROOM.maxX - 0.8, x1: ROOM.maxX, z0: fz - 0.7, z1: fz + 0.7 });
  props.fountainSpot = new THREE.Vector3(ROOM.maxX - 1.15, 0, fz);

  // Cash register on the bar, facing the customers
  const reg = new THREE.Group();
  reg.position.set(SPOT.register.x, COUNTER.top, SPOT.register.z);
  reg.rotation.y = Math.PI / 2;
  room.add(reg);
  box(0.42, 0.1, 0.38, black, 0, 0.05, 0, reg); // drawer
  box(0.36, 0.08, 0.26, std({ color: '#2a2a2a' }), 0, 0.14, 0.02, reg); // keys
  const screen = box(0.3, 0.2, 0.03, std({ color: '#1a1a1a' }), 0, 0.3, -0.1, reg);
  screen.rotation.x = -0.25;
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.16), new THREE.MeshBasicMaterial({ color: '#3fbf8a' }));
  disp.position.set(0, 0.3, -0.12);
  disp.rotation.set(-0.25, Math.PI, 0);
  reg.add(disp);
  box(0.04, 0.12, 0.04, black, 0, 0.18, -0.1, reg);
  props.register = reg;
  // boxes by the box station, plates by the pass
  for (let i = 0; i < 6; i++) box(0.48, 0.05, 0.48, boxMat, SPOT.box.x, COUNTER.top + 0.03 + i * 0.055, SPOT.box.z - 0.6, room);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.015, 20), white);
    p.position.set(SPOT.pass.x, COUNTER.top + 0.01 + i * 0.016, SPOT.pass.z - 0.5);
    room.add(p);
  }

  // Ceiling fans (brushed steel, dark blades) and pendant lights over the bar
  for (const [x, z] of [[-0.6, 0.6], [-0.6, -3.4], [-0.6, -6.6], [5.5, -2.5], [5.5, -8.0]]) {
    const fan = new THREE.Group();
    fan.position.set(x, H - 0.45, z);
    box(0.03, 0.4, 0.03, steel, 0, 0.25, 0, fan);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12), steel);
    fan.add(hub);
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const b = box(0.65, 0.015, 0.14, std({ color: '#4a4a4c' }), 0.42, -0.02, 0, new THREE.Group());
      const holder = new THREE.Group();
      holder.add(b);
      holder.rotation.y = (i * Math.PI) / 2;
      blades.add(holder);
    }
    fan.add(blades);
    room.add(fan);
    animated.push((dt) => (blades.rotation.y += dt * 2.6));
  }
  const pendantMat = std({ color: '#f3e3c0', emissive: '#c9a060', emissiveIntensity: 0.6 });
  for (let z = BAR.z1 - 0.6; z > BAR.z0 + 0.5; z -= 2.2) {
    box(0.01, 0.6, 0.01, black, -3.0, H - 0.3, z, room);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.22, 10), pendantMat);
    sh.position.set(-3.0, H - 0.7, z);
    room.add(sh);
  }

  // ---- DINING ROOM through the glass door (walkable). From a 2018 Google photo (may be out of date):
  // dark red upper walls, white panelled wainscot, black ladder-back chairs, square tables, sconces.
  const dW = DINING.x1 - DINING.x0, dCX = (DINING.x0 + DINING.x1) / 2;
  const dfloor = new THREE.Mesh(new THREE.PlaneGeometry(dW, D), floorMat);
  dfloor.rotation.x = -Math.PI / 2;
  dfloor.position.set(dCX, 0, CZ);
  room.add(dfloor);
  const dceil = new THREE.Mesh(new THREE.PlaneGeometry(dW, D), tinMat);
  dceil.rotation.x = Math.PI / 2;
  dceil.position.set(dCX, H, CZ);
  room.add(dceil);
  const dRed = std({ color: '#7a1f1c' });
  const dWain = std({ color: '#f4f1ea' });
  function dwall(x, z, len, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const up = new THREE.Mesh(new THREE.PlaneGeometry(len, H - wainH), dRed);
    up.position.y = wainH + (H - wainH) / 2;
    g.add(up);
    const lo = new THREE.Mesh(new THREE.PlaneGeometry(len, wainH), dWain);
    lo.position.y = wainH / 2;
    g.add(lo);
    box(len, 0.05, 0.04, white, 0, wainH, 0.02, g);
    for (let p = -len / 2 + 0.6; p < len / 2 - 0.3; p += 0.9) box(0.6, 0.6, 0.015, white, p, wainH / 2, 0.01, g); // raised panels
    room.add(g);
  }
  dwall(dCX, ROOM.minZ + 0.01, dW, 0);
  dwall(DINING.x1 - 0.01, CZ, D, -Math.PI / 2);
  dwall(DINING.x0 + 0.01, ROOM.minZ + rA / 2, rA, Math.PI / 2);
  dwall(DINING.x0 + 0.01, DOORWAY.z1 + rB / 2, rB, Math.PI / 2);
  // street-side wall with big windows and white shades
  const dfront = new THREE.Mesh(new THREE.PlaneGeometry(dW, H), dWain);
  dfront.position.set(dCX, H / 2, ROOM.maxZ - 0.02);
  dfront.rotation.y = Math.PI;
  room.add(dfront);
  for (let x = DINING.x0 + 1.0; x < DINING.x1 - 0.6; x += 1.9) {
    box(1.5, 1.5, 0.03, std({ color: '#cfd8de', emissive: '#6a7278' }), x, 1.75, ROOM.maxZ - 0.05, room);
    box(1.5, 0.45, 0.04, std({ color: '#fbfaf5' }), x, 2.3, ROOM.maxZ - 0.08, room); // shade
  }
  const sconce = std({ color: '#f6dfb0', emissive: '#d0a060', emissiveIntensity: 0.7 });
  for (let z = ROOM.minZ + 1.5; z < ROOM.maxZ - 1; z += 2.4) box(0.1, 0.22, 0.14, sconce, DINING.x1 - 0.07, 2.0, z, room);
  const tableMat = std({ color: '#3a2418' });
  for (const [tx, tz] of DINING_TABLES) {
    const t = new THREE.Group();
    t.position.set(tx, 0, tz);
    box(0.85, 0.04, 0.85, tableMat, 0, 0.76, 0, t);
    box(0.08, 0.74, 0.08, black, 0, 0.37, 0, t);
    for (const cx of [-0.7, 0.7]) {
      box(0.42, 0.05, 0.42, black, cx, 0.46, 0, t);
      for (const s of [-0.16, 0.16]) box(0.035, 0.46, 0.035, black, cx + s, 0.23, s, t);
      for (const y of [0.62, 0.75, 0.88]) box(0.04, 0.05, 0.38, black, cx + Math.sign(cx) * 0.2, y, 0, t);
      box(0.04, 0.55, 0.04, black, cx + Math.sign(cx) * 0.2, 0.72, 0.18, t);
      box(0.04, 0.55, 0.04, black, cx + Math.sign(cx) * 0.2, 0.72, -0.18, t);
    }
    room.add(t);
    colliders.push({ x0: tx - 0.95, x1: tx + 0.95, z0: tz - 0.55, z1: tz + 0.55 });
  }
  const dl = new THREE.PointLight('#ffd9a0', 1.4, 12);
  dl.position.set(dCX, 2.8, -2);
  room.add(dl);
  const dl2 = new THREE.PointLight('#ffd9a0', 1.2, 12);
  dl2.position.set(dCX, 2.8, -8);
  room.add(dl2);
  // host stand with menus, just inside the pizzeria by the dining-room door
  box(0.4, 1.1, 0.5, std({ color: '#3a2418' }), MENU_STAND_POS[0], 0.55, MENU_STAND_POS[1], room);
  box(0.3, 0.04, 0.24, std({ color: '#7a1a14' }), MENU_STAND_POS[0], 1.13, MENU_STAND_POS[1], room);
  colliders.push({ x0: MENU_STAND_POS[0] - 0.2, x1: ROOM.maxX, z0: MENU_STAND_POS[1] - 0.25, z1: MENU_STAND_POS[1] + 0.25 });

  // Outer walls as colliders
  const T = 0.15;
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.minX + T, z0: ROOM.minZ - 1, z1: ROOM.maxZ + 0.2 }); // west
  colliders.push({ x0: DINING.x1 - T, x1: DINING.x1 + 1, z0: ROOM.minZ - 1, z1: ROOM.maxZ + 0.2 }); // east
  colliders.push({ x0: ROOM.minX - 1, x1: DINING.x1 + 1, z0: ROOM.minZ - 1, z1: ROOM.minZ + T }); // back
  colliders.push({ x0: ROOM.maxX - T, x1: ROOM.maxX + T, z0: ROOM.minZ, z1: DOORWAY.z0 }); // shared wall
  colliders.push({ x0: ROOM.maxX - T, x1: ROOM.maxX + T, z0: DOORWAY.z1, z1: ROOM.maxZ });
  colliders.push({ x0: ROOM.minX, x1: FRONT_DOOR.x0, z0: ROOM.maxZ - 0.2, z1: ROOM.maxZ + 0.15 }); // front
  colliders.push({ x0: FRONT_DOOR.x1, x1: DINING.x1 + 1, z0: ROOM.maxZ - 0.2, z1: ROOM.maxZ + 0.15 });

  // Lights
  props.hemi = new THREE.HemisphereLight('#fff6e6', '#5a4030', 1.1);
  scene.add(props.hemi);
  const sun = new THREE.DirectionalLight('#fff4dc', 0.9);
  props.sun = sun;
  sun.position.set(2, 8, 6);
  scene.add(sun);
  for (const [x, z] of [[-4.2, -10], [-0.5, -10], [-3.6, -6], [-0.6, -5], [-3.6, -2], [-0.6, -1], [-1.5, 1.6]]) {
    const l = new THREE.PointLight('#ffe8c4', 0.9, 7, 1.5);
    l.position.set(x, H - 0.3, z);
    scene.add(l);
  }

  return { group: room, colliders, animated, props };
}

function makeStool(x, z, white, black, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const legH = 0.74;
  for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.035, legH, 0.035), white);
    l.position.set(lx, legH / 2, lz);
    g.add(l);
  }
  for (const y of [0.25, 0.5]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.02), white);
    r.position.set(0, y, 0.16);
    g.add(r);
    const r2 = r.clone();
    r2.position.z = -0.16;
    g.add(r2);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.4), black);
  seat.position.y = legH + 0.03;
  g.add(seat);
  // ladder back (faces the counter, so back is on the +z side)
  for (const lx of [-0.17, 0.17]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.45, 0.035), white);
    p.position.set(lx, legH + 0.25, 0.18);
    g.add(p);
  }
  for (const y of [0.15, 0.27, 0.39]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.02), white);
    s.position.set(0, legH + y, 0.18);
    g.add(s);
  }
  return g;
}
