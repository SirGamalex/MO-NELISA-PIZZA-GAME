// Kids' drawings (Gama's idea): now and then a kid comes in with a drawing and asks if they can
// pin it on the board by the front door. Look at them and press E (A) to say yes; it goes up on
// the board and stays there (saved). Ignore them and they leave a bit sad. Kids and drawings are
// generic and made up.
import * as THREE from 'three';
import { ROOM } from './room.js';
import { stepNpc } from './customers.js';

export const BOARD = { x: ROOM.maxX - 0.03, z: 1.75, y: 1.8, w: 1.3, h: 1.05 };
const MAX_ON_BOARD = 12; // 4 x 3
const ASK_SPOT = new THREE.Vector3(1.05, 0, 1.35); // by the board, just inside the door
const IN_DOOR = new THREE.Vector3(1.4, 0, ROOM.maxZ - 0.7);
const OUT_DOOR = new THREE.Vector3(1.4, 0, ROOM.maxZ + 0.8);
const GATE = new THREE.Vector3(1.5, 0, ROOM.maxZ + 3.3);
const ASKS = ['Can I put my drawing on your board?', 'I drew this for you! Can it go on the wall?', 'Look! I made a pizza picture. Can you hang it up?', 'My mom said I could ask... can my drawing go up?'];
const THANKS = ['Yay! Thank you!!', 'Best pizza place EVER!', 'Mom, look, it\'s on the wall!', 'Thank you! I\'ll draw another one!'];
const SAD = ['Aww... okay.', 'Maybe next time...', 'Nobody looked at my drawing.'];
const pick = (a) => a[(Math.random() * a.length) | 0];

