// Headless smoke test (run `vite build` first). Serves dist/, opens the game in Chrome and plays:
// new save slot -> tutorial (register, cheese pie, landing shelf, cutting board, slice) -> Day 1 with
// garlic knots and hired workers -> end of day and save. Fails on any console error.
// Uses your installed Google Chrome (or set CHROME_PATH). Works on Windows, Mac and Linux.
import { preview } from 'vite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.log('Smoke test skipped: playwright-core is not installed (npm install).');
  process.exit(0);
}

const server = await preview({ preview: { port: 4317, strictPort: false, open: false }, logLevel: 'silent' });
const url = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
} catch (e) {
  console.log(`Smoke test skipped: could not start Chrome (${e.message.split('\n')[0]}). Install Google Chrome or set CHROME_PATH.`);
  await server.close();
  process.exit(0);
}

const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
const shots = tmpdir();
await page.screenshot({ path: join(shots, 'monelisa-title.png') });
// Settings tab on the main page: name, music, graphics, field of view
await page.click('#btn-settings');
await page.fill('#opt-name', 'Setty');
await page.selectOption('#opt-gfx', 'low');
await page.evaluate(() => { const f = document.getElementById('opt-fov'); f.value = 80; f.dispatchEvent(new Event('input')); });
await page.click('#btn-settings-done');
const st = await page.evaluate(() => { const g = window.__game; return { name: g.playerName, far: g.camera.far, fov: g.camera.fov, title: getComputedStyle(document.getElementById('title')).display, stored: JSON.parse(localStorage.getItem('monelisa-settings')) }; });
console.log('settings: ' + JSON.stringify(st));
if (st.name !== 'Setty' || st.far !== 170 || st.fov !== 80 || st.title === 'none' || st.stored.graphics !== 'low') errors.push('Settings tab did not save name/graphics/fov');
await page.click('.slot button');
const prefilled = await page.inputValue('#name-input');
if (prefilled !== 'Setty') errors.push('New game did not fill in your name from Settings: ' + prefilled);
await page.fill('#name-input', 'Tester');
await page.click('#btn-create');
await page.waitForTimeout(400);
const named = await page.evaluate(() => window.__game.mp.myName);
console.log('new game name, used for multiplayer: ' + named);
if (named !== 'Tester') errors.push('Multiplayer name is not the name you picked: ' + named);
await page.evaluate(() => { const g = window.__game; g.settings.graphics = 'high'; g.settings.fov = 68; g.applySettings(); });

const helpers = `
  const g = window.__game;
  g.pad.active = true; // headless Chrome has no pointer lock; act like a controller player so nothing auto-pauses
  const V = g.camera.position.constructor;
  // step the game ourselves without drawing: a browser with no graphics card can take seconds per
  // frame on the full town, so waiting for real frames would time out
  g.renderer.setAnimationLoop(null);
  const step = () => { const r = g.renderer.render; g.renderer.render = () => {}; try { g.frame(); } finally { g.renderer.render = r; } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const wait = async (ms) => { for (let t = 0; t < ms; t += 50) { step(); await sleep(50); } };
  // wait for a condition instead of a fixed time
  const until = async (fn, ms = 15000) => { const t0 = performance.now(); while (!fn()) { if (performance.now() - t0 > ms) return false; await wait(50); } return true; };
  // fast-forward a customer walking in from the sidewalk to the register
  const arrive = (o) => { for (let i = 0; i < 600 && !g.orders.atRegister.includes(o); i++) g.customers.update(0.1, g.camera, g.bodyPos, []); return g.orders.atRegister.includes(o); };
  const st = (id) => g.stations.find((s) => s.id === id);
  const ray = (pie, u, v) => {
    const wp = new V();
    pie.group.getWorldPosition(wp);
    wp.x += u * pie.size; wp.z += v * pie.size;
    wp.y += pie.stretchDone ? pie.topY : 0.02;
    wp.project(g.camera);
    g.raycaster.setFromCamera({ x: wp.x, y: wp.y }, g.camera);
    return g.raycaster;
  };
  const enter = async (id) => { g.enterStation(st(id)); await until(() => g.active?.id === id && !g.tween); if (g.active?.id !== id) throw new Error('could not enter ' + id); return st(id); };
  const leave = async () => { g.exitStation(); await until(() => g.mode === 'walk' && !g.tween); g.mode = 'walk'; g.paused = false; };
  const stretch = (d, pie) => {
    d.onDown(ray(pie, 0, 0));
    for (let pass = 0; pass < 40 && !pie.stretchDone; pass++) {
      d.onDown(ray(pie, 0.1, 0));
      for (let a = 0; a < Math.PI * 2; a += 0.06) {
        const e = pie.shape === 'square' ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1;
        const r = Math.min(0.92, 0.45 + pass * 0.03) * e;
        d.onMove(ray(pie, Math.cos(a) * r, Math.sin(a) * r));
      }
      d.onUp();
    }
  };
  const spread = (m, pie, ing) => {
    m.selected = ing; m.onDown(ray(pie, 0, 0));
    for (let y = -0.85; y <= 0.85; y += 0.05) for (let x = -0.85; x <= 0.85; x += 0.05) if (pie.inside(x, y)) m.onMove(ray(pie, x, y));
    m.onUp();
  };
`;

