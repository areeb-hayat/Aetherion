# Map diagnosis: why it still feels off (2026-12-18)

Diagnosis and plan only. No map behaviour or art was changed.
Method: dev server, headless Chrome at 1920x1080 (software GL), new game as Germany, day and night, camera flown to altitude 0.8 / 0.45 / 0.26 / 0.12 / 0.05 / 0.025 (globe radii). Timings from the built-in pane (Intel UHD).
Images: `docs/img/map-diagnosis/`.

## Top 3 causes

1. **Terrain is switched off in code.** The map is one flat tiling of ~15k polygons at every zoom. Hills, the Alps, mountains look like plains.
2. **The default theme (night) is murky.** The pastel cut-paper look only exists in Day. Night shows olive/slate neighbours that blur together.
3. **Developments are stickers, not part of the ground.** Drawing size is capped at ~92 px while zones keep growing; every zone gets one, so the zone zoom becomes a wall of identical red-roofed sheds and towers louder than the country colour.

## Findings, worst first

| # | Cause | Evidence | Sev | Files | Smallest fix | Effort |
|---|---|---|---|---|---|---|
| 1 | **Elevation layers never draw.** `ContourLayer` is built with `flat = true`; a comment says the steps "read as second borders". `HILLS 2.8 / HIGHLANDS 4 / MOUNTAINS 6.6` steps are baked (`contours.bin`) but unused. Handover section 3 says terrain is elevation-only stacked layers. | `03-alps-flat-as-shipped.jpg`: Switzerland/Alps flat. Runtime check `__globe.contour.flat === true`. | High | `src/map/core/GlobeScene.ts` (~L1236-1240), `config/mapArt.ts` CONTOUR | Flip `flat` to false to restore the art. | S |
| 1b | **Even when forced on, steps are too faint and cross province borders.** Day ink 0.13, lift 0.028 give hairlines that read as noise, as the old comment said. | `04-alps-steps-forced-on.jpg` (set `contour.flat=false` at runtime, no source edit). | High | `ContourLayer.ts` shader, `CONTOUR.day` | Stronger lift/ink (day) and clip steps to the province so they do not look like a second border grid. Needs owner look. | M |
| 2 | **Night is the default theme and it is murky.** `settingsStore` default `theme: "night"`; `CONTOUR.night = level 0.5, chroma 0.82`. Germany is olive-brown, France/Poland/Ukraine/Czechia all slate-grey; yellow capital plates are the only colour. Day is clearly the intended look. | `01-night-region.jpg` vs `02-day-region.jpg` (same view). | High | `store/settingsStore.ts` L28, `config/mapArt.ts` `night`, `config/tokens.ts` | Owner decision: default to Day (S), or lift night chroma and separate neighbours (M). | S / M |
| 3 | **Developments do not scale with the ground.** `wide = min(DRAW.dev=92, scale*60)`. Measured sprite width: median 69 px at alt 0.06, 84 px at 0.03, while the zones double each step. Drawings shrink relative to their zone as you zoom in. | `05-zone-zoom-selected.jpg`, `07-koblenz-water-hole.jpg`, `08-night-close.jpg`. | High | `features/units3d/WorksLayer.tsx` L238-300, `zoneSpot.ts` `DRAW`, `config/zones.ts` `ZONE_DRAW` | Size from the zone's fitting circle (the spec in PROVINCES_AND_ZONES section 2 says so); keep `DRAW.least` as the floor. | M |
| 4 | **Sprite wall breaks "calm".** At zone zoom every zone has a drawing; the same depot (red roof + grey silo) and tower block repeat. Reds and white towers outrank country colour and selection. | `07`, `08`. | Med | `WorksLayer.tsx` `sitesOf`, `layers.ts` | Show only tiers that matter (like `SHOW_FROM`) plus selection and war; default the lowest tier to the small icon. | M |
| 5 | **Pop-in is gated by province density, not zoom.** Drawings use "provinces on screen" (`FAR=110`, `NEAR=70`, `ZONES_FROM=90`). Measured: 0 drawings at alt 0.12, 113 at 0.06. The same altitude pops in at different times in Europe vs the Sahara. Ground steps use altitude (0.55 to 0.28), zone borders another rule. Three zoom regimes. | Altitude sweep: `01`..`08`, measurement above. | Med | `WorksLayer.tsx` L65, L145, L238; `GlobeScene.ts` | Gate everything on camera altitude from one table (`config/mapArt.ts`). | S-M |
| 6 | **Water hole at Koblenz.** A pentagon of water colour sits over Germany at the Rhine/Mosel confluence (label "Koblenz" on it). The world store holds `Koblenz river` (id 26605, sea) beside land `Koblenz` (6351), so a river-zone/sea polygon is probably painted over land. Not confirmed which; my click on it landed on Gießen. | `07-koblenz-water-hole.jpg`, `01`, `06`. | Med | `scripts/etl/build-river-zones.mjs`, `river_zones.json`, `sim/waterZones.ts`, sea meshes | Identify the polygon, check river-zone shape for wide river-province cells, rebake. | M |
| 7 | **Labels crowd and look like unit counters.** City names are white/black pills with a heavy frame, same family as the unit counters. 148 labels at alt 0.26, 7 overlapping pairs; 85 at 0.45; 82 at 0.12. Faint "ghost" names under the unit stacks. | `06-night-mid-labels.jpg`; DOM overlap count. | Med | `features/map/CityLabels.tsx`, `store/labelStore.ts`, `GlobeScene` label pass | Cap labels per screen area, one plate style for capitals and a plain text style for cities; keep units a different shape. | S-M |
| 8 | **Unit counters pile up at region/world zoom.** Six to eight counters overlap around Frankfurt-Essen. | `01-night-region.jpg`, `09-night-world.jpg`. | Med | `features/map/UnitMarkers.tsx`, `unitMarkerStore` | Merge by screen distance into one stack with a count. | S |
| 9 | **Frame pacing on integrated GPU.** Scene alone about 13 ms (1.36M triangles). Pan loop: median 35 ms (about 28 fps) at every altitude, p95 69-83 ms, one 1007 ms hitch on entering zone zoom. | Pane measurement, Intel UHD, tab not focused, one run each (treat as indicative). | Med | `WorksLayer.tsx` (re-layout every 66 ms while the camera moves; `querySelectorAll('[data-hud],header,button,select')` plus `getBoundingClientRect` each time), `Territory.tsx` (`flushSync` on every map frame, rebuilds outlines each frame) | Cache HUD rects (resize observer); throttle outline rebuild to when the camera or holder changes; build sprites once per zoom band. | M |
| 10 | **Rivers jump in weight.** Night: 4-6 px dark ribbons that overpower province lines at alt 0.12, 2 px at 0.025. Day: pale double line. They also ride on top of province borders in places. | `06`, `02`. | Low | `map/art/PaperRivers.ts`, `CONTOUR.river` | Narrow the width curve; one colour step lighter than the border ink. | S |
| 11 | **Globe limb.** At alt 0.8 the globe edge squeezes provinces to slivers and the dark limb eats the corners. Not a problem from region zoom down. | `09-night-world.jpg`. | Low | `config/gameConfig.ts` (`maxDist 1.8`) | Optional: lower `maxDist` or flatten the far view. | S |

