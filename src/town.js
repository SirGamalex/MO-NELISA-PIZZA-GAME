// The neighbourhood around MO'NELISA, Point Lookout, NY. Street positions are measured from Google
// Maps (reference only) at about 1.8 m per map pixel; buildings are generic made-up shops and houses.
// World axes: +x = east, +z = south, the shop's front door faces south onto Lido Blvd.
// You can walk from Parkside Dr (west) to Freeport Ave (east), and from Bayside Dr (north) to Beach St (south).
import * as THREE from 'three';

export const TOWN = {
  lidoZ: 13, // Lido Blvd centre line
  west: -73, // Parkside Dr
  east: 82, // Freeport Ave
  north: -137, // Bayside Dr
  south: 271, // Beach St
};
// north-south streets south of Lido Blvd (x), and which ones also run north to Bayside Dr
const BELLMORE_X = 15; // just past the patio on the dining-room corner
const SOUTH_STREETS = [
  { name: 'Parkside Dr', x: TOWN.west, north: true },
  { name: 'Baldwin Ave', x: -33 },
  { name: 'Bellmore Ave', x: BELLMORE_X, north: true }, // runs right past the shop's east side (Street View)
  { name: 'Cedarhurst Ave', x: 44 },
  { name: 'Freeport Ave', x: TOWN.east, north: true },
];
const ROAD_W = 9;
const LIDO_W = 12;

const std = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

function box3(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function plane(w, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// street sign blades: one texture per name, readable from both sides (two planes back to back, so the
// back never shows mirrored text)
const signTex = new Map();
function bladeTexture(text) {
  if (signTex.has(text)) return signTex.get(text);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, 512, 112);
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 96);
  g.fillStyle = '#fff'; g.font = 'bold 58px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 58, 470);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  signTex.set(text, tex);
  return tex;
}
const postMat = new THREE.MeshStandardMaterial({ color: '#7a7a7a', roughness: 0.6, metalness: 0.4 });
function blade(text, x, y, z, alongX, parent) {
  const mat = new THREE.MeshBasicMaterial({ map: bladeTexture(text) });
  for (const flip of [0, Math.PI]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.27), mat);
    p.position.set(x, y, z);
    p.rotation.y = (alongX ? 0 : Math.PI / 2) + flip;
    parent.add(p);
  }
}
// a corner street sign, like the real ones: one post, two blades crossed at right angles, each blade
// lined up with (and naming) its own street. ewName = the street running east-west, nsName = north-south.
function cornerSign(ewName, nsName, x, z, parent) {
  // the post stops under the blades (so it doesn't cut through the names); a thin pin holds them on top
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8), postMat);
  post.position.set(x, 1.15, z);
  parent.add(post);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), postMat);
  pin.position.set(x, 2.58, z);
  parent.add(pin);
  blade(ewName, x, 2.72, z, true, parent);
  blade(nsName, x, 2.44, z, false, parent);
}

const m0 = new THREE.Matrix4();

