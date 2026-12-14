// Work stations. Press E to zoom in, use the mouse (and 1-9) to work, Esc / E to step back.
import * as THREE from 'three';
import { Pie } from './pie.js';
import { ingredient, pizza, makeLineIngredients, finishIngredients, money } from './data.js';
import { evaluate } from './scoring.js';
import { COUNTER, BACK } from './room.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

class Station {
  constructor(game, cfg) {
    Object.assign(this, cfg);
    this.game = game;
    this.pie = null;
    this.selected = null;
  }
  canEnter() { return true; }
  acceptsPie() { return false; }
  enter() {
    const g = this.game;
    if (g.held && !this.pie && this.acceptsPie(g.held)) {
      this.pie = g.held;
      g.setHeld(null);
      this.placePie(this.pie);
    }
  }
  placePie(pie) {
    this.game.scene.add(pie.group);
    pie.group.position.copy(this.spot);
    pie.group.rotation.set(0, 0, 0);
    pie.group.scale.setScalar(1);
  }
  exit() {
    const g = this.game;
    if (this.carryOnExit && this.pie && !g.held) {
      g.setHeld(this.pie);
      this.pie = null;
    }
  }
  workingPie() { return this.pie; }
  tools() { return []; }
  help() { return ''; }
  onDown() {}
  onMove() {}
  onUp() {}
  onKey(code) {
    const m = code.match(/^Digit(\d)$/);
    if (!m) return false;
    const n = m[1] === '0' ? 10 : +m[1];
    const t = this.tools().filter((x) => x.key)[n - 1];
    if (t && !t.disabled) {
      t.onClick();
      this.game.refreshStationUI();
      return true;
    }
    return false;
  }
  update() {}
  // pie-local (u, v) under the mouse
  pieUV(ray, pie = this.pie) {
    if (!pie) return null;
    const wp = new THREE.Vector3();
    pie.group.getWorldPosition(wp);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(wp.y + (pie.stretchDone ? pie.topY : 0.02)));
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { u: (hit.x - wp.x) / pie.size, v: (hit.z - wp.z) / pie.size };
  }
}

