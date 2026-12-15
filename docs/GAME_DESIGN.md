# MO'NELISA Pizza Game: Game design

A 3D first-person game. You work behind the counter at **MO'NELISA Italian Restaurant & Pizzeria**, 28 Lido Blvd, Point Lookout, NY, making the shop's real pizzas for customers.

- **Computer only** (Windows / Mac browser). Mouse + keyboard. No phone or touch.
- **Three.js + Vite**, plain JavaScript. Progress saved in `localStorage`.
- **Pizzas, plus garlic knots and fountain soda** (Gama added those two). The menu is `data/pizzas.json`: 25 pizzas (the 23 from the current menu, plus the 10" gluten-free and vegan pies from the 2021 menu), garlic knots under `sides`, and soda under `drinks`. Code never hard-codes a pizza.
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
| Q (twice) | Throw away what you're carrying |

**Controller** (Xbox, PlayStation or most USB pads): left stick to walk, right stick to look, A to use a station, X to throw away, Start to pause. At a station, the stick moves a cursor, A (or RT) is the mouse button, LB/RB pick a tool, Y uses it, and B steps back. In menus, use the D-pad and A.

## Playable space

The front pizzeria / bar area and the dining room are both walkable (Gama asked for the dining room). Dining-room orders come in as printed tickets on the rail. See `LAYOUT.md`.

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

## Start menu and saves

- 3 save slots, each with its own username, day, bank and workers.
- A new save starts with the tutorial (you can skip it). The tutorial can also be replayed from the title screen.

## Register, shelf and cutting board

- **Cash register:** counter customers line up at the register first. Ring them up there: they pay the menu price, and soda adds $5. Then they wait at the counter, and pay a tip when their food comes.
- **Landing shelf** (between the make line and the oven): set a pie down to free your hands, and pick it up later.
- **Cutting board** (front counter): cut a pie here while another pie gets its toppings at the finish counter.

## Garlic knots ($2)

Dough station (knot dough), flour, cut the log into 6, tie each piece, oven, then garlic oil and Parmesan at the finish counter. Box or plate them. The method is a guess for now.

## Soda fountain ($5 cup)

The fountain is on the customer side. Customers buy a cup at the register, fill it themselves, and get a free refill on the way out. Refills only count for that visit.

## Workers

Hire up to 9 (10 people working, counting you) from the pause menu or the end-of-day screen. Each costs $10 on day 1, plus $2.50 more for every day after that. Workers are made-up people. Each one gets a job (click it in the staff list to change it):
- **Cash register:** rings up customers and serves slices.
- **Dough:** starts orders and keeps the slice case stocked.
- **Make line:** sauce, cheese and toppings.
- **Oven:** bakes, and pulls *your* pies out right when they're done (about 97%), onto the landing shelf.
- **Cutting:** cuts, finishes and boxes/plates; also cuts your baked pies waiting on the shelf.
- **Waiter:** seats guests at a table (dining room or patio), brings them a menu from the host stand, and carries plated food from the pass to them. The order ticket prints only after the guests have read the menu, so a slow waiter means slow tickets.
- **Any job:** does whatever needs doing.

**More staff = more customers.** Every worker raises how many orders can be open at once and how fast people come in, and lunch (about 12-1:30) and dinner (about 6-7:30) rushes send groups through the door together. In testing, 4 workers alone with no help from you served 28 and lost 10, so you still have to hustle.

**Workers and customers talk.** Every NPC has a personality (workers: old-school, sarcastic, hype, sweet, jokester; customers: beach-goers and regulars) and says lines in a bubble over their head that fit what's happening: "Behind!" when someone's in the way (the other person answers and steps aside), "Pie's out!", handoffs, long waits, rushes, and idle chit-chat with each other. All lines are written into the game (no AI service needed).

**Carrying pies down the line.** When a worker finishes their step and someone else has the next job, they carry it to that person's station instead of leaving it behind. The oven bakes pies by itself (3 decks), so the oven worker only loads and pulls.

**You have a job too.** Everyone working (you included) gets one. Workers on "Any job" leave your job to you. Two people can share a job.

**Hand things to workers.** Holding food, look at a worker and press E (A on a controller) to hand it over. Whoever gets it first looks at the food to see what it still needs. If that step is their job they do it, otherwise they walk it to whoever has that job: dough worker stretches, line worker adds any recipe toppings still missing (only the missing ones, in recipe order), oven worker bakes and pulls it on time, cutter cuts, then it's boxed/plated, or a waiter carries it to the table. If nobody has the next job, they do it themselves. Food nobody ordered goes in the slice case or on the landing shelf. Handed food is judged like yours.

Orders pass down the line from job to job. If nobody has the next job, the worker keeps going with it, so nothing gets stuck. Worker-made food is about 2-star quality. With no waiter, guests seat themselves, take a menu from the host stand, and get their food right away.

People are solid: you can't walk through customers or workers, and they don't walk through each other (they step around). Soda customers pay at the register, then you (or the register worker) hand them a cup before they can fill it; if nobody does within 90 seconds they get a refund. They stop when you're in their way and squeeze past after a couple of seconds so nobody gets stuck.

## Orders

- Counter customers walk in, line up at the register, and order a pie to go, a slice, garlic knots, or just a soda.
- Every day the slice case opens with a cheese pie and a pepperoni pie in it.
- Dining-room tickets print on the ticket rail.
- Every order has a patience bar, and customers are patient (about 8 minutes for a pie). If someone who already paid walks out, their money is refunded.

## Scoring

Each pie gets stars (0-3) from: stretch (middle first, even, rim kept), right base (dough ball vs pan), right ingredients (none missing, none extra), right order (layers), enough coverage, bake, finishes, cut, and the right way to serve. Pay = menu price x quality, plus a tip for fast, good pies.

## Days and unlocks

A day is a shift (about 7 real minutes). Day 1 has cheese and pepperoni. Day 2 adds Margherita, Grandma and Upside Down. After that, 3 new pies are added every day until all are unlocked (`unlockDay` in `pizzas.json`). Money, day, and best scores save to `localStorage` automatically at the end of each day.

## Inferred vs confirmed

Recipes marked `"status": "inferred"` are guesses. The in-game recipe card shows a small "guess" tag on them. When a photo or the pizza maker proves a recipe, it flips to `"confirmed"`.

## Multiplayer

Planned for later. See `MULTIPLAYER_PLAN.md`.

## Kids' drawings

Now and then a kid walks in holding a drawing and asks if it can go on the board (the KIDS' ART cork board by the front door). Look at them and press E (A on a controller) to say yes: it gets pinned up, the parent leaves $2, and the drawing stays on the board in your save. The board shows the newest 12. Ignore the kid for about 45 seconds and they leave a little sad. Up to 3 kids come each day. The drawings are made up (crayon pizzas, the shop, stick people).

## Buying the shops next door

Five buildings near MO'NELISA are empty storefronts you can walk into: the three shops west of MO'NELISA, the brick building across Bellmore Ave and the little white shop across Lido Blvd. Each has a FOR SALE sign inside. Look at it and press E (A) to see the price and what you'd get. Bought shops get the red awning and a MO'NELISA sign, some tables inside, and a perk:

| Shop | Price | Becomes | Perk |
| --- | --- | --- | --- |
| Lavender shop next door | $1,000 | MO'NELISA Gelato | +$3 on every pie and knots order (dessert) |
| Beige shop with umbrellas | $1,500 | MO'NELISA Cafe | about 10% more customers, +$50 a day |
| Light blue shop | $2,000 | MO'NELISA Delivery | +$70 a day |
| White shop across Lido Blvd | $2,500 | MO'NELISA Pizza School | customers wait 20% longer |
| Brick building across Bellmore | $3,500 | MO'NELISA Catering Hall | +$120 a day |

Prices and perks are my first guesses for balance; tell me if they feel off.

## Opening in other cities

Press **Grow the business** on the end-of-day screen or in the pause menu. You can open MO'NELISA in Philadelphia ($15,000), Las Vegas, Chicago, Boston, Washington D.C., Miami, Los Angeles or New York City ($37,000). Prices follow how expensive each city really is to rent in, inside Gama's $37,000 max. A made-up manager runs each one. Each location also has its own crew, hired on the same screen (+1, +5, Max): the cap goes with the city's size, from 30 up to 50 in New York. The manager alone earns half the city's figure; a full crew triples that, minus $10 a day per worker. Pick **Work here next** to spend the next day at one of them. The shop inside is the same, but outside is a city block with towers and yellow cabs, the sign shows the city's name, and 25% more customers come in. On those days a manager runs Point Lookout for $200. Point Lookout is always home.

Prices follow Gama's ranges (2026-12-15): local shops and businesses $1,000 to $5,000, cities $25,000 to $37,000. Daily incomes are my guesses, set so a buy pays for itself in about a month.

## Merch upgrade

On the Grow the business screen, buy **MO'NELISA merch** ($10,000). A merch rack goes up by the front window, and about 1 in 4 happy customers also buys a T-shirt ($25), hat ($20), mug ($15) or hoodie ($45). The total shows on the end-of-day screen.

## Working neighbours

Three nearby businesses are open and running (made-up names, not the real neighbours): **Dockside Clam Bar** (seafood restaurant), **Seaside Pharmacy** and **Seaside Library**. Walk in and press E on the owner. You can buy their stuff, and each item gives a boost for the rest of the day: walk faster, workers faster, customers wait longer, or +10% tips. Or haggle for the whole place (see Haggling). Once it's yours it keeps running and pays you every day: clam bar $5,000 asking, $160 a day; pharmacy $4,250, $140 a day; library $3,500, $110 a day.

## Haggling

Every owner (the shops next door, the working businesses, and the landlords in other cities) can be haggled with. You see the asking price and offer buttons at 70%, 80% and 90% of it, plus paying the asking price. Each owner has a secret lowest price for the day, between 75% and 92% of the list price. Offer at or above it and it's a deal. A bit under and they counter halfway, which lowers the asking price for the rest of the day. Way under and they walk away until tomorrow. What the owner said shows under the price.

## Crews for your other Point Lookout shops

Every shop or business you own in Point Lookout can have its own crew, separate from the pizzeria's (up to 4, $10 a day each). Press E on the sign or owner inside and use Hire a worker / Let one go. With a crew, made-up customers walk in off the sidewalk, buy something at the counter and leave. More crew means more customers. At the end of the day each shop adds its sales minus its crew's wages. What one customer spends is my guess: gelato $6, cafe $5, delivery $9, pizza school $12, catering $15, clam bar $14, pharmacy $9, library $2.

## Customer limits

Gama (2026-12-15): never more than 10 customers at once, even in a rush, and 7 outside rushes. Arrivals are slower than before, and fewer extra customers come per worker.

## Seating diners and handing out menus yourself

Gama (2026-12-15): you can do the waiter's job too. Look at a diner waiting by the dining-room door and press E (A) to seat them, then look at them at their table and press E (A) again to hand them a menu. Diners who are waiting to be seated or for a menu lose patience at 40% of the normal speed, so they don't walk out before you get to them. A small red menu floats over anyone who needs seating or a menu. With no waiter working, diners wait 30 seconds for you before they seat themselves or grab a menu (it used to be 3, which is why you never got the chance).

**Squeeze past people:** hold F (LB on a controller) to slip past workers and customers in a tight spot, at a slower walk.

## Rearranging tables in your other shops

Gama (2026-12-15): at the end of every day, press **Rearrange tables** on the end-of-day screen. Pick one of the shops you own in Point Lookout and drag its tables around a top-down plan (front door at the bottom, counter at the top). You can add up to 6 tables, remove them, or reset. Click a table and press Turn 90° (or R) to turn it 90°, 180°, 270° or all the way round (360° = back to the start); the chairs turn with it. About half of that shop's customers sit at a free table for a bit before leaving. The pizzeria's own dining room stays a copy of the real one and can't be rearranged.

## Little towns next to the big cities

Gama (2026-12-15): when you work a day in a city, cross the avenue in front of the shop to a little town nearby (NYC: Hoboken, Boston: Brookline, Philadelphia: Collingswood, Chicago: Evanston, Miami: Coral Gables, D.C.: Alexandria, Las Vegas: Henderson, Los Angeles: Santa Monica). Each has three empty storefronts to buy, like Point Lookout's: Gelato ($1,500, $50 a day), Cafe ($2,500, $70) and Catering ($4,000, $110). You can haggle, hire each one a crew, and rearrange its tables. Shop crews everywhere are sized by the storefront (3 to 6).

## Multiplayer (co-op)

Gama (2026-12-15): up to 10 players plus 10 hired workers in one multiplayer shop. A solo city restaurant can still have up to 50 workers (they run it off-screen).

Pause menu → **Play with friends**:
- **Host with a code (friends only)**: you get a 5-letter code to tell your friends.
- **Host a public game**: it also shows up in everyone's **Public games** list.
- **Join**: type a friend's code, or press Join on a public game.

How it works: players connect straight to each other (WebRTC, through the free Trystero library). Free public relays only introduce the players, so there's no server to pay for and no account. The host's game runs the real shop (customers, orders, money, clock). In multiplayer the shop keeps running while you're in the pause menu. A guest's own save isn't touched while they're in someone else's shop; leaving reloads their own game.

Built so far (step 1): hosting, codes, the public list, joining, seeing each other walk around with names over your heads and what you're carrying, and guests seeing the host's customers, tickets, clock and money.
Step 2 (built): guests work in the host's shop. They ring up customers at the register, hand out cups, make and serve pies (boxed, plated or slices), and seat diners / hand out menus. Each action is sent to the host's game, which does it for real, so the money and customers stay in one place. Guests also see the host's hired workers (with names, and what they carry). Step 3 (built): one shared oven and one shared landing shelf. A guest slides a pie into the host's oven and everyone sees it bake; anyone can pull it (the host's oven worker too) or set pies on the shelf and pick them up. Whole pies (dough, toppings, bake, cuts) travel between players. Everyone sees the real pie in each other's hands (updated about once a second while toppings go on), and garlic knots can't go in the shared oven yet. The shared game is saved in the host's save.
Known limit: some strict home or school networks block direct connections. Fixing that needs a relay (TURN) server, which usually costs money.
Testing: `npm run mp-test` plays two tabs on one computer; `npm run mp-online` does the same over the real internet.


## Streets: traffic, crosswalks, signs, jumping (Gama, 2026-12-15)
- Live traffic (src/traffic.js): generic cars drive both ways on Lido Blvd and up and down Parkside Dr, Bellmore Ave and Freeport Ave. They keep their distance, stop for you (and friends in multiplayer) when you're in front of them, stop at the line before crossing Lido Blvd, and Lido Blvd cars wait for anyone already crossing. Cars are solid. Hidden while you're in a city.
- Crosswalks: white ladder stripes across Lido Blvd at each cross street and across each cross street along the Lido sidewalks, with stop lines. Which corners have them in real life is still a guess.
- Street signs: one post per corner with two crossed blades, each lined up with and naming its own street, readable from both sides.
- Jump: Space (Y on a controller).
- The green chairs that sat on the sidewalk by the west corner were removed so the sidewalk is walkable.
- The slice case holds up to 14 pies (3 across, stacked on glass racks).

## Settings and your name (Gama, 2026-12-15)
- A Settings tab on the main page (and in the pause menu) with: your name, music volume, sound effects volume, graphics quality (Low/Medium/High: sharpness and draw distance), field of view, mouse sensitivity, controller look speed. Saved for the whole game (localStorage `monelisa-settings`), not per save.
- New game asks your name (filled in from Settings) and saves it to Settings. That name is what friends see in Play with friends, which also shows "You'll show up as …" with a Change name button.
- Background music: an original light accordion/mandolin-style loop made in code (src/audio.js Music), starts after your first click or key press.

## Join from the main menu (Gama, 2026-12-15)
- The main menu has "Join a friend's game": your name + the 5-letter code + Join. You visit their shop without using a save slot; leaving takes you back to the main menu.
