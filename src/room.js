// The front pizzeria / bar room. Floor plan is a placeholder guess (see docs/LAYOUT.md).
import * as THREE from 'three';
import { tex, textSignTexture } from './textures.js';

export const ROOM = { minX: -7, maxX: 7, minZ: -5, maxZ: 2.6, height: 3.4 };
// Front counter sits close to the make line and oven (about 1.8 m of walkway behind it).
export const COUNTER = { x0: -6.2, x1: 5.4, z0: -2.3, z1: -1.55, top: 1.05 };
export const DOORWAY = { z0: -0.9, z1: 1.6 }; // left wall, into the dining room
export const DINING = { x0: -15, x1: -7 };
export const BACK = { top: 0.92 };
// front door (glass, swings open) and the outdoor patio under the awning
export const FRONT_DOOR = { x0: 1.0, x1: 2.0 };
// the patio runs along the whole front (dining room too) and wraps the east corner onto Bellmore Ave
export const PATIO = { x0: -14.6, x1: 8.8, z1: 2.6 + 2.5, eastZ0: 0.2 };
export const OUTDOOR_TABLES = [[-13, 3.9], [-10.6, 3.9], [-8.3, 3.9], [-5.2, 3.9], [-3.2, 3.9], [-1.1, 3.9], [3.9, 3.9], [5.9, 3.9], [8.0, 1.2]];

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

  const floorMat = std({ map: tex('concrete', 3, 2), roughness: 0.55 });
  const wallMat = mat('wall', () => std({ color: '#efe6d4' }));
  const brickMat = std({ map: tex('brick', 6, 1) });
  const tinMat = std({ map: tex('tin', 14, 10), roughness: 0.5, metalness: 0.05, emissive: '#77746c', emissiveMap: tex('tin', 14, 10) });
  const speckle = mat('speckle', () => std({ map: tex('speckle', 6, 1), roughness: 0.35 }));
  const cherry = mat('cherry', () => std({ map: tex('cherry', 6, 1), roughness: 0.6 }));
  const steel = mat('steel', () => std({ map: tex('steel', 2, 2), metalness: 0.7, roughness: 0.35 }));
  const white = mat('white', () => std({ color: '#f7f7f4' }));
  const black = mat('black', () => std({ color: '#151515' }));
  const trim = std({ color: '#4a2018' });

  // Floor & ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = (ROOM.minZ + ROOM.maxZ) / 2;
  room.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), tinMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, (ROOM.minZ + ROOM.maxZ) / 2);
  room.add(ceil);

  // Walls: back, left (with doorway to dining room), right, front (windows + door)
  const wainH = 1.0;
  function wall(x, z, len, rotY, opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(len, H - wainH), wallMat);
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
      const cap = box(len, 0.05, 0.05, trim, 0, wainH, 0.02, g);
      cap.castShadow = false;
    } else {
      const lower = new THREE.Mesh(new THREE.PlaneGeometry(len, wainH), wallMat);
      lower.position.y = wainH / 2;
      g.add(lower);
    }
    room.add(g);
    return g;
  }
  wall(0, ROOM.minZ, W, 0, { noBrick: true }); // back wall is kitchen side
  wall(ROOM.maxX, (ROOM.minZ + ROOM.maxZ) / 2, D, -Math.PI / 2);
  // left wall pieces around the doorway (z 1.4..3.4)
  const doorZ0 = DOORWAY.z0, doorZ1 = DOORWAY.z1;
  const leftA = doorZ0 - ROOM.minZ;
  wall(ROOM.minX, ROOM.minZ + leftA / 2, leftA, Math.PI / 2);
  const leftB = ROOM.maxZ - doorZ1;
  wall(ROOM.minX, doorZ1 + leftB / 2, leftB, Math.PI / 2);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(doorZ1 - doorZ0, H - 2.4), wallMat);
  lintel.position.set(ROOM.minX, 2.4 + (H - 2.4) / 2, (doorZ0 + doorZ1) / 2);
  lintel.rotation.y = Math.PI / 2;
  room.add(lintel);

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
  fu.position.y = 2.6 + (H - 2.6) / 2;
  fu.rotation.y = Math.PI;
  front.add(fu);
  const glass = new THREE.MeshStandardMaterial({ color: '#a9d6f0', transparent: true, opacity: 0.25, roughness: 0.05, side: THREE.DoubleSide });
  for (const [x0, x1] of segs) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 1.6), glass);
    g.position.set((x0 + x1) / 2, 1.8, 0);
    front.add(g);
  }
  const blackFrame = std({ color: '#1d1d1d', metalness: 0.3 });
  for (let x = ROOM.minX; x <= ROOM.maxX + 0.01; x += 2) if (x < DOOR_X0 - 0.1 || x > DOOR_X1 + 0.1) box(0.08, 1.6, 0.1, blackFrame, x, 1.8, 0, front);
  box(W, 0.08, 0.12, blackFrame, 0, 2.6, 0, front);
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
  box(W + 0.3, H - 2.6 + 0.9, 0.12, white, 0, 2.6 + (H - 2.6 + 0.9) / 2, 0.1, front);
  const frontSign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.6), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", null, '#151515', '#ffffff') }));
  frontSign.position.set(0, 3.75, 0.17);
  front.add(frontSign);

  // ---- OUTSIDE ----
  const outside = new THREE.Group();
  outside.position.z = ROOM.maxZ;
  room.add(outside);
  // the sidewalk, street and neighbourhood are built in town.js
  // outside of the building's other walls and roof (only visible from outside)
  const shell = std({ color: '#ffffff', emissive: '#3c3a36' });
  const bx0 = DINING.x0 - 0.15, bx1 = ROOM.maxX + 0.2, bz0 = ROOM.minZ - 0.2, BH = H + 0.9;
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
  const side = new THREE.Mesh(new THREE.PlaneGeometry(1.8, ROOM.maxZ - PATIO.eastZ0 + 0.2), awningMat);
  side.position.set(ROOM.maxX + 0.2 + 0.9, 2.75, (PATIO.eastZ0 - ROOM.maxZ) / 2);
  side.rotation.x = -Math.PI / 2;
  side.position.y = 2.6;
  outside.add(side);
  for (const x of [AW0 + 0.1, -7, 0, AW1 - 0.1]) box(0.06, 2.3, 0.06, blackFrame, x, 1.15, 2.8, outside); // posts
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
  const backLen = PATIO.x1 - (ROOM.maxX + 0.2);
  box(backLen, 0.9, 0.06, fence, ROOM.maxX + 0.2 + backLen / 2, 0.45, PATIO.eastZ0 - ROOM.maxZ, outside);
  colliders.push({ x0: ROOM.maxX + 0.2, x1: PATIO.x1, z0: PATIO.eastZ0 - 0.05, z1: PATIO.eastZ0 + 0.05 });
  // green wooden chairs on the sidewalk by the west corner
  const adir = std({ color: '#2f5a3a' });
  for (const x of [PATIO.x0 + 0.6, PATIO.x0 + 1.5]) {
    box(0.6, 0.1, 0.6, adir, x, 0.4, PZ + 0.7, outside);
    box(0.6, 0.7, 0.08, adir, x, 0.75, PZ + 0.98, outside);
    colliders.push({ x0: x - 0.32, x1: x + 0.32, z0: PATIO.z1 + 0.35, z1: PATIO.z1 + 1.05 });
  }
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
  // host stand with menus, by the dining-room doorway (inside)
  box(0.5, 1.1, 0.4, std({ color: '#3a2418' }), -6.5, 0.55, 1.6 - ROOM.maxZ, outside);
  box(0.24, 0.04, 0.32, std({ color: '#7a1a14' }), -6.5, 1.13, 1.6 - ROOM.maxZ, outside);
  colliders.push({ x0: -6.75, x1: -6.25, z0: 1.4, z1: 1.8 });
  // street lights (they come on after sunset)
  props.streetLights = [];
  for (const x of [-8, 8]) {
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

  // Back wall sign
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", 'Italian Restaurant & Pizzeria') }));
  sign.position.set(-2.6, 2.75, ROOM.minZ + 0.02);
  room.add(sign);

  // ---- FRONT COUNTER (speckled grey top on cherry wood) ----
  const cLen = COUNTER.x1 - COUNTER.x0, cMid = (COUNTER.x0 + COUNTER.x1) / 2, cZ = (COUNTER.z0 + COUNTER.z1) / 2;
  box(cLen, COUNTER.top - 0.05, COUNTER.z1 - COUNTER.z0, cherry, cMid, (COUNTER.top - 0.05) / 2, cZ, room);
  box(cLen + 0.05, 0.05, COUNTER.z1 - COUNTER.z0 + 0.18, speckle, cMid, COUNTER.top - 0.025, cZ + 0.06, room);
  colliders.push({ x0: COUNTER.x0, x1: COUNTER.x1, z0: COUNTER.z0, z1: COUNTER.z1 + 0.15 });

  // Stools: white ladder-back with black seats (customer side)
  for (let i = 0; i < 7; i++) room.add(makeStool(-4.6 + i * 1.3, COUNTER.z1 + 0.55, white, black));

  // ---- BACK COUNTER: dough bench + make line ----
  box(3.2, BACK.top, 0.8, cherry, -4.8, BACK.top / 2, -4.55, room); // dough bench base
  box(3.25, 0.05, 0.85, std({ color: '#d9c7a1', roughness: 0.7 }), -4.8, BACK.top, -4.55, room); // wood bench top
  colliders.push({ x0: -6.45, x1: -3.15, z0: -5, z1: -4.1 });
  box(3.4, BACK.top, 0.85, steel, -1.0, BACK.top / 2, -4.5, room); // refrigerated prep table
  colliders.push({ x0: -2.75, x1: 0.75, z0: -5, z1: -4.05 });
  // ingredient bins along the back of the make line
  const binCols = ['#b8321f', '#e0794f', '#f4ecc8', '#fbf8ee', '#9e2a1c', '#7b5034', '#3f8f3a', '#2a2a2a', '#c98a3c', '#d8331f'];
  binCols.forEach((c, i) => {
    box(0.26, 0.1, 0.22, steel, -2.5 + i * 0.33, BACK.top + 0.05, -4.78, room);
    box(0.22, 0.02, 0.18, std({ color: c }), -2.5 + i * 0.33, BACK.top + 0.09, -4.78, room);
  });
  // dough tray, flour bin, pan stack (clickable at the dough station)
  props.doughTray = box(0.6, 0.08, 0.4, std({ color: '#3a6ea5' }), -5.85, BACK.top + 0.06, -4.55, room);
  for (let i = 0; i < 6; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), std({ color: '#efe2c4' }));
    ball.scale.y = 0.6;
    ball.position.set(-6.05 + (i % 3) * 0.2, BACK.top + 0.13, -4.65 + Math.floor(i / 3) * 0.2);
    room.add(ball);
  }
  props.flourBin = box(0.45, 0.12, 0.4, std({ color: '#fbfaf5' }), -5.25, BACK.top + 0.06, -4.55, room);
  props.panStack = new THREE.Group();
  for (let i = 0; i < 4; i++) box(0.42, 0.03, 0.42, black, 0, i * 0.035, 0, props.panStack);
  props.panStack.position.set(-3.6, BACK.top + 0.03, -4.55);
  room.add(props.panStack);

  // ---- OVEN with stainless hood and white subway tile ----
  const tileMat = std({ map: tex('subway', 3, 2.2), roughness: 0.3 });
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6), tileMat);
  tile.position.set(3.3, 1.3, ROOM.minZ + 0.01);
  room.add(tile);
  const oven = new THREE.Group();
  oven.position.set(3.3, 0, -4.4);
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
  const hood = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 1.4), steel);
  hood.position.set(3.3, 2.65, -4.3);
  room.add(hood);
  colliders.push({ x0: 1.95, x1: 4.65, z0: -5, z1: -3.85 });

  // Pizza boxes (white stacks) and plates by the pass
  const boxMat = mat('pbox', () => std({ color: '#fbfbf8' }));
  for (let s = 0; s < 3; s++) {
    for (let i = 0; i < 9; i++) box(0.5, 0.05, 0.5, boxMat, 5.0 + s * 0.6, 0.03 + i * 0.055, -4.5, room);
  }
  colliders.push({ x0: 4.7, x1: 6.9, z0: -5, z1: -4.2 });
  for (let i = 0; i < 6; i++) box(0.48, 0.05, 0.48, boxMat, 2.4, COUNTER.top + 0.03 + i * 0.055, COUNTER.z1 - 0.1, room);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.015, 20), white);
    p.position.set(-5.8, COUNTER.top + 0.01 + i * 0.016, COUNTER.z1 - 0.15);
    room.add(p);
  }

  // Slice case (glass) on the front counter
  const sc = new THREE.Group();
  sc.position.set(4.6, COUNTER.top, (COUNTER.z0 + COUNTER.z1) / 2);
  room.add(sc);
  box(1.3, 0.04, 0.62, steel, 0, 0.02, 0, sc);
  box(1.3, 0.03, 0.62, steel, 0, 0.5, 0, sc);
  const glassCase = new THREE.MeshStandardMaterial({ color: '#cfeaf5', transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide });
  box(1.3, 0.48, 0.01, glassCase, 0, 0.26, 0.31, sc);
  box(1.3, 0.48, 0.01, glassCase, 0, 0.26, -0.31, sc);
  box(0.01, 0.48, 0.62, glassCase, -0.65, 0.26, 0, sc);
  box(0.01, 0.48, 0.62, glassCase, 0.65, 0.26, 0, sc);
  const caseLight = new THREE.PointLight('#fff1d0', 0.6, 1.5);
  caseLight.position.set(0, 0.45, 0);
  sc.add(caseLight);
  props.sliceCase = sc;

  // Landing shelf between the make line and the oven: set pies down here (2 tiers)
  box(1.1, BACK.top, 0.8, steel, 1.35, BACK.top / 2, -4.55, room);
  colliders.push({ x0: 0.75, x1: 1.95, z0: -5, z1: -4.1 });
  box(1.1, 0.03, 0.5, steel, 1.35, BACK.top + 0.5, -4.7, room);
  for (const x of [0.85, 1.85]) box(0.03, 0.5, 0.03, steel, x, BACK.top + 0.25, -4.48, room);
  const heat = new THREE.PointLight('#ffb070', 0.5, 1.2);
  heat.position.set(1.35, BACK.top + 0.45, -4.5);
  room.add(heat);
  props.shelfSlots = [
    new THREE.Vector3(1.08, BACK.top + 0.01, -4.45), new THREE.Vector3(1.62, BACK.top + 0.01, -4.45),
    new THREE.Vector3(1.08, BACK.top + 0.52, -4.7), new THREE.Vector3(1.62, BACK.top + 0.52, -4.7),
  ];

  // Cutting board on the front counter
  box(0.6, 0.025, 0.55, std({ color: '#c89a5a', roughness: 0.8 }), 1.2, COUNTER.top + 0.012, (COUNTER.z0 + COUNTER.z1) / 2, room);

  // Soda fountain (customer side, right wall): $5 cup, free refills for that visit
  const fountain = new THREE.Group();
  fountain.position.set(ROOM.maxX - 0.45, 0, 0.4);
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
  colliders.push({ x0: ROOM.maxX - 0.8, x1: ROOM.maxX, z0: -0.3, z1: 1.1 });
  props.fountainSpot = new THREE.Vector3(ROOM.maxX - 1.15, 0, 0.4);

  // Cash register on the front counter
  const reg = new THREE.Group();
  reg.position.set(-3.6, COUNTER.top, (COUNTER.z0 + COUNTER.z1) / 2);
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

  // Ticket rail above the counter
  box(1.6, 0.04, 0.04, steel, -1.6, 2.0, COUNTER.z0 + 0.05, room);
  props.ticketRail = new THREE.Group();
  props.ticketRail.position.set(-1.6, 2.0, COUNTER.z0 + 0.08);
  room.add(props.ticketRail);

  // Ceiling fans
  for (const [x, z] of [[-3, -3.2], [3, -3.2], [-2, 0.6], [3, 0.6], [-11, -1.2]]) {
    const fan = new THREE.Group();
    fan.position.set(x, H - 0.45, z);
    box(0.03, 0.4, 0.03, black, 0, 0.25, 0, fan);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 12), white);
    fan.add(hub);
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const b = box(0.65, 0.015, 0.14, std({ color: '#f3f1ea' }), 0.42, -0.02, 0, new THREE.Group());
      const holder = new THREE.Group();
      holder.add(b);
      holder.rotation.y = (i * Math.PI) / 2;
      blades.add(holder);
    }
    fan.add(blades);
    room.add(fan);
    animated.push((dt) => (blades.rotation.y += dt * 2.6));
  }

  // Dining room through the doorway (walkable). Look is a placeholder until photos arrive.
  const dW = DINING.x1 - DINING.x0, dD = ROOM.maxZ - ROOM.minZ;
  const dining = new THREE.Group();
  dining.position.set((DINING.x0 + DINING.x1) / 2, 0, (ROOM.minZ + ROOM.maxZ) / 2);
  room.add(dining);
  const dfloor = new THREE.Mesh(new THREE.PlaneGeometry(dW, dD), floorMat);
  dfloor.rotation.x = -Math.PI / 2;
  dining.add(dfloor);
  const dceil = new THREE.Mesh(new THREE.PlaneGeometry(dW, dD), tinMat);
  dceil.rotation.x = Math.PI / 2;
  dceil.position.y = H;
  dining.add(dceil);
  const dWallMat = std({ color: '#e7dcc6' });
  const dw = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, dD), dWallMat);
  dw.position.set(-dW / 2, H / 2, 0);
  dining.add(dw);
  for (const z of [-dD / 2, dD / 2]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(dW, H, 0.1), dWallMat);
    w.position.set(0, H / 2, z);
    dining.add(w);
  }
  const dBrick = brickMat.clone();
  dBrick.map = brickMat.map.clone();
  dBrick.map.repeat.set(dW / 1.2, 1);
  for (const z of [-dD / 2 + 0.06, dD / 2 - 0.06]) {
    const wain = new THREE.Mesh(new THREE.PlaneGeometry(dW, wainH), dBrick);
    wain.position.set(0, wainH / 2, z);
    if (z > 0) wain.rotation.y = Math.PI;
    dining.add(wain);
  }
  // dining room side of the shared wall
  for (const [z0, z1] of [[ROOM.minZ, doorZ0], [doorZ1, ROOM.maxZ]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, H), dWallMat);
    w.position.set(dW / 2 - 0.06, H / 2, (z0 + z1) / 2 - dining.position.z);
    w.rotation.y = -Math.PI / 2;
    dining.add(w);
  }
  const tableMat = std({ color: '#fbf9f2' });
  for (const [tx, tz] of [[-11.8, -3.6], [-9.2, -3.6], [-11.8, -1.2], [-9.2, -1.2], [-11.8, 1.2], [-9.2, 1.2], [-14, -2.4], [-14, 0.4]]) {
    const t = new THREE.Group();
    t.position.set(tx - dining.position.x, 0, tz - dining.position.z);
    box(1, 0.04, 1, tableMat, 0, 0.76, 0, t);
    box(0.08, 0.74, 0.08, black, 0, 0.37, 0, t);
    for (const cx of [-0.7, 0.7]) {
      box(0.42, 0.05, 0.42, black, cx, 0.46, 0, t);
      box(0.05, 0.5, 0.42, black, cx + Math.sign(cx) * 0.2, 0.72, 0, t);
    }
    dining.add(t);
    colliders.push({ x0: tx - 0.95, x1: tx + 0.95, z0: tz - 0.55, z1: tz + 0.55 });
  }
  const dl = new THREE.PointLight('#ffd9a0', 1.4, 10);
  dl.position.set(0, 2.8, 0);
  dining.add(dl);
  colliders.push({ x0: DINING.x0 - 1, x1: DINING.x0 + 0.15, z0: ROOM.minZ - 1, z1: ROOM.maxZ + 1 });
  colliders.push({ x0: DINING.x0 - 1, x1: ROOM.minX, z0: ROOM.minZ - 1, z1: ROOM.minZ + 0.15 });
  colliders.push({ x0: DINING.x0 - 1, x1: ROOM.minX, z0: ROOM.maxZ - 0.15, z1: ROOM.maxZ + 1 });

  // Outer walls as colliders
  colliders.push({ x0: ROOM.minX - 0.15, x1: ROOM.minX + 0.15, z0: ROOM.minZ - 1, z1: doorZ0 });
  colliders.push({ x0: ROOM.minX - 0.15, x1: ROOM.minX + 0.15, z0: doorZ1, z1: ROOM.maxZ + 1 });
  colliders.push({ x0: ROOM.maxX - 0.2, x1: ROOM.maxX + 1, z0: ROOM.minZ - 1, z1: ROOM.maxZ + 1 });
  colliders.push({ x0: ROOM.minX, x1: ROOM.maxX + 1, z0: ROOM.minZ - 1, z1: ROOM.minZ + 0.2 });
  colliders.push({ x0: ROOM.minX, x1: FRONT_DOOR.x0, z0: ROOM.maxZ - 0.2, z1: ROOM.maxZ + 0.15 });
  colliders.push({ x0: FRONT_DOOR.x1, x1: ROOM.maxX + 1, z0: ROOM.maxZ - 0.2, z1: ROOM.maxZ + 0.15 });

  // Lights
  props.hemi = new THREE.HemisphereLight('#fff6e6', '#5a4030', 1.1);
  scene.add(props.hemi);
  const sun = new THREE.DirectionalLight('#fff4dc', 0.9);
  props.sun = sun;
  sun.position.set(2, 8, 6);
  scene.add(sun);
  for (const [x, z] of [[-4, -3.4], [0, -3.4], [4, -3.4], [-4, 0.6], [2, 0.6]]) {
    const l = new THREE.PointLight('#ffe8c4', 0.9, 7, 1.5);
    l.position.set(x, H - 0.3, z);
    scene.add(l);
  }

  return { group: room, colliders, animated, props };
}

function makeStool(x, z, white, black) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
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