// ---------------- DOUGH ----------------
class DoughStation extends Station {
  constructor(game) {
    super(game, {
      id: 'dough', name: 'Dough station', carryOnExit: true,
      pos: v3(-4.6, BACK.top, -4.45), spot: v3(-4.45, BACK.top + 0.03, -4.45),
      view: { pos: v3(-4.7, 1.85, -3.45), target: v3(-4.7, BACK.top, -4.5) },
    });
    this.dragging = false;
  }
  canEnter() {
    if (this.game.held && !this.game.held.stretchDone && !this.pie) return true;
    if (this.game.held && !this.pie) return 'Your hands are full. Take that pie to the next station.';
    return true;
  }
  acceptsPie(p) { return !p.stretchDone; }
  targets() {
    const g = this.game;
    const taken = g.piesInPlay().map((p) => p.orderId).filter(Boolean);
    const out = g.orders.open.filter((o) => o.type !== 'slice' && !taken.includes(o.id)).map((o) => ({
      label: `${o.type === 'dine' ? 'Dining' : 'Take-out'} #${o.id}: ${pizza(o.pizzaId).name}`, pizzaId: o.pizzaId, orderId: o.id,
    }));
    for (const p of g.orders.menu) if (p.price.slice != null) out.push({ label: `Slice case: ${p.name}`, pizzaId: p.id, orderId: null });
    return out;
  }
  ensureTarget() {
    const g = this.game;
    const list = this.targets();
    if (!g.target || !list.find((t) => t.pizzaId === g.target.pizzaId && t.orderId === g.target.orderId)) g.target = list[0] || null;
  }
  tools() {
    const g = this.game;
    if (this.pie) return [];
    this.ensureTarget();
    return [
      { label: 'Dough ball (round pie)', key: true, color: '#efe2c4', onClick: () => this.take('dough_ball') },
      { label: 'Pan (square pie)', key: true, color: '#222', onClick: () => this.take('pan') },
      ...this.targets().map((t) => ({
        label: t.label, group: 'What are you making?', active: g.target && t.pizzaId === g.target.pizzaId && t.orderId === g.target.orderId,
        onClick: () => { g.target = t; },
      })),
    ];
  }
  take(base) {
    const g = this.game;
    if (!g.target) return g.hud.toast('Nothing to make yet.');
    this.pie = new Pie({ base, targetPizzaId: g.target.pizzaId, orderId: g.target.orderId });
    this.placePie(this.pie);
    g.hud.toast(base === 'pan' ? 'Pan out with a dough ball. Now put it in the flour.' : 'Grabbed a dough ball. Now put it in the flour.');
    g.audio?.thud();
  }
  help() {
    const p = this.pie;
    if (!p) return 'Pick what you are making, then grab a dough ball (round) or a pan (square).';
    if (!p.floured) return 'Put it in the flour: click the flour bin (or press F).';
    if (!p.pressed) return 'Press the middle first: click the center of the dough.';
    if (!p.stretchDone) return 'Hold the mouse and work it outward toward the edge. Stop before the edge to leave a rim.';
    return 'Dough is ready! Step back (E / Esc) to carry it to the make line.';
  }
  onKey(code) {
    if (code === 'KeyF') { this.flour(); return true; }
    return super.onKey(code);
  }
  flour() {
    const p = this.pie;
    if (!p || p.floured) return;
    p.flour();
    this.game.hud.toast('Floured.');
    this.game.audio?.puff();
    this.game.refreshStationUI();
  }
  onDown(ray) {
    const p = this.pie;
    const props = this.game.room.props;
    const hits = ray.intersectObjects([props.flourBin, props.doughTray, props.panStack], true);
    if (hits.length) {
      const o = hits[0].object;
      if (o === props.flourBin) return this.flour();
      if (!p && o === props.doughTray) { this.take('dough_ball'); return this.game.refreshStationUI(); }
      if (!p && props.panStack.children.includes(o)) { this.take('pan'); return this.game.refreshStationUI(); }
    }
    if (!p) return;
    const uv = this.pieUV(ray);
    if (!uv) return;
    if (!p.floured) return this.game.hud.toast('Flour first! Click the flour bin.');
    if (!p.pressed) {
      if (Math.hypot(uv.u, uv.v) > 1.3) return;
      const msg = p.press(uv.u, uv.v);
      this.game.hud.toast(msg, p.centerFirst ? 'good' : 'bad');
      this.game.audio?.thud();
      this.game.refreshStationUI();
      return;
    }
    this.dragging = true;
  }
  onMove(ray) {
    if (!this.dragging || !this.pie || this.pie.stretchDone) return;
    const uv = this.pieUV(ray);
    if (!uv) return;
    const ev = this.pie.stretch(uv.u, uv.v);
    if (ev === 'rim' && !this.rimWarned) {
      this.rimWarned = true;
      this.game.hud.toast('Careful, you are pressing the rim flat!', 'bad');
      setTimeout(() => (this.rimWarned = false), 2500);
    }
    if (this.pie.stretchDone) {
      this.dragging = false;
      this.game.hud.toast('Stretched with a nice rim. Off to the make line!', 'good');
      this.game.refreshStationUI();
    }
  }
  onUp() { this.dragging = false; }
}

// --------------- MAKE LINE & FINISH (painting + pieces) ---------------
class ToppingStation extends Station {
  constructor(game, cfg) {
    super(game, cfg);
    this.down = false;
    this.last = null;
  }
  ingredientList() { return []; }
  recipeIngredients() { return []; }
  tools() {
    if (!this.pie) return [];
    const want = this.recipeIngredients();
    const list = this.ingredientList();
    const ordered = [...want.map((id) => list.find((i) => i.id === id)).filter(Boolean), ...list.filter((i) => !want.includes(i.id))];
    return ordered.map((i) => ({
      label: i.name, key: true, color: i.color, active: this.selected === i.id,
      group: want.includes(i.id) ? 'On this pie' : 'Other bins',
      onClick: () => { this.selected = i.id; },
    }));
  }
  apply(uv) {
    const ing = ingredient(this.selected);
    if (!ing) return;
    if (ing.style === 'pieces') {
      if (this.last && Math.hypot(uv.u - this.last.u, uv.v - this.last.v) < 0.16) return;
      if (this.pie.addPiece(ing.id, uv.u, uv.v, this.phase)) this.game.audio?.tick();
    } else {
      if (this.last && Math.hypot(uv.u - this.last.u, uv.v - this.last.v) < 0.025) return;
      this.pie.paint(ing.id, uv.u, uv.v, this.phase);
    }
    this.last = uv;
  }
  onDown(ray) {
    if (!this.pie) return;
    if (!this.selected) return this.game.hud.toast('Pick a bin first (1-9 or click one).');
    const uv = this.pieUV(ray);
    if (!uv) return;
    this.down = true;
    this.last = null;
    this.apply(uv);
  }
  onMove(ray) {
    if (!this.down || !this.pie) return;
    const uv = this.pieUV(ray);
    if (uv) this.apply(uv);
  }
  onUp() {
    if (this.down) this.game.refreshRecipe();
    this.down = false;
  }
}

