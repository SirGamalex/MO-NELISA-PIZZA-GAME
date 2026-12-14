// Neighbour shops you can buy (Gama's idea). The shops next to MO'NELISA, the brick building across
// Bellmore Ave and the little white shop across Lido Blvd are empty storefronts with a FOR SALE
// sign inside. Walk in, look at the sign and press E (A) to see the price and what it would add.
// Bought shops become part of the business (MO'NELISA stays the heart of it): they get the red
// awning and a MO'NELISA sign, and each one helps in its own way. Buildings are generic.
import * as THREE from 'three';
import { textSignTexture } from './textures.js';
import { money } from './data.js';

export const PROPERTIES = {
  lavender: { name: 'The lavender shop next door', price: 500, becomes: "MO'NELISA Gelato", perk: 'Customers add dessert: +$1.50 on every pie and knots order.' },
  beige: { name: 'The beige shop with the umbrellas', price: 800, becomes: "MO'NELISA Cafe", perk: 'Sidewalk cafe: about 10% more customers, plus $20 a day from coffee.' },
  blue: { name: 'The little light blue shop', price: 1000, becomes: "MO'NELISA Delivery", perk: 'Delivery drivers: +$35 at the end of every day.' },
  white: { name: 'The white shop across Lido Blvd', price: 1200, becomes: "MO'NELISA Pizza School", perk: 'Your pizza school makes the shop famous: customers wait 20% longer.' },
  brick: { name: 'The brick building across Bellmore Ave', price: 1600, becomes: "MO'NELISA Catering Hall", perk: 'Parties and catering: +$60 at the end of every day.' },
};

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

export class Shops {
  constructor(game, lots) {
    this.game = game;
    this.lots = lots.filter((l) => PROPERTIES[l.id]);
    this.group = new THREE.Group();
    game.scene.add(this.group);
    for (const lot of this.lots) this.buildShell(lot);
    this.panel = this.makePanel();
  }

  owns(id) {
    return (this.game.save?.owned || []).includes(id);
  }

  // perks used by the rest of the game
  get dessertBonus() { return this.owns('lavender') ? 1.5 : 0; }
  get customerBoost() { return this.owns('beige') ? 1.1 : 1; }
  get patienceBoost() { return this.owns('white') ? 1.2 : 1; }
  dailyIncome() {
    const lines = [];
    if (this.owns('beige')) lines.push(['Cafe coffee', 20]);
    if (this.owns('blue')) lines.push(['Delivery', 35]);
    if (this.owns('brick')) lines.push(['Catering', 60]);
    return lines;
  }

