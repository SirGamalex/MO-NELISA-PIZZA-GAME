import * as THREE from 'three';
import { buildRoom, ROOM, DINING } from './room.js';
import { Player } from './player.js';
import { createStations, judge } from './stations.js';
import { Orders } from './orders.js';
import { Customers, setTalk } from './customers.js';
import { Talk } from './talk.js';
import { Kids } from './kids.js';
import { Branches } from './branches.js';
import { TableEditor } from './tables.js';
import { Multiplayer } from './multiplayer.js';
import { Shops } from './shops.js';
import { Cities } from './cities.js';
import { buildTown } from './town.js';
import { Traffic } from './traffic.js';
import { Daylight, fmt, sunTimes } from './daylight.js';
import { Hud } from './hud.js';
import { Sfx, Music } from './audio.js';
import { loadSettings, storeSettings, cleanName, GRAPHICS } from './settings.js';
import { validCode } from './net.js';
import { Pad, BTN } from './gamepad.js';
import { Tutorial } from './tutorial.js';
import { Workers, MAX_STAFF, wageFor, ROLES, NAMES, roleName } from './workers.js';
import { item, isSide, newOnDay, money, PIZZAS } from './data.js';
import * as store from './save.js';

const HOLD_POS = new THREE.Vector3(0.3, -0.45, -0.75);
const START_SLICES = ['neapolitan', 'pepperoni']; // in the case when the shop opens

