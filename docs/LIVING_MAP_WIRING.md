# The living map in the game: where the wiring stands

Branch `claude/living-map-art-b47d1a`. Never merge to main without the owner.

## Done
- Ground of the whole world: `scripts/art/bake-ground.mjs` makes `public/data/map/ground.json` and `ground.bin`; `src/features/living/world/` (earth, ground, sea, world) draws it; `GlobeScene.live` fades it in between `GLOBE.living.start` and `full`; `OrbitCamera` leans in (`GLOBE.lean`). Run the bake again when the zones change (55,000 zones).
- `site.ts` (one zone being furnished) is apart from the mock-up's `show.ts`; its `Host` is the interface a piece of the world has to offer. `nations.ts`: call `setNations` with all countries BEFORE the rest of the living map is loaded.
- See it: `node scripts/play/world.mjs open PAK` (in the background), then `shot DIR NAME LNG LAT ALTITUDE`, `speed LNG LAT ALTITUDE`, `close`.

## Next: what stands on it
1. `world/yard.ts`: a `Host` for each piece of the world. Pass `rough` gives buildings, holds and sheets (needed before the ground mesh is made); pass `fine` only what grows, made when the camera is near (far < 240).
2. Things that stand still go into one shared list for each kind of model, in the frame of an anchor on the globe (tilt by pitch and roll), not one draw call for each piece. Plants: `crowd.plant` with `home`. Moving things: `crowd.put` after the matrix of their piece.
3. `world/stands.ts`: from `sitesOf` (take it out of `WorksLayer.tsx`) to the list in `sites.ts` by name. RAW is the wild face of a resource, its works the worked face (split `build: ([a, b])` in two). Harbours and yards are written with the sea to the south: turn the zone so that its sea edge faces south, then turn everything back. Cities: urban zones, people from `growthOf`, wealth from GDP a head, region from `cultureOfNation`.
4. Roads: own way finding over the corners of the plots (each river bank has its own corners); a chain belongs to the piece that holds its middle.
5. Then hide the drawings of `WorksLayer` where the living map shows and keep its clicks; units, health bars and markers; strikes and fights from game events; the "still map" setting; `tsc`, `check.mjs --only "ship:|start:"`, `full.sh`.

## Not checked yet
The full check suite since the wiring began; `ground.json/.bin` in the "ship:" check; the desktop app; clicking on the leaning map (picking, hover, dragging).
