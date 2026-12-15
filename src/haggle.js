// Haggling with owners (shops next door, working businesses, city landlords).
// Every owner has a secret lowest price for today (75% to 92% of the asking price).
// Offer at or above it: deal. A bit under: they counter halfway. Way under: they walk away until tomorrow.
import { money } from './data.js';

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

const state = (save, key) => {
  const h = save.haggle?.[key];
  return h && h.day === save.day ? h : null;
};

// what the owner is asking today (lower after a counter-offer)
export function askingPrice(save, key, list) {
  return state(save, key)?.ask ?? list;
}

// true if the owner walked away today
export function walkedAway(save, key) {
  return !!state(save, key)?.done;
}

export function lastWords(save, key) {
  return state(save, key)?.say ?? '';
}

// the offer buttons to show: a few amounts under the asking price
export function offerAmounts(save, key, list) {
  const ask = askingPrice(save, key, list);
  return [0.7, 0.8, 0.9].map((k) => Math.round((ask * k) / 50) * 50).filter((x, i, a) => x > 0 && a.indexOf(x) === i && x < ask);
}

// make an offer. Returns { deal, price, say }. Saves the owner's answer for today.
export function makeOffer(save, key, list, amount, owner = 'The owner') {
  const ask = askingPrice(save, key, list);
  const floor = Math.round(list * (0.75 + 0.17 * hash(key + ':' + save.day)));
  const set = (h) => { save.haggle = { ...(save.haggle || {}), [key]: { day: save.day, ask, ...h } }; };
  if (amount >= ask || amount >= floor) {
    set({ say: '' });
    return { deal: true, price: amount, say: `${owner}: "Deal. ${money(amount)}, shake on it."` };
  }
  if (amount >= floor * 0.88) {
    const counter = Math.max(floor, Math.round((ask + amount) / 2 / 50) * 50);
    const say = `${owner}: "${money(amount)}? Come on. I can do ${money(counter)}."`;
    set({ ask: counter, say });
    return { deal: false, price: counter, say };
  }
  const say = `${owner}: "${money(amount)}?! Get outta here. Come back tomorrow."`;
  set({ done: true, say });
  return { deal: false, price: ask, say };
}
