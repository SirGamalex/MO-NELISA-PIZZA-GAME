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

// Prices follow how expensive each city really is to rent a shop in (New York most, Philadelphia least),
// inside Gama's $37,000 max. crew = the most workers that location can have (bigger city, bigger restaurant).
// town = a little town nearby with storefronts you can buy, like Point Lookout.
export const CITIES = [
  { id: 'philly', name: 'Philadelphia', price: 15000, income: 210, crew: 30, town: 'Collingswood' },
  { id: 'vegas', name: 'Las Vegas', price: 18000, income: 240, crew: 30, town: 'Henderson' },
  { id: 'chicago', name: 'Chicago', price: 22000, income: 280, crew: 40, town: 'Evanston' },
  { id: 'boston', name: 'Boston', price: 25000, income: 300, crew: 30, town: 'Brookline' },
  { id: 'dc', name: 'Washington, D.C.', price: 26000, income: 300, crew: 30, town: 'Alexandria' },
  { id: 'miami', name: 'Miami', price: 30000, income: 340, crew: 35, town: 'Coral Gables' },
  { id: 'la', name: 'Los Angeles', price: 33000, income: 370, crew: 45, town: 'Santa Monica' },
  { id: 'nyc', name: 'New York City', price: 37000, income: 420, crew: 50, town: 'Hoboken' },
];
export const CITY_WAGE = 10; // per worker per day
// the storefronts in each city's little town (made-up shops; you buy them like the ones in Point Lookout)
const TOWN_SHOPS = [
  { key: 'gelato', price: 1500, income: 50, sale: 6, color: '#d6c3dd', becomes: 'Gelato' },
  { key: 'cafe', price: 2500, income: 70, sale: 5, color: '#e6dcb8', becomes: 'Cafe' },
  { key: 'catering', price: 4000, income: 110, sale: 15, color: '#9a4a36', becomes: 'Catering' },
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
    const Z = ROOM.maxZ, W = -18.5, E = 20.5;
    const fence = [
      { x0: ROOM.minX - 0.8, x1: ROOM.minX - 0.5, z0: Z, z1: Z + 5.5 },
      { x0: PATIO.x1 + 0.4, x1: PATIO.x1 + 0.7, z0: ROOM.minZ, z1: Z + 5.5 },
      // across the avenue: the little town nearby
      { x0: W - 0.3, x1: ROOM.minX - 0.5, z0: Z + 5.2, z1: Z + 5.5 },
      { x0: PATIO.x1 + 0.4, x1: E + 0.3, z0: Z + 5.2, z1: Z + 5.5 },
      { x0: W - 0.3, x1: W, z0: Z + 5.2, z1: Z + 33 },
      { x0: E, x1: E + 0.3, z0: Z + 5.2, z1: Z + 33 },
      { x0: W - 0.3, x1: E + 0.3, z0: Z + 32.5, z1: Z + 33 },
    ];
    for (const f of fence) game.room.colliders.push({ ...f, off: () => !this.away });
    this.panel = this.makePanel();
    this.buildTowns();
  }

  // each city's little town: a sidewalk across the avenue with three storefronts you can buy
  buildTowns() {
    this.townGroups = {};
    const Z = ROOM.maxZ, defs = {}, lots = [];
    for (const c of CITIES) {
      const tg = new THREE.Group();
      tg.visible = false;
      this.group.add(tg);
      this.townGroups[c.id] = tg;
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(40, 3), new THREE.MeshStandardMaterial({ color: '#c9c3b8', roughness: 0.9 }));
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(1, -0.005, Z + 21);
      tg.add(walk);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 0.8), new THREE.MeshBasicMaterial({ map: textSignTexture(c.town, 'a little town nearby', '#1f4e79', '#ffffff') }));
      sign.position.set(1, 3.6, Z + 20.6);
      tg.add(sign);
      for (const pole of [-1, 3]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), new THREE.MeshStandardMaterial({ color: '#333' }));
        p.position.set(pole, 2, Z + 20.6);
        tg.add(p);
      }
      TOWN_SHOPS.forEach((t, i) => {
        const id = `${c.id}-${t.key}`;
        const x0 = -16 + i * 12;
        lots.push({ id, x0, x1: x0 + 10, z0: Z + 22.5, z1: Z + 31, h: 3.6, color: t.color, face: 'north', where: c.id, parent: tg });
        defs[id] = { name: `Empty shop in ${c.town}`, price: t.price, becomes: `MO'NELISA ${t.becomes} (${c.town})`, perk: `Earns ${money(t.income)} a day. Hire a crew and customers come in too.`, income: t.income, sale: t.sale };
      });
    }
    for (const lot of lots) this.game.shops.addLots([lot], lot.parent, defs);
  }

  get location() { return this.game.save?.location || 'home'; }
  get away() { return this.location !== 'home'; }
  owns(id) { return (this.game.save?.cities || []).includes(id); }
  crew(id) { return this.game.save?.cityStaff?.[id] || 0; }
  hireCity(id, delta) {
    const c = city(id), s = this.game.save;
    if (!c || !this.owns(id)) return;
    const n = Math.max(0, Math.min(c.crew, this.crew(id) + delta));
    s.cityStaff = { ...(s.cityStaff || {}), [id]: n };
    this.game.persist();
    this.render();
  }
  get customerBoost() { return this.away ? 1.25 : 1; }

  dailyIncome() {
    const lines = [];
    for (const id of this.game.save?.cities || []) {
      if (id === this.location) continue;
      const c = city(id), n = this.crew(id);
      // the manager alone earns half; a full crew triples that, minus their wages
      const earn = Math.round(c.income * (0.5 + 1.5 * n / c.crew)) - n * CITY_WAGE;
      lines.push([`${c.name} location${n ? ` (crew of ${n})` : ''}`, earn]);
    }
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
    for (let x = -90; x < 90; x += 14) { if (x < -26 || x > 28) add(x, ROOM.maxZ + 30, 12, 12); add(x, ROOM.maxZ + 46, 12, 12); }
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
    for (const [id, tg] of Object.entries(this.townGroups || {})) tg.visible = id === this.location;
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
      if (b.dataset.hire) this.hireCity(b.dataset.hire, +b.dataset.n);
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
        ? row(c.id, c.name, `Yours. Crew <b>${this.crew(c.id)}</b> of ${c.crew} ($${CITY_WAGE}/day each): more crew, more money. Work days here bring 25% more customers. Little town nearby: ${c.town}.`, `${work(c.id)}<div class="crew-btns"><button data-hire="${c.id}" data-n="-5">−5</button><button data-hire="${c.id}" data-n="-1">−1</button><button data-hire="${c.id}" data-n="1">+1</button><button data-hire="${c.id}" data-n="5">+5</button><button data-hire="${c.id}" data-n="999">Max</button></div>`)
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
    const info = `Asking ${money(ask)}${ask < c.price ? ` (was ${money(c.price)})` : ''}. Earns about ${money(c.income)} a day with a crew of up to ${c.crew}.${said ? `<br><i class="owner-says">${said}</i>` : ''}`;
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