class MakeLine extends ToppingStation {
  constructor(game) {
    super(game, {
      id: 'make', name: 'Make line', carryOnExit: true, phase: 'pre',
      pos: v3(-1, BACK.top, -4.4), spot: v3(-1.0, BACK.top + 0.01, -4.3),
      view: { pos: v3(-1.0, 1.75, -3.55), target: v3(-1.0, BACK.top, -4.35) },
    });
  }
  canEnter() {
    const g = this.game;
    if (!g.held && !this.pie) return 'Bring a stretched dough here.';
    if (g.held && !g.held.stretchDone) return 'Finish stretching the dough first.';
    if (g.held && g.held.baked) return 'This pie is already baked. Take it to the finish & cut counter.';
    if (g.held && this.pie) return 'There is already a pie on the make line.';
    return true;
  }
  acceptsPie(p) { return p.stretchDone && !p.baked; }
  ingredientList() { return makeLineIngredients(); }
  recipeIngredients() { const p = pizza(this.pie?.targetPizzaId); return p ? p.recipe.layers.flat() : []; }
  help() {
    const p = pizza(this.pie?.targetPizzaId);
    const upside = p && p.recipe.layers[0].some((i) => ingredient(i).kind === 'cheese');
    return `Pick a bin, then click and drag on the pie. ${upside ? 'On this one the CHEESE goes down first.' : 'Sauce, then cheese, then toppings.'} Step back to carry it to the oven.`;
  }
}

class FinishStation extends ToppingStation {
  constructor(game) {
    super(game, {
      id: 'finish', name: 'Finish & cut counter', carryOnExit: true, phase: 'post',
      pos: v3(0, COUNTER.top, 0.35), spot: v3(0, COUNTER.top + 0.01, 0.3),
      view: { pos: v3(0, 1.85, -0.45), target: v3(0, COUNTER.top, 0.3) },
    });
    const m = new THREE.LineBasicMaterial({ color: '#ffffff' });
    this.preview = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(0, 0, 0)]), m);
    this.preview.visible = false;
    game.scene.add(this.preview);
  }
  canEnter() {
    const g = this.game;
    if (!g.held && !this.pie) return 'Bring a pie out of the oven here.';
    if (g.held && !g.held.baked) return 'That pie has not been in the oven yet.';
    if (g.held && this.pie) return 'There is already a pie on the cutting board.';
    return true;
  }
  acceptsPie(p) { return p.baked; }
  ingredientList() { return finishIngredients(); }
  recipeIngredients() { const p = pizza(this.pie?.targetPizzaId); return p ? p.recipe.finish : []; }
  tools() {
    if (!this.pie) return [];
    const pz = pizza(this.pie.targetPizzaId);
    return [
      { label: `Pizza wheel (cut ${pz ? pz.recipe.cut : 8})`, key: true, color: '#c0c0c0', active: this.selected === 'wheel', group: 'Cut', onClick: () => { this.selected = 'wheel'; } },
      ...super.tools(),
    ];
  }
  help() {
    const pz = pizza(this.pie?.targetPizzaId);
    if (this.selected === 'wheel') return pz?.shape === 'square' ? 'Drag straight across: 2 cuts one way and 3 the other = 12 squares.' : 'Drag across through the middle. 4 cuts = 8 slices.';
    return 'Add what goes on after the oven, then pick the pizza wheel (1) and cut. Step back to box, plate, or load the slice case.';
  }
  onDown(ray) {
    if (this.selected === 'wheel' && this.pie) {
      const uv = this.pieUV(ray);
      if (!uv) return;
      this.cutStart = uv;
      this.preview.visible = true;
      this.updatePreview(uv);
      return;
    }
    super.onDown(ray);
  }
  updatePreview(uv) {
    const s = this.pie.size, p = this.pie.group.position, y = p.y + this.pie.topY + 0.02;
    const a = this.cutStart;
    this.preview.geometry.setFromPoints([v3(p.x + a.u * s, y, p.z + a.v * s), v3(p.x + uv.u * s, y, p.z + uv.v * s)]);
  }
  onMove(ray) {
    if (this.cutStart) {
      const uv = this.pieUV(ray);
      if (uv) { this.updatePreview(uv); this.cutEnd = uv; }
      return;
    }
    super.onMove(ray);
  }
  onUp(ray) {
    if (this.cutStart) {
      const end = this.pieUV(ray) || this.cutEnd;
      if (end) {
        const r = this.pie.addCut(this.cutStart, end);
        this.game.hud.toast(r.msg, r.ok ? 'good' : 'bad');
        if (r.ok) this.game.audio?.slice();
      }
      this.cutStart = null;
      this.preview.visible = false;
      this.game.refreshRecipe();
      return;
    }
    super.onUp(ray);
  }
}

