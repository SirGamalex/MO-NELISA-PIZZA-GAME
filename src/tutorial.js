// Guided first shift: one take-out cheese pie and one slice, step by step.
import * as THREE from 'three';

export class Tutorial {
  constructor(game) {
    this.game = game;
    this.step = 0;
    this.order = null;
    this.sliceOrder = null;
    this.startPos = game.camera.position.clone();
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 10), new THREE.MeshBasicMaterial({ color: '#ffd34d' }));
    this.arrow.rotation.x = Math.PI;
    game.scene.add(this.arrow);
    const st = (id) => game.stations.find((s) => s.id === id);
    const pie = () => this.order && game.piesInPlay().find((p) => p.orderId === this.order.id);
    const k = (walk, pad) => (game.pad.active ? pad : walk);
    const past = () => this.order?.status === 'done';
    this.steps = [
      { text: () => `Welcome to MO'NELISA! ${k('Walk with W A S D and look with the mouse.', 'Walk with the left stick and look with the right stick.')}`, done: () => game.camera.position.distanceTo(this.startPos) > 1.2 },
      { text: () => `A customer is waiting. Walk down the aisle behind the bar to the cash register and press ${k('E', 'A')}.`, at: 'register', enter: () => { this.order = game.orders.spawn({ type: 'togo', pizzaId: 'neapolitan', patience: Infinity, soda: false }); }, done: () => game.active?.id === 'register' },
      { text: () => `Ring them up: ${k('click their order (or press 1)', 'press Y on their order')}. They pay now.`, at: 'register', done: () => this.order.status === 'open' },
      { text: () => `Step back (${k('E or Esc', 'B')}) and go to the dough station in the kitchen at the back (the wooden bench in the left corner). Press ${k('E', 'A')}.`, at: 'dough', done: () => past() || game.active?.id === 'dough' },
      { text: () => `Make sure the take-out order is picked under "What are you making?", then grab a dough ball (${k('press 1', 'Y')}).`, at: 'dough', done: () => past() || !!pie() },
      { text: () => `Put it in the flour: ${k('click the white flour bin (or press F)', 'point at the flour bin and press A')}.`, at: 'dough', done: () => past() || pie()?.floured },
      { text: () => `Press the middle first: ${k('click', 'press A on')} the center of the dough.`, at: 'dough', done: () => past() || pie()?.pressed },
      { text: () => `Now work it outward: ${k('hold the mouse button and drag', 'hold A and move the stick')} around toward the edge. Stop just before the edge to leave a rim.`, at: 'dough', done: () => past() || pie()?.stretchDone },
      { text: () => `Step back to carry it. Take it to the make line (the steel table) and press ${k('E', 'A')}.`, at: 'make', done: () => past() || st('make').pie && st('make').pie === pie() },
      { text: () => `Pick Homemade Sauce (${k('1', 'LB/RB')}) and spread it all over, staying off the rim.`, at: 'make', done: () => past() || pie()?.coverage('red_sauce') >= 0.7 },
      { text: () => `Now Shredded Mozzarella (${k('2', 'RB')}) over the sauce.`, at: 'make', done: () => past() || pie()?.coverage('shredded_mozz') >= 0.65 },
      { text: () => 'Step back and take it to the oven. Slide it onto a deck.', at: 'oven', done: () => past() || st('oven').decks.includes(pie()) },
      { text: () => 'Watch the oven meter (bottom right). Pull the pie when the white marker is inside the green box. You can walk away while it bakes.', at: 'oven', done: () => past() || pie()?.baked },
      { text: () => `Take it to the cutting board (wooden board on the pizza counter) and press ${k('E', 'A')}. The finish counter next to it is for toppings that go on after the oven.`, at: 'cut', done: () => past() || [st('finish').pie, st('cut').pie].includes(pie()) || pie()?.slices() > 0 },
      { text: () => `Drag 4 cuts straight through the middle with the pizza wheel to make 8 slices.`, at: 'cut', done: () => past() || pie()?.slices() >= 8 },
      { text: () => 'Step back and go to the box station (white boxes on the bar, near the kitchen). Box it for the customer.', at: 'box', done: () => this.order.status === 'done' },
      { text: () => 'A slice customer who wants a soda too! Ring them up at the register, then click "Hand a cup" so they can fill it at the fountain.', at: 'register', enter: () => { this.sliceOrder = game.orders.spawn({ type: 'slice', pizzaId: 'pepperoni', patience: Infinity, soda: true }); }, done: () => this.sliceOrder.status === 'open' && !this.sliceOrder.needsCup },
      { text: () => 'Serve them a pepperoni slice from the glass slice case on the pizza counter.', at: 'slice', done: () => this.sliceOrder.status === 'done' },
      { text: () => 'You\'re ready! Garlic knots work the same way: knot dough, flour, cut the log, tie each piece, bake, then garlic oil and Parmesan. Square pies use a pan. Press Enter (or Start on a controller) to open the shop for Day 1.', final: true, done: () => false },
    ];
    this.enterStep();
  }

  enterStep() {
    const s = this.steps[this.step];
    s.enter?.();
    this.render();
  }

  render() {
    const s = this.steps[this.step];
    document.getElementById('tut-step').textContent = `Tutorial · step ${this.step + 1} of ${this.steps.length}`;
    document.getElementById('tut-text').textContent = s.text();
    document.getElementById('tut-finish').style.display = s.final ? 'inline-block' : 'none';
    document.getElementById('tutorial').style.display = 'block';
  }

  update(dt) {
    const s = this.steps[this.step];
    if (s.done()) {
      this.step++;
      this.game.audio?.tick();
      this.enterStep();
      return;
    }
    // bouncing arrow over the station to go to
    const target = s.at && this.game.stations.find((x) => x.id === s.at);
    this.arrow.visible = !!target && this.game.active?.id !== s.at;
    if (target) {
      this.t = (this.t || 0) + dt;
      this.arrow.position.copy(target.pos).add(new THREE.Vector3(0, 0.45 + Math.sin(this.t * 4) * 0.06, 0));
    }
    this.textTimer = (this.textTimer || 0) - dt;
    if (this.textTimer <= 0) { this.textTimer = 0.5; document.getElementById('tut-text').textContent = s.text(); }
  }

  get isFinal() {
    return !!this.steps[this.step]?.final;
  }

  end() {
    this.arrow.removeFromParent();
    document.getElementById('tutorial').style.display = 'none';
  }
}