const tut = await page.evaluate(`(async () => { ${helpers}
  const log = [];
  try {
  g.mode = 'walk'; g.paused = false;
  if (!g.tutorial) throw new Error('tutorial did not start for a new save');
  g.camera.position.z += 1.5; await until(() => g.tutorial.order);
  const o = g.tutorial.order;
  if (!arrive(o)) throw new Error('customer never reached the register'); // they walk in through the front door first
  await enter('register'); st('register').tools()[0].onClick(); await leave();
  log.push('rang up: ' + o.status + ' money ' + g.save.money.toFixed(2));
  g.target = { pizzaId: 'neapolitan', orderId: o.id };
  const d = await enter('dough'); d.take('dough_ball'); d.flour(); const pie = d.pie; stretch(d, pie); await leave();
  const m = await enter('make'); spread(m, pie, 'red_sauce'); spread(m, pie, 'shredded_mozz'); await leave();
  const sh = await enter('shelf'); sh.put(0); const parked = sh.slots[0] === pie && !g.held; sh.take(0); await leave();
  log.push('shelf ok: ' + parked);
  const ov = await enter('oven'); ov.useDeck(0); pie.setBake(1.0); await wait(200); ov.useDeck(0); await leave();
  const cut = await enter('cut');
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; cut.onDown(ray(pie, -Math.cos(a) * .95, -Math.sin(a) * .95)); cut.onUp(ray(pie, Math.cos(a) * .95, Math.sin(a) * .95)); }
  log.push('slices on cutting board: ' + pie.slices());
  await leave();
  await enter('box'); log.push('box tools: ' + st('box').tools().map((t) => t.label).join(' / ') + ' held=' + !!g.held + ' baked=' + g.held?.baked + ' status=' + o.status); const bt = st('box').tools().find((t) => t.label.includes('#' + o.id)); if (!bt) return { log, final: false, orderDone: false }; bt.onClick(); await until(() => g.mode === 'walk' && !g.tween); g.mode = 'walk';
  log.push('cheese pie: ' + o.status + ' money ' + g.save.money.toFixed(2));
  await until(() => g.tutorial.sliceOrder);
  log.push('tutorial step ' + g.tutorial.step + ' mode ' + g.mode + ' paused ' + g.paused);
  const so = g.tutorial.sliceOrder;
  if (!arrive(so)) throw new Error('slice customer never reached the register');
  await enter('register'); st('register').tools()[0].onClick();
  st('register').tools().find((t) => t.label.startsWith('Hand a cup')).onClick(); await leave();
  await enter('slice'); st('slice').tools().find((t) => t.label.startsWith('Serve')).onClick(); await leave();
  await until(() => g.tutorial.isFinal);
  log.push('slice: ' + so.status + ' final=' + g.tutorial.isFinal);
  return { log, final: g.tutorial.isFinal, orderDone: o.status === 'done' };
  } catch (e) { log.push('ERROR ' + e.stack); return { log, final: false, orderDone: false }; }
})()`);
console.log(tut.log.join('\n'));
await page.evaluate(() => { const g = window.__game; g.renderer.setAnimationLoop(() => g.frame()); });
await page.waitForTimeout(500);
await page.screenshot({ path: join(shots, 'monelisa-tutorial-end.png') });