Checked and fine: coast/borders/zones at alt 0.025 and 0.05 (no seams, gaps or stray lines seen); selected province looks right (lifted piece, ink outline, shadow); anchoring: drawings stay put while panning; sharp edges everywhere (no rounded map shapes).

## Owner decisions applied (2026-12-18)
- Day is the default theme (screenshot `theme1-default-day-hud.jpg`).
- Night reworked, still sharp and flat: pastel level 0.6, chroma 1.35 (jewel tones, neighbours kept apart), deep sea `#102c4c`, brighter coast bank `#4a7ba6`, map surround grey `#1f2228`, province borders opacity 0.6. Map borders stay black. `theme3-night-world.jpg`, `theme3-night-region.jpg`, `theme3-night-province.jpg`.
- HUD grey, not black, in both themes (Night page `#1f2228`, panel `#2b2f37`, header `#363b45`, text `#f1f2f4`); tokens and contrast in `docs/DESIGN.md`. Overlay scrims (`bg-black/55-80`) and the paper-theatre card night colour are not HUD and were left.

## Not verified

- War scene and captured-ground stripes: I injected held ground into `unitStore`, the next sim tick cleared it, so no screenshot. Needs a real war.
- Click-target sizes and the Koblenz click (see #6).
- Real GPU numbers (only Intel UHD, unfocused pane).
- Day-theme units in motion.

## Fixes applied (2026-12-18, same session; one commit each, `tsc --noEmit` clean, `--only map` and `--only zone` checks pass)

| # | Status | What changed | After screenshot |
|---|---|---|---|
| 1 | Fixed | `ContourLayer` built with `flat=false`; Day step ink 0.13 to 0.24, lift 0.028 to 0.07, side shade 0.89 to 0.86. Steps still cross province borders (the baked relief carries no owner); they now read as relief, not as a border grid. Clipping to province not done. | `fix1-after-alps.jpg`, `fix1-after-mid.jpg` (before: `03`) |
| 2 | Fixed | Night now paints the same neighbour-distinct pastels as Day (was raw nation colours washed to grey), level 0.5 to 0.66, chroma 0.82 to 1, cream wash 0.42 to 0.08. Default theme not changed. | `fix2-after-night-region.jpg` (before: `01`) |
| 3 | Fixed | Zone-sized drawings: cap 92 to 150 px (city 210, units 100); a city is drawn 1.5x bigger than a shed on the same zone. Below a 70 px zone radius ordinary developments show as small icons (ports, yards, airfields, forts, dams, river ports and anything under construction keep their drawing). | `fix3-after-zones-0.05.jpg`, `fix3-after-close-0.025.jpg` (before: `05`, `08`) |
| 4 | Fixed | Drawings, zone borders and sizes use camera altitude (`DRAWINGS` in `config/mapArt.ts`: none above 0.085, full at 0.055, zone borders from 0.065), and fade in. `mapControl.altitude()` added. Done in the same commit as 3. | `fix4-after-fade-0.075.jpg` |
| 5 | **Fixed (rebake, dataVersion 5)** | Cause was not the coast clean-up itself but how it read the fill back: see below. 28 provinces over 400 km2 were short of land before; all restored. | `fix5-after-koblenz-filled.jpg` (before: `07`) |
| 6 | Fixed | Label overlap now tests the whole chip: 0 overlapping pairs at alt 0.8 / 0.45 / 0.26 / 0.12 (was 7 at 0.26); label count 141 at 0.26. Unit counters within 44 px merge into one with the count (picked unit stays apart). Labels can still sit over a counter. | `fix6-after-region-labels.jpg` |
| 7 | Partly | No province scan and no HUD-rect reads while zoomed out. **Not re-measured**: the built-in pane was throttled to 1 fps this time, so there is no new frame-time number. The 1 s stall entering zone zoom (first build of every province's sites) is untouched. | n/a |

### 5. Koblenz hole: cause and fix
The pale-blue pentagon was a **hole in the land fill**: province 6351 "Koblenz" had 2 triangles in `fill.bin` (10% of its area). The land came through `etl:build` whole (18 triangles); `build-coast.mjs` lost it while rebuilding each province's outline from its triangles:
- **Flipped slivers.** It turned every clockwise triangle round. 57 triangles in 48 provinces are zero-area slivers whose float32 corners round to the wrong side; turning them round broke the outline, and the ring walk dropped most of the province (Koblenz, Julau, Brown 3 and others).
- **Overlapping or unmatched triangles.** 48 provinces have source triangles that overlap or do not meet corner to corner (a district drawn twice). Their outline is not a closed loop and cannot be walked (Kokand city kept 12%, Coimbra 42%, Cuauhtemoc 43%). They are now dissolved by mapshaper instead.
- **Shrunk by the clean-up.** A province the snap/simplify/gap-fill pass cut below half its land (small islands such as Tasman, Karimun, Farasan) now keeps its own outline, as the vanished islets already did.

Scan of all 15,334 land provinces (fill area against the area each was built with, `world.json` `data.area`): **28 provinces over 400 km2 were below 70% and gained 15 points or more; all now sit at 94-100%** (Qibla 73%). Four stay small on purpose because a neighbour covers them in the source data: Antarctica (pole, not drawn), the two Saint Lucia districts (11805, 11806) and Northeast Western Sahara (14997, disputed strip under Morocco). `check-coast.mjs` now fails when any other province over 400 km2 keeps under 40% of its land (it listed these 28 before the fix). The gap check tolerance went from 64 m to about 100 m: one 67 m edge of province 4091 lies on a 32 km Chad border edge. Triangulation is verified with earcut's deviation (0 polygons off by more than 0.1%).
The hidden cost: `build-sea` re-derives terrain, so **157 land provinces changed terrain class or resources** (for example Worcestershire FOREST to WETLAND) because their geometry or the neighbours' changed.

## Open questions for the owner
- ~~Default theme~~ Decided: **Day**. New games and fresh installs start in Day (`settingsStore` v2; the v1 stored theme was the old default, not a choice, so it is dropped once).
- **Steps across borders: not done, cost L.** The relief is baked as one field over the whole grid, so steps cross province lines. Cutting them per province needs either true-border polygon clipping of 7 step layers by about 15,000 provinces (new data format, 5-10x the triangles) or a shader mask on the province id texture plus a visual pass at four zooms. More than a day with QA, so skipped; the cut would also add visible seams where two provinces meet on a slope.

## Ranked fix list

| Rank | Fix | Effort |
|---|---|---|
| 1 | Turn terrain steps back on (`flat=false`) and retune ink/lift so steps read; clip to province | S + M |
| 2 | Decide the default theme; if Night stays, separate neighbouring countries | S / M |
| 3 | Size developments from the zone circle, not a 92 px cap | M |
| 4 | Thin the sprite wall: low tiers become icons; full drawings for selection, war, higher tiers | M |
| 5 | One altitude table for ground, zones, drawings, labels (no province-count gates) | S-M |
| 6 | Fix the Koblenz water polygon and re-bake (`etl:zones`) | M |
| 7 | Label cap and one plate style; merge overlapping unit counters | S-M |
| 8 | Cut per-frame DOM work in `WorksLayer` and `OccupationLayer` | M |
| 9 | Narrower river width curve | S |

## Must NOT change

- Isometric SVG drawings and unit diagrams (`features/units3d`), their catalogue and look.
- `WorksLayer` placement rules (one per zone, on zone circle), `Territory` stripes, `SelectedPiece`, `layers.ts` switches, `anchor.ts` per-frame pinning.
- Sharp-everywhere rule: straight segments, square corners, no blur, glow or smoothing.
- Coast topology (`etl:coast`) and rivers on zone borders; `dataVersion` (saves) unless a re-bake is chosen.
- `src/sim` and `src/store`.

## Screen-side pass (play-test reports, 2026-12-18)

Screenshots are in `docs/img/map-diagnosis/` (1920x1080).

| # | Item | Result |
|---|---|---|
| 1 | Declare war | Every declaration opens a confirm (cost or "no grounds" consequence, who may join, Cancel). Refused wars say why in red. `s1-*` |
| 2 | Build zone numbers | Choosing a building flies the camera to the province; the "Where?" list names every zone with its map number and a reason or "free". `s2-*` |
| 3 | Esc then click | Esc closes the menu and swallows clicks for 0.4 s; checked by script, no screenshot. |
| 4 | Minnesota polygon | Not a stray polygon: the Mississippi headwaters on zone borders. Unchanged by the rebake, no change. `s4-*` |
| 5 | Autosave ring, Day backdrop | Ring is per campaign; Day main menu has the map backdrop. `s5-*`. Continue shows the game date (code path), not seen on a resumed save. |
| 6 | Toasts | They hide under any open dialog (chronicle, people screens, flag maker, war confirm, stage). In a war up to 4 person cards still stack at the right edge over the map; they do not reach HUD buttons. `s6-*`, `s8a-*` |
| 7 | Rows, Treaties, top bar | Country rows are clickable, Treaties cell and labelled top-bar figures read fine (`s8d-*`). |
| 8a | Real war | India vs Pakistan: enemy stacks, battle rings, captured ground with "SHELLING" (`s8a-*`). |
| 8c | Box select | Bug found and fixed: the release click picked the province and dropped the group. Now 6 brigades stay, group card opens (`s8c-*`). Shell is greyed with no guns. |
| 8d | Tour | Flag maker, setup, Nation, Army, Build, World drawers checked, nothing broken (`s8d-*`). |
| 9 | Map look | Town names were drawn over unit counters: fixed (capitals keep theirs, `s9-after-*`). Night at four zooms looks consistent (`s9-night-*`). |

Still off, not fixed: a toast can overlap the tutorial hint card by about 15 px at the top right (S); Night ground is a flat brown at province zoom (palette choice, owner's call).

## Terrain steps cut per zone (2026-12-18, taken over from the map session)
- **What a step is now:** a union of whole zone polygons. The bake (`scripts/art/build-contours.mjs`) gives every zone one level from the real height map (the mean of the step field under it, held to its terrain's cap; a zone too small to own a raster cell reads the field under its middle): 23,583 of 108,949 zones stand above the plain, 336,429 triangles, 4.7 MB (`contours.bin`, same format as before, so no runtime change). Level n is every zone that stands n or higher, so **adjoining zones at the same level are one continuous layer** (no ink where levels match) and **a zone with 5 layers beside one with 3 shares its 3 and adds 2 on top**. Every edge of every step lies on a zone border, so none crosses a zone, province or coast border (the earlier marching-squares outlines did, and kept a 3-cell gap that removed all relief from small zones).
- **Shadow:** `ContourLayer` darkens the ground just past a step's side face (up and left of the light, flat and hard-edged, `CONTOUR.shadow`: 4 px, 16% day, 24% night) so a step reads as raised ground and not as one more border line; the black zone and province borders stay thin and distinct.
- **Border-crossing check:** `node scripts/etl/check-contours.mjs` and the suite check `terrain steps:` (3 assertions). It reads the baked steps and the zone polygons: 0 of 336,429 triangles are outside one zone; 58,137 step edges sit in an overlap that already exists in the zone data (neighbouring zone polygons overlap by up to 1.35 cells, 6.6 km); the tolerance is 1.5 cells (the measured maximum with margin); 0 edges run past it.
- **Seen on screen (Chrome, Day and Night):** `docs/img/map-diagnosis/terrain-alps-region-day.jpg`, `terrain-himalaya-day.jpg`, `terrain-zone-zoom-day.jpg`, `terrain-alps-night.jpg`.
- Not measured: frame time on a real GPU (the level buffer now draws about 336k triangles twice a frame while zoomed in; the previous bake drew about 7k). If pan speed suffers, draw levels above a coarser zone set at far zoom.
