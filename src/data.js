// Loads the menu and ingredients. pizzas.json is the only source for pizzas: nothing is hard-coded here.
import pizzaData from '../data/pizzas.json';
import ingredientData from '../data/ingredients.json';

export const PIZZAS = pizzaData.pizzas;
export const INGREDIENTS = ingredientData.ingredients;
export const SIDES = pizzaData.sides || [];
export const DRINKS = pizzaData.drinks || [];
export const SODA = DRINKS[0];

const pizzaById = new Map(PIZZAS.map((p) => [p.id, p]));
const ingById = new Map(INGREDIENTS.map((i) => [i.id, i]));

export const pizza = (id) => pizzaById.get(id);
const sideById = new Map(SIDES.map((x) => [x.id, x]));
export const side = (id) => sideById.get(id);
// a menu item: a pizza or a side (garlic knots)
export const item = (id) => pizzaById.get(id) || sideById.get(id) || (id === 'fountain_soda' ? DRINKS[0] : undefined);
export const isSide = (id) => sideById.has(id);
// what the customer pays at the register for an order
export function orderPrice(o) {
  const soda = o.soda ? SODA.price.cup : 0;
  if (o.type === 'soda') return soda;
  if (isSide(o.pizzaId)) return side(o.pizzaId).price.order + soda;
  const p = pizza(o.pizzaId);
  return (o.type === 'slice' ? p.price.slice : p.price.pie18) + soda;
}
export const ingredient = (id) => ingById.get(id);

export function menuForDay(day) {
  return PIZZAS.filter((p) => p.unlockDay <= day);
}

export function newOnDay(day) {
  return [...PIZZAS, ...SIDES].filter((p) => p.unlockDay === day);
}

export function sidesForDay(day) {
  return SIDES.filter((p) => p.unlockDay <= day);
}

export function makeLineIngredients() {
  return INGREDIENTS.filter((i) => i.station === 'make_line');
}

export function finishIngredients() {
  return INGREDIENTS.filter((i) => i.station === 'finish');
}

export function allRecipeIngredients(p) {
  return [...p.recipe.layers.flat(), ...p.recipe.finish];
}

export const money = (n) => `$${n.toFixed(2)}`;