export function buildTown(scene, colliders, shop) {
  const town = new THREE.Group();
  scene.add(town);
  const asphalt = std('#45464a'), walk = std('#c9c3b8'), grass = std('#7fa35a'), sand = std('#e8d9a8'), line = std('#e8d35a');

  // ground: lawns everywhere inside the bounds, sand past them
  plane(600, 700, sand, 0, -0.06, 70, town);
  plane(TOWN.east - TOWN.west + 30, TOWN.south - TOWN.north + 30, grass, (TOWN.east + TOWN.west) / 2, -0.05, (TOWN.north + TOWN.south) / 2, town);

  // Lido Blvd with sidewalks on both sides
  const lidoX0 = TOWN.west - 8, lidoX1 = TOWN.east + 8, lidoLen = lidoX1 - lidoX0, lidoMid = (lidoX0 + lidoX1) / 2;
  plane(lidoLen, LIDO_W, asphalt, lidoMid, -0.04, TOWN.lidoZ, town);
  // Lido Blvd keeps going past the edges of town (so the traffic has somewhere to come from)
  for (const [x0, x1] of [[-260, lidoX0], [lidoX1, 260]]) plane(x1 - x0, LIDO_W, asphalt, (x0 + x1) / 2, -0.04, TOWN.lidoZ, town);
  // double yellow centre line
  for (const dz of [-0.12, 0.12]) plane(lidoLen, 0.1, line, lidoMid, -0.03, TOWN.lidoZ + dz, town);
  box3(lidoLen, 0.15, 0.25, std('#d8d2c6'), lidoMid, 0.02, TOWN.lidoZ - LIDO_W / 2, town); // curbs
  box3(lidoLen, 0.15, 0.25, std('#d8d2c6'), lidoMid, 0.02, TOWN.lidoZ + LIDO_W / 2, town);
  // sidewalks on both sides, with gaps where the cross streets meet Lido Blvd
  const gaps = SOUTH_STREETS.map((st) => [st.x - ROAD_W / 2, st.x + ROAD_W / 2]).sort((a, b) => a[0] - b[0]);
  const pieces = [];
  let from = lidoX0;
  for (const [g0, g1] of gaps) { if (g0 > from) pieces.push([from, g0]); from = Math.max(from, g1); }
  pieces.push([from, lidoX1]);
  for (const [a, b] of pieces) {
    plane(b - a, TOWN.lidoZ - LIDO_W / 2 - shop.frontZ, walk, (a + b) / 2, -0.005, (shop.frontZ + TOWN.lidoZ - LIDO_W / 2) / 2, town);
    plane(b - a, 4, walk, (a + b) / 2, -0.005, TOWN.lidoZ + LIDO_W / 2 + 2, town);
  }

  // cross streets (they run on past Beach St and Bayside Dr out of sight, for the traffic)
  const southTop = TOWN.lidoZ + LIDO_W / 2, northBot = TOWN.lidoZ - LIDO_W / 2;
  for (const s of SOUTH_STREETS) {
    const z0 = s.north ? TOWN.north - 70 : southTop, z1 = TOWN.south + 70;
    plane(ROAD_W, z1 - z0, asphalt, s.x, -0.035, (z0 + z1) / 2, town);
  }
  for (const z of [TOWN.south, TOWN.north]) {
    plane(TOWN.east - TOWN.west + ROAD_W, ROAD_W, asphalt, (TOWN.east + TOWN.west) / 2, -0.035, z, town);
  }

  // corner street signs at every crossing (on the corner nearest the shop side, like Street View)
  for (const s of SOUTH_STREETS) {
    const ex = s.x + ROAD_W / 2 + 0.5;
    const wx = s.x === TOWN.west ? ex : s.x - ROAD_W / 2 - 0.5; // Parkside Dr is the edge of town: use its east corner
    if (s.north) cornerSign('Lido Blvd', s.name, wx, northBot - 0.5, town); // north-west corner (Bellmore: right by the shop)
    else cornerSign('Lido Blvd', s.name, ex, southTop + 0.5, town); // south-east corner (the street ends at Lido)
    cornerSign('Beach St', s.name, ex, TOWN.south - ROAD_W / 2 - 0.5, town);
    if (s.north) cornerSign('Bayside Dr', s.name, ex, TOWN.north + ROAD_W / 2 + 0.5, town);
  }

  // crosswalks: white "ladder" stripes across Lido Blvd at every cross street, and across the mouth
  // of each cross street along the Lido Blvd sidewalks. (Exactly which corners have them is a guess.)
  const bars = [];
  const ladder = (cx, cz, len, wide, alongX) => {
    // len = how far you walk to cross, wide = width of the crosswalk; bars run with the traffic
    for (let t = -len / 2 + 0.35; t <= len / 2 - 0.3; t += 0.9) {
      bars.push(alongX ? { x: cx + t, z: cz, w: 0.45, d: wide } : { x: cx, z: cz + t, w: wide, d: 0.45 });
    }
  };
  const sidewalkMid = (shop.frontZ + northBot) / 2, sidewalkW = northBot - shop.frontZ;
  for (const s of SOUTH_STREETS) {
    const side = s.x === TOWN.west ? 1 : -1; // west side of the crossing (east side at the edge of town)
    ladder(s.x + side * (ROAD_W / 2 + 1.6), TOWN.lidoZ, LIDO_W, 2.6, false); // across Lido
    ladder(s.x, southTop + 2, ROAD_W, 3, true); // across the cross street, south sidewalk
    if (s.north) ladder(s.x, sidewalkMid, ROAD_W, Math.min(3, sidewalkW - 0.4), true); // and the north sidewalk
  }
  const barMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), std('#f4f4f0'), bars.length);
  bars.forEach((b, k) => {
    m0.makeScale(b.w, 1, b.d).setPosition(b.x, -0.02, b.z);
    barMesh.setMatrixAt(k, m0);
  });
  town.add(barMesh);
  // white stop lines on the cross streets where they meet Lido Blvd
  for (const s of SOUTH_STREETS) {
    plane(ROAD_W / 2, 0.4, std('#f4f4f0'), s.x + ROAD_W / 4, -0.02, southTop + 4.4, town);
    if (s.north) plane(ROAD_W / 2, 0.4, std('#f4f4f0'), s.x - ROAD_W / 4, -0.02, shop.frontZ - 0.4, town);
  }

  // buildings: instanced boxes (bodies) + pyramid roofs, each with a collider
  const bodies = [], roofs = [], lots = [];
  const addBuilding = (x0, x1, z0, z1, h, color, roof = true) => {
    bodies.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, color });
    if (roof) roofs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y: h });
    colliders.push({ x0, x1, z0, z1 });
  };
  const SHOPS = ['#e9d3b3', '#cfe0e8', '#e8c7c0', '#d8e5c8', '#f1e7c9', '#c9c3d9', '#e3e3e3'];
  const HOUSES = ['#f4f1ea', '#dfe8ee', '#f0e2c8', '#e6efe0', '#f3d9d3', '#d8d4cc', '#fbf3dd', '#cfd9e6'];
  const pick = (a, i) => a[i % a.length];

  // Lido Blvd, north side: a row of shops on both sides of the shop (the shop is x shop.x0..shop.x1)
  let i = 0;
  // west of the shop, like Street View: a lavender one-storey shop and a beige one with blue umbrellas
  // out front, then a small light-blue one (all generic, no names)
  // these three, the brick building and the white shop across the street are for sale (shops.js builds them hollow)
  const westRow = [['lavender', '#d6c3dd', 3.7, true], ['beige', '#e6dcb8', 3.9, true], ['blue', '#bfd8e6', 3.3, false]];
  let xr = shop.x0 - 0.3;
  for (const [id, color, h, umbrellas] of westRow) {
    lots.push({ id, x0: xr - 10, x1: xr, z0: shop.frontZ - 12, z1: shop.frontZ, h, color, face: 'south' });
    if (umbrellas) {
      for (const ux of [xr - 7, xr - 3]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6), std('#dddddd'));
        pole.position.set(ux, 1.15, shop.frontZ + 1.6);
        town.add(pole);
        const top = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.5, 8), std('#24407a'));
        top.position.set(ux, 2.4, shop.frontZ + 1.6);
        town.add(top);
        const table = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 12), std('#2a2a2a'));
        table.position.set(ux, 0.75, shop.frontZ + 1.6);
        town.add(table);
        colliders.push({ x0: ux - 0.5, x1: ux + 0.5, z0: shop.frontZ + 1.1, z1: shop.frontZ + 2.1 });
      }
    }
    xr -= 10.5;
  }
  // further west: ordinary shops; the two nearest are working businesses you can walk into (shops.js)
  const westXs = [];
  for (let x = TOWN.west + ROAD_W / 2 + 1; x + 10 <= xr; x += 11) westXs.push(x);
  westXs.forEach((x, k) => {
    const biz = { [westXs.length - 1]: ['pharmacy', '#e8f0f2'], [westXs.length - 2]: ['clambar', '#f2e3c4'] }[k];
    if (biz) lots.push({ id: biz[0], x0: x, x1: x + 10, z0: shop.frontZ - 12, z1: shop.frontZ, h: 4.0, color: biz[1], face: 'south' });
    else addBuilding(x, x + 10, shop.frontZ - 12, shop.frontZ, 3.8 + (i % 3) * 0.6, pick(SHOPS, i++), false);
  });
  // east, across Bellmore Ave: a low brick building with white-trimmed shopfronts, then more shops
  const bx = BELLMORE_X + ROAD_W / 2 + 0.5;
  lots.push({ id: 'brick', x0: bx, x1: bx + 16, z0: shop.frontZ - 10, z1: shop.frontZ, h: 3.4, color: '#9a4a36', face: 'south' });
  for (let x = bx + 16.5, k = 0; x + 10 <= TOWN.east - ROAD_W / 2 - 1; x += 11, k++) {
    if (k === 0) lots.push({ id: 'library', x0: x, x1: x + 10, z0: shop.frontZ - 12, z1: shop.frontZ, h: 4.6, color: '#c9b79a', face: 'south' }); // working business
    else addBuilding(x, x + 10, shop.frontZ - 12, shop.frontZ, 3.8 + (i % 3) * 0.6, pick(SHOPS, i++), false);
  }
  // behind the shops, houses up to Bayside Dr
  for (let z = shop.frontZ - 26; z > TOWN.north + ROAD_W / 2 + 4; z -= 14) {
    for (let x = TOWN.west + ROAD_W / 2 + 2; x + 9 < TOWN.east - ROAD_W / 2 - 1; x += 13) {
      if (SOUTH_STREETS.some((st) => st.north && x < st.x + ROAD_W / 2 + 1 && x + 9 > st.x - ROAD_W / 2 - 1)) continue; // a street runs here
      addBuilding(x, x + 9, z - 10, z, 5 + (i % 2), pick(HOUSES, i++));
    }
  }
  // across Lido Blvd from the shop: a small white one-storey shop with a lavender awning and a white fence
  const sz = TOWN.lidoZ + LIDO_W / 2 + 4.5;
  lots.push({ id: 'white', x0: -6, x1: 1, z0: sz, z1: sz + 7, h: 3.2, color: '#f3f1ec', face: 'north' });
  const lav = new THREE.Mesh(new THREE.BoxGeometry(7, 0.5, 0.8), std('#8a86c8'));
  lav.position.set(-2.5, 2.8, sz - 0.3);
  town.add(lav);
  box3(10, 1.6, 0.08, std('#f7f7f4'), 7, 0.8, sz + 2, town);
  colliders.push({ x0: 2, x1: 12, z0: sz + 1.95, z1: sz + 2.05 });

  // south of Lido Blvd: houses facing each cross street
  const streets = SOUTH_STREETS.map((s) => s.x);
  for (let k = 0; k < streets.length - 1; k++) {
    const xa = streets[k] + ROAD_W / 2 + 3, xb = streets[k + 1] - ROAD_W / 2 - 3;
    for (let z = southTop + 8; z + 10 < TOWN.south - ROAD_W / 2 - 2; z += 14) {
      const w = Math.min(10, (xb - xa) / 2 - 2);
      addBuilding(xa, xa + w, z, z + 10, 5 + (i % 2), pick(HOUSES, i++));
      addBuilding(xb - w, xb, z, z + 10, 5 + ((i + 1) % 2), pick(HOUSES, i++));
    }
  }

  const box = new THREE.BoxGeometry(1, 1, 1);
  const m = m0;
  const bodyMesh = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.9 }), bodies.length);
  const col = new THREE.Color();
  bodies.forEach((b, k) => {
    m.makeScale(b.w, b.h, b.d).setPosition(b.x, b.h / 2, b.z);
    bodyMesh.setMatrixAt(k, m);
    bodyMesh.setColorAt(k, col.set(b.color));
  });
  town.add(bodyMesh);
  const roofGeo = new THREE.ConeGeometry(0.71, 1, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roofMesh = new THREE.InstancedMesh(roofGeo, std('#6b4a3a'), roofs.length);
  roofs.forEach((r, k) => {
    m.makeScale(r.w * 1.05, 2.2, r.d * 1.05).setPosition(r.x, r.y + 1.1, r.z);
    roofMesh.setMatrixAt(k, m);
  });
  town.add(roofMesh);
  // dark windows on the shop row (one strip per building)
  const winMat = std('#2b3440');
  for (const b of bodies.filter((b) => !roofs.some((r) => r.x === b.x && r.z === b.z))) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.8, 1.6), winMat);
    w.position.set(b.x, 1.5, b.z + b.d / 2 + 0.02);
    town.add(w);
  }

  // wooden utility poles with wires along the north curb
  const wood = std('#6b5136');
  const poleZ = TOWN.lidoZ - LIDO_W / 2 - 0.5;
  const poles = [];
  for (let x = TOWN.west + 6; x < TOWN.east; x += 32) {
    const px = Math.abs(x - 1.5) < 4 ? x + 6 : x; // keep the shop door clear
    box3(0.25, 9, 0.25, wood, px, 4.5, poleZ, town);
    box3(1.8, 0.12, 0.12, wood, px, 8.4, poleZ, town);
    colliders.push({ x0: px - 0.2, x1: px + 0.2, z0: poleZ - 0.2, z1: poleZ + 0.2 });
    poles.push(px);
  }
  const wireMat = new THREE.LineBasicMaterial({ color: '#222222' });
  for (const dy of [8.3, 7.7]) {
    const pts = poles.map((px) => new THREE.Vector3(px, dy, poleZ));
    town.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }
  // a few parked cars along the curb (generic)
  const carColors = ['#f2f2f2', '#2b2f3a', '#8a2f3c', '#c9c9c9'];
  [[-30, 0], [-12, 1], [24, 2], [45, 3]].forEach(([cx, k]) => {
    const z = TOWN.lidoZ - LIDO_W / 2 + 1.2;
    box3(4.2, 0.8, 1.8, std(carColors[k]), cx, 0.55, z, town);
    box3(2.2, 0.6, 1.6, std(carColors[k]), cx - 0.2, 1.2, z, town);
    for (const wx of [-1.4, 1.4]) for (const wz of [-0.9, 0.9]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.2, 10), std('#1a1a1a'));
      wh.rotation.x = Math.PI / 2;
      wh.position.set(cx + wx, 0.33, z + wz);
      town.add(wh);
    }
    colliders.push({ x0: cx - 2.1, x1: cx + 2.1, z0: z - 0.9, z1: z + 0.9 });
  });

  // the edges of where you can walk
  const pad = ROAD_W / 2 + 1;
  colliders.push({ x0: TOWN.west - pad - 5, x1: TOWN.west - pad, z0: TOWN.north - 50, z1: TOWN.south + 50 });
  colliders.push({ x0: TOWN.east + pad, x1: TOWN.east + pad + 5, z0: TOWN.north - 50, z1: TOWN.south + 50 });
  colliders.push({ x0: TOWN.west - 50, x1: TOWN.east + 50, z0: TOWN.north - pad - 5, z1: TOWN.north - pad });
  colliders.push({ x0: TOWN.west - 50, x1: TOWN.east + 50, z0: TOWN.south + pad, z1: TOWN.south + pad + 5 });

  scene.fog = new THREE.Fog('#9fd0f2', 60, 230);
  return { town, lots, roads: { north: TOWN.north, south: TOWN.south, lidoZ: TOWN.lidoZ, lidoW: LIDO_W, roadW: ROAD_W, streets: SOUTH_STREETS, southTop, northBot, frontZ: shop.frontZ } };
}
