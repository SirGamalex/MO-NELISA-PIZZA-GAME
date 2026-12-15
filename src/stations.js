// Work stations. Press E to zoom in, use the mouse (and 1-9) to work, Esc / E to step back.
// Tools with select:true only pick something (safe for a controller to auto-pick while browsing).
import * as THREE from 'three';
import { Pie, makeReadyPie } from './pie.js';
import { KnotTray, evaluateKnots } from './knots.js';
import { ingredient, pizza, item, isSide, side, makeLineIngredients, finishIngredients, money, orderPrice } from './data.js';
import { evaluate } from './scoring.js';
import { COUNTER, BACK, SPOT, AISLE_X, KITCHEN_Z, SLICE_CASE_MAX } from './room.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// views: kitchen stations are looked at from the kitchen lane, the pizza counter from behind it,
// and the bar stations from the aisle behind the bar (looking out toward the customers)
const S = SPOT;
const barView = (z, y = 1.9) => ({ pos: v3(AISLE_X - 0.25, y, z), target: v3(S.register.x, COUNTER.top, z) });
const pcView = (x) => ({ pos: v3(x, 1.85, S.finish.z - 1.15), target: v3(x, COUNTER.top, S.finish.z) });
const orderLabel = (o) => (o.type === 'dine' ? 'Dining' : o.type === 'slice' ? 'Slice' : 'Take-out');

