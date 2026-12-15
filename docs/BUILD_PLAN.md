# Build plan

Build one phase at a time. The game must be playable after every phase. After each change: `npm run dev`, play it, fix console errors (`npm run check` runs a headless smoke test).

## Phase 0: Sources of truth ✅
- `data/pizzas.json` (23 pizzas, real prices, unlock days, inferred recipes), `data/ingredients.json`
- `docs/` (this plan, GAME_DESIGN, LAYOUT, PIZZAIOLO_NOTES), `reference/` folders

## Phase 1: Walk the room ✅
- Vite + Three.js project, cross-platform npm scripts
- Low-poly room from the art list (counter, stools, floor, tin ceiling, fans, brick wainscot, boxes, slice case, hood + subway tile, awning, dining room through the doorway)
- First-person WASD + mouse, collisions, E to zoom into a station, Esc to step back
- HUD, pause menu, save/load in `localStorage`

## Phase 2: Make a pie ✅
- Dough station: dough ball or pan, flour, press the middle, stretch outward, keep a rim
- Make line: sauces, cheeses, toppings with order tracking (Upside Down cheese first)
- Oven with multiple decks and a doneness meter; pies keep baking while you walk away
- Finish & cut: post-bake toppings, pizza wheel cuts
- Serve: box, plate, slice case
- Recipe card with "guess" tags for inferred recipes

## Phase 3: Customers and days ✅
- Counter customers (generic low-poly people) for take-out pies and slices
- Dining-room tickets on the ticket rail
- Patience, scoring (stars), pay + tips, end-of-day summary
- Unlocking pizzas by day from `pizzas.json`

## Phase 3.5: Gama's first playtest requests ✅
- Tutorial, start menu with 3 save slots and usernames, controller support
- Tighter room, walkable dining room, cash register, landing shelf, cutting board
- Patient customers, refunds on walk-outs, cheese + pepperoni in the slice case every morning
- Prices from Gama ($22 cheese pie, $4 slice), new unlock order (2 pies, then 3 a day)
- Garlic knots ($2), soda fountain ($5 cup, refills that visit), gluten-free and vegan 10" pies
- Hired workers ($10/day +$2.50 each day, 10 people max counting you (raised from 5 on 2026-12-14))
- Multiplayer plan (`MULTIPLAYER_PLAN.md`)

## Phase 4: Match the real room (needs photos)
- Rebuild the floor plan and station positions from `reference/` photos
- Tune colors, counter shape, stool count, signage (MO'NELISA name)
- Flip recipes from `inferred` to `confirmed` as photos prove them

## Phase 5: Depth
- Reheating slices in the oven before serving (ask the pizza maker)
- Rush hours, more customer types, personal 10" pies
- Sound (oven, slicer, door bell, room tone), settings menu (mouse sensitivity, volume)
- Tutorial day that walks through the pizza maker's method

## Phase 5.5: Outside and the neighbourhood (in progress, 2026-12-14)
- ✅ Real front door, customers walk in from the sidewalk; storefront, black MO'NELISA sign, red awning and fenced patio with outdoor tables (Street View reference)
- ✅ Daylight follows real sunrise/sunset for Point Lookout on today's date
- ✅ Walkable streets around the shop with generic made-up buildings, from Parkside Dr to Freeport Ave and Bayside Dr to Beach St
- ✅ Main menu as its own screen; quitting a session returns to it

## Phase 8 (later, Gama's ideas, 2026-12-14): Grow the business
- [x] Buy neighbouring shops and empty storefronts on the main street; customize your restaurant. MO'NELISA stays the starting point and the heart of the game. Built 2026-12-14: 5 walk-in storefronts (3 west neighbours, the brick building across Bellmore, the white shop across Lido) that become MO'NELISA Gelato / Cafe / Delivery / Pizza School / Catering Hall, each with a perk.
- [x] Open locations in major US cities. Built 2026-12-14: Locations screen (end of day / pause) with 8 cities; each earns money daily, and you can work a day at one (same shop, city block outside, 25% more customers) while a manager runs Point Lookout.
- Later: each city's own street and landmarks, and a different shop layout per city.
- [x] Kids come in with drawings and ask to pin them on a board in the shop; say yes and it goes up (generic made-up drawings). Built 2026-12-14: up to 3 kids a day, board by the front door holds 12, drawings are saved.

## Phase 6: Co-op multiplayer
- Follow `MULTIPLAYER_PLAN.md` phases 1-4

## Phase 7: Polish
- Better low-poly character variety, animations
- Performance pass for low-end laptops
- Build + deploy (`npm run build`)
