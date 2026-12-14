// The front pizzeria / bar room. Floor plan is a placeholder guess (see docs/LAYOUT.md).
import * as THREE from 'three';
import { tex, textSignTexture } from './textures.js';

export const ROOM = { minX: -7, maxX: 7, minZ: -5, maxZ: 5, height: 3.4 };
export const COUNTER = { x0: -7, x1: 5.4, z0: 0.02, z1: 0.78, top: 1.05 };
export const BACK = { top: 0.92 };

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
  room.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), tinMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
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
  wall(ROOM.maxX, 0, D, -Math.PI / 2);
  // left wall pieces around the doorway (z 1.4..3.4)
  const doorZ0 = 1.4, doorZ1 = 3.4;
  const leftA = doorZ0 - ROOM.minZ;
  wall(ROOM.minX, ROOM.minZ + leftA / 2, leftA, Math.PI / 2);
  const leftB = ROOM.maxZ - doorZ1;
  wall(ROOM.minX, doorZ1 + leftB / 2, leftB, Math.PI / 2);
  const lintel = new THREE.Mesh(new THREE.PlaneGeometry(doorZ1 - doorZ0, H - 2.4), wallMat);
  lintel.position.set(ROOM.minX, 2.4 + (H - 2.4) / 2, (doorZ0 + doorZ1) / 2);
  lintel.rotation.y = Math.PI / 2;
  room.add(lintel);
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.minX + 0.05, z0: doorZ0, z1: doorZ1 }); // can look, can't walk in

  // Front wall: brick wainscot, big windows, door
  const front = new THREE.Group();
  front.position.z = ROOM.maxZ;
  room.add(front);
  const fbm = brickMat.clone();
  fbm.map = brickMat.map.clone();
  fbm.map.repeat.set(W / 1.2, 1);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, wainH), fbm);
  fl.position.y = wainH / 2;
  fl.rotation.y = Math.PI;
  front.add(fl);
  const fu = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 2.6), wallMat);
  fu.position.y = 2.6 + (H - 2.6) / 2;
  fu.rotation.y = Math.PI;
  front.add(fu);
  const glass = new THREE.MeshStandardMaterial({ color: '#a9d6f0', transparent: true, opacity: 0.25, roughness: 0.05 });
  const winGlass = new THREE.Mesh(new THREE.PlaneGeometry(W, 1.6), glass);
  winGlass.position.y = 1.8;
  winGlass.rotation.y = Math.PI;
  front.add(winGlass);
  for (let x = ROOM.minX; x <= ROOM.maxX + 0.01; x += 2) box(0.08, 1.6, 0.08, trim, x, 1.8, -0.02, front);
  box(W, 0.08, 0.1, trim, 0, 2.6, -0.02, front);
  // Outside: sidewalk, street, sky, red awning
  const outside = new THREE.Group();
  outside.position.z = ROOM.maxZ;
  room.add(outside);
  const walk = new THREE.Mesh(new THREE.PlaneGeometry(30, 4), std({ color: '#bdb7ad' }));
  walk.rotation.x = -Math.PI / 2;
  walk.position.set(0, -0.01, 2);
  outside.add(walk);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), std({ color: '#4a4a4c' }));
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, -0.02, 9);
  outside.add(street);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(60, 20), new THREE.MeshBasicMaterial({ color: '#9fd0f2' }));
  sky.position.set(0, 6, 16);
  sky.rotation.y = Math.PI;
  outside.add(sky);
  const awningMat = std({ color: '#b3201c', side: THREE.DoubleSide });
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, 1.4), awningMat);
  awning.position.set(0, 2.95, 0.6);
  awning.rotation.x = -Math.PI / 2 + 0.55;
  outside.add(awning);
  const valance = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, 0.3), awningMat);
  valance.position.set(0, 2.53, 1.22);
  outside.add(valance);
  // name on the outside of the awning valance (seen from inside through glass, mirrored, so use a second sign inside)
  const outSign = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.28), new THREE.MeshBasicMaterial({ map: textSignTexture("MO'NELISA", null, '#b3201c') }));
  outSign.position.set(0, 2.53, 1.23);
  outside.add(outSign);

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
  for (let i = 0; i < 7; i++) room.add(makeStool(-4.8 + i * 1.35, 1.35, white, black));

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
  const props = {};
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
  for (let i = 0; i < 6; i++) box(0.48, 0.05, 0.48, boxMat, 2.4, COUNTER.top + 0.03 + i * 0.055, 0.62, room);
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.015, 20), white);
    p.position.set(-5.9, COUNTER.top + 0.01 + i * 0.016, 0.55);
    room.add(p);
  }

  // Slice case (glass) on the front counter
  const sc = new THREE.Group();
  sc.position.set(4.6, COUNTER.top, 0.4);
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

  // Ticket rail above the counter
  box(1.6, 0.04, 0.04, steel, -3.2, 1.95, 0.05, room);
  props.ticketRail = new THREE.Group();
  props.ticketRail.position.set(-3.2, 1.95, 0.08);
  room.add(props.ticketRail);

  // Ceiling fans
  for (const [x, z] of [[-3, -1.5], [3, -1], [-1, 3]]) {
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

  // Dining room seen through the doorway (not walkable)
  const dining = new THREE.Group();
  dining.position.set(ROOM.minX - 4, 0, 0);
  room.add(dining);
  const dfloor = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), floorMat);
  dfloor.rotation.x = -Math.PI / 2;
  dining.add(dfloor);
  const dceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), tinMat);
  dceil.rotation.x = Math.PI / 2;
  dceil.position.y = H;
  dining.add(dceil);
  const dwall = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, 10), std({ color: '#e7dcc6' }));
  dwall.position.set(-4, H / 2, 0);
  dining.add(dwall);
  for (const z of [-4.95, 4.95]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(8, H, 0.1), std({ color: '#e7dcc6' }));
    w.position.set(0, H / 2, z);
    dining.add(w);
  }
  for (const [tx, tz] of [[-1.5, 2.4], [1, 2.4], [-1.5, -0.5], [1, -0.5], [-1.5, -3], [1, -3]]) {
    const t = new THREE.Group();
    t.position.set(tx, 0, tz);
    box(1, 0.04, 1, std({ color: '#fbf9f2' }), 0, 0.76, 0, t);
    box(0.08, 0.74, 0.08, black, 0, 0.37, 0, t);
    for (const [cx, cz] of [[-0.7, 0], [0.7, 0]]) {
      box(0.42, 0.05, 0.42, black, cx, 0.46, cz, t);
      box(0.05, 0.5, 0.42, black, cx + Math.sign(cx) * 0.2, 0.72, cz, t);
    }
    dining.add(t);
  }
  const dl = new THREE.PointLight('#ffd9a0', 1.2, 9);
  dl.position.set(0, 2.8, 0);
  dining.add(dl);

  // Outer walls as colliders
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.minX + 0.2, z0: ROOM.minZ - 1, z1: doorZ0 });
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.minX + 0.2, z0: doorZ1, z1: ROOM.maxZ + 1 });
  colliders.push({ x0: ROOM.maxX - 0.2, x1: ROOM.maxX + 1, z0: ROOM.minZ - 1, z1: ROOM.maxZ + 1 });
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.maxX + 1, z0: ROOM.minZ - 1, z1: ROOM.minZ + 0.2 });
  colliders.push({ x0: ROOM.minX - 1, x1: ROOM.maxX + 1, z0: ROOM.maxZ - 0.2, z1: ROOM.maxZ + 1 });

  // Lights
  scene.add(new THREE.HemisphereLight('#fff6e6', '#5a4030', 1.1));
  const sun = new THREE.DirectionalLight('#fff4dc', 0.9);
  sun.position.set(2, 8, 6);
  scene.add(sun);
  for (const [x, z] of [[-4, -3], [0, -3], [4, -3], [-4, 2.5], [2, 2.5]]) {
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
