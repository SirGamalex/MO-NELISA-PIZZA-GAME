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
const SOUTH_STREETS = [
  { name: 'Parkside Dr', x: TOWN.west, north: true },
  { name: 'Baldwin Ave', x: -33 },
  { name: 'Bellmore Ave', x: 5 },
  { name: 'Cedarhurst Ave', x: 44 },
  { name: 'Freeport Ave', x: TOWN.east, north: true },
];
const ROAD_W = 9;
const LIDO_W = 12;

const std = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

function plane(w, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// a street name sign on a post
function streetSign(text, x, z, parent) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText(text, 128, 43);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), std('#7a7a7a'));
  post.position.set(x, 1.3, z);
  parent.add(post);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  s.position.set(x, 2.5, z);
  parent.add(s);
  const s2 = s.clone();
  s2.rotation.y = Math.PI / 2;
  s2.position.y = 2.2;
  parent.add(s2);
}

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
  for (let x = lidoX0 + 2; x < lidoX1; x += 6) plane(3, 0.15, line, x, -0.03, TOWN.lidoZ, town);
  plane(lidoLen, TOWN.lidoZ - LIDO_W / 2 - shop.frontZ, walk, lidoMid, -0.005, (shop.frontZ + TOWN.lidoZ - LIDO_W / 2) / 2, town);
  plane(lidoLen, 4, walk, lidoMid, -0.005, TOWN.lidoZ + LIDO_W / 2 + 2, town);

  // cross streets
  const southTop = TOWN.lidoZ + LIDO_W / 2;
  for (const s of SOUTH_STREETS) {
    const z0 = s.north ? TOWN.north - ROAD_W / 2 : southTop, z1 = TOWN.south + ROAD_W / 2;
    plane(ROAD_W, z1 - z0, asphalt, s.x, -0.035, (z0 + z1) / 2, town);
    streetSign(s.name, s.x + ROAD_W / 2 + 0.6, southTop + 2.5, town);
  }
  for (const [name, z] of [['Beach St', TOWN.south], ['Bayside Dr', TOWN.north]]) {
    plane(TOWN.east - TOWN.west + ROAD_W, ROAD_W, asphalt, (TOWN.east + TOWN.west) / 2, -0.035, z, town);
    streetSign(name, TOWN.west + ROAD_W, z - ROAD_W / 2 - 0.8, town);
  }
  streetSign('Lido Blvd', 10, shop.frontZ + 4.2, town);

  // buildings: instanced boxes (bodies) + pyramid roofs, each with a collider
  const bodies = [], roofs = [];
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
  for (const [a, b] of [[TOWN.west + ROAD_W / 2 + 1, shop.x0 - 0.5], [shop.x1 + 0.5, TOWN.east - ROAD_W / 2 - 1]]) {
    for (let x = a; x + 8 <= b; x += 11) addBuilding(x, x + 10, shop.frontZ - 12, shop.frontZ, 3.8 + (i % 3) * 0.6, pick(SHOPS, i++), false);
  }
  // behind the shops, houses up to Bayside Dr
  for (let z = shop.frontZ - 26; z > TOWN.north + ROAD_W / 2 + 4; z -= 14) {
    for (let x = TOWN.west + ROAD_W / 2 + 2; x + 9 < TOWN.east - ROAD_W / 2 - 1; x += 13) {
      addBuilding(x, x + 9, z - 10, z, 5 + (i % 2), pick(HOUSES, i++));
    }
  }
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
  const bodyMesh = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.9 }), bodies.length);
  const m = new THREE.Matrix4(), col = new THREE.Color();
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

  // the edges of where you can walk
  const pad = ROAD_W / 2 + 1;
  colliders.push({ x0: TOWN.west - pad - 5, x1: TOWN.west - pad, z0: TOWN.north - 50, z1: TOWN.south + 50 });
  colliders.push({ x0: TOWN.east + pad, x1: TOWN.east + pad + 5, z0: TOWN.north - 50, z1: TOWN.south + 50 });
  colliders.push({ x0: TOWN.west - 50, x1: TOWN.east + 50, z0: TOWN.north - pad - 5, z1: TOWN.north - pad });
  colliders.push({ x0: TOWN.west - 50, x1: TOWN.east + 50, z0: TOWN.south + pad, z1: TOWN.south + pad + 5 });

  scene.fog = new THREE.Fog('#9fd0f2', 60, 230);
  return town;
}
