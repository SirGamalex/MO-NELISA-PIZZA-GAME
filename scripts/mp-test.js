// Multiplayer test: two players in two tabs of one browser (the "local" transport, no internet needed).
// Player 1 hosts a public game, player 2 sees it in the public list, joins with its code, and both
// see each other walk; player 2 sees player 1's customers and tickets. Fails on any console error.
import { preview } from 'vite';

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.log('Multiplayer test skipped: playwright-core is not installed (npm install).');
  process.exit(0);
}

const server = await preview({ preview: { port: 4327, strictPort: false, open: false }, logLevel: 'silent' });
// --online uses the real internet relays (needs a normal internet connection) instead of the two-tabs channel
const online = process.argv.includes('--online');
const url = server.resolvedUrls.local[0] + (online ? '' : '?net=local');
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
} catch (e) {
  console.log(`Multiplayer test skipped: could not start Chrome (${e.message.split('\n')[0]}).`);
  await server.close();
  process.exit(0);
}
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
const open = async (name, clear) => {
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push(name + ': ' + String(e)));
  await page.goto(url);
  if (clear) { await page.evaluate(() => localStorage.clear()); await page.reload(); }
  await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
  return page;
};
// both players use their own save slot in the same browser
const a = await open('host', true);
await a.click('.slot button'); await a.fill('#name-input', 'Hosty'); await a.click('#btn-create');
const b = await open('guest', false);
await b.click('#slots .slot:nth-child(2) button');
await b.fill('#name-input', 'Guesty'); await b.click('#btn-create');
await a.waitForTimeout(500);
const prep = `
  const g = window.__game;
  g.renderer.setAnimationLoop(null);
  window.__step = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; try { for (let i = 0; i < n; i++) g.frame(); } finally { g.renderer.render = r; } };
  g.endTutorial(true); g.pad.active = true;
`;
await a.evaluate(prep); await b.evaluate(prep);
const tick = async (n = 10) => { for (let i = 0; i < n; i++) { await a.evaluate(() => window.__step(1)); await b.evaluate(() => window.__step(1)); await a.waitForTimeout(30); } };
// guest opens the multiplayer screen first (listens for public games), then the host hosts publicly
await b.evaluate(() => window.__game.mp.show(null));
await a.evaluate(() => { const g = window.__game; g.setStaff([{ role: 'dough' }, { role: 'oven' }]); g.mp.hostGame(true); g.orders.spawn({ type: 'togo', pizzaId: g.orders.menu[0].id }); });
await tick(online ? 400 : 140); // online: give the relays time to introduce the two players
const listed = await b.evaluate(() => [...window.__game.mp.publicGames.values()].map((x) => x.name + ':' + x.code));
const code = await a.evaluate(() => window.__game.mp.code);
if (!listed.some((x) => x.endsWith(code))) throw new Error('public game did not show up in the list: ' + JSON.stringify(listed));
await b.evaluate((c) => window.__game.mp.joinGame(c), code);
await tick(online ? 400 : 40);
await a.evaluate(() => window.__game.camera.position.set(-4.15, 1.65, -2));
await b.evaluate(() => window.__game.camera.position.set(-4.15, 1.65, -5));
await tick(40);
const A = await a.evaluate(() => { const m = window.__game.mp; return { mode: m.mode, count: m.count, remotes: [...m.remotes.values()].map((r) => r.name + '@' + r.mesh.position.z.toFixed(1)) }; });
const B = await b.evaluate(() => { const m = window.__game.mp; return { mode: m.mode, count: m.count, remotes: [...m.remotes.values()].map((r) => r.name + '@' + r.mesh.position.z.toFixed(1)), ghosts: m.ghosts.size, crew: m.crew?.size || 0, tickets: m.tickets.length, clock: m.hostClock, ownCustomers: window.__game.customers.list.length }; });
console.log('host:', JSON.stringify(A));
console.log('guest:', JSON.stringify(B));
if (A.mode !== 'host' || B.mode !== 'guest' || A.count !== 2 || B.count !== 2) throw new Error('players did not connect');
if (!A.remotes[0]?.startsWith('Guesty@-5') || !B.remotes[0]?.startsWith('Hosty@-2')) throw new Error('players do not see each other in the right place');
if (B.crew !== 2) throw new Error('guest does not see the host\'s workers');
if (B.ghosts < 1 || B.tickets < 1 || !B.clock || B.ownCustomers !== 0) throw new Error('guest does not see the host\'s customers and tickets');
// step 2: the guest works in the host's shop. Ring up the take-out customer, serve it, seat a diner.
await a.evaluate(() => { const g = window.__game; g.orders.spawn({ type: 'dine', pizzaId: g.orders.menu[0].id }); for (let i = 0; i < 300; i++) g.customers.update(0.1, g.camera); });
await tick(20);
const rang = await b.evaluate(() => { const g = window.__game; const o = g.orders.atRegister[0]; if (!o) return null; g.orders.ringUp(o); return o.id; });
await tick(20);
const served = await b.evaluate((id) => { const g = window.__game; const o = g.orders.list.find((x) => x.id === id); if (!o || o.status !== 'open') return 'not open: ' + o?.status; g.orders.complete(o, 0, 3, 3); return 'ok'; }, rang);
const seated = await b.evaluate(() => { const g = window.__game; const t = g.mp.dinerTargets().find((x) => x.state === 'host'); if (!t) return null; g.helpDiner(t); return t.ghostId; });
await tick(20);
const H = await a.evaluate(([rid, sid]) => { const g = window.__game; const o = g.orders.list.find((x) => x.id === rid); const c = g.customers.list.find((x) => x.order.id === sid); return { status: o?.status, money: g.save.money, diner: c?.state }; }, [rang, seated]);
console.log('guest rang up #' + rang + ', serve ' + served + ', seated #' + seated + ' -> host sees', JSON.stringify(H));
if (rang == null || served !== 'ok' || H.status !== 'done' || !(H.money > 0) || seated == null || H.diner === 'host') throw new Error('guest actions did not reach the host\'s shop');
// step 3: one shared oven and shelf. The guest slides a pie into the host's oven, sees it bake, pulls it, sets it on the shelf.
await b.evaluate(() => { const g = window.__game; const pz = g.orders.menu[1]; const p = window.__makeReadyPie(pz); p.baked = false; p.setBake(0); p.cuts = []; g.setHeld(p); g.oven.useDeck(0); });
await tick(30);
const inOven = await a.evaluate(() => { const p = window.__game.oven.decks[0]; return p ? { name: p.targetPizzaId, bake: +p.bake.toFixed(2), pieces: p.pieceList.length } : null; });
const guestSees = await b.evaluate(() => { const p = window.__game.oven.decks[0]; return p ? +p.bake.toFixed(2) : null; });
await b.evaluate(() => window.__game.oven.useDeck(0));
await tick(20);
const pulled = await b.evaluate(() => { const h = window.__game.held; return h ? { baked: h.baked, bake: +h.bake.toFixed(2), pieces: h.pieceList.length } : null; });
const hostDeck = await a.evaluate(() => !!window.__game.oven.decks[0]);
await b.evaluate(() => window.__game.shelf.put(1));
await tick(20);
const onShelf = await a.evaluate(() => { const p = window.__game.shelf.slots[1]; return p ? p.targetPizzaId : null; });
const guestShelf = await b.evaluate(() => !!window.__game.shelf.slots[1]);
// the host picks it up: the guest sees the real pie in the host's hands
await a.evaluate(() => window.__game.shelf.take(1));
await tick(20);
const inHands = await b.evaluate(() => { const r = [...window.__game.mp.remotes.values()][0]; return r?.pie ? r.pie.pieceList.length : 0; });
console.log('guest sees the pie in the host\'s hands:', inHands, 'toppings');
if (!inHands) throw new Error('guest does not see the pie the host is carrying');
console.log('shared oven: host has', JSON.stringify(inOven), '| guest sees bake', guestSees, '| guest pulled', JSON.stringify(pulled), '| host deck still full', hostDeck, '| on host shelf', onShelf, '| guest sees shelf', guestShelf);
if (!inOven || inOven.pieces < 1 || guestSees == null || !pulled?.baked || hostDeck || !onShelf || !guestShelf) throw new Error('shared oven/shelf did not work');
// a third friend joins straight from the main menu with the code (no save slot needed)
const c = await open('menu-guest', false);
await c.fill('#join-name', 'Menuy'); await c.fill('#join-code', code.toLowerCase()); await c.click('#btn-join-title');
await c.evaluate(`(() => { const g = window.__game; g.renderer.setAnimationLoop(null); g.pad.active = true;
  window.__step = (n) => { const r = g.renderer.render; g.renderer.render = () => {}; try { for (let i = 0; i < n; i++) g.frame(); } finally { g.renderer.render = r; } }; })()`);
for (let i = 0; i < (online ? 400 : 60); i++) { await a.evaluate(() => window.__step(1)); await c.evaluate(() => window.__step(1)); await a.waitForTimeout(30); if (await c.evaluate(() => window.__game.mp.mode === 'guest')) break; }
await tick(10);
const C = await c.evaluate(() => { const g = window.__game; return { mode: g.mp.mode, slot: g.slot, name: g.mp.myName, mode2: g.mode }; });
const hostSeesC = await a.evaluate(() => [...window.__game.mp.remotes.values()].map((r) => r.name));
console.log('joined from the main menu:', JSON.stringify(C), '| host sees', JSON.stringify(hostSeesC));
if (C.mode !== 'guest' || C.slot !== null || !hostSeesC.includes('Menuy')) throw new Error('joining from the main menu did not work');
const real = errors.filter((e) => !e.includes('Pointer Lock') && !e.includes('WebSocket connection')); // a few public relays are always down // headless browsers can't lock the mouse
if (real.length) throw new Error('console errors:\n' + real.join('\n'));
console.log(`Multiplayer test OK${online ? ' (over the internet)' : ''}.`);
await browser.close();
await server.close();
