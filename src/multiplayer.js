// Co-op multiplayer, step 1 (Gama, 2026-12-15): up to 10 players in one shop.
// One player hosts and gets a 5-letter room code (or makes the game public so anyone can find it).
// Friends type the code (or pick it from the public list) to join from their own computer.
// The host's game runs the real shop: customers, orders, money and the clock. Guests see the
// host's customers and tickets and walk around with everyone else. Every player sees the others
// as a person with their name over their head, and what they're carrying.
// Step 2 (next): guests can make pies, serve and share stations through the host.
import * as THREE from 'three';
import { connect, makeCode, MAX_PLAYERS } from './net.js';
import { person } from './branches.js';

const SHIRTS = ['#c41e1e', '#1d6fb8', '#2a9d8f', '#e76f51', '#6d597a', '#f4a261', '#264653', '#8ab17d', '#b5838d'];
const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];

function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillRect(0, 8, 256, 48);
  g.fillStyle = '#fff';
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.fillText(text.slice(0, 16), 128, 43);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.set(0.9, 0.225, 1);
  s.position.y = 2.15;
  return s;
}

export class Multiplayer {
  constructor(game) {
    this.game = game;
    this.mode = null; // 'host' | 'guest'
    this.remotes = new Map(); // id -> { name, mesh, to, ry }
    this.ghosts = new Map(); // guest: host's customers by order id
    this.tickets = [];
    this.hostClock = '';
    this.hostMoney = 0;
    this.publicGames = new Map(); // code -> { name, players, seen }
    this.t = 0;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.panel = this.makePanel();
  }

  get guest() { return this.mode === 'guest'; }
  get host() { return this.mode === 'host'; }
  get count() { return this.remotes.size + 1; }
  get myName() { return this.game.save?.name || 'Player'; }

  // ---------- hosting ----------
  hostGame(isPublic) {
    if (this.mode) return;
    this.code = makeCode();
    this.isPublic = isPublic;
    this.mode = 'host';
    this.net = connect('shop-' + this.code, { maxUsers: MAX_PLAYERS });
    this.wire();
    this.net.on('hello', (d, from) => {
      if (this.count >= MAX_PLAYERS) { this.net.send('full', {}, from); return; }
      this.addRemote(from, d.name);
      this.net.send('welcome', { host: this.myName, players: [...this.remotes].map(([id, r]) => ({ id, name: r.name })) }, from);
      this.game.hud.toast(`${d.name} joined your shop!`, 'good');
      this.render();
    });
    this.net.on('do', (d) => this.handleIntent(d));
    if (isPublic) this.openLobby(true);
    this.render();
  }

  // a guest did something in the shop: do it for real here (the host's game is the real shop)
  handleIntent(d) {
    const g = this.game, o = g.orders.list.find((x) => x.id === d.id);
    const who = d.n || 'A friend';
    if (d.type === 'ringUp' && o?.status === 'register') { g.orders.ringUp(o); g.hud.toast(`${who} rang up #${o.id}.`, 'good'); }
    else if (d.type === 'cup' && o?.needsCup) g.orders.giveCup(o, who);
    else if (d.type === 'complete' && o?.status === 'open') {
      const pay = Math.max(0, Math.min(200, +d.pay || 0)), tip = Math.max(0, Math.min(100, +d.tip || 0)), stars = Math.max(0, Math.min(3, d.stars | 0));
      g.orders.complete(o, pay, tip, stars, !!d.delivered);
      g.addMoney(pay + tip);
      g.audio?.cash();
      g.hud.toast(`${who} served #${o.id} ${'★'.repeat(stars)}`, 'good');
    } else if (d.type === 'seat' || d.type === 'menu') {
      const c = g.customers.list.find((x) => x.order.id === d.id);
      if (c && ((d.type === 'seat' && c.state === 'host') || (d.type === 'menu' && c.state === 'seated' && !c.hasMenu))) {
        if (d.type === 'seat') g.customers.seat(c); else g.customers.giveMenu(c);
        g.hud.toast(`${who} ${d.type === 'seat' ? 'seated' : 'handed a menu to'} #${d.id}.`, 'good');
      }
    }
  }

  // guest: ask the host's game to do something
  intent(type, o, extra = {}) {
    if (!this.guest) return;
    this.net.send('do', { type, id: o.id, n: this.myName, ...extra }, this.hostId);
  }

  // guest: the host's diners you can seat or hand a menu (looks like a customer to findDiner)
  dinerTargets() {
    return [...this.ghosts.entries()].map(([id, gh]) => ({ ghostId: id, group: gh.mesh, state: gh.state, hasMenu: gh.hasMenu, order: { id, status: gh.status } }));
  }

