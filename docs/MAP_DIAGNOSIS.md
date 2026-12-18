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
| 5 | **Not fixed, cause found** | See below. | n/a |
| 6 | Fixed | Label overlap now tests the whole chip: 0 overlapping pairs at alt 0.8 / 0.45 / 0.26 / 0.12 (was 7 at 0.26); label count 141 at 0.26. Unit counters within 44 px merge into one with the count (picked unit stays apart). Labels can still sit over a counter. | `fix6-after-region-labels.jpg` |
| 7 | Partly | No province scan and no HUD-rect reads while zoomed out. **Not re-measured**: the built-in pane was throttled to 1 fps this time, so there is no new frame-time number. The 1 s stall entering zone zoom (first build of every province's sites) is untouched. | n/a |

### 5. Koblenz hole: cause
The pale-blue pentagon is not a river or lake polygon. Hiding the ocean mesh turns it to backdrop colour, so it is a **hole in the land fill**: province 6351 "Koblenz" has only 2 triangles in `fill.bin` (area 0.0000087, its neighbours 0.00004-0.00008), so most of its land is gone and the ocean shows through. Its palette colour is correct. Likely the coast clean-up (`build-coast.mjs`: "overlaps go to the smaller one") shrank it; `check-coast.mjs` does not flag it because the hole's edges are not on any other province's edge. Fix needs an `etl:build` re-run (and a hole check for `check-coast`), which changes map data and `dataVersion`, so it was not done here. Other provinces with the same defect were not searched for.

## Open questions for the owner
- **Default theme.** Night is still the default; with fix 2 it now reads as clearly as Day. Choose which one a new player sees.
- **Steps across borders.** Steps are baked without an owner, so they cross province lines. If that still looks wrong, the bake (`build-contours.mjs`) must cut steps per province (M-L, re-bake).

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
