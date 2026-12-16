# Tile art — source and licence

**Source:** "Hex and Tile Samples 1.0.1" painted terrain pack (the *Tile Samples* PNGs, 256×384 RGBA).
The pack is **licensed for the shipped game** (owner confirmed); credit the pack's author in the
credits screen / game notes.

The PNGs in this folder are the pack's files, unmodified. Everything else here is generated:

| File | What |
|---|---|
| `atlas.png` | The tiles packed into one texture at full resolution (ground edges feathered so neighbours melt together; coast tiles cropped to their band). `scripts/art/atlas.mjs` |
| `layout.json`, `layout-pos.bin`, `layout-meta.bin` | The baked layout: one 24-byte record per piece (~660k), drawn as instanced quads. `scripts/art/build-tile-art.mjs` |
| `shore.json`, `shore-{pos,uv,idx}.bin` | Continuous coast / lake-edge ribbons and great-river mouths, same script |

Rebuild after the province ids change (the merge): `node --max-old-space-size=8192 scripts/art/build-tile-art.mjs`
(about a minute; `SHORE_ONLY=1` redoes only the coasts). `pnpm check` fails ("every province the layout names still exists") if ids went stale.

## How the tiles are used

* **Terrain only** — no cities, villages, castles, houses or bridges; cities stay labels. Every land province is filled
  (about 90% coverage) with overlapping pieces of 3-6 curated tiles per terrain class (`RECIPES` in `src/config/mapArt.ts`),
  Poisson-disc placed, scaled ±15%, mirrored, shaded, y-sorted north to south, with a soft contact shadow under relief.
  Each province walks a terrain LADDER (grass → scrub → hills → woodland → highlands → rock → snow, `LADDERS` in mapArt.ts): its own class
  is the middle, local elevation (data/elevation.jpg), noise clumps, ridges and latitude pick the rung, so there is never grass beside snow.
  A soft ground-colour underlay and a per-piece tone pull toward the neighbours' mean colour blend the seams; ground edges are feathered.
* **Volcanoes** — `volcanoActive` and `lavaCone` in the provinces that hold 32 listed volcanoes.
* **Wasteland** — `ashPlains`, `forestBurnedDirt`, `lavaField`, `burnedTree`, cross-faded in from fallout state.
* **Coasts, lakes, river mouths** — `coast1000-00` ribbons; `coast1000-river1000-00` at the great rivers' mouths.

## Not used

| Tile | Why |
|---|---|
| `dirtVillage`, `dirtCastle`, `house`, `bridgeEW` | Owner: terrain only, no cities or bridges |
| `ocean00`, `oceanCalm00` | Sea is one quiet token tint; water is static |
| `base00`, `void00`, `below_dirt00`, `below_void00`, `below_water00` | Tile-edge / space filler, nothing to show on a globe |
| `river0001-00`, `river0101-00`, `river0110-00` | River courses come from the vector data (`rivers2.bin`) |
| `islandSandy`, `lakeSmall03` | Islands and lakes are provinces / vector polygons; these tiles do not fit their shapes |
| The *Hex Samples* folder | Provinces are irregular polygons; no hex grid is ever laid |
