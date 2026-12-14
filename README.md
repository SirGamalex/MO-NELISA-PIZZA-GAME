# MO'NELISA Pizza Game

A 3D first-person game set behind the counter at **MO'NELISA Italian Restaurant & Pizzeria**, 28 Lido Blvd, Point Lookout, NY. Walk the front pizzeria, take orders, and make the shop's real pizzas the way the pizza maker does it.

Computer only (Windows or Mac browser), mouse + keyboard. Built with Three.js + Vite, plain JavaScript. Progress saves in your browser (`localStorage`).

## Play it

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run dev
```

Your browser opens the game. Click **Start Day 1**, then click the game to look around.

| Key | Action |
| --- | --- |
| Mouse | Look |
| W A S D (Shift to hurry) | Walk |
| E | Use the station you're looking at |
| Esc / E | Step back from a station |
| Mouse at a station | Click and drag to do the task |
| 1-9 | Pick a bin or tool |
| Q (twice) | Throw away the pie you're holding |

### Making a pie

1. **Dough station**: pick what you're making, grab a dough ball (round) or a pan (square), put it in the flour, press the middle first, then drag outward to the edge, leaving a rim.
2. **Make line**: sauce, cheese, toppings. (Upside Down: cheese goes down before the sauce.)
3. **Oven**: slide it onto a deck and pull it when the meter is in the green.
4. **Finish & cut counter**: after-oven toppings, then the pizza wheel.
5. **Box** (take-out), **Pass** (dining-room plates), or load the **slice case** for walk-up slice customers.

## Other scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the game into `dist/` |
| `npm run preview` | Serves the built game |
| `npm run validate` | Checks `data/pizzas.json` and `data/ingredients.json` |
| `npm run check` | Validate + build + a headless smoke test that makes one pie in Google Chrome and fails on console errors |

## Where things live

- `data/pizzas.json`: the only menu (23 pizzas, real prices, unlock days, recipes). Recipes marked `inferred` are guesses.
- `data/ingredients.json`: everything that can go on a pie.
- `docs/PIZZAIOLO_NOTES.md`: what the shop's pizza maker says. Beats everything else.
- `docs/GAME_DESIGN.md`, `docs/LAYOUT.md`, `docs/BUILD_PLAN.md`: the game, the room, and the build phases.
- `reference/`: photos and videos of the restaurant (reference only, never used as textures).
- `src/`: the game code.

Characters are generic made-up people, never real staff.
