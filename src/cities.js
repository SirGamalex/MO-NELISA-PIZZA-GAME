// Opening MO'NELISA in big US cities (Gama's idea). From the end-of-day screen or the pause menu,
// open a location in a city. Every location you own earns money each day (a made-up manager runs
// it). You can also choose to work a day at one of them: the shop is the same, but the street
// outside becomes a city block with towers, and more customers come in. Point Lookout stays home:
// on days you're away, a manager runs it for you. Buildings and managers are generic.
import * as THREE from 'three';
import { askingPrice, offerAmounts, makeOffer, walkedAway, lastWords } from './haggle.js';
import { money } from './data.js';
import { textSignTexture } from './textures.js';
import { ROOM, DINING, PATIO } from './room.js';

export const CITIES = [
  { id: 'nyc', name: 'New York City', price: 25000, income: 260 },
  { id: 'boston', name: 'Boston', price: 26500, income: 275 },
  { id: 'philly', name: 'Philadelphia', price: 28000, income: 290 },
  { id: 'chicago', name: 'Chicago', price: 30000, income: 310 },
  { id: 'miami', name: 'Miami', price: 32000, income: 330 },
  { id: 'dc', name: 'Washington, D.C.', price: 34000, income: 350 },
  { id: 'vegas', name: 'Las Vegas', price: 35500, income: 365 },
  { id: 'la', name: 'Los Angeles', price: 37000, income: 380 },
];
const HOME_MANAGER = 200;
export const UPGRADES = [
  { id: 'merch', name: "MO'NELISA merch", price: 10000, info: 'A merch rack by the front window. Happy customers sometimes buy a T-shirt, hat, mug or hoodie ($15 to $45).' },
];
export const city = (id) => CITIES.find((c) => c.id === id);

export class Cities {
  constructor(game, townGroup) {
    this.game = game;
    this.town = townGroup;
    this.group = new THREE.Group();
    this.group.visible = false;
    game.scene.add(this.group);
    this.buildCity();
    // invisible fence that keeps you on your own block while you're in a city
    const fence = [
      { x0: ROOM.minX - 0.8, x1: ROOM.minX - 0.5, z0: ROOM.maxZ, z1: ROOM.maxZ + 6 },
      { x0: PATIO.x1 + 0.4, x1: PATIO.x1 + 0.7, z0: ROOM.minZ, z1: ROOM.maxZ + 6 },
      { x0: ROOM.minX - 0.8, x1: PATIO.x1 + 0.7, z0: ROOM.maxZ + 5.2, z1: ROOM.maxZ + 5.5 },
    ];
    for (const f of fence) game.room.colliders.push({ ...f, off: () => !this.away });
    this.panel = this.makePanel();
  }

  get location() { return this.game.save?.location || 'home'; }
  get away() { return this.location !== 'home'; }
  owns(id) { return (this.game.save?.cities || []).includes(id); }
  get customerBoost() { return this.away ? 1.25 : 1; }

  dailyIncome() {
    const lines = [];
    for (const id of this.game.save?.cities || []) if (id !== this.location) lines.push([`${city(id).name} location`, city(id).income]);
    if (this.away) lines.push(["Point Lookout (manager ran it)", HOME_MANAGER]);
    return lines;
  }

