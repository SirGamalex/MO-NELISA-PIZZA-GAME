# MO'NELISA Pizza Game

A 3D first-person game set behind the counter at **MO'NELISA Italian Restaurant & Pizzeria**, 28 Lido Blvd, Point Lookout, NY. Walk the front pizzeria, take orders, and make the shop's real pizzas the way the pizza maker does it.

Computer only (Windows or Mac browser), mouse + keyboard. Built with Three.js + Vite, plain JavaScript. Progress saves in your browser (`localStorage`).

## Play it

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run dev
```

Your browser opens the game. Pick a save slot, type your name, and play the tutorial (or skip it). Click the game to look around.

| Key | Action |
| --- | --- |
| Mouse | Look |
| W A S D (Shift to hurry) | Walk |
| E | Use the station you're looking at |
| Esc / E | Step back from a station |
| Mouse at a station | Click and drag to do the task |
| 1-9 | Pick a bin or tool |
| Q (twice) | Throw away the pie you're holding |

A controller works too: left stick to walk, right stick to look, A to use, B to step back, LB/RB to pick a tool, Y to use it, and Start to pause.

### Making a pie

1. **Dough station**: pick what you're making, grab a dough ball (round) or a pan (square), put it in the flour, press the middle first, then drag outward to the edge, leaving a rim.
2. **Make line**: sauce, cheese, toppings. (Upside Down: cheese goes down before the sauce.)
3. **Oven**: slide it onto a deck and pull it when the meter is in the green.
4. **Finish & cut counter**: after-oven toppings, then the pizza wheel.
5. **Box** (take-out), **Pass** (dining-room plates), or load the **slice case** for walk-up slice customers.

Counter customers order and pay at the **cash register** first. Set pies down on the **landing shelf** when your hands are full. **Garlic knots** and **soda** are on the menu too, and you can hire up to 4 **workers** from the pause menu.

## Other scripts

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the game into `dist/` |
| `npm run preview` | Serves the built game |
| `npm run validate` | Checks `data/pizzas.json` and `data/ingredients.json` |
| `npm run check` | Validate + build + a headless smoke test that makes one pie in Google Chrome and fails on console errors |

## Where things live

- `data/pizzas.json`: the only menu (25 pizzas, garlic knots and soda, with prices, unlock days and recipes). Recipes marked `inferred` are guesses.
- `data/ingredients.json`: everything that can go on a pie.
- `docs/PIZZAIOLO_NOTES.md`: what the shop's pizza maker says. Beats everything else.
- `docs/GAME_DESIGN.md`, `docs/LAYOUT.md`, `docs/BUILD_PLAN.md`, `docs/MULTIPLAYER_PLAN.md`: the game, the room, the build phases and the co-op plan.
- `reference/`: photos and videos of the restaurant (reference only, never used as textures).
- `src/`: the game code.

Characters are generic made-up people, never real staff.

## Play online

https://alexandermacscott-del.github.io/MO-NELISA-PIZZA-GAME/ (updated automatically every time the game branch changes, by `.github/workflows/publish.yml`). Friends can open this link and join your shop with your multiplayer code.
