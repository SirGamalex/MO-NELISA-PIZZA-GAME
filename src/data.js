// Loads the menu and ingredients. pizzas.json is the only source for pizzas: nothing is hard-coded here.
import pizzaData from '../data/pizzas.json';
import ingredientData from '../data/ingredients.json';

export const PIZZAS = pizzaData.pizzas;
export const INGREDIENTS = ingredientData.ingredients;

const pizzaById = new Map(PIZZAS.map((p) => [p.id, p]));
const ingById = new Map(INGREDIENTS.map((i) => [i.id, i]));

export const pizza = (id) => pizzaById.get(id);
export const ingredient = (id) => ingById.get(id);

export function menuForDay(day) {
  return PIZZAS.filter((p) => p.unlockDay <= day);
}

export function newOnDay(day) {
  return PIZZAS.filter((p) => p.unlockDay === day);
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
