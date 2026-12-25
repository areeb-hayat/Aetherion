# The living map in the game

In main since 2026-12-25, on the owner's word. Made on branch `claude/living-map-art-b47d1a`.

## What is there
- **Where it shows:** `GlobeScene.live` fades it in between `GLOBE.living.start` and `full` (camera height .1 to .082 globe radii); `OrbitCamera` leans in. Not on the low graphics setting: there the paper map stays. `src/features/living/shown.ts` tells the page (`useShown`: `on`, `near`, `posts`) without loading the living map.
- **Ground:** `scripts/art/bake-ground.mjs` makes `public/data/map/ground.json` and `ground.bin`. **Run it again whenever the zones change** (5 seconds; last done 2026-12-25 for the 55,316 zones). It stops if a zone is too large for its piece: then lower `DOT`. `world/` earth, ground, sea, world draw it. `setNations` must run before the rest is loaded.
- **What stands on it:** `world/stands.ts` reads the campaign (sites, bases, people, wealth, region) and answers to the "Show" switches; `world/yard.ts` furnishes a zone; `world/stock.ts` draws all equal things together.
- **More than one thing on a zone:** `Stand.among` (a hospital or parliament clears a few blocks of its city) and `Stand.beside` (air defence and bunkers, small, where the zone has most room: `Site.guard`). Alone on their ground, defences have the zone to themselves. A city spreads by its people (`SPREAD` in `yard.ts`), not by the size of its zone.
- **Roads, rail, canals:** `world/ways.ts`, along zone borders and river banks, with junctions, bridges and traffic.
- **Forces:** `world/troops.ts`: a formation for each group in its zone, a column on the march, ships off their yard, aircraft at their base. Nearer than `NEAR` (.027) the machines stand there with only a health bar (`page/Forces.tsx`); farther out `WarMap` shows the black and white silhouette with flag and strength (`signs.png`). Which model a unit gets: `pieceOf` in `shown.ts`.
- **Strikes:** `world/strikes.ts` plays `useFxStore.live`: launch, flight, interception, hit; nuclear cloud and the burnt ground that stays; battles as long as they last. Closer than 80 ground units both ends are one scene, farther apart two. A coup has no picture on the ground and keeps its sign.
- **Damaged bases:** `harmOf` in `world/stands.ts` reads `store/baseHealth` (1 scarred, 2 badly hit, 3 out of work, and whether it is being repaired); `wound` and `scar` in `world/yard.ts` draw it. A new wound waits `LANDS` (3.5 s), so the base stays whole until the blow has landed.
- **The old flat drawings** (`WorksLayer`, `Travellers`, `FxLayer`) step aside while `useShown.on`; clicks, selected zone, lit places and route lines stay theirs.
- **Less motion** (computer setting): time stands still, strikes show as the old still sign.

## Tools
`node scripts/play/world.mjs open PAK` (in the background), then `shot DIR NAME LNG LAT ALTITUDE`, `speed LNG LAT ALTITUDE`, `js`, `reload`, `close`. One strike in pictures: `scripts/play/strike.mjs`.

## Traps
- `land.ts` speaks of one list of zones at a time: `World.use(plots)` before anything that asks it for heights.
- A puff's `born` is a moment of the 40 second round, not of the campaign; `Scene` in `strikes.ts` turns one into the other. Nothing in a strike may last longer than 40 seconds.
- Anything drawn over the map in the page must pass its zone to `mapControl.project(x, y, out, zone)`: zones lie at different heights, and without it the drawing (and the click) slides off the ground.
- After a merge, restart the dev server: it can go on serving two copies of a store.
- An order to march clears a unit's zone in the campaign; `stood` in `shown.ts` remembers it so the march begins where the unit stands.