const day = await page.evaluate(`(async () => { ${helpers}
  const log = [];
  g.endTutorial(true); await wait(300);
  g.mode = 'walk'; g.paused = false;
  log.push('day ' + g.orders.day + ' slice case: ' + g.sliceCase.stock.map((s) => s.pizzaId + ' x' + s.slices).join(', '));
  if (g.sliceCase.stock.length !== 2) throw new Error('slice case should start with 2 pies');
  const k = g.orders.spawn({ type: 'togo', pizzaId: 'garlic_knots', soda: true });
  if (!arrive(k)) throw new Error('knots customer never reached the register');
  await enter('register'); st('register').tools().find((t) => t.label.includes('#' + k.id)).onClick();
  if (!k.needsCup) throw new Error('soda customer should need a cup');
  st('register').tools().find((t) => t.label.startsWith('Hand a cup to #' + k.id)).onClick();
  log.push('handed soda cup: ' + !k.needsCup);
  await leave();
  g.target = { pizzaId: 'garlic_knots', orderId: k.id };
  const d = await enter('dough'); d.take('knots'); d.flour(); const t = d.pie;
  for (let i = 1; i < t.count; i++) { const u = -0.9 + (1.8 * i) / t.count; d.onDown(ray(t, u, -0.8)); d.onUp(ray(t, u, 0.8)); }
  for (const c of t.pieceCenters()) { d.onDown(ray(t, c, 0)); d.onUp(); }
  log.push('knots tied: ' + t.tied.length + ' ready=' + t.stretchDone);
  await leave();
  const ov = await enter('oven'); ov.useDeck(1); t.setBake(1); ov.useDeck(1); await leave();
  const f = await enter('finish');
  for (const ing of ['garlic_oil', 'parm_shavings']) { f.selected = ing; f.onDown(ray(t, -0.6, -0.3)); for (let u = -0.7; u <= 0.7; u += 0.05) for (const v of [-0.3, 0.3]) f.onMove(ray(t, u, v)); f.onUp(); }
  await leave();
  const before = g.save.money;
  await enter('box'); st('box').tools().find((x) => x.label.includes('#' + k.id)).onClick(); await wait(700); g.mode = 'walk';
  log.push('knots: ' + k.status + ' tip ' + (g.save.money - before).toFixed(2));
  g.setStaff([{ role: 'register' }, { role: 'dough' }, { role: 'oven' }, { role: 'server' }]);
  log.push('workers: ' + g.workers.list.map((w) => w.name + '=' + w.role).join(', '));
  // hitboxes: walking straight into a worker is blocked
  const w0 = g.workers.list[0].group.position;
  w0.set(-4.15, 0, -3.5); // in the aisle behind the bar
  g.camera.position.set(w0.x, 1.65, w0.z + 0.8);
  for (let i = 0; i < 20; i++) g.player.move(0, -0.05);
  const bumped = g.camera.position.z - w0.z;
  log.push('stopped ' + bumped.toFixed(2) + ' m from a worker');
  if (bumped < 0.45 || bumped > 0.6) throw new Error('walked through a worker');
  // hold F to squeeze past them
  g.player.keys.add('KeyF'); g.player.squeezing = true;
  for (let i = 0; i < 30; i++) g.player.move(0, -0.05);
  g.player.keys.delete('KeyF'); g.player.squeezing = false;
  const squeezed = g.camera.position.z < w0.z;
  log.push('squeezed past the worker with F: ' + squeezed);
  if (!squeezed) throw new Error('could not squeeze past a worker');
  // jump: Space hops you up and gravity lands you back at eye height
  g.camera.position.set(-4.15, 1.65, -3.0);
  if (!g.player.jump()) throw new Error('could not jump');
  let peak = 0;
  for (let i = 0; i < 60; i++) { g.player.fall(1 / 30); peak = Math.max(peak, g.camera.position.y); }
  log.push('jumped to ' + (peak - 1.65).toFixed(2) + ' m, landed at ' + g.camera.position.y.toFixed(2));
  if (peak - 1.65 < 0.5 || Math.abs(g.camera.position.y - 1.65) > 0.001) throw new Error('jump did not go up and land');
  // the sidewalk in front of the shop is clear: walk along it from the west shops to Bellmore Ave
  const pole = g.camera.position;
  pole.set(-25, 1.65, 5.6);
  g.player.squeezing = true; // only checking for things in the way, not passers-by
  for (let i = 0; i < 400; i++) g.player.move(0.1, 0);
  g.player.squeezing = false;
  log.push('walked the sidewalk past the shop to x ' + pole.x.toFixed(1));
  if (pole.x < 12) {
    const near = g.room.colliders.filter((c) => !c.off?.() && pole.x + 0.4 > c.x0 && pole.x - 0.2 < c.x1 && pole.z + 0.3 > c.z0 && pole.z - 0.3 < c.z1);
    const ppl = g.player.bodies().filter((b) => Math.hypot(b.x - pole.x, b.z - pole.z) < 1);
    throw new Error('something blocks the sidewalk in front of the shop at x ' + pole.x.toFixed(1) + ' ' + JSON.stringify(near) + ' people ' + JSON.stringify(ppl));
  }
  // live traffic: cars move on Lido Blvd and stop for you when you step in front of them
  const car = g.traffic.cars.find((c) => c.lane.id === 'lido-east');
  const s0 = car.s;
  for (let i = 0; i < 20; i++) g.traffic.update(0.1);
  log.push('a Lido Blvd car drove ' + (car.s - s0).toFixed(1) + ' m in 2 s');
  if (!(car.s - s0 > 5)) throw new Error('traffic is not moving');
  pole.set(car.s + 9, 1.65, car.lane.fixed);
  for (let i = 0; i < 40; i++) g.traffic.update(0.1);
  const gap = pole.x - car.s;
  log.push('car stopped ' + gap.toFixed(1) + ' m from you in the road, speed ' + car.v.toFixed(1));
  if (gap < 2.3 || car.v > 0.1) throw new Error('a car drove into you');
  // cross-street cars get across Lido Blvd eventually
  pole.set(-4.15, 1.65, -3.0);
  const side = g.traffic.cars.find((c) => c.lane.id === 'Bellmore Ave-n');
  side.s = g.traffic.roads.southTop + 30; side.crossed = false; side.wait = 0;
  for (let i = 0; i < 600 && side.s > g.traffic.roads.northBot - 10; i++) g.traffic.update(0.1);
  log.push('Bellmore Ave car crossed Lido Blvd: ' + (side.s < g.traffic.roads.northBot - 10));
  if (!(side.s < g.traffic.roads.northBot - 10)) throw new Error('a cross-street car got stuck at Lido Blvd');
  // the slice case holds 14 pies
  const sc = g.sliceCase, had = sc.stock.length;
  for (let i = had; i < 20; i++) sc.stockStart([g.orders.menu[0].id]);
  log.push('slice case holds ' + sc.stock.length + ' pies');
  if (sc.stock.length !== 14) throw new Error('slice case should hold 14 pies');
  for (const x of sc.stock.splice(had)) x.pie.dispose();
  sc.layout();
  g.camera.position.set(-4.15, 1.65, -3.0);
  // hand a baked, uncut pie to the dough worker: they pass it on until it's served
  g.setStaff([{ role: 'register' }, { role: 'dough' }, { role: 'oven' }, { role: 'server' }]);
  const handOrder = g.orders.spawn({ type: 'dine', pizzaId: g.orders.menu[1].id });
  g.orders.printDine(handOrder); // skip the menu part for this check
  const handed = window.__makeReadyPie(g.orders.menu[1]);
  handed.cuts = []; handed.orderId = handOrder.id; // the helper cuts it; uncut it to test the cutter step
  g.setHeld(handed);
  g.handTo(g.workers.list[1]);
  if (g.held) throw new Error('could not hand the pie to a worker');
  const handLog = [];
  for (let i = 0; i < 400 && handOrder.status === 'open'; i++) {
    g.orders.update(0.25); g.customers.update(0.25, g.camera); g.workers.update(0.25);
    for (const w of g.workers.list) { const lab = w.name + ': ' + g.workers.label(w); if (handLog.at(-1) !== lab && w.job?.food === handed) handLog.push(lab); }
  }
  log.push('handed pie went: ' + handLog.join(' -> ') + ' | order ' + handOrder.status);
  if (handOrder.status !== 'done') throw new Error('handed pie was never served');
  // hand a plain stretched dough to the dough worker: they see it needs toppings, so it goes to the line worker, then oven, cutter, served
  g.setStaff([{ role: 'register' }, { role: 'dough' }, { role: 'line' }, { role: 'oven' }, { role: 'cutting' }]);
  const plainPz = g.orders.menu.find((p) => p.recipe.layers.flat().length >= 3) || g.orders.menu[1];
  const plainOrder = g.orders.spawn({ type: 'dine', pizzaId: plainPz.id });
  g.orders.printDine(plainOrder);
  const plain = new window.__Pie({ base: plainPz.shape === 'square' ? 'pan' : 'dough_ball', targetPizzaId: plainPz.id });
  plain.orderId = plainOrder.id;
  plain.flour(); plain.press(0, 0); plain.radius.fill(1); plain.finishStretch();
  g.setHeld(plain);
  g.handTo(g.workers.list[1]);
  const plainLog = [];
  for (let i = 0; i < 600 && plainOrder.status === 'open'; i++) {
    g.orders.update(0.25); g.customers.update(0.25, g.camera); g.workers.update(0.25); g.oven.update(0.25);
    for (const w of g.workers.list) { const lab = w.name + ' (' + w.role + '): ' + g.workers.label(w); if (plainLog.at(-1) !== lab && w.job?.food === plain) plainLog.push(lab); }
  }
  log.push('plain dough went: ' + plainLog.join(' -> ') + ' | order ' + plainOrder.status);
  if (!plainLog.some((x) => x.includes('(line)') && x.includes('topping'))) throw new Error('the line worker never topped the plain dough: ' + plainLog.join(' -> ') + ' | ' + plainOrder.status);
  if (plainOrder.status !== 'done') throw new Error('plain dough never served: ' + plainLog.join(' -> ') + ' | ' + plainOrder.status + ' miss=' + JSON.stringify(plain.baked) + ' bake=' + plain.bake?.toFixed?.(2) + ' cuts=' + plain.cuts.length);
  g.setStaff([{ role: 'register' }, { role: 'dough' }, { role: 'oven' }, { role: 'server' }]); // back to the usual crew (with a waiter) for the day run
  // the oven worker pulls your pie when it's done and sets it on the shelf; with no cutter they cut it too
  const mine = window.__makeReadyPie(g.orders.menu[0]);
  mine.baked = false; mine.setBake(0.6); g.oven.decks[2] = mine; g.scene.add(mine.group);
  // you can seat a diner and hand them a menu yourself (look at them and press E)
  const dineO = g.orders.spawn({ type: 'dine', pizzaId: g.orders.menu[0].id });
  const diner = dineO.customer;
  for (let i = 0; i < 300 && diner.state !== 'host'; i++) g.customers.update(0.1, g.camera);
  const dp = diner.group.position;
  g.camera.position.set(dp.x - 1.2, 1.65, dp.z); g.camera.lookAt(dp.x, 1.1, dp.z);
  step(); // the real game loop picks who you're looking at and shows the prompt
  const seenDiner = g.focusDiner;
  const seatPrompt = seenDiner?.wants;
  const promptText = document.getElementById('prompt')?.textContent || '';
  if (seenDiner) g.helpDiner(seenDiner);
  for (let i = 0; i < 300 && diner.state !== 'seated'; i++) g.customers.update(0.1, g.camera);
  const dp2 = diner.group.position;
  g.camera.position.set(dp2.x - 1.2, 1.65, dp2.z); g.camera.lookAt(dp2.x, 1.1, dp2.z);
  step();
  const seen2 = g.focusDiner;
  const menuPrompt = seen2?.wants;
  if (seen2) g.helpDiner(seen2);
  log.push('you seat/menu a diner: ' + seatPrompt + ' then ' + menuPrompt + ', has menu ' + !!diner.hasMenu + ', prompt "' + promptText + '"');
  if (seatPrompt !== 'seat' || menuPrompt !== 'menu' || !diner.hasMenu) throw new Error('could not seat a diner or hand them a menu yourself');
  g.camera.position.set(-4.15, 1.65, -3.0);
  // a kid brings a drawing: walk in, ask, say yes, it goes on the board and is saved
  const drawsBefore = (g.save.drawings || []).length;
  const kid = g.kids.spawn();
  for (let i = 0; i < 400 && kid.state !== 'asking'; i++) g.kids.update(0.1, []);
  const asked = kid.state;
  g.kids.accept(kid);
  log.push('kid asked: ' + asked + ', drawings saved: ' + g.save.drawings.length + ', on the board: ' + g.kids.board.children.length);
  if (asked !== 'asking' || g.save.drawings.length !== drawsBefore + 1 || g.kids.board.children.length < 1) throw new Error('kid drawing did not go on the board');
  // buy the brick building across Bellmore: walk in, look at the FOR SALE sign, buy it
  const lot = g.shops.lots.find((l) => l.id === 'brick');
  g.camera.position.set(lot.signPos.x, 1.65, lot.signPos.z + 2.2);
  g.camera.lookAt(lot.signPos);
  const seen = g.shops.find();
  const cash0 = g.save.money;
  g.save.money = Math.max(g.save.money, 30000);
  g.shops.open(seen); g.shops.buy();
  log.push('shop sign seen: ' + (seen && seen.id) + ', owned: ' + g.save.owned.join(',') + ', mode after: ' + g.mode + ', daily shop income: ' + JSON.stringify(g.shops.dailyIncome()));
  if (!seen || !g.shops.owns('brick') || g.mode !== 'walk') throw new Error('could not buy the shop');
  // hire a crew for the catering hall you just bought: customers walk in and buy stuff
  g.shops.open(seen); g.shops.panel.querySelector('[data-crew="1"]').click(); g.shops.panel.querySelector('[data-crew="1"]').click(); g.shops.close();
  for (let i = 0; i < 1200; i++) g.branches.update(0.25);
  const brLine = g.branches.dailyIncome();
  log.push('second shop: crew ' + g.branches.crew('brick') + ', workers standing ' + (g.branches.crews.brick || []).length + ', ' + JSON.stringify(brLine));
  if (g.branches.crew('brick') !== 2 || !(g.branches.sales.brick > 0)) throw new Error('second shop crew/customers did not work');
  // rearrange the catering hall's tables from the end-of-day screen: add one, drag one, customers sit at them
  g.tableEditor.show(null);
  g.tableEditor.lotId = 'brick';
  g.tableEditor.add();
  const tl = g.tableEditor.tablesFor('brick');
  g.tableEditor.set([{ dx: -5, d: 3 }, ...tl.slice(1)]);
  g.tableEditor.selected = 0; g.tableEditor.turn(); // 90°
  const turned = g.save.layouts.brick[0].rot;
  g.tableEditor.turn(); g.tableEditor.turn(); g.tableEditor.turn(); // 180, 270, 360 = back to 0
  const fullTurn = g.save.layouts.brick[0].rot;
  g.tableEditor.turn();
  if (turned !== 1 || fullTurn !== 0) throw new Error('turning tables did not work');
  g.tableEditor.close();
  const brickLot = g.shops.lots.find((l) => l.id === 'brick');
  let sat = false;
  for (let i = 0; i < 1600 && !sat; i++) { g.branches.update(0.25); sat = g.branches.people.some((p) => p.state === 'sit' && !p.path.length); }
  log.push('tables: ' + JSON.stringify(g.save.layouts.brick) + ', meshes ' + brickLot.tables.children.length + ', someone sat ' + sat);
  if (g.save.layouts.brick.length !== 3 || brickLot.tableSpots.length !== 3 || !sat) throw new Error('rearranging tables did not work');
  // open a location in New York City, work a day there (city outside), then go home
  // a working neighbour: buy an energy drink, then haggle for it
  const biz = g.shops.lots.find((l) => l.id === 'pharmacy');
  g.save.money = 60000;
  g.shops.open(biz); g.shops.buyItem('energy');
  // haggle: a silly lowball makes the owner walk away; the next day an offer near the asking price works
  g.shops.offer(500);
  const walked = g.shops.panel.innerHTML.includes('walked away');
  g.save.day += 1; g.shops.open(biz); g.shops.offer(4100);
  for (let i = 0; i < 6 && !g.shops.owns('pharmacy'); i++) g.shops.offer(+([...g.shops.panel.querySelectorAll('[data-offer]')].at(-1)?.dataset.offer || 4250));
  g.save.day -= 1; g.shops.close();
  log.push('haggle: lowball walked away ' + walked);
  if (!walked) throw new Error('lowball offer did not make the owner walk away');
  log.push('pharmacy: speed boost ' + g.shops.speedBoost + ', owned ' + g.shops.owns('pharmacy') + ', income ' + JSON.stringify(g.shops.dailyIncome()));
  if (!g.shops.owns('pharmacy') || g.shops.speedBoost <= 1) throw new Error('could not buy from / buy the pharmacy');
  // merch upgrade
  g.cities.show(null); g.cities.buyUpgrade('merch'); g.cities.close();
  if (!g.room.props.merchRack.visible) throw new Error('merch rack missing');
  g.save.money = 45000;
  g.cities.show(null); g.cities.open('nyc'); g.cities.hireCity('nyc', 999); g.cities.workAt('nyc'); g.cities.close(); g.cities.startDay();
  if (g.cities.crew('nyc') !== 50) throw new Error('NYC crew max should be 50');
  // the little town across the avenue: walk up to a storefront and buy it
  const hob = g.shops.lots.find((l) => l.id === 'nyc-gelato');
  g.camera.position.set(hob.signPos.x, 1.65, hob.signPos.z - 2.2); g.camera.lookAt(hob.signPos);
  const hobSeen = g.shops.find();
  g.save.money = 5000; g.shops.open(hobSeen); g.shops.buy();
  log.push('NYC crew ' + g.cities.crew('nyc') + ', Hoboken shop seen ' + (hobSeen && hobSeen.id) + ', owned ' + g.shops.owns('nyc-gelato') + ', town visible ' + g.cities.townGroups.nyc.visible);
  if (!hobSeen || hobSeen.id !== 'nyc-gelato' || !g.shops.owns('nyc-gelato') || !g.cities.townGroups.nyc.visible) throw new Error('could not buy a shop in the little town by NYC');
  log.push('city: ' + g.save.location + ', city visible ' + g.cities.group.visible + ', town hidden ' + !g.townGroup.visible + ', income ' + JSON.stringify(g.cities.dailyIncome()));
  if (g.save.location !== 'nyc' || !g.cities.group.visible || g.townGroup.visible) throw new Error('city location did not switch');
  g.cities.workAt('home'); g.cities.startDay();
  if (g.townGroup.visible !== true) throw new Error('did not come home');
  g.save.money = cash0;
  g.camera.position.set(-4.15, 1.65, -3.0);
  g.workedToday = 4;
  let pulled = false, dined = 0, overlaps = 0, steps = 0, menusByWaiter = 0, menuJobs = 0;
  for (let i = 0; i < 2000 && g.mode !== 'summary'; i++) {
    g.orders.update(0.5); g.customers.update(0.5, g.camera); g.workers.update(0.5);
    if (!pulled && g.shelf.slots.includes(mine)) { pulled = true; log.push('oven worker pulled your pie onto the shelf at ' + Math.round(mine.bake * 100) + '%'); }
    for (const o of g.orders.list) { if (o.deliverBy) o.byWaiter = true; if (o.type === 'dine' && o.status === 'open') o.printed = true; }
    for (const c of g.customers.list) if (c.hasMenu && c.menuBy === undefined) c.gotMenu = true;
    menusByWaiter = Math.max(menusByWaiter, g.workers.list.filter((w) => w.job?.kind === 'menu').length ? ++menuJobs : 0);
    const ppl = g.people().slice(1).map((x) => x.pos);
    let worst = 9;
    for (let a = 0; a < ppl.length; a++) for (let b = a + 1; b < ppl.length; b++) worst = Math.min(worst, Math.hypot(ppl[a].x - ppl[b].x, ppl[a].z - ppl[b].z));
    if (worst < 0.3) overlaps++;
    steps++;
    dined = Math.max(dined, g.customers.list.filter((c) => c.state === 'eating').length);
    for (const s of g.stations) s.update(0.5);
    if (g.orders.dayOver && g.orders.active.length === 0) g.endDay();
  }
  if (!(menuJobs > 0) || !g.orders.list.some((o) => o.byWaiter)) throw new Error('the waiter never brought menus or carried plates');
  log.push('dining tickets printed after menus: ' + g.orders.list.filter((o) => o.printed).length + ', waiter menu trips seen: ' + (menuJobs > 0));
  log.push('moments with two people overlapping: ' + overlaps + ' of ' + steps);
  if (overlaps > steps * 0.05) log.push('WARNING people overlapping too much');
  log.push('your pie cut by a worker: ' + (mine.slices() > 0) + ', most diners eating at once: ' + dined + ', plates carried by the waiter: ' + g.orders.list.filter((o) => o.byWaiter).length);
  if (!pulled) throw new Error('oven worker never pulled the pie');
  const saved = JSON.parse(localStorage.getItem('monelisa-pizza-slot-0') || '{}');
  log.push('summary: ' + g.mode + ' saved day ' + saved.day + ' name ' + saved.name + ' wages ' + g.orders.stats.wages + ' served ' + g.orders.stats.served + ' missed ' + g.orders.stats.missed);
  return { log, knots: k.status, mode: g.mode, savedDay: saved.day, served: g.orders.stats.served };
})()`);
console.log(day.log.join('\n'));
await page.evaluate(() => { const g = window.__game; g.renderer.setAnimationLoop(() => g.frame()); });
await page.waitForTimeout(500);
await page.screenshot({ path: join(shots, 'monelisa-summary.png') });
await browser.close();
await server.close();

if (!tut.final || !tut.orderDone) errors.push('Tutorial did not reach its last step');
if (day.knots !== 'done') errors.push('Garlic knots order was not served');
if (day.mode !== 'summary' || day.savedDay !== 2) errors.push('Day did not end and save correctly');
if (day.served < 2) errors.push('Workers did not serve anyone during the day');
if (errors.length) {
  console.error(`Smoke test FAILED:\n - ${errors.join('\n - ')}`);
  process.exit(1);
}
console.log(`Smoke test OK. Screenshots in ${shots}`);