// ---------------- OVEN ----------------
class OvenStation extends Station {
  constructor(game) {
    super(game, {
      id: 'oven', name: 'Oven', pos: v3(3.3, 0.9, -3.9),
      view: { pos: v3(3.3, 1.45, -2.45), target: v3(3.3, 0.85, -3.9) },
    });
    this.decks = [null, null, null];
    const doors = game.room.props.ovenDecks;
    this.doorMats = doors.map((d) => {
      const m = new THREE.MeshStandardMaterial({ color: '#2b2b2b', metalness: 0.5, roughness: 0.4, emissive: '#000000' });
      d.material = m;
      return m;
    });
  }
  bakeRate(p) { return p.shape === 'square' ? 1 / 30 : 1 / 22; }
  canEnter() {
    if (this.game.held && !this.game.held.stretchDone) return 'Stretch the dough before it goes in the oven.';
    if (this.game.held && this.game.held.baked) return 'That one is already baked.';
    return true;
  }
  tools() {
    return this.decks.map((p, i) => ({
      label: p ? `Deck ${i + 1}: pull ${pizza(p.targetPizzaId)?.name ?? 'pie'}${p.bake > 1.3 ? ' (burning!)' : p.bake >= 0.9 ? ' (ready)' : ''}` : `Deck ${i + 1}: ${this.game.held ? 'slide pie in' : 'empty'}`,
      key: true, color: p ? '#e08a2e' : '#444', disabled: !p && !this.game.held,
      onClick: () => this.useDeck(i),
    }));
  }
  help() {
    return this.game.held ? 'Click a deck (or press 1-3) to slide the pie in.' : 'Pull a pie when its meter is in the green zone. Pies keep baking while you walk away!';
  }
  useDeck(i) {
    const g = this.game;
    const p = this.decks[i];
    if (p) {
      if (g.held) return g.hud.toast('Hands full!');
      this.decks[i] = null;
      p.baked = true;
      g.setHeld(p);
      g.audio?.thud();
      const b = p.bake;
      g.hud.toast(b < 0.9 ? 'Pulled early: underbaked.' : b > 1.3 ? 'Burnt!' : b > 1.12 ? 'A little dark.' : 'Perfect bake!', b >= 0.9 && b <= 1.12 ? 'good' : 'bad');
    } else if (g.held) {
      const pie = g.held;
      g.setHeld(null);
      this.decks[i] = pie;
      g.scene.add(pie.group);
      pie.group.position.set(3.3, this.game.room.props.ovenDeckYs[i] - 0.1, -4.35);
      pie.group.rotation.set(0, 0, 0);
      pie.group.scale.setScalar(1);
      g.audio?.thud();
    }
    g.refreshStationUI();
  }
  onDown(ray) {
    const hits = ray.intersectObjects(this.game.room.props.ovenDecks, false);
    if (hits.length) this.useDeck(hits[0].object.userData.deck);
  }
  update(dt) {
    this.decks.forEach((p, i) => {
      const m = this.doorMats[i];
      if (!p) { m.emissive.set('#000000'); return; }
      p.setBake(Math.min(2, p.bake + this.bakeRate(p) * dt));
      m.emissive.set(p.bake > 1.3 ? '#5a1a00' : '#a04a10').multiplyScalar(0.4 + 0.3 * Math.sin(performance.now() / 300 + i));
    });
  }
  workingPie() { return this.decks.find(Boolean) || null; }
}

// ---------------- SERVE: box, plate ----------------
class ServeStation extends Station {
  constructor(game, cfg) { super(game, cfg); }
  canEnter() {
    const g = this.game;
    if (!g.held) return `Bring a finished pie here to ${this.verb}.`;
    if (!g.held.baked) return 'That pie has not been baked yet.';
    return true;
  }
  tools() {
    const g = this.game;
    if (!g.held) return [];
    const opts = g.orders.open.filter((o) => o.type === this.orderType);
    if (!opts.length) return [{ label: `No ${this.orderType === 'togo' ? 'take-out' : 'dining room'} orders right now`, disabled: true, onClick() {} }];
    const pid = g.held.targetPizzaId;
    opts.sort((a, b) => (b.id === g.held.orderId) - (a.id === g.held.orderId) || (b.pizzaId === pid) - (a.pizzaId === pid));
    return opts.map((o) => ({
      label: `${this.verbCap} for #${o.id}: ${pizza(o.pizzaId).name}${o.pizzaId === pid ? '' : ' (different pie!)'}`,
      key: true, color: o.pizzaId === pid ? '#3fbf5a' : '#d23c2c',
      onClick: () => this.game.serve(this.game.held, o),
    }));
  }
  help() { return `Pick the order to ${this.verb} this pie for.`; }
}