  // ---------- joining ----------
  joinGame(code) {
    code = String(code || '').trim().toUpperCase();
    if (this.mode || code.length !== 5) return;
    this.code = code;
    this.mode = 'joining';
    this.net = connect('shop-' + code, { maxUsers: MAX_PLAYERS });
    this.wire();
    this.net.onJoin((id) => { if (this.mode === 'joining') this.net.send('hello', { name: this.myName }, id); });
    this.net.on('welcome', (d, from) => {
      if (this.mode !== 'joining') return;
      this.mode = 'guest';
      this.hostId = from;
      this.addRemote(from, d.host);
      this.enterGuestMode();
      this.game.hud.toast(`You joined ${d.host}'s shop!`, 'good');
      this.render();
    });
    this.net.on('full', () => { this.game.hud.toast('That shop is full (10 players).', 'bad'); this.leave(); });
    this.net.on('world', (w) => this.applyWorld(w));
    this.closeLobby();
    this.render();
    setTimeout(() => { if (this.mode === 'joining') { this.game.hud.toast(`Couldn't find a shop with code ${code}.`, 'bad'); this.leave(); } }, 20000);
  }

  // messages both sides use
  wire() {
    this.net.ready.then(() => this.render());
    this.net.on('pose', (p, from) => {
      const r = this.remotes.get(from) || (this.host ? null : this.addRemote(from, p.n));
      if (!r) return;
      r.to.set(p.x, 0, p.z);
      r.ry = p.r;
      r.held.visible = !!p.h;
      if (p.n && p.n !== r.name) this.renameRemote(r, p.n);
    });
    this.net.onLeave((id) => {
      const r = this.remotes.get(id);
      if (!r) return;
      this.game.hud.toast(`${r.name} left.`, 'bad');
      r.mesh.removeFromParent();
      this.remotes.delete(id);
      if (this.guest && id === this.hostId) { this.game.hud.toast('The host left. Back to your own shop.', 'bad'); this.leave(); }
      this.render();
    });
  }