// a seeded little random generator, so a saved drawing always looks the same
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// draw a kid's crayon picture on a canvas (made up: sun, house or pizza, stick people, words)
export function drawingTexture(seed) {
  const r = rng(seed);
  const c = document.createElement('canvas');
  c.width = 160; c.height = 120;
  const g = c.getContext('2d');
  g.fillStyle = ['#fffdf5', '#fff6d8', '#eef6ff', '#fff0f0'][(r() * 4) | 0];
  g.fillRect(0, 0, 160, 120);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const crayons = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#3a86ff', '#8338ec', '#2b2d42', '#52b788', '#ff70a6'];
  const crayon = () => crayons[(r() * crayons.length) | 0];
  const wobble = (pts, col, w = 3) => {
    g.strokeStyle = col; g.lineWidth = w; g.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + (r() - 0.5) * 3, jy = y + (r() - 0.5) * 3; if (i) g.lineTo(jx, jy); else g.moveTo(jx, jy); });
    g.stroke();
  };
  // grass and sky
  wobble(Array.from({ length: 12 }, (_, i) => [i * 15, 108 + (i % 2) * 3]), '#52b788', 4);
  // sun in a corner
  const sx = r() < 0.5 ? 22 : 138;
  g.fillStyle = '#fcbf49'; g.beginPath(); g.arc(sx, 20, 11, 0, Math.PI * 2); g.fill();
  for (let a = 0; a < 8; a++) wobble([[sx + Math.cos(a) * 14, 20 + Math.sin(a) * 14], [sx + Math.cos(a) * 21, 20 + Math.sin(a) * 21]], '#f77f00', 2);
  // the big thing: a pizza slice, a pizza shop, or a whole pie
  const kind = (r() * 3) | 0;
  if (kind === 0) {
    g.fillStyle = '#f4c95d'; g.beginPath(); g.moveTo(55, 35); g.lineTo(105, 35); g.lineTo(80, 100); g.closePath(); g.fill();
    wobble([[55, 35], [105, 35], [80, 100], [55, 35]], '#b5651d', 3);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#d62828'; g.beginPath(); g.arc(68 + r() * 24, 45 + r() * 30, 4, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 1) {
    g.fillStyle = '#ffffff'; g.fillRect(45, 50, 70, 50);
    wobble([[45, 50], [115, 50], [115, 100], [45, 100], [45, 50]], '#2b2d42', 2);
    g.fillStyle = '#d62828'; g.fillRect(40, 42, 80, 10); // awning
    wobble([[72, 100], [72, 78], [88, 78], [88, 100]], '#2b2d42', 2);
  } else {
    g.fillStyle = '#f4c95d'; g.beginPath(); g.arc(80, 65, 32, 0, Math.PI * 2); g.fill();
    wobble(Array.from({ length: 21 }, (_, i) => [80 + Math.cos(i * 0.31) * 32, 65 + Math.sin(i * 0.31) * 32]), '#b5651d', 4);
    for (let i = 0; i < 4; i++) wobble([[80 + Math.cos(i * 0.785) * 30, 65 + Math.sin(i * 0.785) * 30], [80 - Math.cos(i * 0.785) * 30, 65 - Math.sin(i * 0.785) * 30]], '#b5651d', 1.5);
    for (let i = 0; i < 6; i++) { g.fillStyle = '#c1121f'; g.beginPath(); g.arc(62 + r() * 36, 48 + r() * 34, 4, 0, Math.PI * 2); g.fill(); }
  }
  // stick people
  const n = 1 + ((r() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const x = 14 + i * 14 + (kind === 1 ? 0 : 110 * (r() < 0.5 ? 0 : 0.9)), col = crayon();
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, 72, 5, 0, Math.PI * 2); g.stroke();
    wobble([[x, 77], [x, 93]], col, 2); wobble([[x - 6, 83], [x + 6, 83]], col, 2);
    wobble([[x - 5, 104], [x, 93], [x + 5, 104]], col, 2);
  }
  // words
  g.fillStyle = crayon(); g.font = 'bold 13px "Comic Sans MS", "Chalkboard", sans-serif';
  g.fillText(['I ♥ PIZZA', 'MO\'NELISA', 'YUM!!', 'BEST PIZZA', 'thank you!'][(r() * 5) | 0], 8 + r() * 30, 116 - (kind === 1 ? 0 : 0));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeKid() {
  const g = new THREE.Group();
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const shirt = ['#ff70a6', '#3a86ff', '#fcbf49', '#52b788', '#8338ec', '#f77f00'][(Math.random() * 6) | 0];
  for (const x of [-0.06, 0.06]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.1), lam('#2b2f3a'));
    l.position.set(x, 0.25, 0);
    l.userData.leg = x;
    g.add(l);
  }
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.42, 8), lam(shirt));
  body.position.y = 0.71;
  g.add(body);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), lam(['#f1d3b6', '#d9a77c', '#b07a52', '#7d5236'][(Math.random() * 4) | 0]));
  head.position.y = 1.04;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.115, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(['#1a1209', '#8a5a2b', '#c9a15a'][(Math.random() * 3) | 0]));
  hair.position.y = 1.06;
  g.add(hair);
  return g;
}

