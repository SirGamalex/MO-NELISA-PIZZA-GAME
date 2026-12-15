// Neighbour shops you can buy (Gama's idea). The shops next to MO'NELISA, the brick building across
// Bellmore Ave and the little white shop across Lido Blvd are empty storefronts with a FOR SALE
// sign inside. Walk in, look at the sign and press E (A) to see the price and what it would add.
// Bought shops become part of the business (MO'NELISA stays the heart of it): they get the red
// awning and a MO'NELISA sign, and each one helps in its own way. Buildings are generic.
import * as THREE from 'three';
import { textSignTexture } from './textures.js';
import { askingPrice, offerAmounts, makeOffer, walkedAway, lastWords } from './haggle.js';
import { BRANCH_WAGE } from './branches.js';
import { defaultTables, clampTable, chairOffsets } from './tables.js';
import { money } from './data.js';

export const PROPERTIES = {
  lavender: { name: 'The lavender shop next door', price: 1000, becomes: "MO'NELISA Gelato", perk: 'Customers add dessert: +$3 on every pie and knots order.' },
  beige: { name: 'The beige shop with the umbrellas', price: 1500, becomes: "MO'NELISA Cafe", perk: 'Sidewalk cafe: about 10% more customers, plus $50 a day from coffee.' },
  blue: { name: 'The little light blue shop', price: 2000, becomes: "MO'NELISA Delivery", perk: 'Delivery drivers: +$70 at the end of every day.' },
  white: { name: 'The white shop across Lido Blvd', price: 2500, becomes: "MO'NELISA Pizza School", perk: 'Your pizza school makes the shop famous: customers wait 20% longer.' },
  brick: { name: 'The brick building across Bellmore Ave', price: 3500, becomes: "MO'NELISA Catering Hall", perk: 'Parties and catering: +$120 at the end of every day.' },
};

