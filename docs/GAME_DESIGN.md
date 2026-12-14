# MO'NELISA Pizza Game: Game design

A 3D first-person game. You work behind the counter at **MO'NELISA Italian Restaurant & Pizzeria**, 28 Lido Blvd, Point Lookout, NY, making the shop's real pizzas for customers.

- **Computer only** (Windows / Mac browser). Mouse + keyboard. No phone or touch.
- **Three.js + Vite**, plain JavaScript. Progress saved in `localStorage`.
- **Pizzas only.** Nothing else from the menu. The menu is `data/pizzas.json` (23 pizzas). Code never hard-codes a pizza.
- Characters are generic made-up people, never real staff.

## Controls

| Key | Action |
| --- | --- |
| Mouse | Look around (click the game to lock the mouse) |
| W A S D | Walk |
| Shift | Walk faster |
| E | Use the station you're looking at (zooms in) |
| Esc | Step back from a station / pause |
| Mouse (at a station) | Click and drag to do the task |
| 1-9 (at a station) | Pick a bin or tool |
| Q | Put down / throw away what you're carrying (asks first) |

## Playable space

Only the front pizzeria / bar area is playable. The dining room is the other room, seen through the doorway; its orders come in as printed tickets. See `LAYOUT.md`.

## The pie loop

Follows the pizza maker's method (`PIZZAIOLO_NOTES.md`):

1. **Dough station**: grab a dough ball (round pies) or a pan (square pies). Put it in the flour. Press the middle first. Then drag outward toward the edge to stretch it, leaving a rim. Pushing over the rim costs points.
2. **Make line**: pick a bin with 1-9 or by clicking it, then paint sauce, sprinkle cheese, drop toppings. Order is tracked. Upside Down puts cheese down before sauce.
3. **Oven**: slide the pie onto a free deck. A doneness meter fills up. Pull it in the green zone. Pies keep baking (and burning) while you walk away.
4. **Finish & cut counter**: add what goes on after the oven (basil, hot honey, balsamic, salad toppings), then cut with the wheel. Round = 8 slices (4 cuts through the middle). Square = 12 (2 cuts one way, 3 the other).
5. **Serve**:
   - **Box** at the box stack for take-out tickets (counter customers).
   - **Plate** at the pass for dining-room tickets.
   - **Slice case**: load a cut pie into the glass case; walk-up slice customers buy slices from it.

## Orders

- Counter customers walk in the front door, wait at the counter, and order a whole pie to go or a slice.
- Dining-room tickets print on the ticket rail.
- Every order has a patience bar. Late or wrong orders pay less.

## Scoring

Each pie gets stars (0-3) from: stretch (middle first, even, rim kept), right base (dough ball vs pan), right ingredients (none missing, none extra), right order (layers), enough coverage, bake, finishes, cut, and the right way to serve. Pay = menu price x quality, plus a tip for fast, good pies.

## Days and unlocks

A day is a shift (about 6 real minutes). Each pizza has an `unlockDay` in `pizzas.json`; new pies join the menu as days go by. Money, day, and best scores save to `localStorage` automatically at the end of each day.

## Inferred vs confirmed

Recipes marked `"status": "inferred"` are guesses. The in-game recipe card shows a small "guess" tag on them. When a photo or the pizza maker proves a recipe, it flips to `"confirmed"`.
