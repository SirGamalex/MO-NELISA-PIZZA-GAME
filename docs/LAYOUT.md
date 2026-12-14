# Layout of the front pizzeria / bar area

**Status: front room from Gama's walk-through video (2026-12-13, `reference/photos/front-area/video-2026-12-13-*.jpg`).** The video is about 10 seconds long and was taken from the front door. Sizes are estimated from it, and the kitchen behind the pizza counter is only partly visible, so it is still mostly a guess. The dining room is from a 2018 Google photo.

## Look

| Element | In the game now | Source |
| --- | --- | --- |
| Long bar: speckled grey top on cherry wood, panelled front | Yes, runs down the left side from near the front windows to the pizza counter | video |
| White ladder-back stools, black seats | Yes, along the bar | video |
| Back bar: dark wood, glass-door coolers, bottles, red mugs, mirrors, TVs, X wine racks, two coffee machines, glass shelves at the front end | Yes (simplified) | video |
| White pizza box stacks | Yes, head-high at the kitchen end of the back bar | video |
| Pizza counter with two glass cases (slices + a taller cold case) | Yes, across the back | video |
| Stainless oven hood with white subway tile | Yes, behind the pizza counter | video |
| Brown stained concrete floor, MO'NELISA floor mat | Yes | video |
| White tin ceiling, recessed lights, steel ceiling fans with dark blades, pendant lights over the bar | Yes | video |
| Right wall: red brick wainscot with dark cap rail, white upper wall | Yes | video |
| Two tall tables with wooden stools on the right wall | Yes | video |
| Two white-framed window openings, black MO'NELISA lettering, Christmas wreath | Yes | video |
| White glass (French) door to the dining room, chalkboard above | Yes, near the front on the right wall | video |
| Front corner door, brick half-wall under the front windows, cork board, big soda-bottle bin | Yes | video |
| Hallway at the back right (restrooms) | A door in the wall past the kitchen gap | video |
| Soda fountain | On the right wall near the back (Gama's addition, not in the video) | Gama |

## Floor plan (from the video)

The room is long and narrow: about 7.8 m wide and 14.6 m deep. The dining room is through the glass door on the right, about 6.2 m wide. From the way the camera turns, the dining room is on the Bellmore Ave corner side. (This is my reading of the video, not confirmed.)

```
                 BACK WALL (white subway tile)
   +-----------------------------------------------+
   |[DOUGH] [OVEN + HOOD] [SHELF] [MAKE LINE]       |
   |      (kitchen lane)                            |
   |  [FINISH] [CUT] [SLICE CASE][cold] gap |hall door|
   |B |==== PIZZA COUNTER =================|  wall   |
   |A |B                                            |
   |C |A  stools        take-out waits      [SODA]   |   DINING
   |K |R  [BOXES]                                    |   ROOM
   |  |   [REGISTER] <- line                [tall tbl]|  (walkable,
   |B |                                     [window] |   red walls,
   |A |   stools                            [window] |   10 tables)
   |R |   [PASS]                            [menus]  |
   |  |====                           host line  [glass door]
   |   front gap                                    |
   +----brick half wall + windows------[FRONT DOOR]-+
                   RED AWNING / PATIO
```

- **Staff:** the aisle behind the bar (box station, register, pass), and the kitchen behind the pizza counter. You get out to the customer side around the front end of the bar, or through the gap at the right end of the pizza counter.
- **Customers:** come in the front corner door. They line up at the register along the bar and wait for take-out in two rows facing it. Slice customers wait at the pizza counter. Diners wait by the glass door to be seated.

## Outside (from Google Street View of 28 Lido Blvd, reference only, not used as textures)

- Confirmed from Street View: single-storey building with a white front; black sign with white "MO'NELISA" letters above a long red awning; under the awning a patio fenced with low red panels, red chairs and tall bistro tables, green shrubs in planters; glass storefront with black frames and a door in the middle; sidewalk, then Lido Blvd. A pink neighbouring shop on the left and a brick building on the right (in the game they are generic, unnamed).
- Corner lot: Bellmore Ave runs north along the shop's east side, and the awning and patio wrap around that corner. The patio runs the whole front, with a few green chairs on the sidewalk and a vent stack on the roof.
- Street View neighbours (generic in the game, no real names): west, a lavender shop and a beige shop with blue umbrellas, then a light blue shop; east across Bellmore, a low brick building with 2-3 storey houses behind; across Lido Blvd, a small white shop with a lavender awning and a white fence. Lido Blvd has a double yellow line, curbs, and wooden utility poles with wires.
- Dining room (Google Maps photo from 2018, may be out of date): dark red upper walls, white panelled wainscot, black ladder-back chairs, square tables, ceiling fans, wall sconces, big windows with white shades. Not applied yet.

## Neighbourhood (src/town.js, measured from Google Maps, reference only)

- +x is east, +z is south; the front door faces south onto Lido Blvd.
- You can walk from Parkside Dr (west, about 73 m from the shop) to Freeport Ave (east, about 82 m), and from Bayside Dr (north, about 150 m above Lido Blvd) to Beach St (south, about 258 m below it).
- West edge is Parkside Dr (Gama confirmed 2026-12-14).
- Cross streets south of Lido Blvd: Parkside Dr, Baldwin Ave, Bellmore Ave, Cedarhurst Ave, Freeport Ave. Buildings are generic made-up shops (Lido Blvd) and houses.

## What's still a guess

- Exact sizes (room width and depth, bar length).
- The kitchen behind the pizza counter: where the dough bench, oven, make line and shelf really are, and how many oven decks there are.
- Where the register really is. The video shows a POS on the back bar, and the game puts it on the bar.
- Whether the bar returns toward the front window, and how staff get behind it.
- Which side of the building the dining room is on (the game assumes the Bellmore Ave corner).
- The dining room (2018 photo only).

## Changelog

- 2026-12-14: rebuilt the front room from Gama's video. It is now long and narrow, with the bar on the left, the pizza counter and kitchen at the back, a brick wall with tall tables on the right, and the glass door to the dining room. The dining room moved to the corner side and got red walls and black ladder-back chairs.

- 2026-12-14: matched the outside to Street View (corner on Bellmore Ave, wrapped patio and awning, neighbours, poles, parked cars); added a host stand with menus.
- 2026-12-14: added the real front door, storefront, awning, patio with outdoor tables, street lights, and daylight that follows real sunset times.

- 2026-12-14: first version, built from the project art list only (no photos yet).
- 2026-12-14: tightened the room, made the dining room walkable, and added the register, landing shelf, cutting board and soda fountain (Gama's requests). The video Gama mentioned isn't in `reference/` yet.