// ---------------- SLICE CASE ----------------
class SliceCase extends Station {
  constructor(game) {
    super(game, {
      id: 'slice', name: 'Slice case', pos: v3(4.6, COUNTER.top + 0.2, 0.4),
      view: { pos: v3(4.6, 1.95, -0.6), target: v3(4.6, COUNTER.top + 0.1, 0.4) },
    });
    this.stock = []; // {pizzaId, slices, quality, stars, group}
  }
  tools() {
    const g = this.game;
    const t = [];
    if (g.held) {
      const pz = pizza(g.held.targetPizzaId);
      const ok = g.held.baked && pz && pz.price.slice != null && g.held.slices() > 0;
      t.push({
        label: ok ? `Load ${pz.name} (${g.held.slices()} slices)` : !g.held.baked ? 'Bake it first' : !pz || pz.price.slice == null ? 'Not sold by the slice' : 'Cut it first',
        key: true, disabled: !ok || this.stock.length >= 3, color: '#e6b422', group: 'Load', onClick: () => this.load(),
      });
    }
    for (const o of g.orders.open.filter((x) => x.type === 'slice')) {
      const s = this.stock.find((x) => x.pizzaId === o.pizzaId && x.slices > 0);
      t.push({ label: `Serve #${o.id}: ${pizza(o.pizzaId).name} slice${s ? '' : ' (none in case)'}`, key: true, disabled: !s, color: '#3fbf5a', group: 'Slice customers', onClick: () => this.serve(o, s) });
    }
    for (const s of this.stock) t.push({ label: `${pizza(s.pizzaId).name}: ${s.slices} left`, disabled: true, group: 'In the case', onClick() {} });
    return t;
  }
  help() { return 'Load cut pies into the case. Walk-up customers buy slices from it.'; }
  load() {
    const g = this.game;
    const pie = g.held;
    const pz = pizza(pie.targetPizzaId);
    const res = evaluate(pie, pz);
    g.setHeld(null);
    const entry = { pizzaId: pz.id, slices: pie.slices(), quality: res.quality, stars: res.stars, pie };
    this.stock.push(entry);
    g.scene.add(pie.group);
    pie.group.scale.setScalar(0.5);
    this.layout();
    g.hud.toast(`${pz.name} in the case (${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}).`, 'good');
    g.audio?.thud();
    g.refreshStationUI();
  }
  layout() {
    this.stock.forEach((s, i) => s.pie.group.position.set(4.2 + i * 0.4, COUNTER.top + 0.05, 0.4));
  }
  serve(o, s) {
    const g = this.game;
    s.slices--;
    const pz = pizza(s.pizzaId);
    const pay = pz.price.slice * (0.5 + 0.5 * s.quality);
    const tip = s.stars === 3 && o.timeLeft > o.patience * 0.5 ? 1 : 0;
    g.orders.complete(o, pay, tip, s.stars);
    g.addMoney(pay + tip);
    g.hud.toast(`Sold a ${pz.name} slice: ${money(pay)}${tip ? ` + ${money(tip)} tip` : ''}`, 'good');
    g.audio?.cash();
    if (s.slices <= 0) {
      s.pie.dispose();
      this.stock.splice(this.stock.indexOf(s), 1);
      this.layout();
    }
    g.refreshStationUI();
  }
}

export function createStations(game) {
  const box = new ServeStation(game, {
    id: 'box', name: 'Box station', orderType: 'togo', verb: 'box', verbCap: 'Box it',
    pos: v3(2.4, COUNTER.top + 0.1, 0.55), view: { pos: v3(2.4, 1.9, -0.5), target: v3(2.4, COUNTER.top, 0.45) },
  });
  const pass = new ServeStation(game, {
    id: 'pass', name: 'Pass (plates for the dining room)', orderType: 'dine', verb: 'plate', verbCap: 'Plate it',
    pos: v3(-5.9, COUNTER.top + 0.05, 0.5), view: { pos: v3(-5.6, 1.9, -0.5), target: v3(-5.8, COUNTER.top, 0.45) },
  });
  return [new DoughStation(game), new MakeLine(game), new OvenStation(game), new FinishStation(game), box, pass, new SliceCase(game)];
}
