// Checks data/pizzas.json and data/ingredients.json for mistakes. Run: npm run validate
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const menu = JSON.parse(readFileSync(join(root, 'data/pizzas.json'), 'utf8'));
const pizzas = menu.pizzas;
const sides = menu.sides || [];
const ings = JSON.parse(readFileSync(join(root, 'data/ingredients.json'), 'utf8')).ingredients;
const ingIds = new Set(ings.map((i) => i.id));
const errors = [];
const err = (m) => errors.push(m);

if (pizzas.length < 23) err(`Expected at least the 23 real menu pizzas, found ${pizzas.length}`);
const ids = new Set();
for (const p of pizzas) {
  const tag = `pizza "${p.id}"`;
  if (ids.has(p.id)) err(`${tag} is listed twice`);
  ids.add(p.id);
  if (p.base && !['dough_ball', 'gf_dough', 'pan'].includes(p.base)) err(`${tag}: unknown base "${p.base}"`);
  if (p.size && !['10in', '18in'].includes(p.size)) err(`${tag}: size must be 10in or 18in`);
  if (!['round', 'square'].includes(p.shape)) err(`${tag}: shape must be round or square`);
  if (!Number.isInteger(p.unlockDay) || p.unlockDay < 1) err(`${tag}: unlockDay must be a whole number >= 1`);
  if (typeof p.price?.pie18 !== 'number') err(`${tag}: missing price.pie18`);
  if (p.price?.slice !== null && typeof p.price?.slice !== 'number') err(`${tag}: price.slice must be a number or null`);
  const r = p.recipe;
  if (!r) { err(`${tag}: no recipe`); continue; }
  if (!['inferred', 'confirmed'].includes(r.status)) err(`${tag}: recipe.status must be inferred or confirmed`);
  if (!Array.isArray(r.layers) || !r.layers.length) err(`${tag}: recipe.layers must be a non-empty list`);
  for (const id of [...(r.layers || []).flat(), ...(r.finish || [])]) if (!ingIds.has(id)) err(`${tag}: unknown ingredient "${id}"`);
  for (const id of r.finish || []) if (ings.find((i) => i.id === id)?.station !== 'finish') err(`${tag}: "${id}" is not an after-oven ingredient`);
  for (const id of (r.layers || []).flat()) if (ings.find((i) => i.id === id)?.station !== 'make_line') err(`${tag}: "${id}" is not a make-line ingredient`);
  const okCut = p.shape === 'round' ? [2, 4, 6, 8, 10, 12, 16].includes(r.cut) : [4, 6, 8, 9, 12, 16, 20].includes(r.cut);
  if (!okCut) err(`${tag}: cut ${r.cut} is not reachable for a ${p.shape} pie`);
}
if (!pizzas.some((p) => p.unlockDay === 1)) err('No pizza unlocks on day 1');
for (const s of sides) {
  const tag = `side "${s.id}"`;
  if (ids.has(s.id)) err(`${tag} has the same id as a pizza`);
  if (typeof s.price?.order !== 'number') err(`${tag}: missing price.order`);
  if (!['inferred', 'confirmed'].includes(s.recipe?.status)) err(`${tag}: recipe.status must be inferred or confirmed`);
  for (const id of s.recipe?.finish || []) if (!ingIds.has(id)) err(`${tag}: unknown ingredient "${id}"`);
}

if (errors.length) {
  console.error(`Data check FAILED:\n - ${errors.join('\n - ')}`);
  process.exit(1);
}
const inferred = pizzas.filter((p) => p.recipe.status === 'inferred').length;
console.log(`Data OK: ${pizzas.length} pizzas (${inferred} inferred, ${pizzas.length - inferred} confirmed), ${sides.length} sides, ${ings.length} ingredients.`);
