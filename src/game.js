import * as THREE from 'three';
import { buildRoom } from './room.js';
import { Player } from './player.js';
import { createStations } from './stations.js';
import { Orders } from './orders.js';
import { Customers } from './customers.js';
import { Hud } from './hud.js';
import { Sfx } from './audio.js';
import { evaluate } from './scoring.js';
import { pizza, newOnDay, money, PIZZAS } from './data.js';
import * as store from './save.js';

const HOLD_POS = new THREE.Vector3(0.3, -0.45, -0.75);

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
    this.camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.03, 80);
    this.scene.add(this.camera);

    this.hud = new Hud();
    this.audio = new Sfx();
    this.room = buildRoom(this.scene);
    this.player = new Player(this.camera, this.canvas, this.room.colliders);
    this.customers = new Customers(this.scene);
    this.orders = new Orders(this);
    this.stations = createStations(this);
    this.sliceCase = this.stations.find((s) => s.id === 'slice');
    this.oven = this.stations.find((s) => s.id === 'oven');
    this.raycaster = new THREE.Raycaster();

    this.save = store.load() || structuredClone(store.DEFAULT_SAVE);
    this.applySettings();
    this.mode = 'title';
    this.held = null;
    this.active = null;
    this.focus = null;
    this.target = null;
    this.tween = null;
    this.trashArmed = 0;
    this.timer = new THREE.Timer();
    this.timer.connect?.(document);
    this.uiTimer = 0;

    this.bindInput();
    this.showTitle();
    addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------- state ----------
  applySettings() {
    this.player.setSensitivity(this.save.settings.sensitivity);
    this.audio.volume = this.save.settings.volume;
    const s = document.getElementById('opt-sens'), v = document.getElementById('opt-vol');
    if (s) s.value = this.save.settings.sensitivity;
    if (v) v.value = this.save.settings.volume;
  }

  persist() {
    store.save(this.save);
  }

  addMoney(n) {
    this.save.money += n;
  }

  piesInPlay() {
    return [this.held, ...this.stations.map((s) => s.pie), ...this.oven.decks].filter(Boolean);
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

  // ---------- title / day flow ----------
  showTitle() {
    const has = this.save.day > 1 || this.save.money > 0;
    document.getElementById('btn-start').textContent = has ? `Continue: Day ${this.save.day}` : 'Start Day 1';
    document.getElementById('title-stats').textContent = has ? `Bank ${money(this.save.money)} · ${this.save.totalServed} orders served` : '';
    document.getElementById('btn-new').style.display = has ? 'inline-block' : 'none';
    this.hud.show('title', true);
  }

  startDay() {
    this.hud.show('title', false);
    this.hud.show('summary', false);
    this.clearDay();
    this.orders.reset(this.save.day);
    const fresh = newOnDay(this.save.day);
    if (fresh.length) setTimeout(() => this.hud.toast(`On the menu today: ${fresh.map((p) => p.name).join(', ')}`, 'good'), 600);
    this.mode = 'walk';
    this.audio.ensure();
    this.player.lock();
  }

  clearDay() {
    for (const p of this.piesInPlay()) p.dispose();
    this.held = null;
    for (const s of this.stations) s.pie = null;
    this.oven.decks.fill(null);
    for (const s of this.sliceCase.stock) s.pie.dispose();
    this.sliceCase.stock = [];
    for (const c of [...this.customers.list]) {
      this.scene.remove(c.group);
    }
    this.customers.list = [];
    this.refreshRecipe();
  }

  endDay() {
    this.mode = 'summary';
    this.player.unlock();
    const st = this.orders.stats;
    this.save.totalServed += st.served;
    this.save.bestDay = Math.max(this.save.bestDay, st.earned + st.tips);
    const day = this.save.day;
    const maxDay = Math.max(...PIZZAS.map((p) => p.unlockDay));
    this.save.day = day + 1;
    this.persist();
    this.hud.summary(day, st, this.save.money, day + 1 <= maxDay ? newOnDay(day + 1) : []);
    document.getElementById('btn-next').textContent = `Start Day ${this.save.day}`;
  }

  // ---------- serving ----------
  serve(pie, order) {
    const pz = pizza(order.pizzaId);
    const res = evaluate(pie, pz);
    this.held = null;
    pie.dispose();
    if (res.stars === 0) {
      this.audio.bad();
      this.hud.result(res, pz, 0, 0, order.type);
      this.hud.toast('They sent it back. Make it again!', 'bad');
    } else {
      const pay = Math.round(pz.price.pie18 * (0.5 + 0.5 * res.quality) * 100) / 100;
      const tip = res.stars === 3 && order.timeLeft > order.patience * 0.5 ? Math.round(pz.price.pie18 * 0.15 * 100) / 100 : 0;
      this.orders.complete(order, pay, tip, res.stars);
      this.addMoney(pay + tip);
      this.audio.cash();
      this.hud.result(res, pz, pay, tip, order.type);
    }
    this.exitStation();
  }

  // ---------- stations ----------
  findFocus() {
    const cam = this.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    let best = null, bestAng = 0.55;
    for (const s of this.stations) {
      const to = s.pos.clone().sub(cam.position);
      const flat = Math.hypot(to.x, to.z);
      if (flat > 2.1) continue;
      const ang = dir.angleTo(to.normalize());
      if (ang < bestAng) { bestAng = ang; best = s; }
    }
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
    this.hud.crosshair(false);
    this.hud.prompt('');
    this.refreshStationUI();
  }

  exitStation() {
    const s = this.active;
    if (!s) return;
    s.exit();
    this.active = null;
    this.hud.station(null);
    this.refreshRecipe();
    this.startTween(this.walkPose.pos, this.walkPose.quat, () => {
      this.mode = 'walk';
      this.player.lock();
      setTimeout(() => {
        if (this.mode === 'walk' && !this.player.locked) this.pause(true);
      }, 350);
    });
    this.mode = 'tween';
  }

  startTween(pos, quat, done) {
    this.tween = { p0: this.camera.position.clone(), q0: this.camera.quaternion.clone(), p1: pos.clone(), q1: quat.clone(), t: 0, done };
  }

  refreshStationUI() {
    this.hud.station(this.active);
    this._toolSig = this.active ? this.active.tools().map((t) => t.label + t.disabled + t.active).join('|') : '';
    this.refreshRecipe();
  }

  refreshRecipe() {
    this.hud.recipe(this.held || this.active?.workingPie() || null);
  }

  // ---------- input ----------
  bindInput() {
    const ndc = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const rayFor = (e) => {
      this.raycaster.setFromCamera(ndc(e), this.camera);
      return this.raycaster;
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      if (this.mode === 'walk' && !this.player.locked) { this.pause(false); this.player.lock(); return; }
      if (this.mode === 'station' && this.active && e.button === 0) {
        this.canvas.setPointerCapture?.(e.pointerId);
        this.active.onDown(rayFor(e), e);
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'station' && this.active) this.active.onMove(rayFor(e), e);
    });
    addEventListener('pointerup', (e) => {
      if (this.mode === 'station' && this.active) this.active.onUp(rayFor(e), e);
    });
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (this.mode === 'station') {
        if (e.code === 'Escape' || e.code === 'KeyE') { this.exitStation(); return; }
        if (this.active.onKey(e.code)) this.refreshStationUI();
        return;
      }
      if (this.mode === 'walk' && this.player.locked) {
        if (e.code === 'KeyE' && this.focus) this.enterStation(this.focus);
        if (e.code === 'KeyQ' && this.held) {
          if (performance.now() - this.trashArmed < 2500) {
            this.held.dispose();
            this.setHeld(null);
            this.hud.toast('Tossed it in the trash.');
            this.trashArmed = 0;
          } else {
            this.trashArmed = performance.now();
            this.hud.toast('Press Q again to throw this pie away.', 'bad');
          }
        }
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.mode === 'walk' && !this.player.locked) this.pause(true);
      if (this.player.locked) this.pause(false);
    });
    const on = (id, fn) => document.getElementById(id).addEventListener('click', fn);
    on('btn-start', () => this.startDay());
    on('btn-new', () => {
      if (!confirmNew()) return;
      store.wipe();
      this.save = structuredClone(store.DEFAULT_SAVE);
      this.applySettings();
      this.showTitle();
    });
    on('btn-resume', () => { this.pause(false); this.player.lock(); });
    on('btn-quit', () => {
      this.persist();
      this.clearDay();
      this.mode = 'title';
      this.hud.show('pause', false);
      this.showTitle();
    });
    on('btn-next', () => this.startDay());
    document.getElementById('opt-sens').addEventListener('input', (e) => {
      this.save.settings.sensitivity = +e.target.value;
      this.applySettings();
      this.persist();
    });
    document.getElementById('opt-vol').addEventListener('input', (e) => {
      this.save.settings.volume = +e.target.value;
      this.applySettings();
      this.persist();
    });
    function confirmNew() {
      const b = document.getElementById('btn-new');
      if (b.dataset.armed) { delete b.dataset.armed; b.textContent = 'New game'; return true; }
      b.dataset.armed = '1';
      b.textContent = 'Click again to erase your save';
      setTimeout(() => { delete b.dataset.armed; b.textContent = 'New game'; }, 3000);
      return false;
    }
  }

  pause(on) {
    if (this.mode !== 'walk' && on) return;
    this.paused = on;
    this.hud.show('pause', on);
    if (on) this.persist();
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  // ---------- loop ----------
  frame() {
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    for (const a of this.room.animated) a(dt);
    const running = this.mode === 'station' || this.mode === 'tween' || (this.mode === 'walk' && !this.paused);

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
      this.player.update(dt);
      this.orders.update(dt);
      for (const s of this.stations) s.update(dt);
      this.customers.update(dt, this.camera);
      if (this.orders.dayOver && this.orders.open.length === 0 && this.mode === 'walk') this.endDay();
    }

    if (this.mode === 'walk' && this.player.locked) {
      this.focus = this.findFocus();
      this.hud.crosshair(true);
      this.hud.prompt(this.focus ? `E: ${this.focus.name}` : this.held ? 'Q: throw away pie' : '');
    } else if (this.mode !== 'station') {
      this.hud.prompt('');
    }

    this.uiTimer -= dt;
    if (this.uiTimer <= 0 && this.mode !== 'title') {
      this.uiTimer = 0.2;
      const closing = this.orders.dayOver ? ' · closing' : '';
      this.hud.top(this.orders.day, this.orders.clock() + closing, this.save.money);
      this.hud.tickets(this.orders.open);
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
