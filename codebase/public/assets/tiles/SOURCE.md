# Tile art — source and licence

**Source:** "Hex and Tile Samples 1.0.1" painted terrain pack (the *Tile Samples* PNGs, 256×384 RGBA).
The pack is **licensed for the shipped game** (owner confirmed); credit the pack's author in the
credits screen / game notes.

The PNGs in this folder are the pack's files, unmodified. Everything else here is generated:

| File | What |
|---|---|
| `atlas.png` | The tiles packed into one texture at full resolution (coast tiles cropped to their band). Built by `scripts/art/atlas.mjs` |
| `layout.json`, `layout-{pos,uv,info,prov,idx}.bin` | The baked terrain layout: whole tiles at one small fixed size, sparse, seeded, deterministic. Built by `scripts/art/build-tile-art.mjs` |
| `shore.json`, `shore-{pos,uv,idx}.bin` | Continuous coast / lake-edge ribbons and river-mouth tiles, same script |

Rebuild after the province ids change (the merge): `node --max-old-space-size=8192 scripts/art/build-tile-art.mjs`
(about 12 minutes; `SHORE_ONLY=1` redoes only the coasts, about 10 s).
`pnpm check` fails ("covers the land provinces") if the layout no longer matches the provinces.

## How the tiles are used

* **Terrain only** — no cities, villages, castles, houses or bridges. Each land province gets a few
  whole tiles at one small size (never stretched to the province), chosen by terrain class
  (`RECIPES` in `src/config/mapArt.ts`): plains, hills, highlands, mountains, snow, forests, taiga,
  tundra, deserts (red and yellow, mesas, oases), jungle, swamp, bog, marsh, wetlands, palms.
  Farm fields sit on grassland / steppe / savanna; mines on hills; foresters in forests.
* **Volcanoes** — `volcanoActive` and `lavaCone` in the provinces that hold 32 listed volcanoes.
* **Islands** — a small all-coast province gets a single `islandSandy` (its core is also in the atlas).
* **Wasteland** — `ashPlains`, `forestBurnedDirt`, `lavaField`, `burnedTree`, cross-faded in from fallout state.
* **Coasts, lakes, river mouths** — `coast1000-00` ribbons along every coastline and large lake;
  `coast1000-river1000-00` where a river reaches the sea.

## Not used

| Tile | Why |
|---|---|
| `dirtVillage`, `dirtCastle`, `house`, `bridgeEW` | Owner: terrain only, no cities or bridges |
| `ocean00`, `oceanCalm00` | Sea is one quiet token tint; water is static |
| `base00`, `void00`, `below_dirt00`, `below_void00`, `below_water00` | Tile-edge / space filler, nothing to show on a globe |
| `river0001-00`, `river0101-00`, `river0110-00` | River courses come from the vector data (`rivers2.bin`), which stays the source of truth |
| `lakeSmall03` | Lakes are vector polygons with a shore ribbon; the tile's oval would not match their shape |
| The *Hex Samples* folder | Provinces are irregular polygons; no hex grid is ever laid |