export class Game {
  constructor(container) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9fd0f2');
    this.camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.03, 400);
    this.scene.add(this.camera);

    this.hud = new Hud();
    this.audio = new Sfx();
    this.music = new Music(this.audio);
    this.settings = loadSettings();
    this.pad = new Pad();
    this.room = buildRoom(this.scene);
    const { lots, town, roads } = buildTown(this.scene, this.room.colliders, { x0: ROOM.minX - 0.2, x1: DINING.x1 + 0.3, frontZ: ROOM.maxZ });
    this.lots = lots;
    this.townGroup = town;
    this.traffic = new Traffic(town, roads, this.room.colliders);
    this.traffic.blockers = () => [this.camera.position, ...(this.mp?.avatarPositions?.() || [])];
    this.player = new Player(this.camera, this.canvas, this.room.colliders);
    this.customers = new Customers(this.scene, this.room.props.fountainSpot);
    this.orders = new Orders(this);
    this.stations = createStations(this);
    this.sliceCase = this.stations.find((s) => s.id === 'slice');
    this.oven = this.stations.find((s) => s.id === 'oven');
    this.shelf = this.stations.find((s) => s.id === 'shelf');
    this.workers = new Workers(this);
    this.talk = new Talk();
    this.kids = new Kids(this);
    this.shops = new Shops(this, this.lots);
    this.branches = new Branches(this);
    this.tableEditor = new TableEditor(this);
    this.mp = new Multiplayer(this);
    this.cities = new Cities(this, this.townGroup);
    this.daylight = new Daylight(this.scene, this.room.props);
    this.customers.onOrdered = (o) => this.orders.printDine(o);
    setTalk(this.talk);
    // people are solid: you can't walk through customers or workers
    this.player.bodies = () => [
      ...this.customers.list.filter((c) => c.state !== 'leaving').map((c) => c.group.position),
      ...this.workers.list.map((w) => w.group.position),
    ];
    this.raycaster = new THREE.Raycaster();

    this.slot = null;
    this.save = store.newSave('');
    this.mode = 'title';
    this.held = null;
    this.active = null;
    this.focus = null;
    this.target = null;
    this.tween = null;
    this.tutorial = null;
    this.trashArmed = 0;
    this.timer = new THREE.Timer();
    this.timer.connect?.(document);
    this.uiTimer = 0;
    this.cursor = { x: innerWidth / 2, y: innerHeight / 2, down: false };
    this.padTool = 0;
    this.padFocus = 0;

    this.bindInput();
    this.showTitle();
    addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------- state ----------
  // settings are for the whole game (settings.js), not per save
  applySettings() {
    const st = this.settings;
    this.player.setSensitivity(st.sensitivity);
    this.player.padSpeed = st.padSensitivity;
    this.audio.volume = st.volume;
    this.music.setVolume(st.music);
    const gfx = GRAPHICS[st.graphics];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, gfx.pixelRatio));
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.far = gfx.far;
    this.camera.fov = st.fov;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog) this.scene.fog.far = gfx.fog[1];
    const set = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = v; };
    set('opt-name', st.name);
    set('opt-sens', st.sensitivity);
    set('opt-vol', st.volume);
    set('opt-music', st.music);
    set('opt-pad', st.padSensitivity);
    set('opt-gfx', st.graphics);
    set('opt-fov', st.fov);
    const fv = document.getElementById('opt-fov-val');
    if (fv) fv.textContent = st.fov + '°';
  }

  // your name: what friends see in Play with friends
  get playerName() {
    return this.settings.name || this.save?.name || 'Pizza Maker';
  }

  // the main menu's "Join a friend's game": you visit their shop without using one of your save slots
  joinFromTitle() {
    const codeEl = document.getElementById('join-code'), nameEl = document.getElementById('join-name');
    const code = String(codeEl.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!validCode(code)) { this.hud.toast('Type the 5-letter code your friend sees on their screen.', 'bad'); codeEl.focus(); return; }
    const name = cleanName(nameEl.value);
    if (!name) { this.hud.toast('Type your name first (your friends will see it).', 'bad'); nameEl.focus(); return; }
    if (name !== this.settings.name) { this.settings.name = name; storeSettings(this.settings); }
    this.slot = null; // a visit: nothing is saved to your own slots
    this.save = store.newSave(name);
    this.save.tutorialDone = true;
    this.visiting = true;
    this.applySettings();
    this.startDay();
    this.mp.joinGame(code);
    this.hud.toast(`Looking for shop ${code}…`);
  }

  showSettings(prev) {
    this.settingsPrev = prev;
    if (prev) prev.style.display = 'none';
    this.applySettings();
    this.hud.show('settings', true);
  }

  closeSettings() {
    const name = cleanName(document.getElementById('opt-name').value);
    if (name !== this.settings.name) { this.settings.name = name; storeSettings(this.settings); }
    this.hud.show('settings', false);
    if (this.settingsPrev) this.settingsPrev.style.display = 'flex';
    this.settingsPrev = null;
    this.mp?.render();
  }

  persist() {
    if (this.mp?.guest) return; // your own save isn't touched while you're in a friend's shop
    store.saveSlot(this.slot, this.save);
  }

  addMoney(n) {
    this.save.money += n;
  }

  piesInPlay() {
    return [this.held, ...this.stations.map((s) => s.pie), ...this.oven.decks, ...this.shelf.slots, ...this.workers.foods(), ...(this.looseFood || [])].filter(Boolean);
  }

  setHeld(pie) {
    this.held = pie;
    if (pie) {
      this.camera.add(pie.group);
      pie.group.position.copy(HOLD_POS);
      pie.group.rotation.set(0.35, 0, 0);
      pie.group.scale.setScalar(0.85);
    }
    this.refreshRecipe();
  }

  // ---------- title / save slots ----------
  showTitle() {
    this.mode = 'title';
    document.body.classList.add('in-menu'); // the main menu is its own screen, the shop is hidden
    const el = document.getElementById('slots');
    el.innerHTML = '';
    store.listSlots().forEach((s, i) => {
      const card = document.createElement('div');
      card.className = 'slot';
      if (s) {
        card.innerHTML = `<div class="slot-name">${this.hud.esc(s.name)}</div><div class="slot-info">Day ${s.day} · ${money(s.money)} · ${s.totalServed} served${s.workers ? ` · ${s.workers} worker${s.workers > 1 ? 's' : ''}` : ''}</div>`;
        const play = document.createElement('button');
        play.className = 'big';
        play.textContent = `Play Day ${s.day}`;
        play.onclick = () => this.useSlot(i, s);
        const del = document.createElement('button');
        del.textContent = 'Delete';
        del.className = 'small';
        del.onclick = () => {
          if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = 'Click again to delete'; return; }
          store.wipeSlot(i);
          this.showTitle();
        };
        card.append(play, del);
      } else {
        card.innerHTML = `<div class="slot-name empty">Empty save ${i + 1}</div><div class="slot-info">Start a new game</div>`;
        const b = document.createElement('button');
        b.textContent = 'New game';
        b.onclick = () => this.askName(i);
        card.append(b);
      }
      el.appendChild(card);
    });
    const jn = document.getElementById('join-name');
    if (jn && !jn.value) jn.value = this.settings.name;
    this.hud.show('title', true);
  }

  askName(i) {
    this.pendingSlot = i;
    const input = document.getElementById('name-input');
    input.value = this.settings.name || `Player ${i + 1}`;
    this.hud.show('title', false);
    this.hud.show('newgame', true);
    if (!this.pad.active) setTimeout(() => input.select(), 50);
  }

  createSlot() {
    const name = cleanName(document.getElementById('name-input').value);
    if (name) { this.settings.name = name; storeSettings(this.settings); } // your name, kept in Settings
    const s = store.newSave(name);
    store.saveSlot(this.pendingSlot, s);
    this.hud.show('newgame', false);
    this.slot = this.pendingSlot;
    this.save = s;
    this.applySettings();
    this.startTutorial();
  }

  useSlot(i, s) {
    this.slot = i;
    this.save = s;
    this.applySettings();
    this.startDay();
  }

  // everyone who takes up space: you, customers (not ones on their way out the door) and workers
  people() {
    return [
      { pos: this.bodyPos, player: true },
      ...this.customers.list.filter((c) => c.state !== 'leaving').map((c) => ({ pos: c.group.position, npc: c })),
      ...this.workers.list.map((w) => ({ pos: w.group.position, npc: w })),
      ...this.kids.list.filter((k) => k.state !== 'leaving').map((k) => ({ pos: k.group.position, npc: k })),
    ];
  }

  // the front door swings open when anyone is near it
  updateDoor(dt) {
    const d = this.room.props.frontDoor;
    if (!d) return;
    const near = this.people().some((p) => Math.abs(p.pos.x - 1.5) < 1.1 && Math.abs(p.pos.z - 2.6) < 1.3);
    const want = near ? -1.45 : 0;
    d.rotation.y += (want - d.rotation.y) * Math.min(1, dt * 6);
  }

  // where your body is (at a station the camera zooms in, but you're still standing in front of it)
  get bodyPos() {
    return this.mode === 'station' && this.walkPose ? this.walkPose.pos : this.camera.position;
  }

  // ---------- staff ----------
  // your own job (everyone working, you included, gets one)
  get myRole() { return this.save.myRole || 'any'; }

  get staff() {
    if (!Array.isArray(this.save.staff)) this.save.staff = Array.from({ length: this.save.workers || 0 }, () => ({ role: 'any' }));
    return this.save.staff;
  }

  renderStaff() {
    const staff = this.staff;
    const n = staff.length;
    const day = this.save.day;
    const me = `<div class="staff-worker"><span><b>${this.hud.esc(this.save.name || 'You')}</b> (you)</span>
      <button class="small staff-me" title="Click to change your job">${roleName(this.myRole)} ▸</button>
      <small>${this.myRole === 'any' ? 'you do whatever needs doing' : 'workers on "Any job" leave this to you'}</small></div>`;
    const rows = staff.map((s, i) => `<div class="staff-worker"><span>${NAMES[i % NAMES.length]}</span>
      <button class="small staff-role" data-i="${i}" title="Click to change job">${roleName(s.role)} ▸</button>
      <small class="staff-doing" data-i="${i}"></small></div>`).join('');
    const html = `<div class="staff-row"><span>Workers: <b>${n}</b> of ${MAX_STAFF - 1} <small>(${MAX_STAFF} people max, counting you)</small><br><small>${money(wageFor(day))} each for day ${day} (+$2.50 every day)</small></span>
      <span><button class="small staff-minus" ${n <= 0 ? 'disabled' : ''}>Let one go</button> <button class="small staff-plus" ${n >= MAX_STAFF - 1 ? 'disabled' : ''}>Hire</button></span></div>
      <div class="staff-jobs"><small>Everyone working gets a job, you included (${n + 1} of ${MAX_STAFF}). Click a job to change it. Two people can share a job. Waiters seat the dining room and bring food to the tables.</small>${me}${rows}</div>`;
    for (const el of document.querySelectorAll('.staff')) {
      el.innerHTML = html;
      el.querySelector('.staff-minus').onclick = () => this.setStaff(staff.slice(0, -1));
      el.querySelector('.staff-plus').onclick = () => this.setStaff([...staff, { role: this.suggestRole(staff) }]);
      el.querySelector('.staff-me').onclick = () => {
        const k = ROLES.findIndex((r) => r.id === this.myRole);
        this.save.myRole = ROLES[(k + 1) % ROLES.length].id;
        this.persist();
        this.renderStaff();
      };
      for (const sel of el.querySelectorAll('.staff-role')) {
        sel.onclick = () => {
          const next = staff.map((s) => ({ ...s }));
          const k = ROLES.findIndex((r) => r.id === next[+sel.dataset.i].role);
          next[+sel.dataset.i].role = ROLES[(k + 1) % ROLES.length].id;
          this.setStaff(next);
        };
      }
      for (const d of el.querySelectorAll('.staff-doing')) {
        const w = this.workers.list[+d.dataset.i];
        d.textContent = w && this.mode === 'walk' ? this.workers.label(w) : '';
      }
    }
  }

  // a new hire takes the first job nobody has yet
  suggestRole(staff) {
    const order = ['register', 'oven', 'cutting', 'server', 'line', 'dough'];
    return order.find((r) => !staff.some((s) => s.role === r)) || 'any';
  }

  setStaff(staff) {
    this.save.staff = staff.slice(0, MAX_STAFF - 1);
    this.save.workers = this.save.staff.length;
    if (this.mode === 'walk' || this.paused) {
      if (!this.tutorial) this.workers.setStaff(this.save.staff);
      this.workedToday = Math.max(this.workedToday || 0, this.save.staff.length);
    }
    this.persist();
    this.renderStaff();
  }

  // ---------- day flow ----------
  startDay() {
    document.body.classList.remove('in-menu');
    this.hud.show('title', false);
    this.hud.show('summary', false);
    this.endTutorial(false);
    this.clearDay();
    this.orders.auto = true;
    this.cities.startDay();
    this.orders.reset(this.save.day);
    this.sliceCase.stockStart(START_SLICES);
    this.workers.setStaff(this.staff);
    this.workers.reset();
    this.workedToday = this.staff.length;
    const fresh = newOnDay(this.save.day);
    this.daylight.times = sunTimes(); // today's real date
    const { sunset } = this.daylight.times;
    setTimeout(() => this.hud.toast(`Sunset today is ${fmt(sunset)}. It gets dark outside after that.`), 3500);
    setTimeout(() => this.hud.toast(`${this.save.name}, the shop is open!${fresh.length ? ` New today: ${fresh.map((p) => p.name).join(', ')}` : ''}`, 'good'), 500);
    this.mode = 'walk';
    this.paused = false;
    this.audio.ensure();
    this.player.lock();
  }

  startTutorial() {
    document.body.classList.remove('in-menu');
    this.hud.show('title', false);
    this.hud.show('summary', false);
    this.clearDay();
    this.orders.reset(1);
    this.orders.auto = false;
    this.workers.setStaff([]);
    this.sliceCase.stockStart(START_SLICES);
    this.camera.position.set(-4.15, 1.65, -3.0);
    this.camera.lookAt(0, 1.2, 0);
    this.mode = 'walk';
    this.paused = false;
    this.tutorial = new Tutorial(this);
    this.audio.ensure();
    this.player.lock();
  }

  endTutorial(startDay) {
    if (!this.tutorial) return;
    this.tutorial.end();
    this.tutorial = null;
    if (startDay) {
      this.save.tutorialDone = true;
      this.persist();
      if (this.slot != null) this.startDay();
      else { this.clearDay(); this.player.unlock(); this.showTitle(); }
    }
  }

  clearDay() {
    if (this.active) { this.active = null; this.hud.station(null); }
    for (const p of this.piesInPlay()) p.dispose();
    this.held = null;
    for (const s of this.stations) s.pie = null;
    this.oven.decks.fill(null);
    this.shelf.slots.fill(null);
    this.looseFood = [];
    for (const s of this.sliceCase.stock) s.pie.dispose();
    this.sliceCase.stock = [];
    this.customers.clear();
    this.kids.reset();
    this.shops.refresh();
    this.branches.reset();
    this.talk?.clear();
    this.workers.reset();
    this.orders.reset(this.orders.day);
    this.refreshRecipe();
  }

  endDay() {
    this.mode = 'summary';
    this.player.unlock();
    const st = this.orders.stats;
    const day = this.save.day;
    st.wages = (this.workedToday || 0) * wageFor(day);
    this.addMoney(-st.wages);
    st.shops = [...this.shops.dailyIncome(), ...this.branches.dailyIncome(), ...this.cities.dailyIncome()];
    for (const [, n] of st.shops) this.addMoney(n);
    this.save.totalServed += st.served;
    const shopIncome = st.shops.reduce((a, [, n]) => a + n, 0);
    this.save.bestDay = Math.max(this.save.bestDay, st.earned + st.tips - st.wages + shopIncome);
    const maxDay = Math.max(...PIZZAS.map((p) => p.unlockDay));
    this.save.day = day + 1;
    this.persist();
    this.hud.summary(day, st, this.save.money, day + 1 <= maxDay ? newOnDay(day + 1) : []);
    this.renderStaff();
    document.getElementById('btn-next').textContent = `Start Day ${this.save.day}`;
  }

  // ---------- serving ----------
  serve(food, order) {
    const wantKnots = isSide(order.pizzaId);
    const it = item(order.pizzaId);
    let res;
    if (wantKnots !== (food.kind === 'knots')) {
      res = { quality: 0, stars: 0, parts: [{ label: 'Right item', got: 0, max: 10 }], notes: [`They ordered ${it.name}!`] };
    } else {
      res = judge(food, order.pizzaId);
    }
    this.held = null;
    food.dispose();
    if (res.stars === 0) {
      this.audio.bad();
      this.hud.result(res, it, 0, 0, order.type);
      this.hud.toast('They sent it back. Make it again!', 'bad');
    } else {
      const { pay, tip } = this.payFor(order, res);
      this.orders.complete(order, pay, tip, res.stars);
      this.addMoney(pay + tip);
      this.audio.cash();
      this.hud.result(res, it, pay, tip, order.type, order.type !== 'dine');
    }
    this.exitStation();
  }

  // dining room pays on delivery; take-out already paid at the register and can tip
  payFor(order, res) {
    const it = item(order.pizzaId);
    const price = isSide(order.pizzaId) ? it.price.order : it.price.pie18;
    const fast = order.timeLeft > order.patience * 0.5;
    if (order.type === 'dine') {
      const pay = Math.round(price * (0.5 + 0.5 * res.quality) * 100) / 100;
      const tip = res.stars === 3 && fast ? Math.round(price * 0.15 * 100) / 100 : 0;
      return { pay, tip };
    }
    const rate = res.stars === 3 ? (fast ? 0.15 : 0.08) : res.stars === 2 ? 0.04 : 0;
    return { pay: 0, tip: Math.round(price * rate * 100) / 100 };
  }

  serveByWorker(order, name) {
    if (order.status !== 'open') return;
    const res = { quality: 0.8, stars: 2 };
    const { pay, tip } = this.payFor(order, res);
    this.orders.complete(order, pay, tip, 2);
    this.addMoney(pay + tip);
    this.hud.toast(`${name} ${order.type === 'dine' ? 'plated' : 'boxed'} ${item(order.pizzaId).name}.`, 'good');
  }

  // a worker served real food (handed down the line): judged like yours
  serveFood(food, order, name, toTable) {
    const wantKnots = isSide(order.pizzaId);
    const res = wantKnots !== (food.kind === 'knots') ? { quality: 0, stars: 0 } : judge(food, order.pizzaId);
    food.dispose();
    const it = item(order.pizzaId);
    if (res.stars === 0) {
      this.hud.toast(`${name} served #${order.id}, but they sent it back. Make it again!`, 'bad');
      return;
    }
    const { pay, tip } = this.payFor(order, res);
    this.orders.complete(order, pay, tip, res.stars, toTable);
    this.addMoney(pay + tip);
    this.audio.cash();
    const how = toTable ? 'brought it to the table' : order.type === 'dine' ? 'plated it' : 'boxed it';
    this.hud.toast(`${name} ${how}: ${it.name}, ${'★'.repeat(res.stars)} (${money(pay + tip)})`, 'good');
  }

  // a diner you can help: seat someone waiting by the door, or hand a seated table a menu
  findDiner() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    let best = null, bestAng = 0.6;
    for (const c of this.mp.guest ? this.mp.dinerTargets() : this.customers.list) {
      const wants = c.state === 'host' ? 'seat' : c.state === 'seated' && c.order.status === 'seating' && !c.hasMenu ? 'menu' : null;
      if (!wants) continue;
      const to = c.group.position.clone().setY(1.1).sub(this.camera.position);
      if (Math.hypot(to.x, to.z) > 3.0) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = c; }
    }
    if (best) best.wants = best.state === 'host' ? 'seat' : 'menu';
    return best;
  }

  helpDiner(c) {
    if (c.ghostId != null) { // a customer in a friend's shop: their game seats them / gives the menu
      this.mp.intent(c.state === 'host' ? 'seat' : 'menu', { id: c.ghostId });
      this.hud.toast(c.state === 'host' ? 'You seated them.' : 'You handed them a menu.', 'good');
      return;
    }
    if (c.state === 'host') {
      if (!this.customers.seat(c)) { this.hud.toast('Every table is full. They have to wait.', 'bad'); return; }
      this.hud.toast(`Seated #${c.order.id}. Now bring them a menu.`, 'good');
    } else if (c.state === 'seated' && !c.hasMenu) {
      this.customers.giveMenu(c);
      this.talk.react(c, 'seated', { cooldown: 0, chance: 1 });
      this.hud.toast(`You handed #${c.order.id} a menu.`, 'good');
    }
    this.audio?.thud();
  }

  // the worker you're looking at, close enough to hand something to
  findWorker() {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    let best = null, bestAng = 0.45;
    for (const w of this.workers.list) {
      const to = w.group.position.clone().setY(1.2).sub(this.camera.position);
      if (Math.hypot(to.x, to.z) > 1.8) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = w; }
    }
    this._workerAng = bestAng;
    return best;
  }

  handTo(w) {
    const food = this.held;
    if (!food || !w) return;
    this.setHeld(null);
    this.workers.receive(w, food);
    this.audio?.thud();
  }

  // ---------- stations ----------
  findFocus() {
    const cam = this.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    let best = null, bestAng = 0.5;
    for (const s of this.stations) {
      const to = s.pos.clone().sub(cam.position);
      const flat = Math.hypot(to.x, to.z);
      if (flat > 2.0) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = s; }
    }
    this._stationAng = bestAng;
    return best;
  }

  enterStation(s) {
    const ok = s.canEnter();
    if (ok !== true) { this.hud.toast(ok, 'bad'); this.audio.bad(); return; }
    this.mode = 'station';
    this.active = s;
    this.walkPose = { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone() };
    const dummy = new THREE.PerspectiveCamera(); // cameras look down -z
    dummy.position.copy(s.view.pos);
    dummy.lookAt(s.view.target);
    this.startTween(s.view.pos, dummy.quaternion);
    this.player.unlock();
    s.enter();
    this.padTool = 0;
    this.cursor.x = innerWidth / 2;
    this.cursor.y = innerHeight / 2;
    this.hud.crosshair(false);
    this.hud.prompt('');
    this.refreshStationUI();
  }

  exitStation() {
    const s = this.active;
    if (!s) return;
    if (this.cursor.down) { s.onUp(this.cursorRay()); this.cursor.down = false; }
    s.exit();
    this.active = null;
    this.hud.station(null);
    this.hud.padCursor(false);
    this.refreshRecipe();
    this.startTween(this.walkPose.pos, this.walkPose.quat, () => {
      this.mode = 'walk';
      if (this.pad.active) return;
      this.player.lock();
      setTimeout(() => {
        if (this.mode === 'walk' && !this.player.locked && !this.pad.active) this.pause(true);
      }, 350);
    });
    this.mode = 'tween';
  }

  startTween(pos, quat, done) {
    this.tween = { p0: this.camera.position.clone(), q0: this.camera.quaternion.clone(), p1: pos.clone(), q1: quat.clone(), t: 0, done };
  }

  refreshStationUI() {
    if (this.active) {
      const n = this.active.keyTools().length;
      if (this.padTool >= n) this.padTool = Math.max(0, n - 1);
    }
    this.hud.station(this.active, this.pad.active ? this.padTool : -1);
    this._toolSig = this.active ? this.active.tools().map((t) => t.label + t.disabled + t.active).join('|') : '';
    this.refreshRecipe();
  }

  refreshRecipe() {
    this.hud.recipe(this.held || this.active?.workingPie() || null);
  }

  // ---------- input ----------
  rayAt(x, y) {
    const r = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    return this.raycaster;
  }

  cursorRay() {
    return this.rayAt(this.cursor.x, this.cursor.y);
  }

  bindInput() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      if (this.mode === 'walk' && !this.player.locked) { this.pause(false); this.player.lock(); return; }
      if (this.mode === 'station' && this.active && e.button === 0) {
        this.canvas.setPointerCapture?.(e.pointerId);
        this.active.onDown(this.rayAt(e.clientX, e.clientY), e);
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'station' && this.active) this.active.onMove(this.rayAt(e.clientX, e.clientY), e);
    });
    addEventListener('pointerup', (e) => {
      if (this.mode === 'station' && this.active) this.active.onUp(this.rayAt(e.clientX, e.clientY), e);
    });
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') {
        if (e.code === 'Enter' && e.target.id === 'name-input') document.getElementById('btn-create').click();
        if (e.code === 'Enter' && (e.target.id === 'join-code' || e.target.id === 'join-name')) this.joinFromTitle();
        return;
      }
      if (e.code === 'Tab') e.preventDefault();
      if (this.mode === 'station') {
        if (e.code === 'Escape' || e.code === 'KeyE') { this.exitStation(); return; }
        if (this.active.onKey(e.code)) this.refreshStationUI();
        return;
      }
      if (e.code === 'Enter' && this.tutorial?.isFinal) { this.endTutorial(true); return; }
      if (this.mode === 'walk' && this.player.locked) {
        if (e.code === 'KeyE' && this.focusDiner) this.helpDiner(this.focusDiner);
        else if (e.code === 'KeyE' && this.focusShop) this.shops.open(this.focusShop);
        else if (e.code === 'KeyE' && this.focusKid) this.kids.accept(this.focusKid);
        else if (e.code === 'KeyE' && this.focusWorker) this.handTo(this.focusWorker);
        else if (e.code === 'KeyE' && this.focus) this.enterStation(this.focus);
        if (e.code === 'KeyQ') this.trash();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.mode === 'walk' && !this.player.locked && !this.pad.active) this.pause(true);
      if (this.player.locked) this.pause(false);
    });
    const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
    on('btn-tutorial', () => { this.slot = null; this.save = store.newSave('Trainee'); this.applySettings(); this.startTutorial(); });
    on('btn-create', () => this.createSlot());
    on('btn-cancel', () => { this.hud.show('newgame', false); this.showTitle(); });
    on('btn-resume', () => { this.pause(false); this.player.lock(); });
    on('btn-quit', () => {
      this.persist();
      this.endTutorial(false);
      this.clearDay();
      this.workers.setStaff([]);
      this.hud.show('pause', false);
      this.paused = false;
      this.showTitle();
    });
    on('btn-next', () => this.startDay());
    on('btn-cities', () => this.cities.show(document.getElementById('summary')));
    on('btn-tables', () => this.tableEditor.show(document.getElementById('summary')));
    on('btn-cities-pause', () => this.cities.show(document.getElementById('pause')));
    on('btn-mp', () => this.mp.show(document.getElementById('pause')));
    on('tut-finish', () => this.endTutorial(true));
    on('tut-skip', () => this.endTutorial(true));
    on('btn-skip-tut', () => { this.hud.show('pause', false); this.paused = false; this.endTutorial(true); });
    const setting = (id, key, num = true) => document.getElementById(id).addEventListener('input', (e) => {
      this.settings[key] = num ? +e.target.value : e.target.value;
      storeSettings(this.settings);
      this.applySettings();
    });
    setting('opt-sens', 'sensitivity');
    setting('opt-vol', 'volume');
    setting('opt-music', 'music');
    setting('opt-pad', 'padSensitivity');
    setting('opt-gfx', 'graphics', false);
    setting('opt-fov', 'fov');
    document.getElementById('opt-name').addEventListener('change', (e) => {
      this.settings.name = cleanName(e.target.value);
      storeSettings(this.settings);
    });
    on('btn-settings', () => this.showSettings(document.getElementById('title')));
    on('btn-settings-pause', () => this.showSettings(document.getElementById('pause')));
    on('btn-settings-done', () => this.closeSettings());
    on('btn-join-title', () => this.joinFromTitle());
    // music can only start after you click or press something
    const kick = () => this.music.start();
    addEventListener('pointerdown', kick);
    addEventListener('keydown', kick);
  }

  trash() {
    if (!this.held) return;
    if (performance.now() - this.trashArmed < 2500) {
      this.held.dispose();
      this.setHeld(null);
      this.hud.toast('Tossed it in the trash.');
      this.trashArmed = 0;
    } else {
      this.trashArmed = performance.now();
      this.hud.toast(`Press ${this.pad.active ? 'X' : 'Q'} again to throw this away.`, 'bad');
    }
  }

  pause(on) {
    if (this.mode !== 'walk' && on) return;
    this.paused = on;
    this.hud.show('pause', on);
    document.getElementById('btn-skip-tut').style.display = this.tutorial ? 'inline-block' : 'none';
    this.padFocus = 0;
    if (on) {
      this.persist();
      this.renderStaff();
    }
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  // ---------- controller ----------
  handlePad(dt) {
    const p = this.pad;
    p.poll();
    if (!p.active) { this.hud.padCursor(false); return; }

    if (this.mode === 'shop' && p.pressed(BTN.B)) { this.shops.close(); return; }
    // menus (title, new game, pause, summary)
    const overlay = [...document.querySelectorAll('.overlay')].find((o) => o.style.display === 'flex');
    if (overlay) {
      const btns = [...overlay.querySelectorAll('button:not([disabled])')];
      if (!btns.length) return;
      this._navT = (this._navT || 0) - dt;
      const next = p.pressed(BTN.DOWN) || p.pressed(BTN.RIGHT) || (this._navT <= 0 && (p.move.y > 0.5 || p.move.x > 0.5));
      const prev = p.pressed(BTN.UP) || p.pressed(BTN.LEFT) || (this._navT <= 0 && (p.move.y < -0.5 || p.move.x < -0.5));
      if (next || prev) { this.padFocus = (this.padFocus + (next ? 1 : -1) + btns.length) % btns.length; this._navT = 0.25; }
      this.padFocus = Math.min(this.padFocus, btns.length - 1);
      btns.forEach((b, i) => b.classList.toggle('pad-focus', i === this.padFocus));
      if (p.pressed(BTN.A)) btns[this.padFocus].click();
      if (p.pressed(BTN.START) && this.paused) this.pause(false);
      return;
    }

    if (this.mode === 'walk') {
      if (this.paused) this.pause(false);
      if (p.pressed(BTN.A) && this.focusDiner) this.helpDiner(this.focusDiner);
      else if (p.pressed(BTN.A) && this.focusShop) this.shops.open(this.focusShop);
      else if (p.pressed(BTN.A) && this.focusKid) this.kids.accept(this.focusKid);
      else if (p.pressed(BTN.A) && this.focusWorker) this.handTo(this.focusWorker);
      else if (p.pressed(BTN.A) && this.focus) this.enterStation(this.focus);
      if (p.pressed(BTN.X)) this.trash();
      if (p.pressed(BTN.START)) {
        if (this.tutorial?.isFinal) this.endTutorial(true);
        else this.pause(true);
      }
      return;
    }

    if (this.mode === 'station' && this.active) {
      const s = this.active;
      const speed = 750 * dt;
      const mx = p.move.x || p.look.x, my = p.move.y || p.look.y;
      this.cursor.x = Math.max(0, Math.min(innerWidth, this.cursor.x + mx * speed));
      this.cursor.y = Math.max(0, Math.min(innerHeight, this.cursor.y + my * speed));
      this.hud.padCursor(true, this.cursor.x, this.cursor.y);
      const press = p.down(BTN.A) || p.down(BTN.RT);
      if (press && !this.cursor.down) { this.cursor.down = true; s.onDown(this.cursorRay()); }
      else if (press && (mx || my)) s.onMove(this.cursorRay());
      else if (!press && this.cursor.down) { this.cursor.down = false; s.onUp(this.cursorRay()); }
      const tools = s.keyTools();
      const step = (p.pressed(BTN.RB) || p.pressed(BTN.RIGHT) ? 1 : 0) - (p.pressed(BTN.LB) || p.pressed(BTN.LEFT) ? 1 : 0);
      if (step && tools.length) {
        this.padTool = (this.padTool + step + tools.length) % tools.length;
        const t = tools[this.padTool];
        if (t.select && !t.disabled) t.onClick();
        this.refreshStationUI();
      }
      if (p.pressed(BTN.Y) && tools[this.padTool] && !tools[this.padTool].disabled) {
        tools[this.padTool].onClick();
        this.refreshStationUI();
      }
      if (p.pressed(BTN.X) && s.onKey('KeyF')) this.refreshStationUI();
      if (p.pressed(BTN.B) && this.mode === 'station') this.exitStation();
    }
  }

  // ---------- loop ----------
  frame() {
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    for (const a of this.room.animated) a(dt);
    this.handlePad(dt);
    const live = this.mode === 'walk' && !this.paused && (this.player.locked || this.pad.active);
    // in multiplayer the shop keeps going while you're in the pause menu (your friends are still working)
    const running = this.mode === 'station' || this.mode === 'tween' || (this.mode === 'walk' && (!this.paused || !!this.mp?.mode));
    this.mp?.update(dt);
    this.traffic.update(dt);

    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / 0.45);
      const k = tw.t * tw.t * (3 - 2 * tw.t);
      this.camera.position.lerpVectors(tw.p0, tw.p1, k);
      this.camera.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
      if (tw.t >= 1) {
        this.tween = null;
        tw.done?.();
      }
    }

    if (running) {
      this.player.update(dt * this.shops.speedBoost, this.pad);
      this.orders.update(dt);
      for (const s of this.stations) s.update(dt);
      this.customers.update(dt, this.camera, this.bodyPos, this.workers.list.map((w) => ({ pos: w.group.position, npc: w })));
      this.talk.update(dt, this.camera);
      this.daylight.update(this.orders.minutes());
      this.updateDoor(dt);
      if (!this.tutorial) this.talk.banter(dt, this.workers.list, this.customers.list);
      const guest = this.mp.guest; // in a friend's shop: their game runs the customers and workers
      if (!guest) this.workers.update(dt * this.shops.crewBoost);
      if (!this.tutorial && !guest) this.kids.update(dt, this.people());
      if (!this.tutorial && !guest) this.branches.update(dt);
      this.tutorial?.update(dt);
      if (!this.tutorial && !guest && this.orders.dayOver && this.orders.active.length === 0 && this.mode === 'walk') this.endDay();
    }

    if (live) {
      this.focus = this.findFocus();
      this.focusWorker = this.held ? this.findWorker() : null;
      this.focusKid = this.focusWorker ? null : this.kids.find();
      this.focusDiner = this.held || this.focusWorker || this.focusKid ? null : this.findDiner();
      if (this.focusDiner && this.focus && this._stationAng < 0.15) this.focusDiner = null; // clearly aiming at a station
      this.focusShop = this.focusWorker || this.focusKid || this.focus || this.focusDiner ? null : this.shops.find();
      if (this.focusWorker && this.focus && this._stationAng < this._workerAng) this.focusWorker = null; // aiming more at the station
      this.hud.crosshair(true);
      const use = this.pad.active ? 'A' : 'E';
      this.hud.prompt(this.focusDiner ? `${use}: ${this.focusDiner.wants === 'seat' ? 'seat them at a table' : 'hand them a menu'}`
        : this.focusShop ? `${use}: ${this.shops.promptFor(this.focusShop)}`
        : this.focusKid ? `${use}: say yes and pin their drawing on the board`
        : this.focusWorker ? `${use}: hand it to ${this.focusWorker.name} (${roleName(this.focusWorker.role)})`
        : this.focus ? `${use}: ${this.focus.name}` : this.held ? `${this.pad.active ? 'X' : 'Q'}: throw away` : '');
    } else if (this.mode !== 'station') {
      this.hud.prompt('');
    }

    this.uiTimer -= dt;
    if (this.uiTimer <= 0 && this.mode !== 'title') {
      this.uiTimer = 0.2;
      const closing = this.orders.dayOver && !this.tutorial ? ' · closing' : '';
      if (this.mp.guest) {
        this.hud.top(`${this.mp.count} players`, this.mp.hostClock, this.mp.hostMoney, this.save.name, 0);
        this.hud.tickets(this.mp.tickets);
      } else {
        this.hud.top(this.tutorial ? 'Tutorial' : `Day ${this.orders.day}`, this.orders.clock() + closing, this.save.money, this.save.name, this.workers.list.length);
        this.hud.tickets(this.orders.list.filter((o) => o.status === 'open' || o.status === 'register' || o.status === 'seating' || (o.needsCup && o.status !== 'gone')));
      }
      this.hud.oven(this.oven.decks);
      if (this.active) {
        const sig = this.active.tools().map((t) => t.label + t.disabled + t.active).join('|');
        if (sig !== this._toolSig) this.refreshStationUI();
        if (this.held || this.active.workingPie()) this.refreshRecipe();
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