  addRemote(id, name = 'Player') {
    if (this.remotes.has(id)) return this.remotes.get(id);
    const i = this.remotes.size;
    const mesh = person(SHIRTS[i % SHIRTS.length], SKIN[(i * 2) % SKIN.length], true);
    const held = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14), new THREE.MeshLambertMaterial({ color: '#e8c27a' }));
    held.position.set(0, 1.02, 0.35);
    held.visible = false;
    mesh.add(held);
    const tag = nameTag(name);
    mesh.add(tag);
    this.group.add(mesh);
    const r = { name, mesh, held, tag, to: new THREE.Vector3(0, 0, 0), ry: 0 };
    this.remotes.set(id, r);
    return r;
  }

  renameRemote(r, name) {
    r.name = name;
    r.tag.removeFromParent();
    r.tag = nameTag(name);
    r.mesh.add(r.tag);
  }

  // guests don't run their own customers, workers or day: the host's shop is the real one
  enterGuestMode() {
    const g = this.game;
    g.orders.auto = false;
    for (const o of g.orders.list) o.status = 'gone';
    g.customers.clear();
    for (const w of g.workers.list) w.group.visible = false;
  }

  applyWorld(w) {
    this.hostClock = w.clock;
    this.hostMoney = w.money;
    this.tickets = w.tickets.map((o) => ({ ...o, patience: o.patience < 0 ? Infinity : o.patience, customer: { state: o.cs, hasMenu: o.cm } }));
    // mirror the host's orders locally so your stations (register, box, plate, slice case) can use them
    const list = this.game.orders.list, ids = new Set();
    for (const t of this.tickets) {
      ids.add(t.id);
      let o = list.find((x) => x.id === t.id);
      if (!o) { o = { id: t.id, mirror: true, paid: 0 }; list.push(o); }
      if (o.status === 'pending' && t.status === 'register') continue; // waiting for the host to ring it up
      if (o.status === 'done') continue; // you just served it; the host will drop it from the list
      Object.assign(o, { type: t.type, pizzaId: t.pizzaId, soda: t.soda, status: t.status, needsCup: o.needsCup === false && t.needsCup ? false : t.needsCup, timeLeft: t.timeLeft, patience: t.patience, customer: t.customer });
    }
    for (const o of list) if (o.mirror && !ids.has(o.id)) o.status = 'gone';
    this.game.orders.list = list.filter((o) => !(o.mirror && o.status === 'gone'));
    const seen = new Set();
    for (const c of w.customers) {
      seen.add(c.id);
      let gh = this.ghosts.get(c.id);
      if (!gh) {
        gh = { mesh: person(SHIRTS[(c.id * 3) % SHIRTS.length], SKIN[c.id % SKIN.length]), to: new THREE.Vector3(c.x, 0, c.z) };
        gh.mesh.position.copy(gh.to);
        this.group.add(gh.mesh);
        this.ghosts.set(c.id, gh);
      }
      gh.to.set(c.x, c.y || 0, c.z);
      gh.mesh.rotation.y = c.r;
      gh.state = c.s; gh.hasMenu = c.m; gh.status = c.st;
    }
    for (const [id, gh] of this.ghosts) if (!seen.has(id)) { gh.mesh.removeFromParent(); this.ghosts.delete(id); }
    // the host's hired workers
    this.crew = this.crew || new Map();
    const wseen = new Set();
    for (const wk of w.workers || []) {
      const key = wk.i + ':' + wk.n;
      wseen.add(key);
      let cw = this.crew.get(key);
      if (!cw) {
        const mesh = person(SHIRTS[(wk.i + 4) % SHIRTS.length], SKIN[(wk.i * 3 + 1) % SKIN.length], true);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.4), new THREE.MeshLambertMaterial({ color: '#f4f1ea' }));
        box.position.set(0, 1.02, 0.35);
        mesh.add(box);
        mesh.add(nameTag(wk.n));
        mesh.position.set(wk.x, 0, wk.z);
        this.group.add(mesh);
        cw = { mesh, box, to: new THREE.Vector3() };
        this.crew.set(key, cw);
      }
      cw.to.set(wk.x, 0, wk.z);
      cw.mesh.rotation.y = wk.r;
      cw.box.visible = !!wk.c;
    }
    for (const [k, cw] of this.crew) if (!wseen.has(k)) { cw.mesh.removeFromParent(); this.crew.delete(k); }
  }

  // host: what guests need to see of the shop
  worldSnapshot() {
    const g = this.game;
    return {
      clock: g.orders.clock(),
      money: g.save.money,
      customers: g.customers.list.filter((c) => c.state !== 'leaving').map((c) => ({ id: c.order.id, x: +c.group.position.x.toFixed(2), z: +c.group.position.z.toFixed(2), y: +c.group.position.y.toFixed(2), r: +c.group.rotation.y.toFixed(2), s: c.state, m: !!c.hasMenu, st: c.order.status })),
      workers: g.workers.list.map((w, i) => ({ i, x: +w.group.position.x.toFixed(2), z: +w.group.position.z.toFixed(2), r: +w.group.rotation.y.toFixed(2), c: w.group.userData.carry?.visible ? 1 : 0, n: w.name })),
      tickets: g.orders.list.filter((o) => o.status === 'open' || o.status === 'register' || o.status === 'seating').map((o) => ({ id: o.id, type: o.type, pizzaId: o.pizzaId, soda: o.soda, status: o.status, needsCup: o.needsCup, timeLeft: o.timeLeft, patience: o.patience === Infinity ? -1 : o.patience, cs: o.customer?.state, cm: !!o.customer?.hasMenu })),
    };
  }

  update(dt) {
    if (!this.net || !this.mode) return;
    this.t += dt;
    // everyone moves smoothly toward where they last said they were
    for (const r of this.remotes.values()) {
      r.mesh.position.lerp(r.to, Math.min(1, dt * 10));
      r.mesh.rotation.y = r.ry;
    }
    for (const gh of this.ghosts.values()) gh.mesh.position.lerp(gh.to, Math.min(1, dt * 8));
    for (const cw of this.crew?.values() || []) cw.mesh.position.lerp(cw.to, Math.min(1, dt * 8));
    this.poseT = (this.poseT || 0) - dt;
    if (this.poseT <= 0 && this.mode !== 'joining') {
      this.poseT = 0.1;
      const c = this.game.camera, dir = new THREE.Vector3();
      c.getWorldDirection(dir);
      this.net.send('pose', { x: +c.position.x.toFixed(2), z: +c.position.z.toFixed(2), r: +Math.atan2(dir.x, dir.z).toFixed(2), h: this.game.held ? 1 : 0, n: this.myName });
    }
    if (this.host) {
      this.worldT = (this.worldT || 0) - dt;
      if (this.worldT <= 0 && this.remotes.size) { this.worldT = 0.2; this.net.send('world', this.worldSnapshot()); }
      this.announceT = (this.announceT || 0) - dt;
      if (this.lobby && this.announceT <= 0) { this.announceT = 3; this.announce(); }
    }
    if (this.panel.style.display === 'flex') { this.renderT = (this.renderT || 0) - dt; if (this.renderT <= 0) { this.renderT = 1; this.render(); } }
  }

  // ---------- public games (a shared lobby room everyone listens in) ----------
  openLobby(asHost = false) {
    if (this.lobby) return;
    this.lobby = connect('lobby');
    this.lobby.on('host-info', (d) => { this.publicGames.set(d.code, { ...d, seen: performance.now() }); this.render(); });
    this.lobby.on('host-gone', (d) => { this.publicGames.delete(d.code); this.render(); });
    if (asHost) this.lobby.onJoin(() => this.announce());
  }

  announce() {
    if (this.host && this.isPublic) this.lobby?.send('host-info', { code: this.code, name: this.myName, players: this.count, max: MAX_PLAYERS, day: this.game.save.day });
  }

  closeLobby() {
    if (!this.lobby || (this.host && this.isPublic)) return;
    this.lobby.leave();
    this.lobby = null;
  }

  leave() {
    const wasGuest = this.guest || this.mode === 'joining';
    if (this.host && this.isPublic) this.lobby?.send('host-gone', { code: this.code });
    this.net?.leave();
    this.lobby?.leave();
    this.net = null; this.lobby = null; this.mode = null;
    for (const r of this.remotes.values()) r.mesh.removeFromParent();
    for (const gh of this.ghosts.values()) gh.mesh.removeFromParent();
    for (const cw of this.crew?.values() || []) cw.mesh.removeFromParent();
    this.crew?.clear();
    this.remotes.clear(); this.ghosts.clear(); this.tickets = [];
    this.render();
    // a guest's own shop was paused while away: reload it fresh from the save
    if (wasGuest) setTimeout(() => location.reload(), 300);
  }

  // ---------- the "Play with friends" screen ----------
  makePanel() {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.id = 'mp-panel';
    el.innerHTML = `<div class="panel mp"><h2>Play with friends</h2><div class="mp-body"></div><div class="buttons"><button class="big mp-done">Back</button></div></div>`;
    document.body.appendChild(el);
    el.querySelector('.mp-done').addEventListener('click', () => this.close());
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.act === 'host') this.hostGame(false);
      if (b.dataset.act === 'host-public') this.hostGame(true);
      if (b.dataset.act === 'join') this.joinGame(el.querySelector('.mp-code')?.value);
      if (b.dataset.join) this.joinGame(b.dataset.join);
      if (b.dataset.act === 'leave') this.leave();
    });
    return el;
  }

  render() {
    if (!this.panel || this.panel.style.display !== 'flex') return;
    const body = this.panel.querySelector('.mp-body');
    const now = performance.now();
    for (const [k, v] of this.publicGames) if (now - v.seen > 10000) this.publicGames.delete(k);
    const players = `<p class="mp-players"><b>In this shop (${this.count}/${MAX_PLAYERS}):</b> ${[this.myName + ' (you)', ...[...this.remotes.values()].map((r) => r.name)].join(', ')}</p>`;
    if (this.host) {
      body.innerHTML = `<p>You're hosting${this.isPublic ? ' a <b>public</b> game (anyone can find it)' : ''}. Tell your friends this code:</p><p class="mp-codebig">${this.code}</p>${players}<p class="fine">Up to 10 players and 10 hired workers. Your shop, money and customers are shared.</p><div class="buttons"><button data-act="leave">Stop hosting</button></div>`;
    } else if (this.guest || this.mode === 'joining') {
      body.innerHTML = this.guest ? `<p>You're in a friend's shop (code <b>${this.code}</b>).</p>${players}<p class="fine">Step 1: you can walk around together and see the same customers and tickets. Making pies together comes next.</p><div class="buttons"><button data-act="leave">Leave and go back to my shop</button></div>`
        : `<p>Looking for shop <b>${this.code}</b>…</p><div class="buttons"><button data-act="leave">Cancel</button></div>`;
    } else {
      const list = [...this.publicGames.values()].sort((a, b) => b.players - a.players);
      body.innerHTML = `<h3>Host</h3><div class="buttons"><button data-act="host">Host with a code (friends only)</button><button data-act="host-public">Host a public game</button></div>
        <h3>Join</h3><div class="buttons"><input class="mp-code" maxlength="5" placeholder="CODE" /><button data-act="join">Join</button></div>
        <h3>Public games</h3>${list.length ? list.map((g) => `<div class="city-row"><div><b>${g.name}'s shop</b><br><small>Day ${g.day} · ${g.players}/${g.max} players</small></div><div><button data-join="${g.code}" ${g.players >= g.max ? 'disabled' : ''}>Join</button></div></div>`).join('') : '<p class="fine">Looking for public games… (they show up here when someone hosts one)</p>'}`;
    }
  }

  show(prev) {
    this.prev = prev;
    if (prev) prev.style.display = 'none';
    this.panel.style.display = 'flex';
    if (!this.mode) this.openLobby();
    this.render();
  }

  close() {
    this.panel.style.display = 'none';
    if (!this.mode) this.closeLobby();
    if (this.prev) this.prev.style.display = 'flex';
    this.prev = null;
  }
}
