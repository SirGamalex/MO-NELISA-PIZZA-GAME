# Layout of the front pizzeria / bar area

**Status: mostly inferred.** No photos of the room are in `reference/` yet. The look comes from the art list in the project instructions; the floor plan below is a placeholder guess. Update this file whenever new photos arrive.

## Look (from the project art list)

| Element | In the game now | Source |
| --- | --- | --- |
| Counter: speckled grey top on cherry wood | Yes, procedural speckle texture | project art list |
| White ladder-back stools, black seats | Yes, on the customer side of the counter | project art list |
| Brown stained concrete floor | Yes | project art list |
| White tin ceiling tiles | Yes, procedural pattern | project art list |
| Ceiling fans | Yes, spinning | project art list |
| Faux red-brick wainscot | Yes, lower part of walls | project art list |
| White pizza box stacks | Yes, by the box station | project art list |
| Glass slice case | Yes, on the front counter | project art list |
| Stainless oven hood with white subway tile | Yes, over the oven on the back wall | project art list |
| Red awning outside | Yes, over the front windows | project art list |

## Floor plan (placeholder guess, tightened 2026-12-14)

Gama said the first version had too much empty space, so the front counter now sits close to the make line and oven, with about 1.8 m of walkway behind it. The room is about 14 m wide and 7.6 m deep, and the dining room is about 8 m by 7.6 m.

```
                     BACK WALL (white subway tile behind oven)
   +------------------------------------------------------------+
   | [DOUGH]     [MAKE LINE] [SHELF] [OVEN + HOOD]  box stacks   |
   |        (worker walkway, ~1.8 m)                             |
   |[PASS]   [REGISTER]  rail  [FINISH][CUT][BOXES]   [SLICE]    |
   |============ FRONT COUNTER (grey top, cherry) =====|  gap    |
   |  stool stool stool stool stool stool stool       |         |
DOOR   customers line up at the register              [SODA]    |
WAY    and wait along the counter                     fountain  |
   +----------------------[FRONT DOOR]--windows-----------------+
 DINING ROOM (walkable, to the left)     RED AWNING outside
```

- **Dining room:** through the doorway on the left wall, now walkable. Tables are placeholders.
- **Behind-counter stations:** dough, make line, landing shelf and oven along the back wall. The pass, cash register, ticket rail, finish counter, cutting board, box station and slice case are along the front counter.
- **Customer side:** stools, the line at the register, and the soda fountain on the right wall.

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

- The whole floor plan: which wall has the oven, where the slice case and register are, where the dining-room doorway is, counter length and shape.
- Number of stools, number of oven decks, size of the room.
- Wall and trim colors above the wainscot.

## Changelog

- 2026-12-14: matched the outside to Street View (corner on Bellmore Ave, wrapped patio and awning, neighbours, poles, parked cars); added a host stand with menus.
- 2026-12-14: added the real front door, storefront, awning, patio with outdoor tables, street lights, and daylight that follows real sunset times.

- 2026-12-14: first version, built from the project art list only (no photos yet).
- 2026-12-14: tightened the room, made the dining room walkable, and added the register, landing shelf, cutting board and soda fountain (Gama's requests). The video Gama mentioned isn't in `reference/` yet.