  // a hollow storefront: walls with a glass door and windows, a floor, a light and a sign inside
  buildShell(lot) {
    const g = new THREE.Group();
    this.group.add(g);
    lot.group = g;
    const cols = this.game.room.colliders;
    const south = lot.face === 'south';
    const fz = south ? lot.z1 : lot.z0, bz = south ? lot.z0 : lot.z1, s = south ? 1 : -1; // s: outward
    const mx = (lot.x0 + lot.x1) / 2, mz = (lot.z0 + lot.z1) / 2, W = lot.x1 - lot.x0, D = lot.z1 - lot.z0, H = lot.h, T = 0.15;
    const wall = std({ color: lot.color });
    const inner = std({ color: '#efe9de' });
    // back and sides
    box(W, H, T, wall, mx, H / 2, bz, g);
    box(T, H, D, wall, lot.x0, H / 2, mz, g);
    box(T, H, D, wall, lot.x1, H / 2, mz, g);
    cols.push({ x0: lot.x0 - 0.1, x1: lot.x1 + 0.1, z0: bz - 0.1, z1: bz + 0.1 });
    cols.push({ x0: lot.x0 - 0.1, x1: lot.x0 + 0.1, z0: lot.z0, z1: lot.z1 });
    cols.push({ x0: lot.x1 - 0.1, x1: lot.x1 + 0.1, z0: lot.z0, z1: lot.z1 });
    // inside faces (lighter)
    const iw = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.4, H), inner);
    iw.position.set(mx, H / 2, bz + s * 0.08);
    if (!south) iw.rotation.y = Math.PI;
    g.add(iw);
    // front: door in the middle, glass on both sides, a band above
    const door0 = mx - 0.65, door1 = mx + 0.65;
    const glass = new THREE.MeshStandardMaterial({ color: '#a9d6f0', transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide });
    for (const [a, b] of [[lot.x0, door0], [door1, lot.x1]]) {
      box(b - a, 0.9, T, wall, (a + b) / 2, 0.45, fz, g);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(b - a - 0.2, 1.4), glass);
      gl.position.set((a + b) / 2, 1.6, fz);
      g.add(gl);
      cols.push({ x0: a, x1: b, z0: fz - 0.1, z1: fz + 0.1 });
    }
    box(W, H - 2.3, T, wall, mx, 2.3 + (H - 2.3) / 2, fz, g);
    for (const x of [door0, door1]) box(0.08, 2.3, 0.18, std({ color: '#222' }), x, 1.15, fz, g);
    // floor, ceiling, light
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, D - 0.2), std({ color: '#b9a88e' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(mx, 0.01, mz);
    g.add(floor);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.12, D + 0.3), std({ color: '#8a8a86' }));
    roof.position.set(mx, H + 0.06, mz);
    g.add(roof);
    const light = new THREE.PointLight('#fff1d8', 0.9, Math.max(W, D) + 2, 1.5);
    light.position.set(mx, H - 0.4, mz);
    g.add(light);
    // a counter at the back with the sign above it
    const counterZ = bz + s * 1.0;
    box(Math.min(4, W - 2), 1.0, 0.6, std({ color: '#6a5040' }), mx, 0.5, counterZ, g);
    cols.push({ x0: mx - Math.min(4, W - 2) / 2, x1: mx + Math.min(4, W - 2) / 2, z0: counterZ - 0.3, z1: counterZ + 0.3 });
    lot.sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.75), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    lot.sign.position.set(mx, 1.9, bz + s * 0.1);
    if (!south) lot.sign.rotation.y = Math.PI;
    g.add(lot.sign);
    lot.signPos = new THREE.Vector3(mx, 1.5, counterZ + s * 0.4);
    // outside: a sign band over the door, and an awning once it's ours
    lot.front = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(5, W - 1), 0.6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    lot.front.position.set(mx, 2.75, fz + s * 0.09);
    if (!south) lot.front.rotation.y = Math.PI;
    g.add(lot.front);
    lot.awning = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, 1.4), std({ color: '#c42a22', side: THREE.DoubleSide }));
    lot.awning.position.set(mx, 2.45, fz + s * 0.65);
    lot.awning.rotation.x = -Math.PI / 2 + s * 0.25;
    g.add(lot.awning);
    lot.extras = new THREE.Group(); // tables etc. once it's ours
    g.add(lot.extras);
    this.dress(lot);
  }

  // signs and decorations for "for sale" or "ours"
  dress(lot) {
    const p = PROPERTIES[lot.id];
    const ours = this.owns(lot.id);
    const swap = (mesh, tex) => { mesh.material.map?.dispose(); mesh.material.map = tex; mesh.material.needsUpdate = true; };
    swap(lot.sign, ours ? textSignTexture(p.becomes.replace("MO'NELISA ", ''), "part of MO'NELISA", '#151515', '#ffffff') : textSignTexture('FOR SALE', `${money(p.price)} · press E`, '#c41e1e', '#ffffff'));
    swap(lot.front, ours ? textSignTexture(p.becomes, null, '#151515', '#ffffff') : textSignTexture('FOR SALE', 'empty storefront', '#ffffff', '#c41e1e'));
    lot.awning.visible = ours;
    for (const m of [...lot.extras.children]) m.removeFromParent();
    if (!ours) return;
    // a couple of red-checked tables so it looks open
    const south = lot.face === 'south';
    const fz = south ? lot.z1 : lot.z0, s = south ? 1 : -1;
    const top = std({ color: '#c42a22' }), leg = std({ color: '#222' });
    for (const dx of [-2.2, 2.2]) {
      const x = (lot.x0 + lot.x1) / 2 + dx, z = fz - s * 2.4;
      box(0.8, 0.04, 0.8, top, x, 0.76, z, lot.extras);
      box(0.06, 0.74, 0.06, leg, x, 0.37, z, lot.extras);
      for (const cz of [-0.6, 0.6]) box(0.4, 0.45, 0.4, leg, x, 0.23, z + cz, lot.extras);
    }
  }

  // the FOR SALE sign you're looking at, from inside the shop
  find() {
    const cam = this.game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    let best = null, bestAng = 0.6;
    for (const lot of this.lots) {
      const to = lot.signPos.clone().sub(cam.position);
      if (Math.hypot(to.x, to.z) > 3.2) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = lot; }
    }
    return best;
  }

  makePanel() {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.id = 'shop-panel';
    el.innerHTML = '<div class="panel"><h2></h2><p class="shop-perk"></p><p class="shop-price"></p><div class="buttons"><button class="big shop-buy">Buy it</button><button class="shop-close">Leave it</button></div></div>';
    document.body.appendChild(el);
    el.querySelector('.shop-buy').addEventListener('click', () => this.buy());
    el.querySelector('.shop-close').addEventListener('click', () => this.close());
    return el;
  }

  open(lot) {
    const g = this.game;
    const p = PROPERTIES[lot.id];
    this.current = lot;
    const ours = this.owns(lot.id);
    const el = this.panel;
    el.querySelector('h2').textContent = ours ? p.becomes : p.name;
    el.querySelector('.shop-perk').textContent = ours ? `It's yours. ${p.perk}` : `For sale. Buy it and it becomes ${p.becomes}. ${p.perk}`;
    el.querySelector('.shop-price').innerHTML = ours ? '' : `Price: <b>${money(p.price)}</b> · you have <b>${money(g.save.money)}</b>`;
    const buy = el.querySelector('.shop-buy');
    buy.style.display = ours ? 'none' : '';
    buy.disabled = g.save.money < p.price;
    buy.textContent = buy.disabled ? `Need ${money(p.price - g.save.money)} more` : `Buy it for ${money(p.price)}`;
    el.querySelector('.shop-close').textContent = ours ? 'Close' : 'Leave it';
    el.style.display = 'flex';
    g.mode = 'shop';
    g.player.unlock();
  }

  buy() {
    const g = this.game;
    const lot = this.current;
    if (!lot || this.owns(lot.id)) return this.close();
    const p = PROPERTIES[lot.id];
    if (g.save.money < p.price) return;
    g.addMoney(-p.price);
    g.save.owned = [...(g.save.owned || []), lot.id];
    g.persist();
    this.dress(lot);
    g.hud.toast(`You bought it! Welcome to ${p.becomes}. ${p.perk}`, 'good');
    g.audio?.cash();
    this.close();
  }

  close() {
    this.panel.style.display = 'none';
    this.current = null;
    if (this.game.mode === 'shop') {
      this.game.mode = 'walk';
      this.game.player.lock();
    }
  }

  // after loading a different save
  refresh() {
    for (const lot of this.lots) this.dress(lot);
  }
}