// working businesses nearby (made-up versions, no real names): walk in, buy their stuff, or make
// the owner an offer for the whole place. Bought ones keep running and pay you every day.
export const BUSINESSES = {
  clambar: { name: 'Dockside Clam Bar', kind: 'Seafood restaurant', price: 5000, income: 160, sign: '#1f4e79',
    items: [{ id: 'lunch', label: 'Fried clam lunch', price: 12, buff: 'speed', say: 'You feel great: you walk faster today.' }, { id: 'chowder', label: 'Chowder for the crew', price: 30, buff: 'crew', say: 'Your workers are happy: they work faster today.' }] },
  pharmacy: { name: 'Seaside Pharmacy', kind: 'Pharmacy', price: 4250, income: 140, sign: '#2e7d4f',
    items: [{ id: 'energy', label: 'Energy drink', price: 5, buff: 'speed', say: 'Wired! You walk faster today.' }, { id: 'kit', label: 'First-aid kit for the kitchen', price: 25, buff: 'patience', say: 'The shop feels safer: customers wait a little longer today.' }] },
  library: { name: 'Seaside Library', kind: 'Public library', price: 3500, income: 110, sign: '#6b4c2e',
    items: [{ id: 'book', label: 'Borrow a pizza history book (free)', price: 0, buff: 'tips', say: 'You tell customers pizza stories: +10% tips today.' }, { id: 'sale', label: 'Used-book sale cookbook', price: 8, buff: 'tips', say: 'New ideas: +10% tips today.' }] },
};
// today's boosts from things you bought next door
export const BUFFS = { speed: 1.25, crew: 1.2, patience: 1.1, tips: 1.1 };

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
    this.lots = lots.filter((l) => PROPERTIES[l.id] || BUSINESSES[l.id]);
    for (const l of this.lots) l.where = 'home';
    this.buffs = {};
    this.group = new THREE.Group();
    game.scene.add(this.group);
    for (const lot of this.lots) this.buildShell(lot);
    this.panel = this.makePanel();
  }

  owns(id) {
    return (this.game.save?.owned || []).includes(id);
  }

  // perks used by the rest of the game
  get dessertBonus() { return this.owns('lavender') ? 3 : 0; }
  get customerBoost() { return this.owns('beige') ? 1.1 : 1; }
  get patienceBoost() { return (this.owns('white') ? 1.2 : 1) * (this.buffs.patience ? BUFFS.patience : 1); }
  get speedBoost() { return this.buffs.speed ? BUFFS.speed : 1; }
  get crewBoost() { return this.buffs.crew ? BUFFS.crew : 1; }
  get tipBoost() { return this.buffs.tips ? BUFFS.tips : 1; }
  dailyIncome() {
    const lines = [];
    for (const [id, b] of Object.entries(BUSINESSES)) if (this.owns(id)) lines.push([b.name, b.income]);
    if (this.owns('beige')) lines.push(['Cafe coffee', 50]);
    if (this.owns('blue')) lines.push(['Delivery', 70]);
    if (this.owns('brick')) lines.push(['Catering', 120]);
    for (const lot of this.lots) { const p = PROPERTIES[lot.id]; if (lot.where !== 'home' && p?.income && this.owns(lot.id)) lines.push([p.becomes, p.income]); }
    return lines;
  }

  // a hollow storefront: walls with a glass door and windows, a floor, a light and a sign inside
  // storefronts in the little town next to a big city (built by cities.js): same rules as Point Lookout's
  addLots(lots, parent, defs) {
    Object.assign(PROPERTIES, defs);
    for (const lot of lots) { this.lots.push(lot); this.buildShell(lot, parent); }
  }

  here(lot) { return lot.where === (this.game.save?.location || 'home'); }

  buildShell(lot, parent = this.group) {
    const g = new THREE.Group();
    parent.add(g);
    lot.group = g;
    // walls only block you in the place this shop is (Point Lookout or the town by a city)
    const cols = { push: (c) => this.game.room.colliders.push({ ...c, off: () => !this.here(lot) }) };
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
    if (BUSINESSES[lot.id]) return this.dressBusiness(lot);
    const p = PROPERTIES[lot.id];
    const ours = this.owns(lot.id);
    const swap = (mesh, tex) => { mesh.material.map?.dispose(); mesh.material.map = tex; mesh.material.needsUpdate = true; };
    swap(lot.sign, ours ? textSignTexture(p.becomes.replace("MO'NELISA ", ''), "part of MO'NELISA", '#151515', '#ffffff') : textSignTexture('FOR SALE', `${money(p.price)} · press E`, '#c41e1e', '#ffffff'));
    swap(lot.front, ours ? textSignTexture(p.becomes, null, '#151515', '#ffffff') : textSignTexture('FOR SALE', 'empty storefront', '#ffffff', '#c41e1e'));
    lot.awning.visible = ours;
    for (const m of [...lot.extras.children]) m.removeFromParent();
    if (!ours) return;
    this.placeTables(lot);
  }

  // red-topped tables wherever you arranged them (end-of-day screen), or two by default
  placeTables(lot) {
    if (!lot.tables) { lot.tables = new THREE.Group(); lot.group.add(lot.tables); }
    for (const m of [...lot.tables.children]) m.removeFromParent();
    lot.tableSpots = [];
    if (!this.owns(lot.id)) return;
    const south = lot.face === 'south';
    const fz = south ? lot.z1 : lot.z0, s = south ? 1 : -1, mx = (lot.x0 + lot.x1) / 2;
    const top = std({ color: '#c42a22' }), leg = std({ color: '#222' });
    for (const t0 of this.game.save?.layouts?.[lot.id] ?? defaultTables(lot.id)) {
      const t = clampTable(lot, t0);
      const x = mx + t.dx * s, z = fz - s * t.d;
      box(0.8, 0.04, 0.8, top, x, 0.76, z, lot.tables);
      box(0.06, 0.74, 0.06, leg, x, 0.37, z, lot.tables);
      // chairs follow the table's turn (plan dx/d -> world x/z)
      const chairs = chairOffsets(t.rot).map(([cx, cd]) => ({ x: x + cx * s, z: z - s * cd }));
      for (const c of chairs) box(0.4, 0.45, 0.4, leg, c.x, 0.23, c.z, lot.tables);
      lot.tableSpots.push({ x, z, chairs });
    }
  }

  // a working business: its sign, shelves of stuff and the owner behind the counter
  dressBusiness(lot) {
    const b = BUSINESSES[lot.id];
    const ours = this.owns(lot.id);
    const swap = (mesh, tex) => { mesh.material.map?.dispose(); mesh.material.map = tex; mesh.material.needsUpdate = true; };
    swap(lot.front, textSignTexture(b.name, ours ? "a MO'NELISA business" : b.kind, b.sign, '#ffffff'));
    swap(lot.sign, textSignTexture(ours ? 'Yours!' : 'OPEN', ours ? `earns ${money(b.income)} a day` : 'talk to the owner (E)', b.sign, '#ffffff'));
    lot.awning.visible = ours;
    this.placeTables(lot);
    if (lot.extras.children.length) return;
    const south = lot.face === 'south';
    const fz = south ? lot.z1 : lot.z0, bz = south ? lot.z0 : lot.z1, s = south ? 1 : -1;
    const mx = (lot.x0 + lot.x1) / 2;
    const cols = ['#d62828', '#fcbf49', '#3a86ff', '#52b788', '#8338ec', '#f77f00', '#e9e4d8'];
    // shelves along both side walls
    for (const x of [lot.x0 + 0.5, lot.x1 - 0.5]) {
      for (let z = Math.min(fz, bz) + 2.2; z < Math.max(fz, bz) - 2.4; z += 1.6) {
        box(0.5, 1.9, 1.4, std({ color: '#7a5a40' }), x, 0.95, z, lot.extras);
        for (let y = 0.4; y < 1.9; y += 0.45) for (let k = -0.5; k <= 0.5; k += 0.25) box(0.2, 0.25, 0.18, std({ color: cols[((y * 10 + k * 8) | 0) % cols.length] }), x + (x < mx ? 0.2 : -0.2), y + 0.12, z + k, lot.extras);
        this.game.room.colliders.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.7, z1: z + 0.7 });
      }
    }
    // the owner (made up)
    const owner = new THREE.Group();
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.65, 8), lam(b.sign));
    body.position.y = 1.15; owner.add(body);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), lam('#d9a77c'));
    head.position.y = 1.65; owner.add(head);
    owner.position.set(mx, 0, bz + s * 0.55);
    owner.rotation.y = south ? 0 : Math.PI;
    lot.extras.add(owner);
  }

  promptFor(lot) {
    const b = BUSINESSES[lot.id];
    if (b) return `talk to the owner of ${b.name}`;
    return this.owns(lot.id) ? 'look at your shop' : 'this shop is for sale, take a look';
  }

  // the FOR SALE sign you're looking at, from inside the shop
  find() {
    const cam = this.game.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    let best = null, bestAng = 0.6;
    for (const lot of this.lots) {
      if (!this.here(lot)) continue;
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
    el.innerHTML = '<div class="panel"><h2></h2><p class="shop-perk"></p><p class="shop-price"></p><div class="shop-items buttons"></div><div class="buttons"><button class="big shop-buy">Buy it</button><button class="shop-close">Leave it</button></div></div>';
    el.querySelector('.shop-items').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.item) this.buyItem(b.dataset.item);
      if (b?.dataset.offer) this.offer(+b.dataset.offer);
      if (b?.dataset.crew) { this.game.branches.hire(this.current.id, +b.dataset.crew); this.open(this.current); }
    });
    document.body.appendChild(el);
    el.querySelector('.shop-buy').addEventListener('click', () => this.buy());
    el.querySelector('.shop-close').addEventListener('click', () => this.close());
    return el;
  }

  open(lot) {
    const g = this.game;
    if (BUSINESSES[lot.id]) return this.openBusiness(lot);
    this.panel.querySelector('.shop-items').innerHTML = '';
    const p = PROPERTIES[lot.id];
    this.current = lot;
    const ours = this.owns(lot.id);
    const el = this.panel;
    const ask = askingPrice(g.save, lot.id, p.price);
    el.querySelector('h2').textContent = ours ? p.becomes : p.name;
    el.querySelector('.shop-perk').textContent = ours ? `It's yours. ${p.perk}` : `For sale. Buy it and it becomes ${p.becomes}. ${p.perk}`;
    el.querySelector('.shop-price').innerHTML = ours ? '' : `Asking: <b>${money(ask)}</b>${ask < p.price ? ` <s>${money(p.price)}</s>` : ''} · you have <b>${money(g.save.money)}</b>${this.ownerLine(lot.id)}`;
    this.panel.querySelector('.shop-items').innerHTML = ours ? this.crewButtons(lot.id) : this.haggleButtons(lot.id, p.price);
    const buy = el.querySelector('.shop-buy');
    buy.style.display = ours ? 'none' : '';
    buy.disabled = g.save.money < ask;
    buy.textContent = buy.disabled ? `Need ${money(ask - g.save.money)} more` : `Pay ${money(ask)}`;
    el.querySelector('.shop-close').textContent = ours ? 'Close' : 'Leave it';
    el.style.display = 'flex';
    g.mode = 'shop';
    g.player.unlock();
  }

  openBusiness(lot) {
    const g = this.game, b = BUSINESSES[lot.id], el = this.panel;
    this.current = lot;
    const ours = this.owns(lot.id);
    el.querySelector('h2').textContent = b.name;
    el.querySelector('.shop-perk').textContent = ours ? `It's yours now. It keeps running and pays you ${money(b.income)} at the end of every day.` : `${b.kind}. The owner says hi. Buy something, or make an offer for the whole place (asking ${money(askingPrice(g.save, lot.id, b.price))}, earns ${money(b.income)} a day).`;
    el.querySelector('.shop-price').innerHTML = `You have <b>${money(g.save.money)}</b>${this.ownerLine(lot.id)}`;
    const items = b.items.map((it) => `<button data-item="${it.id}" ${this.buffs[it.buff] || g.save.money < it.price ? 'disabled' : ''}>${it.label}${it.price ? ` (${money(it.price)})` : ''}${this.buffs[it.buff] ? ' ✓' : ''}</button>`);
    const offers = ours ? [this.crewButtons(lot.id)] : [this.haggleButtons(lot.id, b.price, true)];
    el.querySelector('.shop-items').innerHTML = [...items, ...offers].join('');
    el.querySelector('.shop-buy').style.display = 'none';
    el.querySelector('.shop-close').textContent = 'Leave';
    el.style.display = 'flex';
    g.mode = 'shop';
    g.player.unlock();
  }

  buyItem(id) {
    const g = this.game, b = BUSINESSES[this.current?.id];
    const it = b?.items.find((x) => x.id === id);
    if (!it || this.buffs[it.buff] || g.save.money < it.price) return;
    if (it.price) g.addMoney(-it.price);
    this.buffs[it.buff] = true;
    g.hud.toast(`${it.label}: ${it.say}`, 'good');
    this.openBusiness(this.current);
  }

  // haggle buttons: a few offers under the asking price (businesses also get "pay the asking price")
  haggleButtons(key, list, payButton = false) {
    const g = this.game;
    if (walkedAway(g.save, key)) return '<button disabled>The owner walked away: try again tomorrow</button>';
    const ask = askingPrice(g.save, key, list);
    const amounts = offerAmounts(g.save, key, list);
    if (payButton) amounts.push(ask);
    return amounts.map((a) => `<button data-offer="${a}" ${g.save.money < a ? 'disabled' : ''}>${a === ask ? 'Pay' : 'Offer'} ${money(a)}</button>`).join('');
  }

  // hire this shop's own crew (separate from the pizzeria's)
  crewButtons(id) {
    const br = this.game.branches, n = br.crew(id), max = br.maxCrew(id);
    const info = `<p class="crew-line">Crew here: <b>${n}</b> of ${max} ($${BRANCH_WAGE} a day each). ${n ? 'Customers come in and buy stuff all day.' : 'Hire a crew and customers start coming in.'}</p>`;
    return info + `<button data-crew="1" ${n >= max ? 'disabled' : ''}>Hire a worker</button><button data-crew="-1" ${n ? '' : 'disabled'}>Let one go</button>`;
  }

  ownerLine(key) {
    const w = lastWords(this.game.save, key);
    return w ? `<br><i class="owner-says">${w}</i>` : '';
  }

  // make an offer to the owner: deal, counter-offer, or they walk away for the day
  offer(amount) {
    const g = this.game, lot = this.current;
    const b = BUSINESSES[lot?.id], p = PROPERTIES[lot?.id], thing = b || p;
    if (!thing || this.owns(lot.id) || g.save.money < amount) return;
    const r = makeOffer(g.save, lot.id, thing.price, amount, b ? `The owner of ${b.name}` : 'The owner');
    g.persist();
    if (!r.deal) {
      g.hud.toast(r.say, 'bad');
      return this.open(lot);
    }
    this.takeOver(lot, amount);
    if (b) {
      g.hud.toast(`Deal! ${b.name} is yours for ${money(amount)}. It pays you ${money(b.income)} a day.`, 'good');
      this.openBusiness(lot);
    } else {
      g.hud.toast(`Deal at ${money(amount)}! Welcome to ${p.becomes}. ${p.perk}`, 'good');
      this.close();
    }
  }

  takeOver(lot, price) {
    const g = this.game;
    g.addMoney(-price);
    g.save.owned = [...(g.save.owned || []), lot.id];
    g.persist();
    this.dress(lot);
    g.audio?.cash();
  }

  buy() {
    const g = this.game;
    const lot = this.current;
    if (!lot || this.owns(lot.id)) return this.close();
    const p = PROPERTIES[lot.id];
    const ask = askingPrice(g.save, lot.id, p.price);
    if (g.save.money < ask) return;
    this.takeOver(lot, ask);
    g.hud.toast(`You bought it for ${money(ask)}! Welcome to ${p.becomes}. ${p.perk}`, 'good');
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
    this.buffs = {}; // boosts last one day
    for (const lot of this.lots) this.dress(lot);
  }
}
