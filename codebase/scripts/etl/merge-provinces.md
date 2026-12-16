# Province merge — from ~49k districts to ~16k provinces

**Targets (2026-12, owner):** `3.5 × (area / 1000 km²)^0.35 × (population / 10⁶)^0.35` per country.
A country whose districts number under 0.65× its target is first cut into straight-edged pieces
(`split-districts.mjs`: evenly spread seeds, cities first, Voronoi cells). The tables below
describe the earlier formula.

The ETL cuts the world into 48,886 geoBoundaries ADM2 districts. That is too many
for a game: Romania was 3,235 provinces, Brazil 5,570, and every system (war
graph, AI, economy, saves) paid per province. `merge-provinces.mjs` groups
**adjacent districts of one nation** into compact, roughly equal-area provinces,
following the ground the terrain model already measures.

| | before | after |
|---|---|---|
| land provinces | 48,886 | **16,710** |
| sea provinces (unchanged, Voronoi) | 7,148 | 7,148 |
| **world total** | 56,034 | **23,858** (target 20–25k) |
| land adjacency pairs | 136,931 | 44,427 |

`pnpm etl` (or `pnpm etl:build` for the map alone) runs it; it lives inside
`build-map.mjs`, between triangulation and writing, so every later step
(`etl:adj`, `etl:sea`, `etl:ter`, `etl:res`) simply sees the merged ids. Nothing
else in the ETL knows districts ever existed.

## What is merged, and what never is

* **Same nation only.** A district pair on two nations is never an edge, so
  nothing crosses a border, an enclave boundary or the coast (the graph is land
  only; sea provinces are a separate layer).
* **Adjacent only.** An edge needs a raster contact or ≥ 2 shared fill vertices.
  Two districts that touch at one corner point are not neighbours (a union through
  one vertex would pinch the outline). Islands are therefore separate provinces;
  an island nation keeps one province per island at least.
* **Never across a hard feature** — the same definitions `config/terrain.ts`
  uses, measured by the same raster method as `build-terrain.mjs` (8192×4096
  DEM, `rivers2.bin`):

  | barrier | test (per district border) | source of the number |
  |---|---|---|
  | river border | river importance ≥ 0.35 (`RIVER.river`) on ≥ 40/255 of the border (`RIVER.borderShareMin`) | terrain.ts RIVER |
  | crest | border stands ≥ 14 DEM steps above both districts' mean height (`CREST.crestFrom`), contact ≥ 3 cells | terrain.ts CREST |
  | chokehold | border ≤ 48 km (8 brigades × 6 km) **and** < 0.3 × √area of the smaller district (`CHOKE.neckRatio`), smaller district ≥ 1,500 km² | terrain.ts CHOKE |

  The 1,500 km² floor on chokeholds keeps district-scale noise (two 10 km
  districts always have a "neck") from freezing the map; real chokeholds are
  re-measured by `etl:ter` on the final provinces.
  A pair of clusters is a barrier if **any** of the border between them is hard
  (`HARD_FRAC_MAX = 0`).
* **Soft features** (a stream clipping the border, a half-crest ≥ 7 steps) are a
  cost, not a ban.
* **Cities.** A capital or a city ≥ 1M is a *major* cluster: two majors never
  share a province, and a major cluster may not outgrow 0.85× the nation's mean
  province (a capital is not absorbed by the countryside). The city's district
  centroid is the province's centroid, and its name the province's name (any
  city ≥ 100k seeds the name/centroid; otherwise the largest member district).

## How many provinces a nation gets

`K = clamp(round(17·√(area / 10⁴ km²) + 6.8·√(population / 10⁶)), min(3, districts), districts)`

Square roots, so a giant is not proportionally more complex than a middling
nation, and population counts as much as land (France and Mongolia differ in
province count far less than in area). `A = 17`, `B = 6.8` are tuned so the
world lands at ~24k with the sea; override with `MERGE_A` / `MERGE_B` env vars to
re-tune. A nation whose source is already as coarse as its target (Canada: 76
districts) is left untouched; a nation never drops below 3 provinces (or its
district count if lower — the micro-states).

| nation | sq-root area term | K (examples) |
|---|---|---|
| Russia | 17.1M km² | 779 → 713 achieved |
| China | 9.6M | 773 |
| USA | 9.8M | 641 |
| Brazil | 8.5M | 594 |
| Luxembourg | 2.6k | 3 |

K is a ceiling reached when barriers allow; ΣK = 17,395, achieved 16,710.

## The algorithm (deterministic, no RNG)

Per nation, agglomerative merging, smallest cluster first:

1. every district is a cluster; a min-heap orders clusters by area (ties by
   district index);
2. pop the smallest cluster `S`; among its neighbours `N` that are allowed
   (no hard barrier, not two majors, union ≤ 2.4× the nation mean — 0.85× for a
   city cluster — unless `S` is a sliver ≤ 0.18× mean) pick the lowest cost:

   `cost = 1.6·(1 − sharedBorder/perimeter(S))   compactness`
   `     + 1.2·terrainMismatch(0 / 0.5 same group / 1)   same terrain class`
   `     + 0.8·|Δ mean height| / 64               similar elevation`
   `     + 0.7·(area S + N)/nation mean            balanced size`
   `     + 2.5·softBorderShare                     stream / half-crest`

   terrain class = `classifyTerrain` from `build-sea.mjs` at the district centroid
   (the exact classifier the game uses), the cluster's class = dominant by area;
