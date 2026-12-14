// Headless smoke test: builds nothing itself (run `vite build` first), serves dist/,
// opens the game in Chrome, makes one Neapolitan pie end to end, and fails on any console error.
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
await page.waitForFunction(() => window.__game, null, { timeout: 15000 });
const shots = tmpdir();
await page.screenshot({ path: join(shots, 'monelisa-title.png') });
await page.click('#btn-start');
await page.waitForTimeout(500);

const result = await page.evaluate(async () => {
  const g = window.__game;
  const THREE_V = g.camera.position.constructor;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  g.paused = false;
  g.pause(false);
  g.mode = 'walk';
  const o = g.orders.spawn();
  o.pizzaId = 'neapolitan';
  const st = (id) => g.stations.find((s) => s.id === id);
  const ray = (pie, u, v) => {
    const wp = new THREE_V();
    pie.group.getWorldPosition(wp);
    wp.x += u * pie.size;
    wp.z += v * pie.size;
    wp.y += pie.stretchDone ? pie.topY : 0.02;
    wp.project(g.camera);
    g.raycaster.setFromCamera({ x: wp.x, y: wp.y }, g.camera);
    return g.raycaster;
  };
  const enter = async (id) => { g.enterStation(st(id)); await wait(700); return st(id); };
  const leave = async () => { g.exitStation(); await wait(700); g.mode = 'walk'; };
  const log = [];

  // 1. dough
  g.target = { pizzaId: 'neapolitan', orderId: o.id };
  const dough = await enter('dough');
  dough.take('dough_ball');
  dough.flour();
  const pie = dough.pie;
  dough.onDown(ray(pie, 0, 0));
  for (let pass = 0; pass < 40 && !pie.stretchDone; pass++) {
    dough.onDown(ray(pie, 0.1, 0));
    for (let a = 0; a < Math.PI * 2; a += 0.08) {
      const r = Math.min(0.9, 0.45 + pass * 0.03);
      dough.onMove(ray(pie, Math.cos(a) * r, Math.sin(a) * r));
    }
    dough.onUp();
  }
  log.push(`stretched=${pie.stretchDone} centerFirst=${pie.centerFirst} rim=${pie.rimDamage.toFixed(2)}`);
  await leave();
  if (g.held !== pie) throw new Error('Pie was not carried from the dough station');

  // 2. make line: sauce then cheese
  const make = await enter('make');
  for (const ing of ['red_sauce', 'shredded_mozz']) {
    make.selected = ing;
    make.onDown(ray(pie, 0, 0));
    for (let y = -0.85; y <= 0.85; y += 0.05) for (let x = -0.85; x <= 0.85; x += 0.05) if (Math.hypot(x, y) < 0.84) make.onMove(ray(pie, x, y));
    make.onUp();
  }
  log.push(`sauce=${pie.coverage('red_sauce').toFixed(2)} cheese=${pie.coverage('shredded_mozz').toFixed(2)}`);
  await leave();

  // 3. oven
  const oven = await enter('oven');
  oven.useDeck(0);
  pie.setBake(0.98);
  await wait(300);
  oven.useDeck(0);
  log.push(`bake=${pie.bake.toFixed(2)} baked=${pie.baked}`);
  await leave();

  // 4. cut
  const fin = await enter('finish');
  fin.selected = 'wheel';
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 4;
    const s = ray(pie, -Math.cos(a) * 0.95, -Math.sin(a) * 0.95);
    fin.onDown(s);
    const e = ray(pie, Math.cos(a) * 0.95, Math.sin(a) * 0.95);
    fin.onMove(e);
    fin.onUp(ray(pie, Math.cos(a) * 0.95, Math.sin(a) * 0.95));
  }
  log.push(`slices=${pie.slices()}`);
  await leave();

  // 5. serve
  const before = g.save.money;
  const servId = o.type === 'dine' ? 'pass' : o.type === 'togo' ? 'box' : null;
  if (servId) {
    await enter(servId);
    const tool = st(servId).tools().find((t) => t.label.includes(`#${o.id}`));
    tool.onClick();
    await wait(700);
  } else {
    o.type = 'togo';
    await enter('box');
    st('box').tools()[0].onClick();
    await wait(700);
  }
  log.push(`money ${before.toFixed(2)} -> ${g.save.money.toFixed(2)} status=${o.status}`);
  return { log, earned: g.save.money - before, status: o.status };
});
await page.screenshot({ path: join(shots, 'monelisa-served.png') });

// Fast-forward the rest of the day: customers come and go, the day ends, progress saves.
const dayEnd = await page.evaluate(async () => {
  const g = window.__game;
  g.mode = 'walk';
  for (let i = 0; i < 800 && g.mode !== 'summary'; i++) {
    g.orders.update(1);
    g.customers.update(1, g.camera);
    if (g.orders.dayOver && g.orders.open.length === 0) g.endDay();
  }
  const saved = JSON.parse(localStorage.getItem('monelisa-pizza-save-v1') || '{}');
  return { mode: g.mode, savedDay: saved.day, summary: document.getElementById('summary').style.display };
});
console.log(`day end: mode=${dayEnd.mode} savedDay=${dayEnd.savedDay}`);
if (dayEnd.mode !== 'summary' || dayEnd.savedDay !== 2) errors.push('Day did not end and save correctly');
console.log(result.log.join('\n'));
await browser.close();
await server.close();

if (errors.length) {
  console.error(`Console errors:\n - ${errors.join('\n - ')}`);
  process.exit(1);
}
if (result.status !== 'done' || result.earned <= 0) {
  console.error('Smoke test FAILED: the test pie was not served for money.');
  process.exit(1);
}
console.log(`Smoke test OK. Screenshots in ${shots}`);
