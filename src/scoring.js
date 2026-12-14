// Judges a pie against its recipe in data/pizzas.json.
import { ingredient } from './data.js';

export function evaluate(pie, pz) {
  const notes = [];
  const parts = [];
  const add = (label, got, max, note) => {
    parts.push({ label, got: Math.max(0, Math.min(max, got)), max });
    if (note) notes.push(note);
  };
  const wantShape = pz.shape;

  // Dough (pizza maker's method)
  const wantBase = wantShape === 'square' ? 'pan' : pz.base || 'dough_ball';
  const baseOk = pie.base === wantBase;
  add('Dough ball or pan', baseOk ? 10 : 0, 10, baseOk ? null : wantBase === 'pan' ? 'This one needs a pan.' : wantBase === 'gf_dough' ? 'This one needs the gluten-free dough.' : 'This one is a round pie from a regular dough ball.');
  add('Pressed the middle first', pie.centerFirst ? 5 : 0, 5, pie.centerFirst ? null : 'Press the middle first.');
  add('Left a rim', 10 * (1 - pie.rimDamage), 10, pie.rimDamage > 0.3 ? 'You flattened the rim.' : null);

  // Ingredients
  const pre = pz.recipe.layers.flat();
  const post = pz.recipe.finish;
  const wanted = new Set([...pre, ...post]);
  const used = pie.events;
  const missing = [...wanted].filter((i) => !used.find((e) => e.ing === i));
  const extra = used.filter((e) => !wanted.has(e.ing)).map((e) => e.ing);
  const ingScore = 25 * (1 - (missing.length + 0.5 * extra.length) / Math.max(1, wanted.size));
  add('Right ingredients', ingScore, 25,
    [missing.length ? `Missing: ${missing.map((i) => ingredient(i).name).join(', ')}.` : '', extra.length ? `Not on this pie: ${extra.map((i) => ingredient(i).name).join(', ')}.` : ''].filter(Boolean).join(' ') || null);

  // Order: each layer before the next; finishes after the oven
  let pairs = 0, good = 0;
  const firstIdx = (id) => used.findIndex((e) => e.ing === id);
  const layers = pz.recipe.layers;
  for (let i = 0; i < layers.length; i++) {
    for (let j = i + 1; j < layers.length; j++) {
      for (const a of layers[i]) {
        for (const b of layers[j]) {
          const ia = firstIdx(a), ib = firstIdx(b);
          if (ia < 0 || ib < 0) continue;
          pairs++;
          if (ia < ib) good++;
        }
      }
    }
  }
  let timing = 0, timingTotal = 0;
  for (const e of used) {
    if (!wanted.has(e.ing)) continue;
    timingTotal++;
    const shouldBePost = post.includes(e.ing);
    if ((e.phase === 'post') === shouldBePost) timing++;
  }
  const orderFrac = (pairs ? good / pairs : 1) * 0.6 + (timingTotal ? timing / timingTotal : 1) * 0.4;
  const upside = layers.length >= 2 && layers[0].some((i) => ingredient(i).kind === 'cheese') && layers[1].some((i) => ingredient(i).kind === 'sauce');
  add('Right order', 15 * orderFrac, 15, orderFrac < 0.99 ? (upside ? 'Cheese goes down BEFORE the sauce on this one.' : 'Order matters: sauce, cheese, toppings, then finishes after the oven.') : null);

  // Amounts
  const present = [...wanted].filter((i) => !missing.includes(i));
  const amt = present.length ? present.reduce((s, i) => s + pie.amountScore(i), 0) / present.length : 0;
  add('Enough of each', 10 * amt - 5 * pie.mess, 10, amt < 0.85 ? 'Spread it all the way out (not on the rim).' : null);

  // Bake
  const b = pie.bake;
  const bakeScore = b >= 0.9 && b <= 1.12 ? 15 : 15 * Math.max(0, 1 - Math.abs(b - 1) / 0.4);
  add('Bake', bakeScore, 15, b < 0.9 ? 'Underbaked.' : b > 1.12 ? (b > 1.3 ? 'Burnt!' : 'A little dark.') : null);

  // Cut
  const slices = pie.slices();
  add('Cut', slices === pz.recipe.cut ? 10 : slices > 0 ? 4 : 0, 10, slices === pz.recipe.cut ? null : `Should be ${pz.recipe.cut} slices (you cut ${slices}).`);

  const total = parts.reduce((s, p) => s + p.got, 0);
  const max = parts.reduce((s, p) => s + p.max, 0);
  const quality = total / max;
  const stars = quality >= 0.85 ? 3 : quality >= 0.65 ? 2 : quality >= 0.4 ? 1 : 0;
  return { quality, stars, parts, notes };
}
