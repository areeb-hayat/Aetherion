# Provinces and zones (owner request, 2026-12-16)

Status: provinces rebuilt (15,373 on land, dataVersion 3; older saves no longer load). Zones and river provinces to build.

## 1. Province counts

Today 16,710 land provinces. The ETL cannot give a country more provinces than its
source districts, so Italy has 20 and Cyprus 20.

**Target** = `3.5 × (area in 1,000 km²)^0.35 × (population in millions)^0.35`
→ about 15,700 in total. 128 countries already fit, 46 need splitting, 102 need merging.

| Country | Now | Target | Country | Now | Target |
|---|---|---|---|---|---|
| Italy | 20 | 108 | Cyprus | 20 | 7 |
| Germany | 38 | 129 | Luxembourg | 14 | 4 |
| Canada | 76 | 311 | Malta | 8 | 2 |
| Spain | 52 | 119 | Slovenia | 34 | 13 |
| Mali | 50 | 121 | Romania | 134 | 67 |
| Pakistan | 126 | 246 | Sweden | 135 | 67 |
| South Sudan | 1 | 77 | Mongolia | 225 | 69 |

- Tolerance: leave a country alone between 0.65× and 1.5× of target.
- **Merge:** the existing clustering with the new target.
- **Split:** cut oversized districts along rivers and crests first, then by nearest
  town, with straight edges. No new download.
- Keep capitals, major cities, coastlines and national borders.
- Then bump `SAVES.dataVersion` and re-run adjacency, sea, terrain, resources,
  reaches and contours.

## 2. Zones

Every land province is cut into zones, baked once by the ETL.

| Province area (km²) | Zones |
|---|---|
| under 500 | 3 |
| 500 – 2,000 | 4 |
| 2,000 – 10,000 | 6 |
| 10,000 – 50,000 | 8 |
| over 50,000 | 10 – 12 |

Zones are sharp-edged polygons of similar size. Each stores: centre, polygon, the
largest circle that fits, neighbouring zones (inside and across the border), **its own terrain**,
and tags `coast`, `river`, `lake`, `frontier`.

**Zone terrain.** Each zone takes the terrain of its own ground (elevation, water, vegetation),
so one province can hold plains, hills and mountain zones. The province keeps its dominant
terrain for movement and combat. A terrain-bound development is offered only on zones whose
terrain allows it.

**Placement**
- One development per zone, so nothing can overlap.
- Drawing size follows the fitting circle, clamped to a minimum and a maximum:
  small provinces get smaller drawings, large ones never get huge ones.
- Port, naval yard, fishing harbour: `coast` zones only.
- River port, dam: `river` zones only (a dam also needs `hill` or `mountain`).
- Airfield: flat zones only. Every other terrain rule (P-040) is checked against the zone,
  not the province.
- A development with no legal free zone cannot be built, and the panel says why.

**Units on zones.** A unit can be placed on a zone. While it is there the development in that
zone is hidden and the unit is drawn in its place; when the unit leaves, the development shows
again. Hiding does not damage or switch off the development (damage comes only from attacks,
pillaging and the rules for occupation).

**Roads and rail** take no zone. They run along the border between two zones and
serve both. They cross province borders at one fixed gate per pair of provinces.
Canals run the same way and add `river` to the zones beside them.

## 3. Growth

- A zone is empty, village, town or city; people settle developed zones first.
- A province is full when it has no free legal zone; growth then spills into
  neighbouring provinces.
- **Economic zone / metropolis:** developed zones that touch or share a road or rail,
  across provinces. Bigger clusters give trade, output and research bonuses, and
  raise pollution and the value of the target in war.

## 4. Look: geometric, sharp, cut paper

Binding for every layer of the map and interface (owner).

- Square corners everywhere. No rounded boxes, round caps or round joins.
- No curve smoothing: province edges, coasts, borders, terrain steps, rivers, lakes, roads,
  rail and canals are straight segments with mitred turns.
- Flat colour with paper grain; hard offset shadows; thin ink edges. No gradients or blur.
- **Terrain:** stacked cut layers in the province colour, elevation only.
- **Rivers:** angular paper strips, width by river size, narrowing toward the source.
- **Seas and lakes:** flat paper water with cut coast edges.
- **Canals:** the river water colour between grey banks, dug in straight runs.
- **Zones:** sharp polygons; their edges show only when building or placing a unit.

## 5. Rivers

**Navigable rivers are provinces of their own** (today's river reaches), with real area.
- A water strip cut out of the land on both banks, split into stretches of sensible length,
  wider for greater rivers. Sharp mitred edges, flat paper water, the same theme as the seas.
- Ships sail and fight in them; they can be selected, held and blockaded.
- Land units cross at a bridge, ferry or with a penalty. River ports and dams sit on the
  `river` zones beside them.

**Smaller rivers are not provinces.** They run along province or zone borders (the zone bake
snaps borders to them), drawn as narrow angular strips, thinner than any navigable river.

Order: province rebuild first, then river provinces (ids change once more, within the same
new save version, before anyone has saved on it).

## 6. Who does what

| Part | Owner |
|---|---|
| Province split and merge | UI master (done, dataVersion 3) |
| River provinces | claude-darth, side session |
| Terrain and coast re-bake, sharp edges, river and sea paper look | map session |
| Zone bake (`scripts/etl/build-zones.mjs`), zone limits, building rules, saves, growth, economic zones | claude-darth |
| Placing and sizing drawings, roads on zone borders, build picker | UI master |

In parallel: claude-darth writes the zone bake and rules against today's data and re-runs the
bake once the new provinces are pushed. Drawing follows the baked file.