export class Kids {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.board = new THREE.Group();
    game.scene.add(this.board);
    this.timer = 0;
    this.today = 0;
  }

  // pin every saved drawing on the board (newest ones; the oldest come down when it's full)
  layoutBoard() {
    for (const m of [...this.board.children]) { m.material.map?.dispose(); m.removeFromParent(); }
    const saved = this.game.save.drawings || [];
    saved.slice(-MAX_ON_BOARD).forEach((seed, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.21), new THREE.MeshBasicMaterial({ map: drawingTexture(seed) }));
      m.position.set(BOARD.x - 0.025, BOARD.y + 0.3 - row * 0.29, BOARD.z - 0.47 + col * 0.31);
      m.rotation.set(0, -Math.PI / 2, (((seed >> 3) % 7) - 3) * 0.02);
      this.board.add(m);
    });
  }

  reset() {
    for (const k of this.list) k.group.removeFromParent();
    this.list = [];
    this.timer = 40 + Math.random() * 60;
    this.today = 0;
    this.layoutBoard();
  }

  spawn() {
    const g = makeKid();
    const seed = (Math.random() * 1e9) | 0;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.21), new THREE.MeshBasicMaterial({ map: drawingTexture(seed), side: THREE.DoubleSide }));
    pic.position.set(0, 0.85, 0.2);
    g.add(pic);
    g.position.set(Math.random() < 0.5 ? -11 : 11, 0, ROOM.maxZ + 3.4);
    this.game.scene.add(g);
    const k = { kind: 'kid', group: g, seed, pic, state: 'coming', target: GATE.clone(), path: [OUT_DOOR.clone(), IN_DOOR.clone(), ASK_SPOT.clone()], t: 0, waitT: 0 };
    this.list.push(k);
    this.today++;
    return k;
  }

  // the kid you're looking at, close enough to talk to
  find() {
    const cam = this.game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    let best = null, bestAng = 0.5;
    for (const k of this.list) {
      if (k.state !== 'asking') continue;
      const to = k.group.position.clone().setY(0.9).sub(cam.position);
      if (Math.hypot(to.x, to.z) > 2.0) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = k; }
    }
    return best;
  }

  // say yes: the drawing goes up on the board (and a happy parent leaves a couple of dollars)
  accept(k) {
    if (!k || k.state !== 'asking') return;
    const g = this.game;
    g.save.drawings = [...(g.save.drawings || []), k.seed].slice(-40);
    g.persist?.();
    this.layoutBoard();
    k.pic.visible = false;
    g.talk.say(k, pick(THANKS), 3);
    g.addMoney(2);
    g.hud.toast('Their drawing is up on the board! (+$2 from a happy parent)', 'good');
    g.audio?.cash();
    this.leave(k);
  }

  leave(k) {
    k.state = 'leaving';
    k.target = IN_DOOR.clone().setX(1.7);
    k.path = [OUT_DOOR.clone().setX(1.7), GATE.clone().setX(1.7), new THREE.Vector3(Math.random() < 0.5 ? -11 : 11, 0, ROOM.maxZ + 3.4)];
  }

  update(dt, others = []) {
    const g = this.game;
    if (!g.orders.dayOver && this.today < 3) {
      this.timer -= dt;
      if (this.timer <= 0 && !this.list.length) { this.spawn(); this.timer = 90 + Math.random() * 90; }
    }
    for (const k of [...this.list]) {
      k.t += dt;
      const p = k.group.position;
      const to = k.target.clone().sub(p).setY(0);
      const dist = to.length();
      if (dist <= 0.05 && k.path.length) { k.target = k.path.shift(); continue; }
      const walking = dist > 0.05;
      if (walking) {
        to.normalize();
        stepNpc(k, p, to, Math.min(dist, dt * 1.2), others, dt);
        k.group.rotation.y = Math.atan2(to.x, to.z);
      } else if (k.state === 'coming') {
        k.state = 'asking';
        g.talk.say(k, pick(ASKS), 4);
      } else if (k.state === 'asking') {
        // face you, hold the drawing up, ask again now and then
        const cp = g.bodyPos;
        k.group.rotation.y = Math.atan2(cp.x - p.x, cp.z - p.z);
        k.waitT += dt;
        if (k.waitT > 12 && Math.floor(k.waitT) % 12 === 0 && Math.floor(k.waitT - dt) % 12 !== 0) g.talk.say(k, pick(ASKS), 3.5);
        if (k.waitT > 45) { g.talk.say(k, pick(SAD), 3); this.leave(k); }
      } else if (k.state === 'leaving') {
        k.group.removeFromParent();
        this.list.splice(this.list.indexOf(k), 1);
        continue;
      }
      k.group.children.forEach((m) => { if (m.userData.leg !== undefined) m.rotation.x = walking ? Math.sin(k.t * 10 + m.userData.leg * 40) * 0.5 : 0; });
    }
  }
}