  // a generic downtown block: towers on every side, a wide avenue out front, yellow cabs
  buildCity() {
    const g = this.group;
    const std = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), std('#8d8a84'));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.045, 0);
    g.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 14), std('#3c3d40'));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.03, ROOM.maxZ + 13);
    g.add(road);
    for (const dz of [-0.15, 0.15]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(400, 0.1), std('#e8d35a'));
      l.rotation.x = -Math.PI / 2;
      l.position.set(0, -0.02, ROOM.maxZ + 13 + dz);
      g.add(l);
    }
    const side = new THREE.Mesh(new THREE.PlaneGeometry(400, 6), std('#c9c3b8'));
    side.rotation.x = -Math.PI / 2;
    side.position.set(0, -0.01, ROOM.maxZ + 3.2);
    g.add(side);
    // towers (instanced), leaving the shop's own block clear
    const towers = [];
    const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const add = (x, z, w, d) => towers.push({ x, z, w, d, h: 12 + rnd() * 55 });
    for (let x = -90; x < 90; x += 14) { add(x, ROOM.maxZ + 30, 12, 12); add(x, ROOM.maxZ + 46, 12, 12); }
    for (let x = -90; x < 90; x += 14) for (const z of [-30, -46, -62]) add(x, z, 12, 12);
    for (let x = ROOM.minX - 13; x > -90; x -= 13) add(x, ROOM.maxZ - 7, 12, 14);
    for (let x = DINING.x1 + 9; x < 90; x += 13) add(x, ROOM.maxZ - 7, 12, 14);
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 });
    const inst = new THREE.InstancedMesh(geo, mat, towers.length);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    const shades = ['#6f7d8c', '#8b98a6', '#a9a39a', '#5d6670', '#b9c2c9', '#7a6a5a', '#4f5964'];
    towers.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, t.h / 2, t.z), new THREE.Quaternion(), new THREE.Vector3(t.w, t.h, t.d));
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, col.set(shades[i % shades.length]));
    });
    g.add(inst);
    // window bands so the towers read as buildings
    const band = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#2a3542' }), towers.length * 6);
    let k = 0;
    towers.forEach((t) => {
      for (let j = 0; j < 6; j++) {
        const y = 3 + j * (t.h / 6.5);
        m.compose(new THREE.Vector3(t.x, y, t.z), new THREE.Quaternion(), new THREE.Vector3(t.w + 0.05, 0.9, t.d + 0.05));
        band.setMatrixAt(k++, m);
      }
    });
    band.count = k;
    g.add(band);
    // the shop's neighbours on its own block: two mid-rise buildings
    for (const [x0, x1] of [[ROOM.minX - 12.5, ROOM.minX - 0.4], [DINING.x1 + 2.6, DINING.x1 + 8.5]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 14, 16), std('#9a8a7a'));
      b.position.set((x0 + x1) / 2, 7, ROOM.maxZ - 8);
      g.add(b);
    }
    // yellow cabs
    for (const [x, z] of [[-14, ROOM.maxZ + 9], [6, ROOM.maxZ + 17], [22, ROOM.maxZ + 9], [-30, ROOM.maxZ + 17]]) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.3, 1.8), std('#f2c21b'));
      cab.position.set(x, 0.75, z);
      g.add(cab);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 1.6), std('#e0b416'));
      top.position.set(x, 1.65, z);
      g.add(top);
    }
    // the city's name under the MO'NELISA sign
    this.nameSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.nameSign.position.set((ROOM.minX + DINING.x1) / 2, 3.3, ROOM.maxZ + 0.2);
    g.add(this.nameSign);
  }

  // switch the outside between Point Lookout and the city you're working in today
  apply() {
    const c = city(this.location);
    this.group.visible = !!c;
    this.town.visible = !c;
    this.game.shops.group.visible = !c;
    if (c) {
      this.nameSign.material.map?.dispose();
      this.nameSign.material.map = textSignTexture(c.name, null, '#151515', '#ffffff');
      this.nameSign.material.needsUpdate = true;
      this.game.scene.fog.near = 90;
    } else this.game.scene.fog.near = 60;
  }

  makePanel() {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.id = 'cities-panel';
    el.innerHTML = '<div class="panel cities"><h2>Grow MO\'NELISA</h2><p class="cities-cash"></p><div class="cities-list"></div><div class="buttons"><button class="big cities-done">Done</button></div></div>';
    document.body.appendChild(el);
    el.querySelector('.cities-done').addEventListener('click', () => this.close());
    el.querySelector('.cities-list').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.open) this.open(b.dataset.open);
      if (b.dataset.offer) this.offer(b.dataset.city, +b.dataset.offer);
      if (b.dataset.work) this.workAt(b.dataset.work);
      if (b.dataset.upgrade) this.buyUpgrade(b.dataset.upgrade);
    });
    return el;
  }

  render() {
    const s = this.game.save;
    const el = this.panel;
    el.querySelector('.cities-cash').innerHTML = `Bank: <b>${money(s.money)}</b>. Every location you own earns money every day. Pick where you work tomorrow.`;
    const row = (id, name, info, buttons) => `<div class="city-row${this.location === id ? ' here' : ''}"><div><b>${name}</b><br><small>${info}</small></div><div>${buttons}</div></div>`;
    const next = s.nextLocation || this.location;
    const work = (id) => (next === id ? `<span class="here-tag">${this.location === id ? 'working here' : 'going here next'}</span>` : `<button data-work="${id}">Work here next</button>`);
    const ups = UPGRADES.map((u) => row('up-' + u.id, u.name, u.info, (s.upgrades || []).includes(u.id) ? '<span class="here-tag">yours</span>' : `<button data-upgrade="${u.id}" ${s.money < u.price ? 'disabled' : ''}>Buy (${money(u.price)})</button>`));
    el.querySelector('.cities-list').innerHTML = ['<h3>Upgrades</h3>', ...ups, '<h3>Locations</h3>',
      row('home', 'Point Lookout, NY (home)', 'The original MO\'NELISA on Lido Blvd.', work('home')),
      ...CITIES.map((c) => (this.owns(c.id)
        ? row(c.id, c.name, `Yours. Earns ${money(c.income)} a day. Work days here bring 25% more customers.`, work(c.id))
        : this.cityRow(row, c))),
    ].join('');
  }

  // opened from the pause menu or the end-of-day screen: that screen comes back after Done
  show(prev) {
    this.prev = prev;
    if (prev) prev.style.display = 'none';
    this.render();
    this.panel.style.display = 'flex';
  }

  close() {
    this.panel.style.display = 'none';
    if (this.prev) this.prev.style.display = 'flex';
    this.prev = null;
  }

  // a new day: go to wherever you picked
  startDay() {
    const s = this.game.save;
    if (s.nextLocation) { s.location = s.nextLocation; s.nextLocation = null; }
    if (s.location !== 'home' && !this.owns(s.location)) s.location = 'home';
    this.apply();
    this.applyUpgrades();
  }

  // a city you don't own yet: the landlord's asking price, a haggle offer, and what they last said
  cityRow(row, c) {
    const s = this.game.save, key = 'city-' + c.id;
    const ask = askingPrice(s, key, c.price);
    const said = lastWords(s, key);
    const info = `Asking ${money(ask)}${ask < c.price ? ` (was ${money(c.price)})` : ''}. Earns ${money(c.income)} a day.${said ? `<br><i class="owner-says">${said}</i>` : ''}`;
    const offers = walkedAway(s, key) ? '<button disabled>Landlord walked away: tomorrow</button>'
      : offerAmounts(s, key, c.price).slice(-2).map((a) => `<button data-city="${c.id}" data-offer="${a}" ${s.money < a ? 'disabled' : ''}>Offer ${money(a)}</button>`).join(' ');
    return row(c.id, c.name, info, `${offers} <button data-open="${c.id}" ${s.money < ask ? 'disabled' : ''}>Open (${money(ask)})</button>`);
  }

  offer(id, amount) {
    const c = city(id), s = this.game.save;
    if (!c || this.owns(id) || s.money < amount) return;
    const r = makeOffer(s, 'city-' + id, c.price, amount, `The ${c.name} landlord`);
    this.game.persist();
    if (r.deal) this.take(c, amount);
    else { this.game.hud.toast(r.say, 'bad'); this.render(); }
  }

  open(id) {
    const c = city(id), s = this.game.save;
    if (!c || this.owns(id)) return;
    const ask = askingPrice(s, 'city-' + id, c.price);
    if (s.money < ask) return;
    this.take(c, ask);
  }

  take(c, price) {
    const s = this.game.save, id = c.id;
    this.game.addMoney(-price);
    s.cities = [...(s.cities || []), id];
    this.game.persist();
    this.game.hud.toast(`MO'NELISA ${c.name} is open! (paid ${money(price)})`, 'good');
    this.game.audio?.cash();
    this.render();
  }

  buyUpgrade(id) {
    const u = UPGRADES.find((x) => x.id === id), s = this.game.save;
    if (!u || (s.upgrades || []).includes(id) || s.money < u.price) return;
    this.game.addMoney(-u.price);
    s.upgrades = [...(s.upgrades || []), id];
    this.game.persist();
    this.applyUpgrades();
    this.game.hud.toast(`${u.name} is in! ${u.info}`, 'good');
    this.game.audio?.cash();
    this.render();
  }

  applyUpgrades() {
    const r = this.game.room.props.merchRack;
    if (r) r.visible = (this.game.save.upgrades || []).includes('merch');
  }

  // takes effect at the start of the next day
  workAt(id) {
    if (id !== 'home' && !this.owns(id)) return;
    this.game.save.nextLocation = id;
    this.game.persist();
    this.render();
  }
}