3. merge `S` into `N`, re-queue the neighbours; repeat while the nation has more
   than `K` provinces **or** the smallest cluster is under 0.3× the mean (so a
   crowd of slivers beside a few desert giants is merged, not left because the
   count was reached). A cluster with no allowed neighbour is left (river
   island, enclave, a bank cut off by the river).

Smallest-first yields clusters within a small factor of each other, and the
compactness term makes them blobs, not ribbons (a long shared border is cheap).

## Geometry: crack-free by construction

Districts are already smoothed on shared vertices (`lib/smooth.mjs`); the fill
of a province is just its member districts' triangles, **relabelled with the
province id**. No vertex moves, so no gap can open. The outline of a province is
the union: the internal-border pass drops every district edge whose two sides
are in one province (522,085 edges), so only province borders are drawn. The
backstop layer keeps its representative id (remapped).

## What is carried over

| per province | rule |
|---|---|
| id | 1..N in order of the lowest member district index → stable run to run |
| name | the largest-city district's name, else the largest member district |
| centroid | the city district's centroid, else the member centroid nearest the area-weighted mean (lies inside the province) |
| population, gdp, area | sum over members (the district split already blends area and cities) |
| terrain | dominant class by area; single districts are classified by `build-sea` as before |
| elevation, relief, roughness, river share, border crest/river, chokeholds | **re-measured** by `etl:ter` on the merged fills |
| resources | `etl:res` rolls on the merged provinces; deposit odds scale with area, so a nation's wealth is unchanged |
| adjacency | re-derived by `etl:adj` |
| cities.json `province` | remapped to the province |
| `data.parts` | districts merged in (1 = untouched) |

Not carried: a per-axis mixture of terrain scores. The 13 axes are looked up from
the terrain *type* (`config/terrain.ts`), so a province has one dominant type.

## Quality report (printed by `pnpm etl`, final run)

| | |
|---|---|
| district borders swallowed by merges | 57,188 |
| of which river borders / crests / chokeholds | **0 / 0 / 0** |
| of which soft (stream, half-crest) | 1,796 |
| raw same-nation district borders | 132,594: 8,922 river, 3,564 crest, 2,264 chokehold |
| provinces left whole | 10,402 of 16,710 |
| provinces under 5% of their nation's mean target area | 758 (island fragments, enclosed by a river/ridge, or the source's own tiny districts in nations left untouched) |

15 largest nations (districts → provinces; cluster area km²):

```
nation                   districts → provinces (target)   min / p10 / median / p90 / max   p90÷p10
Russia RUS                2326 →  713 ( 779)     11.5   2202    12k    46k    830k   ×21.1
Canada CAN                  76 →   76 (  76)      238   7266    23k   292k   2063k   ×40.2
China CHN                 2369 →  773 ( 773)      4.1   4837   8826    19k    197k   ×3.9
United States of America  3142 →  641 ( 641)     20.6   6877    12k    21k    381k   ×3.0
Brazil BRA                5570 →  594 ( 594)      8.9   1827    12k    23k    160k   ×12.4
Australia AUS              546 →  243 ( 506)      4.1   5265    10k    68k    621k   ×12.8
India IND                  735 →  553 ( 553)      4.1   2701   4651   9351     47k   ×3.5
Argentina ARG              525 →  329 ( 329)     67.0   3472   5932    16k     63k   ×4.7
Kazakhstan KAZ             174 →  174 ( 174)      123   3756   9649    36k    128k   ×9.6
DR Congo COD               189 →  189 ( 189)      4.1   42.2    12k    26k     49k   ×608
Algeria DZA                 48 →   48 (  48)      395   1383   4648   168k    584k   ×121
Greenland GRL                6 →    6 (   6)      42k    42k    94k   536k    871k   ×12.8
Mexico MEX                2457 →  315 ( 315)     47.9   3413   5486   9644     53k   ×2.8
Saudi Arabia SAU           147 →  147 ( 147)      129    680   5025    28k    242k   ×40.5
```

Where the spread is large (DRC, Algeria, Canada, Saudi Arabia) the *source*
districts are that uneven and the nation was already at or below its target, so
they are kept as they are; the merge never splits a district.

## Downstream changes in this change set

* `world.json` meta: `dataVersion: 2`, `districtCount`, province `data.parts`.
* Saves: `SAVES.dataVersion` (config/ui.ts). Slots record it; a slot without it
  or with another value **does not load** (`restoreSlot` → false, the live
  campaign is untouched; the Load dialog shows "old map"). `guardCampaignData`
  (first import of `main.tsx`) discards a live campaign begun under another map
  (a marker outside the campaign keys) before any store hydrates. The map loader
  throws if `world.json`'s version differs from the code's.
* `pnpm check`: province count window (20–25k incl. sea), version match, no
  nation below 3 provinces, districts really merged, stale-slot and boot-guard
  checks.
* Province ids changed completely: anything that stored a province id from the
  old map is invalid (nothing in the sources hard-codes one).

## Tuning / re-running

```
MERGE_A=17 MERGE_B=6.8 pnpm etl:build && pnpm etl:adj && pnpm etl:sea && pnpm etl:ter && pnpm etl:res
```

`MERGE_FLOOR` (0.3), `MERGE_CAP` (2.4), `MERGE_CAP_MAJOR` (0.85) and
`MERGE_HARD_FRAC` (0) are the other knobs. The whole ETL takes ~100 s with warm
caches. Source districts are never edited, so re-running with other constants is
always from the same 48,886.
