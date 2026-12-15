# Tile art — source and licence

**Source:** "Hex and Tile Samples 1.0.1" painted terrain pack (the *Tile Samples* PNGs, 256×384 RGBA,
plus a few small objects). The pack is **licensed for the shipped game** (owner confirmed); credit
the pack's author in the credits screen / game notes.

The PNGs in this folder are the pack's files, unmodified. Everything else here is generated:

| File | What |
|---|---|
| `atlas.png` | The tiles packed into one texture, plus the **modern city** and **ruined city** repaints. Built by `scripts/art/atlas.mjs` |
| `layout.json`, `layout.bin` | The baked, polygon-clipped piece layout. Built by `scripts/art/build-tile-art.mjs` |

Rebuild after the province ids change (the merge): `node --max-old-space-size=8192 scripts/art/build-tile-art.mjs`.
`pnpm check` fails ("covers the land provinces") if the layout no longer matches the provinces.

## How the tiles are used

* **Terrain** — each land province is filled with overlapping pieces chosen by its terrain class
  (`RECIPES` in `src/config/mapArt.ts`): plains, hills, highlands, mountains, snow, forests, taiga,
  tundra, deserts (red and yellow, mesas, oases), jungle, swamp, bog, marsh, wetlands, palms.
  Farms (`plainsFarm`, `field`) sit on grassland / steppe / savanna; mines on hills (`hillsMine`);
  foresters in forests (`forestForester`).
* **Volcanoes** — `volcanoActive` and `lavaCone` in the provinces that hold 32 listed volcanoes.
* **Islands** — a province whose whole outline is coast and that is small uses `islandCore`
  (the interior of `islandSandy`) and `sandPalms`.
* **Cities** — `dirtVillage`, `dirtCastle`, `house`, `dirtCold` repainted to modern by a palette remap
  (`atlas.mjs`: terracotta roofs → slate, ochre walls → concrete, greens muted). Compounds are the
  walled castle re-coloured.
* **Wasteland** — `ashPlains`, `forestBurnedDirt`, `lavaField`, `burnedTree`; cities get a charred,
  roofless repaint of the modern tiles.
* **Coasts, lakes, river mouths** — `coast1000-00` strips along every coastline and large lake;
  `coast1000-river1000-00` where a river reaches the sea.
* **Bridges** — `bridgeEW` laid across a river inside a city province.

## Not used

| Tile | Why |
|---|---|
| `ocean00`, `oceanCalm00` | Sea is one quiet token tint; water is static |
| `base00`, `void00`, `below_dirt00`, `below_void00`, `below_water00` | Tile-edge / space filler, nothing to show on a globe |
| `river0001-00`, `river0101-00`, `river0110-00` | River courses come from the vector data (`rivers2.bin`), which stays the source of truth |
| `lakeSmall03` | Lakes are the vector polygons with a shore strip; the tile's oval would not match their shape (it is in the atlas for tiny lakes later) |
| The *Hex Samples* folder | Provinces are irregular polygons; no hex grid is ever laid |

## Design (owner, 2026-12-15) — a drawn board, terrain only
* **No cities, farms, mines or foresters**: terrain tiles only (volcanoes and hand-placed oases are natural features).
* **One fixed tile size** and a square lattice over the whole map (`LAYOUT.tile`, `LAYOUT.step`): nothing is scaled to its province.
  A province carries as many tiles — and as many kinds — as its ground needs; neighbouring cells share a patch pick so drifts read calmly.
* **A designed world** (`DESIGN` in `src/config/mapArt.ts`): Sahara and Arabia in dunes, the Australian outback and the American South-west
  in red desert, the Tibetan plateau, Himalaya, Alps, Caucasus and Andes in snow and rock. `FEATURES`: hand-placed oases.
* `layout.bin` (~130 MB) is **built, not committed** (`pnpm etl:art`, ~3 min). Without it the map shows the plain political fill.