export function judge(food, id) {
  return food.kind === 'knots' ? evaluateKnots(food) : evaluate(food, pizza(id));
}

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
  keyTools() { return this.tools().filter((x) => x.key); }
  help() { return ''; }
  onDown() {}
  onMove() {}
  onUp() {}
  onKey(code) {
    const m = code.match(/^Digit(\d)$/);
    if (!m) return false;
    const n = m[1] === '0' ? 10 : +m[1];
    const t = this.keyTools()[n - 1];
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
      pos: v3(S.dough.x + 0.1, BACK.top, S.dough.z + 0.1), spot: v3(S.dough.x + 0.2, BACK.top + 0.03, S.dough.z + 0.12),
      view: { pos: v3(S.dough.x - 0.1, 1.85, KITCHEN_Z - 0.55), target: v3(S.dough.x - 0.1, BACK.top, S.dough.z + 0.05) },
    });
    this.dragging = false;
  }
  canEnter() {
    if (this.game.held && !this.game.held.stretchDone && !this.pie) return true;
    if (this.game.held && !this.pie) return 'Your hands are full. Take that to the next station.';
    return true;
  }
  acceptsPie(p) { return !p.stretchDone; }
  targets() {
    const g = this.game;
    const taken = g.piesInPlay().map((p) => p.orderId).filter(Boolean);
    const out = g.orders.open.filter((o) => o.type !== 'slice' && !taken.includes(o.id)).map((o) => ({
      label: `${orderLabel(o)} #${o.id}: ${item(o.pizzaId).name}`, pizzaId: o.pizzaId, orderId: o.id,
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
    const knots = g.target && isSide(g.target.pizzaId);
    return [
      { label: 'Dough ball (round pie)', key: true, color: '#efe2c4', disabled: knots, onClick: () => this.take('dough_ball') },
      { label: 'Pan (square pie)', key: true, color: '#222', disabled: knots, onClick: () => this.take('pan') },
      { label: 'Gluten-free dough', key: true, color: '#e3cfa0', disabled: knots, onClick: () => this.take('gf_dough') },
      { label: 'Dough for garlic knots', key: true, color: '#f6ecd6', disabled: !knots, onClick: () => this.take('knots') },
      ...this.targets().map((t) => ({
        label: t.label, group: 'What are you making?', select: true, active: g.target && t.pizzaId === g.target.pizzaId && t.orderId === g.target.orderId,
        onClick: () => { g.target = t; },
      })),
    ];
  }
  take(base) {
    const g = this.game;
    if (!g.target) return g.hud.toast('Nothing to make yet.');
    if (base === 'knots') {
      this.pie = new KnotTray({ orderId: g.target.orderId });
      g.hud.toast('Dough for knots. Put it in the flour.');
    } else {
      const pz = pizza(g.target.pizzaId);
      this.pie = new Pie({ base, targetPizzaId: g.target.pizzaId, orderId: g.target.orderId, personal: pz?.size === '10in' });
      g.hud.toast(base === 'pan' ? 'Pan out with a dough ball. Now put it in the flour.' : 'Grabbed a dough ball. Now put it in the flour.');
    }
    this.placePie(this.pie);
    g.audio?.thud();
  }
  help() {
    const p = this.pie;
    if (!p) return 'Pick what you are making, then grab the right dough (or a pan for square pies).';
    if (!p.floured) return 'Put it in the flour: click the flour bin (or press F).';
    if (p.kind === 'knots') {
      if (p.cuts.length < p.count - 1) return `Drag across the dough log (top to bottom) to cut it into ${p.count} pieces.`;
      if (!p.stretchDone) return 'Click each piece to tie it into a knot.';
      return 'Knots are tied! Step back and take them to the oven (they skip the make line).';
    }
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
      if (!p && o === props.doughTray) { this.take(isSide(this.game.target?.pizzaId) ? 'knots' : 'dough_ball'); return this.game.refreshStationUI(); }
      if (!p && props.panStack.children.includes(o)) { this.take('pan'); return this.game.refreshStationUI(); }
    }
    if (!p) return;
    const uv = this.pieUV(ray);
    if (!uv) return;
    if (!p.floured) return this.game.hud.toast('Flour first! Click the flour bin.');
    if (p.kind === 'knots') {
      if (p.cuts.length < p.count - 1) { this.cutStart = uv; return; }
      if (!p.stretchDone) {
        const r = p.tie(uv.u);
        this.game.hud.toast(r.msg, r.ok ? 'good' : 'bad');
        if (r.ok) this.game.audio?.tick();
        this.game.refreshStationUI();
      }
      return;
    }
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
    if (this.cutStart) { this.cutEnd = this.pieUV(ray) || this.cutEnd; return; }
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
  onUp(ray) {
    if (this.cutStart) {
      const end = (ray && this.pieUV(ray)) || this.cutEnd;
      if (end) {
        const r = this.pie.cut(this.cutStart, end);
        this.game.hud.toast(r.msg, r.ok ? 'good' : 'bad');
        if (r.ok) this.game.audio?.slice();
      }
      this.cutStart = this.cutEnd = null;
      this.game.refreshStationUI();
    }
    this.dragging = false;
  }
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
      label: i.name, key: true, select: true, color: i.color, active: this.selected === i.id,
      group: want.includes(i.id) ? (this.pie.kind === 'knots' ? 'On the knots' : 'On this pie') : 'Other bins',
      onClick: () => { this.selected = i.id; },
    }));
  }
  apply(uv) {
    const ing = ingredient(this.selected);
    if (!ing) return;
    if (this.pie.kind === 'knots') {
      this.pie.brush(ing.id, uv.u, uv.v);
      this.last = uv;
      return;
    }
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
      pos: v3(S.make.x, BACK.top, S.make.z + 0.1), spot: v3(S.make.x, BACK.top + 0.01, S.make.z + 0.15),
      view: { pos: v3(S.make.x, 1.75, S.make.z + 1.0), target: v3(S.make.x, BACK.top, S.make.z + 0.1) },
    });
  }
  canEnter() {
    const g = this.game;
    if (!g.held && !this.pie) return 'Bring a stretched dough here.';
    if (g.held?.kind === 'knots') return 'Garlic knots skip the make line. Take them to the oven.';
    if (g.held && !g.held.stretchDone) return 'Finish stretching the dough first.';
    if (g.held && g.held.baked) return 'This pie is already baked. Take it to the finish & cut counter.';
    if (g.held && this.pie) return 'There is already a pie on the make line.';
    return true;
  }
  acceptsPie(p) { return p.kind === 'pie' && p.stretchDone && !p.baked; }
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
      pos: v3(S.finish.x, COUNTER.top, S.finish.z), spot: v3(S.finish.x, COUNTER.top + 0.01, S.finish.z - 0.02),
      view: pcView(S.finish.x),
    });
    const m = new THREE.LineBasicMaterial({ color: '#ffffff' });
    this.preview = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(0, 0, 0), v3(0, 0, 0)]), m);
    this.preview.visible = false;
    game.scene.add(this.preview);
  }
  canEnter() {
    const g = this.game;
    if (!g.held && !this.pie) return 'Bring something out of the oven here.';
    if (this.cutOnly && g.held?.kind === 'knots') return 'Knots do not get cut. Take them to the finish counter for garlic oil.';
    if (g.held && !g.held.baked) return 'That has not been in the oven yet.';
    if (g.held && this.pie) return 'There is already something on the cutting board.';
    return true;
  }
  acceptsPie(p) { return p.baked; }
  ingredientList() { return finishIngredients(); }
  recipeIngredients() {
    if (this.pie?.kind === 'knots') return this.pie.recipe.finish;
    const p = pizza(this.pie?.targetPizzaId);
    return p ? p.recipe.finish : [];
  }
  tools() {
    if (!this.pie) return [];
    if (this.pie.kind === 'knots') return super.tools();
    const pz = pizza(this.pie.targetPizzaId);
    const wheel = { label: `Pizza wheel (cut ${pz ? pz.recipe.cut : 8})`, key: true, select: true, color: '#c0c0c0', active: this.selected === 'wheel', group: 'Cut', onClick: () => { this.selected = 'wheel'; } };
    if (this.cutOnly) return [wheel];
    return [wheel, ...super.tools()];
  }
  help() {
    if (this.cutOnly && this.selected !== 'wheel') return 'Press 1 for the pizza wheel, then cut.';
    if (this.pie?.kind === 'knots') return 'Brush garlic oil over every knot, then sprinkle Parmesan. Step back to box or plate them.';
    const pz = pizza(this.pie?.targetPizzaId);
    if (this.selected === 'wheel') return pz?.shape === 'square' ? 'Drag straight across: 2 cuts one way and 3 the other = 12 squares.' : `Drag across through the middle. ${(pz?.recipe.cut ?? 8) / 2} cuts = ${pz?.recipe.cut ?? 8} slices.`;
    return 'Add what goes on after the oven, then pick the pizza wheel (1) and cut. Step back to box, plate, or load the slice case.';
  }
  onDown(ray) {
    if (this.selected === 'wheel' && this.pie && this.pie.kind === 'pie') {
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
      const end = (ray && this.pieUV(ray)) || this.cutEnd;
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

// A separate cutting board, so one pie can be cut while another gets its finishes.
class CuttingBoard extends FinishStation {
  constructor(game) {
    super(game);
    Object.assign(this, {
      id: 'cut', name: 'Cutting board', cutOnly: true,
      pos: v3(S.cut.x, COUNTER.top, S.cut.z), spot: v3(S.cut.x, COUNTER.top + 0.03, S.cut.z),
      view: pcView(S.cut.x),
    });
    this.selected = 'wheel';
  }
  enter() {
    super.enter();
    this.selected = 'wheel';
  }
}

// ---------------- LANDING SHELF: set pies down, pick them up later ----------------
class Shelf extends Station {
  constructor(game) {
    super(game, {
      id: 'shelf', name: 'Landing shelf', pos: v3(S.shelf.x, BACK.top + 0.25, S.shelf.z),
      view: { pos: v3(S.shelf.x, 1.75, S.shelf.z + 1.15), target: v3(S.shelf.x, BACK.top + 0.2, S.shelf.z - 0.05) },
    });
    this.slots = [null, null, null, null];
  }
  label(p) {
    const name = item(p.targetPizzaId)?.name ?? 'pie';
    const state = p.baked ? (p.slices() ? 'baked, cut' : 'baked') : p.stretchDone ? 'ready for toppings/oven' : 'dough';
    return `${name} (${state})`;
  }
  tools() {
    const g = this.game;
    return this.slots.map((p, i) => p
      ? { label: `Pick up: ${this.label(p)}`, key: true, color: '#e6b422', disabled: !!g.held, onClick: () => this.take(i) }
      : { label: `Spot ${i + 1}: ${g.held ? 'put it down here' : 'empty'}`, key: true, color: '#555', disabled: !g.held, onClick: () => this.put(i) });
  }
  help() { return this.game.held ? 'Set it down so your hands are free (it stays warm here).' : 'Pick something back up.'; }
  put(i) {
    const g = this.game;
    const p = g.held;
    if (!p || this.slots[i]) return;
    if (g.mp?.guest) return g.mp.sharedPut('shelf', i); // one shelf for everyone: the host's
    g.setHeld(null);
    this.place(i, p);
    g.audio?.thud();
    g.refreshStationUI();
  }
  place(i, p) {
    const g = this.game;
    this.slots[i] = p;
    g.scene.add(p.group);
    p.group.position.copy(g.room.props.shelfSlots[i]);
    p.group.rotation.set(0, 0, 0);
    p.group.scale.setScalar(0.55);
    if (g.active === this) g.refreshStationUI();
  }
  take(i) {
    const g = this.game;
    const p = this.slots[i];
    if (!p || g.held) return;
    if (g.mp?.guest) return g.mp.sharedTake('shelf', i);
    this.slots[i] = null;
    g.setHeld(p);
    g.audio?.thud();
    g.refreshStationUI();
  }
  onDown(ray) {
    // click near a slot
    const slots = this.game.room.props.shelfSlots;
    let best = -1, bd = 0.3;
    slots.forEach((s, i) => {
      const d = ray.ray.distanceToPoint(s.clone().add(v3(0, 0.03, 0)));
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    if (this.slots[best]) this.take(best);
    else this.put(best);
  }
  workingPie() { return this.game.held || null; }
}

// ---------------- OVEN ----------------
class OvenStation extends Station {
  constructor(game) {
    super(game, {
      id: 'oven', name: 'Oven', pos: v3(S.oven.x, 0.9, S.oven.z + 0.6),
      view: { pos: v3(S.oven.x, 1.45, S.oven.z + 2.0), target: v3(S.oven.x, 0.85, S.oven.z + 0.6) },
    });
    this.decks = [null, null, null];
    const doors = game.room.props.ovenDecks;
    this.doorMats = doors.map((d) => {
      const m = new THREE.MeshStandardMaterial({ color: '#2b2b2b', metalness: 0.5, roughness: 0.4, emissive: '#000000' });
      d.material = m;
      return m;
    });
  }
  bakeRate(p) { return p.kind === 'knots' ? 1 / 16 : p.shape === 'square' ? 1 / 30 : p.personal ? 1 / 16 : 1 / 22; }
  canEnter() {
    const h = this.game.held;
    if (h && !h.stretchDone) return h.kind === 'knots' ? 'Tie all the knots first.' : 'Stretch the dough before it goes in the oven.';
    if (h && h.baked) return 'That one is already baked.';
    return true;
  }
  tools() {
    return this.decks.map((p, i) => ({
      label: p ? `Deck ${i + 1}: pull ${item(p.targetPizzaId)?.name ?? 'pie'}${p.bake > 1.3 ? ' (burning!)' : p.bake >= 0.9 ? ' (ready)' : ''}` : `Deck ${i + 1}: ${this.game.held ? 'slide it in' : 'empty'}`,
      key: true, color: p ? '#e08a2e' : '#444', disabled: !p && !this.game.held,
      onClick: () => this.useDeck(i),
    }));
  }
  help() {
    return this.game.held ? 'Click a deck (or press 1-3) to slide it in.' : 'Pull it when its meter is in the green zone. The oven keeps baking while you walk away!';
  }
  useDeck(i) {
    const g = this.game;
    const p = this.decks[i];
    if (g.mp?.guest) { // one oven for everyone: the host's
      if (p) { if (g.held) return g.hud.toast('Hands full!'); return g.mp.sharedTake('oven', i); }
      if (g.held) return g.mp.sharedPut('oven', i);
      return;
    }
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
      pie.group.position.set(SPOT.oven.x, this.game.room.props.ovenDeckYs[i] - 0.1, this.game.room.props.ovenZ);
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
    const guest = this.game.mp?.guest; // in a friend's shop the host's oven does the baking
    this.decks.forEach((p, i) => {
      const m = this.doorMats[i];
      if (!p) { m.emissive.set('#000000'); return; }
      if (!guest) p.setBake(Math.min(2, p.bake + this.bakeRate(p) * dt));
      m.emissive.set(p.bake > 1.3 ? '#5a1a00' : '#a04a10').multiplyScalar(0.4 + 0.3 * Math.sin(performance.now() / 300 + i));
    });
  }
  workingPie() { return this.decks.find(Boolean) || null; }
}

// ---------------- SERVE: box, plate ----------------
class ServeStation extends Station {
  canEnter() {
    const g = this.game;
    if (!g.held) return `Bring finished food here to ${this.verb} it.`;
    if (!g.held.baked) return 'That has not been baked yet.';
    return true;
  }
  tools() {
    const g = this.game;
    if (!g.held) return [];
    const opts = g.orders.open.filter((o) => (this.orderType === 'togo' ? o.type === 'togo' : o.type === 'dine'));
    if (!opts.length) return [{ label: `No ${this.orderType === 'togo' ? 'take-out' : 'dining room'} orders waiting`, disabled: true, onClick() {} }];
    const pid = g.held.targetPizzaId;
    opts.sort((a, b) => (b.id === g.held.orderId) - (a.id === g.held.orderId) || (b.pizzaId === pid) - (a.pizzaId === pid));
    return opts.map((o) => ({
      label: `${this.verbCap} for #${o.id}: ${item(o.pizzaId).name}${o.pizzaId === pid ? '' : ' (different order!)'}`,
      key: true, color: o.pizzaId === pid ? '#3fbf5a' : '#d23c2c',
      onClick: () => this.game.serve(this.game.held, o),
    }));
  }
  help() { return `Pick the order to ${this.verb} this for.`; }
}

// ---------------- CASH REGISTER ----------------
class Register extends Station {
  constructor(game) {
    super(game, {
      id: 'register', name: 'Cash register', pos: v3(S.register.x, COUNTER.top + 0.2, S.register.z),
      view: { pos: v3(AISLE_X - 0.2, 1.8, S.register.z), target: v3(-1.9, COUNTER.top + 0.15, S.register.z) },
    });
    // a sleeve of empty soda cups by the register
    const cups = new THREE.Group();
    const white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.13, 10), white);
      c.position.y = i * 0.025;
      cups.add(c);
    }
    cups.position.set(S.register.x + 0.1, COUNTER.top + 0.07, S.register.z + 0.45);
    game.scene.add(cups);
  }
  tools() {
    const g = this.game;
    const cups = g.orders.list.filter((o) => o.needsCup && o.status !== 'gone');
    const cupTools = cups.map((o) => ({
      label: `Hand a cup to #${o.id}`, key: true, color: '#2f8fd6', group: 'Paid for a soda: give them their cup',
      onClick: () => { g.orders.giveCup(o); g.refreshStationUI(); },
    }));
    const q = g.orders.atRegister;
    if (!q.length) return cupTools.length ? cupTools : [{ label: 'Nobody in line', disabled: true, onClick() {} }];
    return [...cupTools, ...q.map((o) => ({
      label: o.type === 'soda' ? `Ring up #${o.id}: soda cup (free refills this visit) ${money(orderPrice(o))}` : `Ring up #${o.id}: ${item(o.pizzaId).name}${o.type === 'slice' ? ' slice' : ' (take-out)'}${o.soda ? ' + soda cup' : ''} ${money(orderPrice(o))}`,
      key: true, color: '#3fbf8a', group: 'Customers in line',
      onClick: () => this.game.orders.ringUp(o),
    }))];
  }
  help() { return 'Take the order and the money. Soda customers need a cup handed to them. Then make the food while they wait.'; }
}

// ---------------- SLICE CASE (showcase) ----------------
class SliceCase extends Station {
  constructor(game) {
    super(game, {
      id: 'slice', name: 'Slice case', pos: v3(S.slice.x, COUNTER.top + 0.2, S.slice.z),
      view: { pos: v3(S.slice.x, 1.95, S.slice.z - 1.2), target: v3(S.slice.x, COUNTER.top + 0.1, S.slice.z) },
    });
    this.stock = []; // {pizzaId, slices, quality, stars, pie}
  }
  // every day starts with a cheese pie and a pepperoni pie in the case
  stockStart(ids) {
    for (const id of ids) {
      const pz = pizza(id);
      if (!pz || this.stock.length >= SLICE_CASE_MAX) continue;
      const pie = makeReadyPie(pz);
      this.stock.push({ pizzaId: id, slices: pie.slices(), quality: 1, stars: 3, pie });
      this.game.scene.add(pie.group);
      pie.group.scale.setScalar(0.5);
    }
    this.layout();
  }
  tools() {
    const g = this.game;
    const t = [];
    if (g.held) {
      const pz = pizza(g.held.targetPizzaId);
      const ok = g.held.kind === 'pie' && g.held.baked && pz && pz.price.slice != null && g.held.slices() > 0;
      t.push({
        label: ok && this.stock.length >= SLICE_CASE_MAX ? `The case is full (${SLICE_CASE_MAX} pies)` : ok ? `Load ${pz.name} (${g.held.slices()} slices)` : g.held.kind === 'knots' ? 'Knots do not go in the case' : !g.held.baked ? 'Bake it first' : !pz || pz.price.slice == null ? 'Not sold by the slice' : 'Cut it first',
        key: true, disabled: !ok || this.stock.length >= SLICE_CASE_MAX, color: '#e6b422', group: 'Load', onClick: () => this.load(),
      });
    }
    for (const o of g.orders.open.filter((x) => x.type === 'slice')) {
      const s = this.stock.find((x) => x.pizzaId === o.pizzaId && x.slices > 0);
      t.push({ label: `Serve #${o.id}: ${pizza(o.pizzaId).name} slice${s ? '' : ' (none in case)'}`, key: true, disabled: !s, color: '#3fbf5a', group: 'Slice customers', onClick: () => this.serve(o, s) });
    }
    for (const s of this.stock) t.push({ label: `${pizza(s.pizzaId).name}: ${s.slices} left`, disabled: true, group: 'In the case', onClick() {} });
    return t;
  }
  help() { return 'Load cut pies into the case. Ring up slice customers at the register, then serve them here.'; }
  load() {
    const g = this.game;
    const pie = g.held;
    const pz = pizza(pie.targetPizzaId);
    const res = evaluate(pie, pz);
    g.setHeld(null);
    this.stock.push({ pizzaId: pz.id, slices: pie.slices(), quality: res.quality, stars: res.stars, pie });
    g.scene.add(pie.group);
    pie.group.scale.setScalar(0.5);
    this.layout();
    g.hud.toast(`${pz.name} in the case (${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}).`, 'good');
    g.audio?.thud();
    g.refreshStationUI();
  }
  layout() {
    this.stock.forEach((s, i) => s.pie.group.position.set(S.slice.x - 0.4 + (i % 3) * 0.4, COUNTER.top + 0.05 + Math.floor(i / 3) * 0.09, S.slice.z));
  }
  serve(o, s) {
    const g = this.game;
    s.slices--;
    const pz = pizza(s.pizzaId);
    const tip = s.stars === 3 && o.timeLeft > o.patience * 0.5 ? 1 : 0;
    g.orders.complete(o, 0, tip, s.stars);
    g.addMoney(tip);
    g.hud.toast(`Served a ${pz.name} slice${tip ? ` (+${money(tip)} tip)` : ''}`, 'good');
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
    pos: v3(S.box.x, COUNTER.top + 0.1, S.box.z), view: barView(S.box.z),
  });
  const pass = new ServeStation(game, {
    id: 'pass', name: 'Pass (plates for the dining room)', orderType: 'dine', verb: 'plate', verbCap: 'Plate it',
    pos: v3(S.pass.x, COUNTER.top + 0.05, S.pass.z), view: barView(S.pass.z),
  });
  return [new DoughStation(game), new MakeLine(game), new Shelf(game), new OvenStation(game), new FinishStation(game), new CuttingBoard(game), box, pass, new Register(game), new SliceCase(game)];
}

export { side };
