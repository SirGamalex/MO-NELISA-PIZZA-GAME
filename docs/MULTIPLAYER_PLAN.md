# Multiplayer plan (not built yet)

Gama's goal: MO'NELISA is a stressful game that's best with friends. Everyone works together behind the counter to keep up with the rush. This doc plans co-op so the current code can grow into it without a rewrite.

## What co-op looks like

- **2 to 10 people working, counting hired workers.** The 10-person staff limit stays the same: each friend who joins takes one of the spots a hired worker would use.
- Everyone shares one shop, one day clock, one bank, and one set of orders.
- One player hosts. Their save slot is the shop that gets played, and friends join it.
- Anyone can do any station. Natural roles show up on their own: register, dough, make line, oven, cut and serve.
- Hired workers (`src/workers.js`) still help when there aren't enough friends.

## Hard parts to design for

| Problem | Plan |
| --- | --- |
| Two people grab the same pie | The host owns every pie, order and station. A client asks "pick up pie 12" and the host says yes or no. |
| Painting sauce lag | Clients paint locally right away, then send their strokes (ingredient, u, v) to the host, which applies them to the real pie. Strokes are tiny, so this works well over the internet. |
| Station already in use | Only one person per station at a time (the oven is the exception: anyone can load or pull a deck). Show "in use by NAME" on the prompt. |
| Seeing each other | Low-poly chef avatars with name tags, carrying whatever they hold. Reuse the worker mesh from `src/workers.js`. |
| Joining | A 4-letter room code shown on the host's pause menu. |

## Tech plan

1. **Make the game state serializable** (start now, little by little): orders, pies, oven decks, shelf, slice case, money and clock as plain data, separate from the Three.js meshes. Pies already keep their state in plain fields (`events`, `grids`, `counts`, `bake`, `cuts`).
2. **Actions, not direct edits:** route player actions through one function, such as `game.act({ type: 'paint', pieId, ing, u, v })`. In single player it applies right away. In multiplayer it goes to the host first.
3. **Networking:** WebRTC data channels (peer-to-peer, host-authoritative), with a tiny signaling server only to swap connection info. A simple fallback is a small WebSocket relay server. Either one can run free on a small host.
4. **Sync rate:** the host sends a snapshot of changes 10 times a second (orders, pie positions, oven meters). Painting strokes and clicks are sent as they happen.
5. **Controllers:** local split-screen is out of scope for now. Each player uses their own computer.

## Phases

1. Actions refactor plus a serializable state (no networking yet; single player keeps working).
2. Two players on the same Wi-Fi: host plus 1 friend, register and pies only.
3. Up to 5, with all stations, avatars, name tags and room codes.
4. Online play outside the house (signaling server and TURN for tricky networks).
