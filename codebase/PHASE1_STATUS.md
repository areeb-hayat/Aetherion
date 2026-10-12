# Aetherion — Phase 1 Status & Handoff

Brief handoff so a fresh session can pick up. Full rationale in
[DECISIONS.md](./DECISIONS.md); game design in `../docs/`.

## What it is
Real-time geopolitical grand-strategy sim. **Phase 1 = "The World Graph"**: a
flat, **equal-area Equal-Earth VECTOR world map** at **district level** rendered
with Three.js, plus the HUD + a worker sim clock. Stack: **Vite + React + TS +
Three.js + Zustand + Tailwind**, wrapped in **Tauri 2** (desktop). All data
free/open. Runs in the browser with `pnpm dev` (no Rust needed).

## Run
```bash
cd codebase
pnpm install
pnpm etl       # builds map data into public/data/ (already committed; only needed to regenerate)
pnpm dev       # http://localhost:1420
```

## Hard constraint — GPU
The machine has an **RTX 5050**, but the browser/webview renders on the **Intel
UHD iGPU** unless the app is bound to the high-performance GPU (Windows →
Settings → Display → Graphics → add the app → *High performance*; or NVIDIA
Control Panel; Chrome flag "high performance"). The renderer therefore
**auto-tiers** by detected GPU (`src/map/core/quality.ts`): discrete GPU = HIGH
(2× DPR, full coastline glow), integrated = LOW (1× DPR, lighter glow). The
coastline-glow land-mask is **cached** and only rebuilt when the camera moves —
keep it that way. Measured on Intel UHD: ~70fps idle, ~58fps panning. Keep the
existing light-rendering rules (indexed fill, wrap-cull to 1 copy at world view,
hide terrain/internal-borders/cities until zoomed in). To get full visual
quality, bind the app to the RTX (above).

## Done & verified
- 280 nations / 49,411 districts (geoBoundaries ADM2 + NE admin-0 fill — no country lost).
- **Equal Earth** projection, vector fills (crisp at any zoom), **GPU 1px picking**.
- **Muted, flag-derived, adjacency-distinct** country colors (no two neighbors alike).
- **Flags** per country (`public/data/flags/`), shown in panels.
- Borders: **international** = thin 1px black; **internal** = fade in on zoom in.
- **Rivers** dark blue, sized by importance; lakes.
- **Real province populations** (NE POP_EST distributed across all provinces by area+cities).
- Per-nation/per-province **data dictionary** (`data: {terrain, population, economy}`).
- **Terrain reveal on zoom**: NASA Blue Marble fades in + province fills drop to a slight tint.
- **Horizontal wrap** ("revolve"): pan east across the Pacific to the Americas, seamless.
- **Decorative map frame** (vignette, corner brackets, ticks).
- Performance pass (indexed geometry, copy culling) — see D-010.

## DONE (2026-06-27) — the three deferred finishers + a graphics overhaul
1. **City structures + zoom labels** ✓ — skyline glyphs with a soft bloom
   (`cityFragment`), reveal wired from `MAP.cityReveal` vs zoom, hidden when out.
   DOM name labels: `FlatMapScene.projectLabels` → `store/labelStore.ts` →
   `features/map/CityLabels.tsx` (handles the horizontal wrap, zoom-scaled pop
   gate, gold capitals).
2. **3D raised terrain** ✓ — `terrainFragment` samples an equirectangular
   elevation heightmap (`public/data/map/elevation.jpg`, NASA/turban MIT, wired
   in the ETL `SOURCES.elevation` + copy step), computes a directional hillshade
   from the height gradient + snow caps. Mountains read as physically raised over
   the Blue Marble colour. Tunables in `tokens.mapViz.terrain`.
3. **Maritime borders + sea provinces** ✓ — `scripts/etl/build-sea.mjs`
   (`pnpm etl:sea`, additive — doesn't touch the land pipeline): grids the oceans,
   assigns each cell to the nearest coastline nation within ~4° (EEZ), writes
   `sea_fill/color/idx/borders.bin` + `sea.json`. Runtime renders a faint
   owner-tinted water overlay + maritime border lines (191 nations get EEZs).
   Foundation for naval movement. (Sea cells are not yet pickable/owned entities —
   that's the Phase-2 naval hook.)

**Graphics overhaul** (all token-driven via `tokens.mapViz`): desaturated +
tone-unified fills (kills "Skittles"), animated ocean + depth gradient + a
cached coastline glow (`map/core/postfx.ts` multi-pass FBO pipeline), vignette +
film grain + cinematic colour grade, border hierarchy (intl recedes, province
faint), desaturated rivers, GPU auto-tiering (`map/core/quality.ts`).

## Iteration 2 (2026-06-27) — feedback polish
- **City dots** (not skyline glyphs) + **LOD labels** (capitals → major → all by
  zoom, screen-space declutter, translucent, culled under HUD panels via
  `[data-hud]` rects).
- **Relief replaces the satellite reveal**: zoom now fades in a hillshade
  MULTIPLY over the political colours (no Blue Marble). Blue Marble is now the
  Satellite overlay only. Terrain TYPE per province (16 biomes incl. desert,
  swamp, mangrove, taiga…) derived from the heightmap in `build-sea.mjs`.
- **Sea provinces rebuilt** as natural Voronoi cells CLIPPED to the coastline
  (`d3-delaunay` + `polygon-clipping`): ~7,150 provinces, selectable like land
  (own pick mesh; appended to world.json, ids 49412+), EEZ owner-tint via the
  palette, international waters = ownerless provinces. The glow mask uses a
  land-only `maskScene` so it ignores sea cells. Maritime borders very subtle.
- **Internal borders** coloured a darkened shade of each country (per-vertex
  `borders_internal_col.bin` from `build-map.mjs`) so they blend.
- **Northern Cyprus fix**: admin-0 fills are added BEFORE districts in
  `build-map.mjs` so overlapping districts win the GPU pick.
- Removed the animated film grain; rivers thinner/consistent.
- New ETL deps (dev): d3-delaunay, polygon-clipping, jpeg-js. Rebuild order:
  `pnpm etl:build` then `pnpm etl:sea` (sea is additive on world.json).

## Iteration 3 (2026-06-27) — colours, territories, labels, zoom, rivers
- **Globally-unique flag-derived colours** (`build-map.mjs colourize`): greedy
  farthest-point placement in colour space anchored to each flag's hue, with a
  final nudge pass guaranteeing every one of the 276 nations is a distinct hex
  (no more shared pink/teal). Robust as borders change.
- **Restored disputed territories** (`build-map.mjs loadProvinces`): a fill over
  another nation's districts (Northern Cyprus, Palestine) keeps the fill + drops
  those districts; a redundant fill over a nation's own districts under a
  different code (Kosovo KOS vs XKX) drops the fill + keeps the districts. Real
  ISO code → keep districts; junk numeric → keep the named fill.
- **Country name labels** stretched over the main landmass (population-weighted
  centroid + extent in `FlatMapScene.computeCountryAnchors`), shown zoomed-out,
  faded by `MAP.countryLabel`, menu-culled. `CountryLabels.tsx` + store.
- **Extreme zoom** (`MAP.maxZoom` 1500). **Smaller city dots.** **Rivers**
  thicken with zoom then cap (`mapViz.river.*Growth/*MaxPx`, driven in loop).

## DONE (2026-06-27) — the GLOBE (the big architectural pivot)
Now a real **3D globe** (Google-Earth feel: a perspective orbit camera, so the
view naturally flattens as you zoom in and edge countries like NZ render proper
+ selectable instead of warping at a flat rim). It is a **runtime** rewrite — the
ETL still ships flat Equal-Earth geometry; at load `src/map/data/sphere.ts`
inverse-projects every vertex (XY → lng/lat) onto a sphere (radius GLOBE_R=1), so
all existing binaries are reused with no ETL/geometry change. Occlusion is
depth-based: an opaque ocean sphere is the base globe, opaque land fills sit just
above it and write depth (fills are `DoubleSide` since earcut winding varies
post-spherify; the far hemisphere is depth-occluded). Layers stack on nested
radii (ocean→fills→relief→sea→lakes→rivers→borders→cities). **Atmosphere rim**
shell (FrontSide fresnel, additive) replaces the flat coastline glow; relief +
satellite are full-sphere overlays sampled by lng/lat from position; cities are
points; **labels** project 3D→screen with backside (horizon) culling. Picking is
a 1px GPU pass with the perspective camera. The horizontal wrap is gone. Reveals
(relief, cities) are keyed on camera **altitude** (`GLOBE` in gameConfig).
Verified on the Intel UHD: ~51fps whole-globe, ~35fps zoomed (relief+cities+labels).
Key new files: `core/GlobeScene.ts`, `core/OrbitCamera.ts`, `data/sphere.ts`,
`shaders/globe.glsl.ts`. The old flat renderer (`FlatMapScene`, `Camera2D`,
`postfx`, `flat.glsl`) was **deleted**.

## DONE (2026-06-27) — hard-coded country colours
Nation colours are now **hard-coded** from `scripts/etl/country-colors.json`
(keyed by ADM0_A3 = nation code), so the political map always looks identical.
`colourize()` in `build-map.mjs` locks those in first and only runs the old
flag/adjacency algorithm for the ~16 junk numeric placeholder "nations" not in
the list. Province + internal-border colours are baked from these. To retune a
colour: edit the JSON and rerun `pnpm etl:build && pnpm etl:sea`.

## Iteration 5 (2026-06-27 → 06-28) — fix dark patches, "alive" water, selection
All token-driven (`tokens.mapViz`), shaders in `globe.glsl.ts`, wiring in `GlobeScene.ts`.

**The "dark blue patches" were NOT lakes** (a first guess). They are GAPS between
the simplified ADM2 district polygons: `-simplify 10% keep-shapes` isn't
topology-preserving, so adjacent districts pull apart and the gaps exposed the
dark ocean sphere (confirmed by flashing the ocean magenta — the blobs lit up).
**Fix = a nation BACKSTOP fill** (`build-map.mjs` `emitBackstop` region →
`fill_bk*.bin`): a solid, gap-free fill of each nation's DISSOLVED geometry
(`geoBoundariesCGAZ_ADM2.nations.geojson`, coastline matches the districts
exactly), coloured by a representative province id so it recolours with overlays,
rendered BENEATH the districts (`R.backstop`, renderOrder -5, not pickable). Only
the gaps show it; ~215 nations, +2.2 MB, ~65 fps zoomed on the iGPU. Rebuild:
`pnpm etl:build && pnpm etl:sea`.
- **Lakes** are now a shaded flowing-water shader (`lakeVertex`/`lakeFragment`,
  `mapViz.lake.*`) — limb darkening + ripple + glint — instead of flat `navy`.
- **Rivers fade IN with zoom** (`mapViz.river.minorFade`/`majorFade` in zoom01):
  hidden at globe view (no clutter), trunk rivers appear at continental zoom,
  minor tributaries only up close. Width still grows-then-caps. Driven in the loop.
- **Living ocean:** `oceanFragment` reworked to two crossing fbm wave fields +
  a travelling sun-glint (`mapViz.ocean.glint`). Tuned FINE + low-contrast
  (`ocean.shimmer` 0.035, high spatial freq) to read as a sheen, not the blotchy
  "light/dark texture" of the first pass. Sea-cell tint dropped to 0.09 so the
  Voronoi cells don't read as a blocky patchwork over open water.
- **Border ↔ fill alignment:** the per-layer radial stack (`R` in GlobeScene) was
  squeezed from a ~0.0018R spread into a ~0.0002R band just above the fill, so
  borders/rivers no longer visibly part company from the fill colour at grazing
  angles / extreme zoom (paint order is resolved by `renderOrder`, not radius).
- **Raised selection:** the picked province is extruded radially off the globe
  (`mapViz.fill.selectLift`, applied in `fillVertex`) + brightened
  (`selectBrighten`) so it reads as a lifted tile (parallax + the existing gold
  pulse sell the "raised, prominent" look). Sea tints highlight but don't lift.
  Lift kept gentle (`selectLift` 0.0006) so the simplified province outline
  doesn't read as a jagged cliff.

**Verified (preview):** former hole pixels now render land colour (not ocean);
land/ocean sample grid shows contiguous landmasses; ~65 fps zoomed on the Intel
UHD with the backstop + relief. NOTE: live screenshots were blocked this session
because the preview page reports `visibilityState: hidden` (rAF paused), so the
ocean-sheen + selection-polish retune is reasoned/pixel-sampled, not eyeballed —
worth a visual confirm.

## DONE (2026-08-27) — the world economy MOVES
Every nation's per-capita output used to be a constant: thirty game-years in,
Germany was exactly as rich as on day one. `src/sim/growth.ts` puts the world in
motion. A nation's path is CLOSED-FORM in game time — trend (convergence: poor
economies catch up, conditional on the government archetype's state capacity) +
a two-harmonic business cycle whose periods are hashed per nation, so booms and
slumps are staggered and aperiodic. No per-nation state, no 280-nation loop:
`growthFactor(id, years)` is one exponential of an exact integral, so year 40
costs what year 1 costs. Knobs in `config/economy.ts` GROWTH.

The ONE path-dependent part is the SCAR (economyStore `growth`, persist v4):
war/sanctions/held-provinces compound damage daily onto the trend path, calm
compounds a rebound back toward whole (floored at 55% of trend). Wired through
`nationLedger` (so every nation's ledger is dated) and economyStore.recompute
(the player's, scar included); the Statecraft Overview shows Growth / yr and a
dispatch closes the books every 1 January. `openingLedger()` is the deliberate
counterpart: the New Game dossier and the starting treasury read YEAR ZERO,
because quitting to the menu suspends a campaign and leaves its clock standing.
Verified headless against the real world.json: DEU $3.88T opening, +25% over a
decade; a war scars Pakistan to −8% and peace rebuilds it; ~12% of quarters in
contraction across the sample. `growthSelfCheck()` asserts the invariants on
every DEV boot (`window.__growthCheck`).

## DONE (2026-08-27) — the world conducts its own foreign policy
`src/sim/aiForeignPolicy.ts` fills the LOD slot the scheduler reserved. The
~103 powers named in `blocs.json` act; everyone else has no foreign policy
worth simulating and costs nothing. Each watches its rivals, its partners, a
rotating window of its bloc and the player; four think per game-day (about
monthly per power, under a millisecond a day). `applyEffects` in the diplomacy
store is now shared by the player's `act` and the AI's `aiAct`, so an action
means the same thing whoever takes it. **War is not on the AI's menu** — there
is no military system to resolve one. **The AI never signs a treaty WITH the
player** either: a treaty binds both sides and the player has not been asked
(the offer/acceptance dialogue is GDD Ch.06). Two calibration lessons, both
found by measuring an 8-year headless campaign: a treaty that restates a bloc
the pair already shares is paperwork (alliances only form outside a military
bloc, trade deals outside an economic one — 2,027 treaties became 303), and a
saturation guard has to read how the TARGET sees the actor, since that is where
an action's weight falls, or every rivalry pins to exactly -100.

## DONE (2026-08-27) — desktop app
`pnpm desktop` builds a 71 MB Tauri binary with all 268 MB of map data
compressed inside, and refreshes the copy at the repo root that the desktop
shortcut points at. `tauri.conf.json` had a `comment` key inside `app.security`
that the v2 schema rejects — the build could not start until it went.

## DONE (2026-08-27) — the commodity market
`src/sim/market.ts`: every commodity's price is a function of the campaign
date — `(1 + scarcity)^t x (1 + amp.sin(wt + phase))`, per-commodity period and
phase, bounded 0.45x–3.2x, closed-form like the growth model. Royalties are
levied at today's prices, and the TERMS OF TRADE swing every nation's output by
its net position (a fuel slump costs Russia ~6% of GDP and hands importers
+0.4%), capped both ways. Exports and imports are put on one scale by the
identity that defines a market — the world's sales equal its purchases
(`marketScale()`) — rather than by an invented constant; the catalogue `value`
is an inflated index and comparing it to real GDP directly made Russia's
exports twice its own economy. Day one is unchanged by construction (priced
output equals the baked figure to zero drift), which is what protects the
opening numbers validated against the real world. Statecraft > Budget shows the
board and your terms of trade. **Ceiling** (`ponytail:` comment in market.ts):
royalties keep the old `RESOURCE.gvaScale` because the ETL's resource index
tracks province AREA rather than real extraction, so the market's bite on a
petrostate's BUDGET is understated until build-resources.mjs re-derives it.

## DONE (2026-08-27) — `pnpm check`: the whole simulation, headless
`scripts/check.mjs` + `scripts/check/` bundle the REAL modules with esbuild
(no mocks of game code), stub the two browser globals the stores touch, load
the real `world.json`, and drive the same tick path the engine drives. 100
checks, ~100s: world-data integrity over all 56k provinces, every model's own
self-check, every nation's books at y0/y10/y50/y100, the dossier's datelessness,
five 8-year campaigns played day by day (USA/IND/NGA/SAU/EST), determinism,
save/load, and the per-game-day budget. `--deep` plays 40 years instead of 8.
`node scripts/probe.mjs <file.ts>` runs any throwaway TS against the same
modules — the tool behind every calibration decision here.

**Four real defects it found on its first run, all fixed:**

1. **Convergence was unconditional.** `trendRate` read the nation's OPENING
   development for ever, so Benin compounded 4.3%/yr for a century and ended up
   72x richer. Growing SPENDS the convergence premium: because `devIndex` is
   log-scaled and growth is exponential, development advances linearly in the
   same units the growth integral is measured in, so the feedback is a
   first-order lag `dx/dt = a - b.x` whose time constant `b = convergence /
   ln(DEV.ceil/DEV.floor)` is the width of the development scale itself — **no
   new knob**. Exact two-phase closed form (catching up, then the floor rate),
   continuous in value and slope. Worst case is now 42x, and the self-check
   proves the structural promise for every seeded nation: convergence can carry
   an economy to the top of the scale and no further.
2. **The world's diplomacy depended on how long the app had been open.**
   `dailyPass` rotated its windows off a session-lifetime counter, so a reloaded
   save resumed on a different rotation and a replayed campaign diverged. Every
   window is now derived from the CAMPAIGN DATE; three pieces of module state
   deleted. Determinism and save/load both hold.
3. **800 national accounts per game-day.** The unrest scan calls
   `playerDevelopment()` once per province, which built the nation's whole
   ledger to read one field that is a function of the per-capita seed alone.
   Mean game-day cost 16.7ms -> 4.2ms.
4. **A campaign's first day walked all 56k provinces twice** (~60ms hitch) to
   build the land and player province indexes. The player's list is a subset of
   the land list by definition, so it is filtered out of it instead.

The save/load check also pinned down the boot contract: rehydrate the CLOCK
first, then the stores, then `recompute()` once — the ledger is a pure function
of persisted state and the campaign date, and the diplomacy->economy bridge
reprices it against whatever the clock says at the moment diplomacy mutates.

## DONE (2026-08-27) — the military system, slice 1: the Hardware Registry
`config/nationMilitary.json` seeds 83 nations from real defence budgets,
personnel, mean hardware generation and warheads; the rest are derived from GDP
and government archetype. `sim/military.ts` turns that into what a nation can
field, closed-form in game time like growth and the market:

    budget(t) = what its economy sustains at its own defence share
    stock(t)  = budget x serviceLife x equipShare x costEdge
    power     = stock x genQuality  +  crews x powerPerSoldier

A budget buys equipment over the LIFETIME of that equipment, so a decade of
spending is not a decade of advantage. Quality is GEOMETRIC in generation (GDD
Ch.16: a Gen 3 fleet is dismantled by a Gen 5 force before detecting them), so
buying newer beats buying more. `costEdge` is the purchasing-power correction
SIPRI publishes PPP military spending for. Nuclear weapons are held OUT of
combat power as a separate deterrence figure.

Defence spending in every ledger is now what the forces actually cost (Saudi
Arabia 9.5% of GDP, Indonesia 0.8%) instead of a flat 2.2%. Statecraft > Forces
reads the registry; the Military Strength overlay is live for the first time.
**Ceiling** (`ponytail:` in military.ts): this is a capability-VALUE index, not
a battle predictor — it knows what forces are worth and nothing about where
they are. Theatre distance and terrain are Ch.18's frontline model.

**The manpower model was backwards and measurement caught it.** It capped
equipment by crews ("hardware nobody can crew is a parade"), but the US is the
most capital-intensive army on earth — ~$6.7m of equipment per soldier against
Saudi Arabia's $2.1m — so a ceiling calibrated on the Gulf binds on Washington
far harder. Capital intensity is an advantage, not a symptom. Mass now ADDS to
ground power instead of capping it.

## DONE (2026-08-27) — Italy could not build a port
`isCoastal` was a terrain guess (mangrove/wetland/swamp, or a fisheries
deposit) and called **124 of the world's 276 polities landlocked** — Italy,
Spain, Greece, Norway, Chile, Israel, Egypt among them. Ports are coastal-only,
so most of the world's actual coastline could not build one.

`sim/geography.ts` measures it: a province reaches the sea when a sea province
lies within its own radius plus the sea layer's **measured median spacing**
(not a constant — it rescales if the ETL's grid changes). Result: 218 nations
have a coast, all 58 known coastal states in the check pass, and no other
landlocked state does. Eight landlocked states sit inside the test's error bar
(ETH LAO BOL MDA SWZ VAT AND SMR) and are named in one set, with the real fix —
a finer sea grid near coastlines in `build-sea.mjs` — recorded next to them.
Ports and navies now ask the same question, so the map and the fleet cannot
disagree. Side effect: the old guess was hot in the unrest scan, and replacing
it made the whole check suite 3x faster.

## DONE (2026-08-28) — the military system, slice 2: war that RESOLVES
A war used to be a flag. `wars[pair] = true` cut trade, coloured a chip and
then sat there for ever: nothing advanced, nothing was decided, nothing ended.
`sim/war.ts` makes it a FRONT and two exhausted countries:

    front   -100..+100   where the fighting is, against the aggressor's aims
    exhaustion  0..1     per side, what the war is costing them at home

The front moves by the LOG of the effective power ratio — effective meaning
after the defender's edge (x1.6) and the distance the attacker has to cross
(`1/(1 + slope x reach)`, population-weighted centroids). Both sides tire, the
losing one faster, and the burden is measured against ECONOMIES rather than
armies. A war ends at the front (conquest), at home (capitulation), or by
mutual exhaustion (negotiated) — and the third is by far the commonest, which
is the point. Peace settles terms: an indemnity, resentment, the world's
opinion of a conqueror, a one-shot growth scar handed to economyStore, and a
truce. Everything is pure and closed over the war object; the state lives in
diplomacyStore, where the rest of the relationship lives.

**War is now on the AI's menu** — the gate `aiForeignPolicy.ts` was written
around. It is the hardest thing on that menu to reach: a standing casus belli,
no treaty, no shared bloc, a nuclear deterrent it can answer, a target inside
its reach, and a decisive edge measured on the strength that will actually be
at the front. The world produces about one war a year and every one of them
ends. Statecraft > Forces shows the player's fronts and both exhaustions;
war weariness reaches every province through `unrest.warWeariness`, scaled by
exhaustion, so a long war is what breaks a country rather than the declaration.

**Four things measurement changed, none of them guessable:**

1. **The front was decoration.** At `advantageScale` 1.6 every mismatch from
   Korea to Cuba saturated the same clamp and exhaustion decided every war.
   At 3.0 (`ln(20)`, the ratio at which a front runs at full rate) the USA
   moves five times faster against Cuba than Russia does against Ukraine.
2. **Conquest was unreachable.** At `frontPerDay` 0.22 the overwhelmed
   defender always broke at home first, so the conquest branch existed and
   never fired. An ending the model can describe but never reach is not an
   ending.
3. **Exhaustion compared armies.** The USA exhausted China into capitulation
   in eighteen months because its military is four times the size — but wars
   are paid for out of national OUTPUT, and China's economy is two thirds of
   America's. Measured on GDP: three and a half years and a badly strained
   winner, which is what a great-power attrition war is.
4. **The world produced 477 wars in thirty years.** A casus belli drawn from
   baseline hostility never expires, so the same pairs re-fought every year.
   `truceYears` is named in `config/war.ts` as the **stand-in it is** — what
   should end a quarrel is a peace SETTLING something, and that needs territory
   to change hands.

Two performance findings, both from the same cause — a per-province question
that walked the world. `forcesOf` is memoized per game-DAY keyed on its full
input (three different `years` arguments are asked in one day, and keying on
the argument alone had them evicting each other every call); `warStanding` is
memoized the same way, without the diplomacy revision in the key, because a war
does not turn between two provinces of the same scan. `rev` bumps only when a
war STARTS or ENDS — a front moving half a point is not a repricing event.
`pnpm check` gained a war section and now runs 137 checks, all green, and runs
with `--expose-gc` so a timing figure is the simulation's and not the
collector's.

## DONE (2026-08-28) — a desktop icon that launches the game
The NSIS installer makes a desktop shortcut, but the build a developer plays —
the `Aetherion.exe` that `pnpm desktop` refreshes at the repo root — installs
nothing, so nothing pointed at it. `scripts/shortcut.mjs` writes the one `.lnk`
that does and `pnpm desktop` rewrites it every build. It asks Windows where the
desktop IS rather than assuming `%USERPROFILE%\Desktop`: under OneDrive backup
it is somewhere else entirely, and this machine's is — a shortcut written to
the wrong folder is invisible in exactly the way that looks like a failure.

## DONE (2026-08-28) — territory changes hands
The war model settled who won and what it cost, and the map never moved — which
is exactly why `WAR_RULES.truceYears` had to exist as a stand-in. `sim/territory.ts`
and `config/territory.ts` make a peace MOVE THE BORDER:

    how much   scales with how far the front actually got. Nothing below
               front 25; at a full conquest, a fifth of the loser's provinces
    which      the loser's provinces NEAREST the winner — an invader takes the
               near side — never the capital, never below a 50% core
    then what  the ground is HELD at a price: 34 unrest points on every
               conquered province, fading over a generation, and the loser
               carries a specific claim to specific ground for forty years

That last part is the point. A peace now settles something, so the quarrel that
survives it is a NAMED one — "12 provinces annexed by Russia", satisfied by
taking them back — rather than a hostility that regenerates out of nothing.

**Measured over 40 game-years as a bystander (Brazil):** 35 wars (0.9/yr), 31 of
them taking ground, 587 provinces changed hands — 1% of the world — and all
**276 nations still on the map**. The pairs are the real flashpoints: the USA
takes Cuba and Venezuela, China takes Taiwan, Korea takes the North, Turkey
takes Syria, Israel takes its neighbours. Revanchist claims expire on a yearly
sweep, so a long campaign does not silt up with permanent quarrels (11 standing
after 40 years).

**The architecture this needed, and it is the durable part.** The world is no
longer static, so `worldStore` grew ONE counter — `sovereigntyRev` — and it is
the contract for every cache that answers a question about ownership:
`nationStats`, the AI scheduler's player-province index, the map's palette.
Provinces are mutated IN PLACE because `setWorld` hands the same objects to the
store and to the renderer's palette builder, and that shared identity is what
lets a conquest recolour 200 districts without touching a byte of the 268 MB of
geometry. `world.json` is never rewritten: the annexation record in
diplomacyStore is the campaign's whole deviation from the world as shipped, and
replaying it over a fresh load reproduces the map exactly.

**Two defects measurement caught:**

1. **A conquest moved no people.** `nationStats` takes population from the
   nation's own authoritative figure, not from its provinces — so a country
   could lose a fifth of its map and not one citizen, and its GDP (population x
   per-capita) would never move. `worldStore.basePopulation` captures the
   province sums as the world shipped, in the same pass that builds the province
   map, and the shift is measured against that. Checked as a CONSERVATION law:
   what one nation gains, another loses, and the world's total is unchanged to
   the person.
2. **The boot contract gained a step, and save/load found it.** Rehydrate the
   clock, then the stores, **then replay the annexations onto the world**, then
   `recompute()` once. Without the third step a reloaded campaign restored the
   record but not the map, and the ledger came back $2.5B light.

## DONE (2026-08-28) — the war is on the map, and the world says what is happening
Two things the simulation knew and never told anyone.

**War theatres** (`features/map/WarTheatres.tsx`, `store/theatreStore.ts`).
Every live war is drawn where it is being fought: a marker on the axis between
the two capitals, sitting exactly where `sim/war`'s front says — at 0 on the
midpoint, at +100 on the defender's capital — so it CREEPS ACROSS THE MAP as the
war goes. A dash travels up the axis from whichever side is making ground (and
stops when nothing is moving); the engagement ring pulses at a rate set by 1
minus the worse of the two exhaustions, so a war visibly grinds down. The
player's own wars read louder than the world's. Nothing here is decoration —
every position and every rate is read off the model, which is what makes it
worth drawing. Projected on the label cadence (10/s) but NOT gated on the label
reveal band, because a war is worth seeing from the framed world, which is
exactly the zoom at which no city label is drawn. All animation is
transform/opacity/dash-offset, so it runs on the compositor;
`prefers-reduced-motion` stops the motion and keeps the information.

**The briefing** (`sim/briefing.ts`, `config/briefing.ts`, toggle `B`). The
event log reports CHANGE, one line at a time. It is faithful and it does not
answer the question a player actually has, which is "how are things?" — six
years in you could have read four hundred dispatches and not know whether your
economy was healthy. The briefing reports STATE, monthly, in four sections
ordered by proximity: the nation, your wars, at home, the world. It pages back
two years, and the system button carries an unread count.

And the wire now files on a war TURNING, not only on its ends: the border broken
(`milestones.breakthrough`), a decision in sight (`decisive`), and a country
reaching its breaking point. On a CROSSING, never a level — reported on a level,
a war sitting at +76 for two years would file seven hundred times, and the check
asserts no dispatch repeats itself more than a dozen times in six years.

**Three things measurement changed, and the first two are the same mistake —
a rule applied past the point where it was true:**

1. **"Never pad" suppressed the whole point.** The economy line was gated on the
   growth rate being interesting, so a decade of ordinary German prosperity
   produced briefings that never once mentioned the German economy. The state of
   the nation is now reported EVERY month whatever it is; the threshold survives
   only to choose the word "flat", and moved 1.5% to 0.5%, which is where flat
   is actually true.
2. **The treasury runway read the wrong number.** `ledger.treasury` is the
   campaign's OPENING reserves and never moves, so Pakistan was told it had
   three months of money left, every month, for a decade. The live balance is
   the clock's. And an ALREADY-empty treasury reported nothing at all, because
   the runway line was gated on there being something left to run down.
3. **A standing alarm is not news.** A country three months from insolvency is
   three months from insolvency every month until it is not, and shouting it at
   CRITICAL twelve times a year is how a player learns to dismiss the one that
   matters. The briefing's dispatch carries the report's severity only when the
   report has ESCALATED or found something new to say. The panel still holds the
   standing bad news in full — the briefing reports state, the wire reports
   change, and only one of them is a toast.

`pnpm check` is now **167 checks, all green**, including a section that plays six
years as Pakistan and asserts the briefings arrive a month apart, say something,
do not pad, are never louder than their own worst line, and that no dispatch
repeats itself into the ground.

## DONE (2026-08-28) — coalition warfare: alliances that mean something
Wars were strictly bilateral. Estonia could be invaded and the thirty-one other
members of NATO would file a dispatch about it — every alliance in `blocs.json`
was decoration the moment anyone actually shot at anyone.

`sim/coalition.ts` + `config/coalition.ts` recruit a war over its first three
game-days, in the GDD's three passes. The staging is not just a way to spread
the cost; it IS the model, because each pass reads a board the one before it
changed:

    day 0  OBLIGATION  who is BOUND — a shared military bloc, or a bilateral
                       ALLIANCE treaty. Never to an aggressor: alliances are
                       defensive, so a pact only ever binds on the defender's
                       side
    day 1  INTEREST    who WANTS in, now that the obligated have declared
    day 2  NERVE       who DARES, now that the sides are visible — and the
                       aggressor's share of GLOBAL SUPPORT is fixed, which is
                       what decides who sanctions whom (GDD 5.2)

A war now carries `attackerAllies` / `defenderAllies`. Co-belligerents add
strength at the front, feel the war at home at 45% of what the principals feel,
and are remembered by both camps — but the PRINCIPALS still define the war: the
front runs between them, the two exhaustion figures are theirs, and they sign
the peace. That distinction is what lets one front and two numbers describe a
war of seventeen countries.

**One rule covers principals and allies alike at the front:** only the DEFENDER
is standing on its own ground, and everyone else pays the distance to the
theatre. So an alliance is worth what it can actually GET TO, and a guarantee
from the far side of the world is worth a fraction of one from next door —
without any separate rule having to say so.

**The Ally Honor System (5.3).** A bound state that stays home without a clause
to invoke pays -50 to every partner it holds a pact with, not only to the one it
failed. That is what makes it a reputation rather than a quarrel, and it is the
entire reason a treaty is worth anything to an AI. A valid defensive clause — a
hopeless war, a conflicting NAP, a theatre it cannot reach — costs -10 instead.

**Sanctions are coalition actions now, which was GDD v3.0's own headline
realism fix.** `globalSupport` weighs the world by ECONOMY (a coalition of the
willing that between them buy nothing is not a sanctions regime); the band table
turns it into one pressure figure. An isolated aggressor faces everyone; one
holding the mandate faces nobody — the band the old model could not represent at
all, and the one that makes the other three mean something.

**Measured over 40 game-years as a bystander:** 23 wars (0.6/yr), 26% of them
drawing others in, largest 3 belligerents, median 2. All 276 nations still on
the map.

**And the deterrent, which is the number the whole slice turns on:**

    RUS -> EST    51.7x alone  ->  0.09x against NATO   (31 bound and in reach)
    RUS -> FIN     8.7x alone  ->  0.09x
    RUS -> POL     1.7x alone  ->  0.08x
    RUS -> UKR     0.8x        ->  no pact
    CHN -> TWN     5.9x        ->  no pact

A 570-fold swing on Estonia. The AI's war gate reads that same coalition figure,
so it weighs NATO rather than Estonia and stays home — which is why, over forty
years, no defensive coalition was ever triggered in a live campaign. **That is
the system working, not the system missing**: the wars the world actually starts
are against isolated states nobody is bound to. The defensive path is proved end
to end in `pnpm check`, where Russia is made to invade Estonia and NATO turns up.

**Three things measurement changed, and every one of them was a rule that read
well and was wrong:**

1. **Every ally invoked the hopeless clause.** Asked one country at a time
   against the board as it stands, Russia-Estonia is 52:1, so every NATO member
   correctly concluded the war was lost and stayed home. Nobody defends anybody,
   ever, because the first to answer would be answering alone. But nobody
   decides it that way: Article 5 is invoked on the alliance AS A WHOLE, and the
   question each member is really answering is whether the ALLIANCE can win.
   The hopeless test now judges the prospective coalition, which is the
   difference between an alliance and a suicide pact.
2. **The Honor System was unreachable.** Betrayal was "bound, dislikes the
   partner, and expects to lose" — but after the fix above, a strong alliance
   never expects to lose, so no NATO member could ever desert and the whole
   -50 penalty was a comment. Desertion is not arithmetic: it is being asked to
   fight for someone you do not care about, against someone you have nothing
   against. That is the condition now, and the check proves it fires.
3. **Sixteen NATO members joined an American invasion of Cuba.** The interest
   pass was symmetric — hostility to one belligerent OR warmth toward the other,
   either side. Every ally that liked Washington enough piled into its war of
   aggression, which was all of them. The two sides are deliberately asymmetric
   now: to DEFEND, loyalty is reason enough; to INVADE, loyalty is not — a state
   joins a friend's war of aggression only if it has its own quarrel with the
   target. That is where "alliances are defensive" stops being a slogan about
   pass 1 and becomes true of the whole model. Wars that drew others in fell
   from 58% to 26%, and the largest war from 17 belligerents to 3.

**A data gap the measurement exposed, named in `config/coalition.ts`:**
`blocs.json` carries multilateral blocs only, so the world has no US-Japan,
US-Korea, US-Philippines or US-Australia guarantee — a Chinese invasion of the
Philippines rates 44:1 with nobody bound to intervene. The machinery needs
nothing (`boundToDefend` already reads bilateral ALLIANCE treaties); the fix is
DATA.

`pnpm check` is now **187 checks, all green**.

## DONE (2026-08-28) — the dialogue engine: the world can ask you something
Diplomacy was a menu of things the player did TO the world, and nothing ever
came back. The AI could denounce you, sanction you and invade you, and it could
never once ASK you anything. The gap was named in `sim/aiForeignPolicy` from the
day it shipped: *"a treaty binds both sides and the player has not been asked"*.

The same hole ran the other way and was easier to miss: the PLAYER's treaty
actions bound the other side without asking them either. Signing an alliance
with China was a button, and China had no say in it.

Both are one missing thing — a PROPOSAL: an offer, from someone, with a
deadline, that can be accepted or refused, and that costs something either way.
`config/dialogue.ts` + `sim/dialogue.ts` (pure) + `sim/dialogueEngine.ts`
(imperative) + `store/dialogueStore.ts` + the **Diplomatic Post** panel (`P`).

    TREATY      a power offers an alliance, a trade agreement or a
                non-aggression pact — scored on opinion, shared blocs, shared
                enemies, and whether the offerer is dragging a war behind it
    ULTIMATUM   a demand with a clock, resolved by GDD 6.2's compliance
                calculation with its published weights
    CEASEFIRE   either side may propose stopping. **This is what finally lets a
                player END a war** — before it, you declared one and then
                watched until exhaustion decided

**Nothing here is random.** Acceptance is a score against a threshold, never a
die roll: the same offer in the same world is answered the same way. A replayed
campaign has to reproduce exactly, and a player has to be able to learn what
will work.

**Three rules the panel is built around**, each a decision rather than a style:
the deadline is shown (a proposal with a hidden clock is a trap); the cost of
refusing is stated BEFORE the choice; and silence is an answer — an offer left
to lapse is refused, at the same price, and the card says so.

**GDD 6.2's compliance engine**, with the chapter's weights unchanged
(0.35 power / 0.20 dependency / 0.20 coalition / −0.15 cost / −0.10 pride).
Three inputs are exactly what the chapter names. Two are approximated from what
this simulation actually holds and are named as such where they are computed:
DEPENDENCY stands in for bilateral trade (Ch.11 does not exist yet) with a
standing trade agreement and relative economic size; PRIDE stands in for Ch.22's
memory tiers with land actually lost and a standing casus belli — both
humiliations the campaign really inflicted.

Defiance has teeth in both directions. The issuer must act or be seen not to: it
declares war if it had a real grievance to act on, and otherwise **backs down and
pays GDD 6.2's −25 credibility with every capital**. An ultimatum backed by a
casus belli is a threat; one without is a bluff, and calling a bluff is free.

**The architecture split, which was forced and is worth keeping.** `sim/dialogue`
is pure and takes its readers as arguments (`DiplomacyView`); `sim/dialogueEngine`
does everything that touches the world. Not tidiness: `diplomacyStore.act` has to
ask whether the other side would sign BEFORE it signs on their behalf, and a
module the store imports cannot import the store back.

**Four things measurement changed:**

1. **Seventy offers a year.** A per-pair cooldown looked sufficient and was not:
   there are ~103 powers, each individually quiet for months, and between them
   they buried the player. The desk overflowed continuously and — worse — the
   player was charged the refusal price for offers that scrolled past unread.
   A world-wide `offerCooldownDays` fixed the tempo to **5.6 offers a year**.
2. **The paperwork rule existed and did not apply.** "A treaty that only
   restates a bloc the pair already shares is not diplomacy" lived inside the
   AI's own appetite, so it gated what the AI PROPOSED and nothing else — the
   new engine walked straight past it and had Bulgaria offering Poland an
   alliance the two already had by treaty. It is a property of the TREATY, not
   of the AI, so it moved into `treatyVerdict` where every path gets it: the
   player's actions, the AI's, and the offers.
3. **Australia offered Poland a non-aggression pact.** A pact about a border
   neither side has is an agreement about nothing. `napReachLimit` is MEASURED,
   not picked: Poland's neighbours sit at 0.09–0.31, Poland–Russia at 0.56,
   India–Pakistan 0.20, US–Cuba 0.33 — and Poland–Eritrea is 0.68, Nepal 0.95,
   Australia 2.12. **0.6 is the gap in that distribution.**
4. **The first thing ever to blow the frame budget.** Wiring `treatyVerdict`
   into the AI's own gate put the 95th-percentile game-day at **25ms against a
   16.7ms frame**. The cause was `sharedEnemy` walking both sides' pact partners
   — 124 opinion lookups per treaty scored. The fix was not a cache: scanning
   thirty-one allies to find out who Poland fears is the wrong question, and
   `blocs.json` already records which blocs oppose which. Sourced from that plus
   live-war belligerents, the budget came back and the suite returned to 130s.

`pnpm check` is now **209 checks, all green**, including a section that proves a
hostile power refuses an alliance and no treaty is created by asking, that an
offer left alone lapses and costs what refusing costs, that a war can be ended
by agreement, and that a called bluff costs the bluffer with every capital
rather than only the one it threatened.

**Ceiling**, named in `sim/dialogue`: the chapter's remaining dialogue types —
warning communications, emergency summits at a WWPI trigger, trade demands, and
the "negotiate" branch of an ultimatum (currently read as a refusal) — need
either systems that do not exist yet (Ch.19 intelligence, the WWPI monitor) or a
multi-round negotiation UI. The engine is shaped to take them.

## DONE (2026-08-28) — elections and coups: governments change hands
A country could lose a war, lose twenty-two provinces, lose its economy and lose
sixty-eight provinces to separatists, and the same people would still be in
charge on the last day of the campaign as on the first. That was the largest
hole left in the DOMESTIC half of the game, and this closes it.
`config/regime.ts` + `sim/regime.ts` (pure) + `store/regimeStore.ts`, the
**Government** block on the Statecraft overview, and a section in the briefing.

**The reason this slice is SMALL is that the government archetype was already
load-bearing in three separate systems** and nobody had noticed:

    config/economy.GOV_TAX_CAPACITY   what share of GDP the state can collect
    config/autonomy.govUnrest         the governance grievance in every province
    sim/diplomacy.governmentAffinity  the democratic/authoritarian divide

So a coup needed none of them rewired. `governmentFor` gained an override — the
same arrangement `sim/sovereignty` already uses for polities that won
independence — and a coup in Ankara now moves the Turkish treasury, the Turkish
streets and every capital's opinion of Turkey without any of the three knowing
that coups exist. **Proved, not asserted**: the check installs a junta in Berlin
and measures the tax take fall.

**Two numbers, and the gap between them is the subject.** LEGITIMACY is what the
country thinks and it decides ELECTIONS; LOYALTY is legitimacy plus what the
government has bought, and it is what the ARMY thinks. A government the people
have finished with survives indefinitely if the officers are paid; a popular one
can still be shot if they are not. Legitimacy is DERIVED, never stored — the
same choice `sim/unrest` makes for provinces, and for the same reason.

**GDD 21.1 says coup probability is "rolled each Daily Tick".** There are no
rolls in this simulation. The product the chapter names is computed exactly as
written —  `loyalty_deficit × economic_stress × war_performance` — and then
ACCUMULATED rather than sampled: pressure that stays high becomes a plot, and a
plot that goes unanswered becomes a coup 48 days later, which is the chapter's
own 48-tick warning window. It is also the better model. A coup is not a bad
Tuesday; it is months of quiet arithmetic in a barracks, which is why 21.1 has a
warning window at all.

**Four things measurement changed, three of them structural:**

1. **The election bar judged a COUNTRY, not a term.** Against an absolute line,
   eighty-five electoral powers lost twenty-five elections between them in forty
   years out of roughly eight hundred and fifty — because a prosperous democracy
   sits near 68 and nothing in an ordinary decade takes it to 52. Meanwhile a
   poor democracy sat beneath the line permanently and would have lost every
   vote it ever held, **for being poor**. The bar is now
   `structuralLegitimacy − slack`: the archetype and the development index are
   on both sides of it and CANCEL, leaving what the government actually did.
   The check asserts exactly that — the same stalled term is judged the same at
   dev 0.15 and dev 0.95.
2. **`incumbencyPerYear` was measured, not guessed.** Governments do not
   usually fall because GDP fell six per cent; they fall because people tire of
   them. The sweep over the real growth distribution (p5 −0.84%, median 2.13%,
   p95 6.51%) gives the incumbent DEFEAT rate at the ballot box:

        inc \ slack     2      3      4      5      6      8
              0        8%     6%     3%     2%     1%     0%
              2       23%    20%    16%    13%    11%     6%
            3.5       38%    34%   [30%]   25%    22%    15%
              5       52%    49%    43%    40%    37%    29%

   **3.5 / 4 → 30% baseline**, chosen because campaign troubles (wars, lost
   ground, sanctions, separatists) add on top of it and real democracies turn
   over around 40%. Germany over forty years: ten elections, three governments
   defeated, never once couped, legitimacy breathing 51–81 with the cycle.
3. **A junta was an oscillator, not a simulation.** A government whose
   legitimacy sits structurally beneath the coup line was overthrown by its own
   army **every 3.1 years, forever** — Pakistan was couped fifteen times in
   forty years. Two rules ended it: a junta is not plotted against (it IS the
   army; there is no second armed faction until the coalition that made it
   splits), and **a junta that lasts eight years stops being one** and becomes
   the state. A coup that holds a country for a decade is not remembered as a
   coup. That gives the CLOSED path an ending instead of a loop.
4. **The frame budget, again — 267ms on a 16.7ms frame.** Not the model: the
   amnesty. A change of government pulls every delta the world holds about that
   country back toward baseline, and doing it as one `applyDelta` per key copied
   the whole delta map per key and notified every subscriber with it. On a month
   when nine governments fell at once that was one game-day at 267ms. Now one
   mutation (`diplomacyStore.regimeAmnesty`), which is the lesson this codebase
   had already learned once at the peace table.

**The levers are GDD 21.1's own** — "emergency loyalty purchases, purges,
promotions" — and the panel is built on the same three rules as the Diplomatic
Post: the clock is shown, each price is named before the choice, and doing
nothing is a choice with a stated consequence. **Paying** the officers costs 6%
of annual revenue and is rented, not owned — it drains within a season.
**Purging** them costs nothing in money and is paid in the streets: +9 unrest in
every province held, for three years, in front of a world that reacts. The check
proves both lower the pressure, that a purge buys more than money can, and — the
honest part — that a state far enough gone **cannot be saved by either alone.**
The window is real; it is not a pardon.

**What the world does in forty years:** 374 changes of government — 46 coups,
34 juntas consolidating into the state, 294 elections lost. Stable across which
nation you play. And an election never changes the constitution while a coup
always does, which the check asserts over every change in the history.

`pnpm check` is now **264 checks, all green**, in 169s. Determinism covers it
(the digest carries every regime and the date it took power) and so does
save/load — the reload re-feeds the override BEFORE the recompute, because a
campaign that reloads without it prices a junta's economy as the republic it
overthrew.

**Ceiling**, named in `sim/regime`: full civil war needs `sim/war` to accept a
belligerent that is a set of PROVINCES; foreign-funded coups need Ch.19's covert
channel; PROMOTIONS as a third lever needs Ch.13's Military Officers class; and
an AI government under a plot cannot defend itself, because it has no modelled
treasury to spend from — so every AI plot that starts, succeeds.

## DONE (2026-08-28) — the peace process: a ceasefire is not a treaty
"Wars do not end with a single handshake." They did here. `makePeace` was one
function that decided the border, the bill, the grudge and the truce in a single
instant, and `agreeCeasefire` — the only way a player could stop a war at all —
went straight through it. A ceasefire WAS the peace. `config/peace.ts` +
`sim/peace.ts` (pure) + the pipeline in `diplomacyStore`, the **peace process**
block under each of the player's wars, and a section in the briefing.

**The change that gives the chapter teeth is GDD 28.8's FROZEN CONFLICT.**
Before it, two exhausted armies produced a clean, settled, permanent peace for
free — which made every other part of Ch.28 optional. Now a war nobody
negotiated *stops* rather than *settles*: no thaw, both sides keep the claim
they started with, a truce a quarter as long, and a standing tension modifier.
Measured over the same war: settled peace leaves the two at −37 opinion and an
eleven-year truce; frozen leaves them at −61 and two and a half years.

    1 CONTACT        who opens talks, and how, without looking beaten
    – (humanitarian pause — blocked; see the ceiling)
    3 CEASEFIRE      the front FREEZES; stability decays; it can collapse
    4 FRAMEWORK      three tracks are negotiated, or they deadlock
    5 RATIFICATION   by government type — GDD 28.6, on Ch.21's legitimacy
    6 NORMALIZATION  reparations in instalments; a missed one is a breach

**GDD 28.2's channels are real, not flavour.** A neutral mediator lets both
sides accept "in principle" without admitting anything and costs nothing; an
ally relay is private; a public statement is the one that says out loud that you
want to stop, and every capital prices it. The channel then decides whether the
ceasefire is MONITORED, which halves its decay — so who carries the message
decides whether the process survives long enough to finish.

**What the table agrees is not what the front took.** This is what the tracks
exist for. A negotiated territory clause takes measurably less ground than the
line had already won; a CONCEDED one hands over everything. Conceding is the
player's lever and it is a real decision, because — GDD 28.6 — **a treaty needs
as much legitimacy as it is humiliating, plus ten.** Measured, playing Pakistan
losing a war 70–0: arguing the territory track produced a signed treaty and
**9 provinces** lost. Conceding it produced a treaty the Pakistani parliament
voted down twice, talks that collapsed, a war that resumed — and **12 provinces**
lost. Giving ground to get peace faster got a worse peace.

**Four defects, and three of them were the same defect.** Every one was a pair
of numbers that had to agree and did not, and every one produced a stage that
could never complete — invisible until a forty-year campaign was run:

1. **The ceasefire healed both parties out of wanting peace.** Exhaustion
   recovered at 2.5× while the guns were quiet, faster than the table could
   close a single track. Forty years, twelve ceasefires, **no treaties at all** —
   every one ran its stability out and collapsed back into the war it had
   paused. Fixed twice over: the recovery rate came down, and the table now runs
   on `Peace.pressure`, captured at signature. What the parties negotiate against
   is what the war has already cost and what resuming it would cost again, and a
   quiet month undoes neither.
2. **Talks opened at exhaustion 0.25 and the table needed 0.30.** Every
   negotiation in the world opened with less leverage than it needed to move, so
   the gaps sat exactly where they started until the clock ran out.
3. **...and the leverage floor was below the moving floor**, so after nine
   passes every table quietly stopped closing anything and then reported itself
   deadlocked eight months later. Same bug, third time. Both are now asserted
   directly in the check, because a rule about two constants belongs where it
   can fail loudly.
4. **The same treaty was voted down sixty-one times.** A rejected treaty went
   back to the table, the delegation conceded the same track that had just sunk
   it, and it was rejected again. A parliament saying no is INFORMATION: a side
   whose vote fails now concedes nothing further, and after two failures the
   process itself has failed and the talks end.

**And one thing that was subtler.** Ratification was judging a wartime
government at the lowest ebb the war had driven it to — India sat at legitimacy
4 and its parliament could not ratify anything at all, so a country that had
fought hard enough to want peace was too weak to sign one. Legitimacy is now
published NET of the war being ended. A war-weary public does not punish a
government for ending the war; GDD 28.6 says what they punish is a settlement
seen as insufficient, and that is `humiliation`, which is measured on the terms.

The humiliation scale needed the same correction. Read absolutely, a treaty
ending a war lost 80–0 at the front scored 0.68 and no parliament on earth could
carry it — the model was refusing to let a country that had lost a war sign a
peace. It is now measured against what the war itself had already decided: a
country that lost expects to lose the peace, and what it will not swallow is a
settlement worse than the fighting justified.

**Stability follows the chapter's own sentence.** GDD 6.3 says a ceasefire
decays "each day the underlying grievances remain UNRESOLVED", so the rate is
scaled by how much is still open. A negotiation that is settling its tracks
slows its own clock and a deadlocked one runs at full rate and dies. That
replaced a flat rate plus a lump credit, under which the stability clock and the
negotiation clock were the same length and the outcome came down to rounding.

**Ch.21 pays off twice here**, which is the argument for having built it first:
ratification is decided by governance type on real legitimacy, and GDD 28.8's
REGIME COLLAPSE ENDING is four lines — a new government sues for peace in every
war it inherits, because the government that did not start the war is not the
one that has to be seen winning it.

`pnpm check` is **PASS**, including a section that proves a war left alone
freezes and keeps its claims, that every shipped stage is reachable, that the
line of contact does not move under a ceasefire, that arguing a track keeps
provinces conceding it hands over, and that no parliament ratifies an
unconditional surrender while a junta signs it by decree.

**Ceiling**, named in `config/peace`: GDD 28.3's HUMANITARIAN PAUSE is skipped,
not forgotten — all four of its mechanisms (prisoner exchange, humanitarian
corridors, medical resupply, body repatriation) act on captured UNITS or on
civilian POPs in a named province, and this simulation has neither. Same for the
SECURITY GUARANTEES track (DMZs and force caps need deployable forces to
exclude) and the PRISONERS track. GDD 28.8's great-power imposed settlement
needs the WWPI. The pipeline is shaped to take all of them.

## DONE (2026-08-28) — bilateral trade: who needs whom
The world had a MARKET but no TRADE. `sim/market` priced what every nation digs
up and what it burns and swung its terms of trade accordingly — against an
anonymous world. Nobody traded with anybody in particular, which left a hole
exactly where GDD Ch.11 says the game is: civilian trade "creates the dependency
webs that define **who can sanction whom, who needs whom, and where the real
leverage lies**." `config/trade.ts` + `sim/trade.ts` (pure) + `sim/tradeView.ts`,
the **Trade** block on the Statecraft overview, and a monthly pass.

**Three separate systems were guessing, and one of them said so in a comment.**
`economyStore.tradeMultFor` priced a sanction by the partner's GDP relative to
ours; `sim/dialogue.compliance` wrote "there is no bilateral trade model yet
(GDD Ch.11)"; the Trade Network panel listed TRADE treaties, which is paperwork
rather than commerce — America's largest partner is Canada whether or not either
has signed anything.

**A GRAVITY MODEL**, which is the standard empirical model of bilateral trade
and needed no data this game did not already hold: what each nation sells
(`resourceTotals` at today's prices), what it needs (`market.intensity` against
its GDP), and how far apart they are (`reachBetween`, off population-weighted
centroids). Supply is ALLOCATED, never invented — each seller's output is
divided among buyers in proportion to their pull, so the world's sales equal the
world's purchases exactly, the same identity `marketScale` already leans on. The
check asserts it to one part in a million.

    USA   CAN 30%  MEX 9%  DEU 6%  BRA 6%  CHN 6%
    DEU   USA 22%  FRA 12%  GBR 12%  ITA 9%  NLD 4%
    JPN   CHN 49%  KOR 17%  USA 7%
    RUS   CHN 36%  IND 8%  KAZ 7%
    CAN   USA 92%

**The number the chapter is about is DEPENDENCY, and it is DIRECTED.** Canada
takes 94% of its imports from the United States; the United States takes 22% of
its own from Canada. A small state can depend utterly on a large one that barely
notices it, and the old proxy — relative GDP — could not express that at all.
Measured for the United States, the old weight made China 66.7% as important as
the entire American economy and Canada 8.1%; trade puts Canada at 30% of
American commerce and China at 5.7%. Sanctioning a country you have never traded
with used to cost exactly what losing your largest supplier costs.

**That substitution retires a named approximation.** GDD 6.2's compliance
calculation now has four of its five inputs exactly as the chapter writes them —
DEPENDENCY reads the share of the target's imports the issuer supplies, which is
precisely what the issuer could cut off. Only PRIDE remains approximated, and it
waits on Ch.22.

**TARIFFS**, with a revenue curve the player can miss in both directions. Trade
falls faster than the rate rises (import-demand elasticity above 1), so revenue
peaks at 25% and falls after — and the world answers: a tariff is met with a
tariff at 80% of what was levied, but only where there is something to answer
with. A duty on a partner who buys nothing from you is a gesture nobody responds
to.

**Three defects, and two are the same defect this codebase keeps finding:**

1. **The revenue-maximising tariff sat outside the band.** At elasticity 1.4 the
   peak is at 35.7% and the ceiling was 35%, so "set it as high as it goes" was
   always right and a lever sold as a revenue lever had one useful setting. The
   self-check caught it before the slice shipped — the same class of bug as
   Ch.28's three mismatched thresholds, and now checked the same way.
2. **A manufacturing economy looked like a pure importer.** Commodity trade
   alone had Germany selling $16B and buying $268B, because the model only
   traded what a country DIGS UP. True of commodities, false of trade, and false
   exactly where the chapter cares: GDD 11.3 puts telecoms equipment,
   satellites, reactors and machine tools at the centre of the dependency web,
   and none of them come out of the ground. A fifth flow with no deposits behind
   it — supplied in proportion to output AND development, demanded in proportion
   to output — put Germany's largest partners where they belong (USA, France,
   Britain, Italy) and took its exports to $620B.
3. **The matrix rebuilt several times a game-day**, at 35ms each, putting the
   95th-percentile day at 61.9ms against a 16.7ms frame. Keying it on every
   treaty, sanction and war was also the wrong MODEL, not merely the expensive
   one: trade patterns do not re-form on the day a sanction is announced, they
   re-form over months. The revision now turns on the monthly pass and on a
   tariff — the player sets one and has to see what it did — and nothing else.

**And one gap worth naming**: `ACTING_POWERS` comes from `blocs.json`, so a
nation in no bloc is absent from it — Nigeria is playable and had no trade
whatsoever until the player was added to the trading set explicitly. It now
trades $146B when played.

**Ceiling**, named in `config/trade`: this is trade in aggregate value across
five categories, not GDD 11.1–11.3's commodity list. Wheat, fertiliser, LNG and
lithography machines are one number here. Every one of the chapter's
per-commodity effects needs a system that does not exist — "import shock → POP
food access → ASoL → militancy" is Ch.13, fertiliser's yield multiplier is
Ch.14's industry chain, pipeline-locked gas contracts are Ch.18's supply lines.
What ships here is the layer all three would sit on. The trading set is also the
~103 powers plus the player rather than all 195 sovereigns: widening it takes the
rebuild from 35ms to ~150ms to move numbers nothing reads.

## DONE (2026-09-30) — the check suite was red, and three of the reasons were real
A month of work sat uncommitted and `pnpm check` failed 3 of 317. All green now
(325/325), and the suite runs in 132s instead of 181s.

1. **The gravity model had no home market.** The diagonal was skipped, so a
   nation could not sell to itself: America had to IMPORT its entire food demand
   while exporting its entire harvest, and the balancing (IPF, added to fix a
   supply shortfall) filled that phantom hole from whoever had spare. Brazil
   came out as a $584B US partner and China outranked Canada. Structural
   gravity models include internal trade for exactly this reason; home is now
   in the fit at `minReach` with every institution at once, and dropped from
   what is reported. **No new constant.** US → Canada, Brazil, Mexico; Germany →
   France, Britain, Italy; Japan → China, Korea.
2. **A dropped frame every thirty days.** The monthly trade rebuild asked
   `barrierBetween` (store reads, string keys) per pair PER CATEGORY — 53k
   calls, 45ms. Per-pair factors are now hoisted, and only the pairs that have
   a sanction, war, severance or tariff are asked at all (`obstructed()`), since
   almost every pair passes freely. Now ~2ms; p95 back under the frame.
3. **IMF conditionality never reached the classes.** `setAusterity` was
   imported by economyStore and never called; the ledger now sets it where the
   flag is decided.

Also: the population memo is dropped at campaign start (a new campaign on the
same game-day was served the last one's classes); the dev-boot self-checks ran
before world.json loaded, so four of them always failed in the console — they
now wait for the world; officer loyalty rendered as `33.85219783572662`.
`pnpm check --only <text>` runs matching sections.

## DONE (2026-09-30) — the classes (GDD Ch.13): who is angry, and why
`sim/pops.ts` + `config/pops.ts` + `sim/popsView.ts`. Eight classes, their
shares a function of development, each with an EXPECTED standard of living
(ESoL) and the one it actually gets (ASoL, development × how much of it the
class captures). Militancy is the gap plus GDD 13.1's sensitivities: a supply
shock, extraction, austerity, war weariness, a war going badly, a purge,
governance. **No POP store** — classes are DERIVED from the nation each day,
like unrest and legitimacy, so they cannot drift from the world. Memoised per
nation per game-day, because unrest, the coup model and the ledger all ask.

What they DO:
- **Clout** is keyed on the constitution: a republic answers to voters, a
  junta to officers and oligarchs. The same furious officer corps threatens a
  junta and barely moves a republic; hungry workers are the reverse.
- **Elections and coups** read it — the vote is swung by clout-weighted
  militancy, coup pressure by the officers'.
- **Strikes** — the labourers' militancy walks GDD 21's ladder (protest 40,
  strike 60, insurgency 75) and costs the state revenue (−5% → −22%).
- **Province unrest** inherits only the EXCESS above a floor, so an ordinary
  country adds nothing and a food shock or a purge becomes visible.

The player sees it: **Statecraft > Overview > The People** lists the classes by
how much they count under this government, each with its share, its anger and
its stage; hover says what they care about and what they expect vs get. The
briefing names the angriest class once it is on the ladder.

Measured: at campaign start 5 of 103 powers have a class in the streets, all of
them fragile states (Sudan, Afghanistan, Yemen, Myanmar, Eritrea), and the
check proves every one is poorer than the median power.

**The validation case is met — by two routes (owner's call: "a mixture of both").**
GDD Phase 3: "drop food imports → militancy rises within 3 months → strike
fires above threshold". Trade now keeps its books per CATEGORY
(`importShock`, `foodSuppliers`, `goodsShock` in `sim/trade`), and an import
shock reaches the classes two ways:

- **Food is hunger** (`sensitivity.foodShock`): the share of the nation's food
  that did not arrive — imports lost × the share of food that is imported. An
  embargo cannot take a harvest the country grows itself: Brazil imports 2% of
  its food and a total embargo leaves it short of the strike line.
- **Everything else is a lower standard of living**: lost fuel, materials and
  manufactures cut ASoL by the NON-food share of a class's spending — Engel's
  law, anchored on measured food shares (USDA ERS: Nigeria 59%, the US 6.7%)
  placed at the ASoL this model gives each (20.5 and 86.7, measured). Hunger
  bites the poor; missing goods bite the comfortable.

Every food supplier embargoing Egypt: labourers strike within the quarter and
revenue falls. Japan, Saudi Arabia, Germany strike too; Nigeria (43% of its
food shock) only protests. **Ceiling**: food reliance comes from deposit data,
which understates farming in industrial economies — Germany reads as 98%
import-reliant. The fix is the same ETL pass as market.ts's resource index.

## DONE (2026-09-30) — intelligence, slice 1: who can see whom (GDD Ch.19)
`config/intelligence.ts`, `sim/intelligence.ts` (pure), `sim/intelView.ts`
(live). Three disciplines — **signals** (what they say), **imagery** (what
they do), **agents** (what they intend) — each a view of one state by another,
0..1. No store: derived from the defence budget, development, the
constitution, distance and who has cut ties, like unrest and legitimacy.

- **A contest, logistic in the log of the budgets.** The linear ratio made the
  largest service omniscient (the US heard 100% of anyone small; Taiwan had 7%
  warning of a Chinese invasion). One decade of budget advantage = one unit of
  log-odds, the same shape the war model uses for power.
- **Money does not walk an agent into Pyongyang.** Agents coverage is
  MULTIPLIED by how open the target is (ELECTORAL 1 / HYBRID 0.6 / CLOSED
  0.25), not outspent. US→North Korea agents: 6%.
- **Satellites are a fact, not a budget**: 15 states fly their own; everyone
  else buys commercial imagery at half.
- **Allies share** at 70% — a military bloc or an ALLIANCE treaty. Estonia sees
  Russia through NATO.
- **Severing ties expels the station.** War alone does not: the agents a war
  strands behind the lines are what the wartime backchannel runs through.
  Counting war as closure left the backchannel unreachable in the only
  situation it exists for.
- Intelligence spend = 11.6% of defence, the US NIP+MIP ratio — the one state
  that publishes both; named as the stand-in it is.

**What it is worth:**
1. **Surprise attack (the Strategic Warning Index).** When a war is declared the
   defender's warning — imagery OR signals catching the build-up — is recorded
   as `war.ready`. An unwarned defender fights without its home-ground edge
   until it has mobilised (`WAR_RULES.mobilisationDays`, 30). The player's war
   dispatch says whether we saw it coming. Taiwan vs China: 30% warning.
2. **The backchannel (GDD 28.2).** Agents deeper than 40 (the chapter's
   number) inside the enemy's government open a deniable `BACKCHANNEL` peace
   contact, ranked after a mediator and an ally relay and ahead of a public
   statement. China→Taiwan 59 deep; Taiwan→China 5.
3. **The Intelligence Coverage overlay is live** (was a placeholder), and every
   foreign province's panel has a "What we can see" card: the three
   disciplines, the warning each side would get of the other, and how far our
   agents are from a backchannel.

**Measured and named — surprise is worth little yet.** Losing the defender's
edge for a month moves a front by ~1 point over 180 days: the front moves by
the LOG of the power ratio and ×1.6 is small in log terms. That is honest to
this war model — the Hardware Registry counts active forces only, and the
reserves a surprise actually catches unmobilised do not exist in it. Not
inflated to look dramatic.

**Ceilings** (slice 2): the covert-operations menu (sabotage, disinformation,
election interference, funding insurgents, foreign-funded coups — Ch.21),
EXPOSURE of an operation or an intercepted backchannel, coup DETECTION by the
home service (GDD 26.6), the player directing an intelligence budget, and the
AI weighing surprise when it picks a war. Also found: `scripts/` is outside
`tsc`'s `include`, so the check suite is only type-checked by the bundler.

## DONE (2026-09-30) — intelligence, slice 2: covert operations (GDD 19.1)
`config/covert.ts`, `sim/covert.ts` (pure), `store/covertStore.ts`. Four
operations, each a push on a system the target already has:

| Operation | Acts through | Caught by |
|---|---|---|
| Disinformation | the classes (agitation, intelligentsia first) + legitimacy | their signals |
| Election interference | the incumbent's margin at the next vote | their signals |
| Fund insurgents | province unrest ×(1 + 10–40%) — the chapter's own range | counter-intelligence |
| Fund a coup | officers' loyalty → coup pressure | counter-intelligence |

**Exposure is a clock, not a die roll.** Their services build evidence daily at
(their view of us ÷ the tier's days); blown at 1. So the panel says BEFORE
launch "caught in ~N days" or "not caught in its run" — and the check proves
an operation is blown on the day the panel said. Blown: their opinion (−20 to
−60 by tier), everyone's (−2 to −10), and a casus belli.

**Found by measuring: catching agents is counter-intelligence AT HOME.** The
first version used the target's spies abroad, so Russia caught a US-funded coup
in Moscow only as well as it could spy in Washington — never. Now: their
budget at home ÷ their permeability against ours — a police state that foreign
agents cannot walk into is one that watches everyone. US coup in Russia: caught
in ~106 days of a 180-day run. In Nigeria: never.

**A coup needs a crisis.** GDD 21.1's formula multiplies the loyalty deficit by
economic stress, and it holds: in a calm economy no amount of money moves the
barracks (0 of 103 tipped); add a fiscal crisis and funding tips 31. A
government that takes office on our unexposed money — a coup, or a vote we
swung — starts +45 / +25 toward us. The check swings a real first-year
election and sees it.

The backchannel's "high intercept risk" is now real: it is offered only while
their counter-intelligence sees us less well than our agents see them.

Also fixed: **starting a new game did not reset the regime store** — a second
campaign inherited the first one's coups, plots and purges. The checks reset
it, which is why they never saw it. Determinism and save/load now both run
with operations live.

**Ceilings** (named in `config/covert.ts`): industrial sabotage and cyber
attacks need an AI economy that can be DAMAGED (it is derived, not held);
technology theft needs R&D; assassination needs named figures. The AI does not
run operations yet, and coup DETECTION by the player's own service (GDD 26.6)
is still always-on.

## DONE (2026-09-30) — the AI's covert hand (GDD 19.1)
`sim/aiCovert.ts`. Every power with a foreign policy now runs operations,
decided on the same think as its diplomacy: **motive** (the target is in its
HOSTILE band, never a bloc-mate, never a government it is in peace talks
with), **opportunity** (each operation only where it can work — a vote the
money would actually turn, rebels already in the field, a barracks the money
would actually move; disinformation the cheap default), **risk** (it will not
launch what it expects to be caught doing — but it judges the target's
counter-intelligence only as well as it can SEE the target, so a blind service
misjudges and is caught), and **budget** (live operations ≤ 25% of the
service). Deterministic: misjudgement is a function of coverage, not a roll.

Six years of a US campaign: ~120 operations live at any time, concentrated
where the real enmities are (Armenia/Azerbaijan, Iran/Israel, India/Pakistan,
Russia/Ukraine, Taiwan/China). Operations against the PLAYER are hidden until
their services grow suspicious (evidence ≥ 50%: "Our services suspect a
foreign operation", no name), then exposure names the culprit. The blind are
caught more often than the sighted — a check.

**Four things measuring changed:**
1. **The AI was conducting the player's diplomacy.** Nothing excluded the
   player's own nation from the AI loop: a ten-year US campaign signed trade
   deals, sanctioned China and DECLARED WAR ON CUBA in the player's name — 124
   moves. Pre-existing; now checked. (The peace check had been passing partly
   because the AI was improving India's relations with Pakistan for it.)
2. **Insurgency funding was the wrong quantity.** Applied to province unrest,
   it tipped every simmering province: breakaways went 82 → 862 in two years.
   The GDD says "boosts rebel STRENGTH", and the politics model has exactly
   that on every breakaway — funding now makes a revolt grow faster and
   suppression bite less, by the chapter's 10–40%. It sustains a revolt; it does
   not start one, and it can only be run where one exists.
3. **Exposure turned the whole world, and that was a feedback loop.** Every
   capital's opinion of the culprit dropped → dozens of states entered its
   hostile band → they ran operations → were exposed → … Live operations
   doubled and 20 years of history took 4× as long. Exposure is now felt by
   the victim and its ALLIES, and the world settles again.
4. **Evidence is closed form.** It grows in a straight line between monthly
   re-measurements, so a hundred operations no longer rewrite and persist the
   store every game-day. A game-day fits in a frame again.

Cost, named: the check suite runs ~182s against ~131s before — ~120 live
operations and rebels that hold out longer are real work, not overhead.

## DONE (2026-09-30) — coup detection: our service finds the plot (GDD 26.6)
The player used to be told the day a plot began. Now the HOME SERVICE has to
find it: the same counter-intelligence contest, against the officers. Their
secrecy and the service's watching both scale with the defence budget, so
what decides it is the constitution — a police state watches its barracks
(0.65), a republic less (0.5). A plot is seen after `plotDays × (1 − watch)`.

**Owner's call: never too late.** A domestic plot is always seen with at least
half its run to spare. A plot a foreign service is PAYING for (sim/covert) has
that service's tradecraft and hides longer — "Foreign money is behind it" —
but is never seen later than GDD 26.6's own example, 48 hours out
(`REGIME.coup.minWarningDays`). An unseen plot is invisible to the dashboard
and the briefing, and one that dissolves before it is found is never
mentioned. Save v2 counts a plot already under way as seen.

**Performance, to get headroom back.** The frame budget had drifted to the edge
(p95 17–19ms on a busy machine). The regime pass built every government's
facts twice (once to decide, once to publish legitimacy for ratification);
the trade rebuild recomputed all ten thousand pair pulls whenever any trade
treaty was signed (now: distance and blocs cached, treaties applied on top)
and summed columns by striding down them (now row-major); and the covert
store persisted its whole list every day to record a clock. p95 is now
14.5–15.2ms.

## DONE (2026-09-30) — the nuclear lifecycle, slice 1: the programme (GDD Ch.17)
`config/nuclear.ts`, `sim/nuclear.ts` (pure), `store/nuclearStore.ts`. Five
stages, each louder than the last — enrichment (heard by signals), weaponisation
(a permanent imagery signature), delivery (test launches), the first test (every
seismograph on earth), deterrence (4–6 deliverable warheads). About ten years at
the standard pace (between South Africa's five and Pakistan's twenty), 1% of GDP
a year, and it needs uranium in the ground.

**Who knows is computed, never stored.** Each stage's signature runs on the
same evidence clock as covert operations: an observer learns of it
`signatureDays / coverage` after it began. The world answers as it learns:
opinion at every stage; sanctions at weaponisation from anyone already cool;
at delivery, grounds for a pre-emptive strike for every nuclear power that has
SEEN the missiles (North Korea, blind to Iran, has none), and an ultimatum to the
player from the strongest; at the test, an embargo from every power that is not
an ally — and for the player, "credit collapse" to CCC while it stands. Allies
grumble at half weight and do not punish. The finished arsenal feeds the war
model's deterrence.

Measured: Iran (seeded mid-enrichment, known everywhere from the start) reaches
weaponisation in year one, draws sanctions from 57 powers, tests at year 5.8 and
is embargoed by 101; a deterrent a year later. Turkey as the player is first
noticed at day 623; the ultimatum arrives within days of its first missile test
(from the United States — its own NATO ally, so defying it calls a bluff); the
test brings 71 embargoes, NATO excepted.

The player's Forces tab carries the programme (begin, halt/resume, stage, years
to go, cost); every foreign province's intelligence card shows their programme
AS FAR AS OUR SERVICES KNOW — an undetected one does not appear.

**Ceilings**: first use (Phase 5 intervention, allied mobilisation, the 20–40%
collapse in world trade, fallout on province nodes) is slice 2. No AI power
STARTS a programme — Iran's is seeded; a motive model for beginning one is its
own slice. Stage timings are uniform: a richer state is not faster yet.

## DONE (2026-10-01) — the nuclear lifecycle, slice 2: first use (GDD Ch.17)
`config/nuclear.ts` `FIRST_USE`, `sim/nuclear.ts` (strike targets, `strikeWar`,
pure), `sim/nuclearChannel.ts` (fallout + world-trade curves), `nuclearStore.strike`.
Two kinds, from each war on the Forces tab, two clicks to fire: **tactical**
(3 warheads on the 3 enemy provinces nearest us — the front swings 25 our way)
and **a strike on a city** (1 warhead on their capital, +0.35 to their
exhaustion). GDD 17's "any first use, even tactical, immediately triggers":

- **Intervention** — every sovereign power that is not our ally joins the war
  against us (the GDD names no "Phase 5" of intervention; read as escalation
  rung L5). One dispatch, not a hundred. Opinion −80 everywhere, −40 from allies.
- **Deterrents answer** — the victim strikes back in kind if it can; if not, the
  strongest nuclear power whose umbrella covers it does ("Nuclear umbrella
  invoked"). A retaliation is not first use, so the world does not turn on it.
- **World trade falls** 20% (tactical) / 40% (city), back in two years (2009's
  collapse and recovery). Feeds our trade revenue.
- **Fallout** — unrest on every province hit (20 / 45 points; 45 is above
  conquest's 34), fading over 30 years (caesium-137's half-life). Shown on the
  province card. Casualties: 2% / 25% of the province (Hiroshima, scaled down).
- Warheads are spent (`forcesOf` subtracts them); a strike on us scars our GDP
  by the share of our people it killed.

Measured: India's tactical strike on Pakistan → 101 nations join, Pakistan
answers in kind (the front ends where it began, both sides tired), world trade
−20%, struck provinces 44/50/67 → 64/70/87 unrest. Russia on Tallinn → the
United States answers for Estonia on Moscow; Russia's scar 1 → 0.974. The US on
Cuba → nobody answers, but the world still goes to war.

**Ceilings**: only the player fires first — when an AI state would cross the
line needs a doctrine model. A province's POPULATION is not reduced by the dead
(world data is never rewritten; the card says "1.9M dead" over an unchanged
7.7M). AI economies have no scar, so the trade fall and the dead hurt AI states
only through war exhaustion. No fallout overlay on the map yet. The GDD 4.1
"nuclear shadow" escalation brake (MAD probability > 15%) is not built.

## DONE (2026-10-01) — the nuclear lifecycle, slice 3: the AI's doctrine (GDD Ch.17, 4.1)
`config/nuclear.ts` `DOCTRINE`, `sim/nuclear.ts` (`facingDefeat`, `projectedLoser`,
`answererFor`), `nuclearStore` `doctrinePass`. An AI state fires first only when
**all** hold, and no number in the rule is invented:
- **The war is taking its land** — the front is past `TERRITORY.minFront`, the
  line past which a peace transfers provinces (Pakistan's "spatial threshold").
- **It will lose** — the war model itself, run forward to its end, says so.
- **Nobody can answer in kind** — GDD 4.1's nuclear shadow. The model's
  retaliation is certain, so the 15% brake is crossed by any answerer: the enemy
  with warheads, or a nuclear power whose umbrella covers it (in the war or not).
- **The player is warned first** — an ultimatum (`HALT_ADVANCE`): comply and a
  ceasefire freezes the front; refuse, or let it lapse, and they fire.
Once per war; tactical if it has 3 warheads, a city if fewer. The world's answer
is slice 2's, aimed at the AI striker — and the player is never drafted into
the intervention (that was a bug slice 2 shipped with: the player's foreign
policy is the player's).

**Measuring it found three defects, all fixed:**
1. **North Korea nuked Japan and Korea in every campaign** (year ~0.8): the US
   bilateral treaties were missing from the world, so no umbrella. Now seeded
   (`blocs.json` `defencePacts`: US–Korea, Japan, Philippines, Australia) —
   which also retires `config/coalition`'s old ponytail note: the US is now
   bound to defend them in any war.
2. **A first use cost ~1s**: 101 one-by-one `joinWar`s. Now one write
   (`diplomacyStore.intervene`); a strike costs 5–9ms.
3. **~650 treaties in 8 years**: each joiner owed gratitude to every other
   joiner. Now gratitude goes to the victim only.

Measured: across every campaign the suite plays, the doctrine fires once — Iran
(nuclear by then), losing to Saudi Arabia at year 12 of the 20-year world run.
Pakistan losing to India never fires (India answers); Russia losing ground to a
seven-power coalition never fires (that war ends at a table, not in defeat).

**Ceilings**: no doctrine for a SECOND strike in the same war. The warning is
the player's only; an AI enemy gets none. No AI power starts a programme.

## DONE (2026-10-01) — the nuclear lifecycle, slice 4: why a state builds one (GDD Ch.17)
`nuclearStore` `considerProgramme` / `motivePass`, `sim/nuclear.underUmbrella`,
`sim/diplomacy.isRival`. Sagan's SECURITY model, as events rather than a score —
no constants at all:
- **Defeat** — it loses provinces in a peace to a nuclear-armed state
  (Pakistan, Multan, January 1972).
- **A rival's bomb** — its services learn a RIVAL has tested: a rivalry on the
  record (`blocs.json`, 37 pairs) or a state it is at war with.
- **Stopped by** a nuclear power bound to defend it (why Japan, Korea, Germany
  never built), no uranium of its own, or not being sovereign. Never the player.
A programme begins in silence; the world hears it on the evidence clock.

**Measuring it found three defects:**
1. **A proliferation cascade** — triggering on HOSTILE stance had 27 states,
   Mexico to New Zealand, answer Iran's test: the programme's own answer turns
   the world hostile. Now rivals only. ~4 programmes a campaign: Taiwan, Syria
   and Cuba after losing land (y1–1.2), Saudi Arabia at Iran's test (y5.8).
2. **The nuclear tick cost ~2.9ms a day** with five programmes: a hundred
   services asked about each daily. Coverage is memoised per game-month (it
   moves over years) and the doctrine asks the cheap MAD brake before running
   a war forward. Now ~1ms.
3. **Every diplomatic mutation rebuilt the player's ledger** — a coalition of
   thirty joining one war, thirty rebuilds (~500ms). The economy bridge now
   rebuilds only when something the ledger reads changed. The Saudi 8-year
   campaign: 46s → 29s, worst day 544ms → 372ms.

**Open**: `pnpm check`'s frame-budget check (p95 < 16.7ms) fails on this machine
today at the PREVIOUS commit too (A/B, three pairs: baseline 22.6/20.7/21.5ms,
this slice 20.9/18.5/19.2ms). The machine is slower than when it last passed
(full suite 402s vs 194s). Not loosened; re-run on a quiet machine.

**Ceilings**: Sagan's other two motives — domestic politics and prestige — are
not modelled, nor is giving a programme up short of an ultimatum (South Africa,
Libya). An AI programme meets no ultimatum at the missiles (the player's only).

## DONE (2026-10-01) — the fallout overlay (GDD Ch.17)
A 15th map view, **NUC** (`config/overlays.ts` `fallout`): every province a
warhead has landed on glows from ash to orange by how much of the fallout is
still felt (`falloutUnrestAt` against a fresh city strike), cooling over the
thirty years it fades; everything untouched sits dark. Recolours live when a
warhead lands while the view is up (`GlobeScene` binds `nuclearStore.fallout`).
Checked: dark before a strike, burning after, cooler at twenty years, gone at
thirty.

**Ceilings**: a city strike lands on the capital's own district, which is small
at world zoom. Decay shows when the view is re-opened, not month by month while
it is up. Fallout does not drift downwind to neighbouring provinces.

## DONE (2026-10-01) — the nuclear lifecycle, slice 5: the way back (GDD Ch.17, 6.2)
`sim/nuclear.motiveGone`, `nuclearStore` `reviewMotives` / `pressure` /
`demandHalt`, the intelligence card's "Demand they dismantle it". A programme
now keeps WHY it began (`motives`: a defeat by X, or X's bomb), and ends when
the reason does — reviewed monthly, only before a test:
- **An umbrella arrives** — an alliance with a nuclear power (South Korea, 1975).
- **The land comes back**, or the claim to it expires.
- **The rival stands down** — no programme, no weapon, no war between them
  (Argentina and Brazil, 1990).

**Pressure**: an ultimatum to dismantle, answered on GDD 6.2's compliance
formula — comply: dismantled; negotiate: frozen (it keeps what it built);
defy: the issuer gains grounds for war. The player issues it from a foreign
province's intelligence card (once per ~4 ultimatum-lengths per target). AI
powers issue it at the missiles — the candidate most likely to be OBEYED, and
only if it expects to be, the dialogue engine's rule for every ultimatum.

**What measuring showed:**
- **Under the GDD's own formula, nobody complies.** Every pair probed scores
  ≤0.48 against a 0.7 bar (the cost term is −0.15 at full price). An ultimatum
  buys a FREEZE at best — the United States gets one from Iran (0.40), Syria
  (0.41) and Cuba (0.48); Saudi Arabia and Taiwan defy everyone. Dismantling is
  what a motive going away does. The weights were not retuned to manufacture a
  Libya; the formula does not count sanctions already suffered, which is the
  missing term.
- **The issuer was being picked by the alphabet**: the first cut chose the
  strongest deterrent, and Russia and the United States both sit at its
  ceiling.

**Ceilings**: a frozen programme never thaws; a tested state never disarms
(South Africa); Sagan's domestic and prestige motives are absent; a seeded
programme (Iran's) has no motive to lose.

## DONE (2026-10-01) — compliance: a sanction is leverage, not a loss of it (GDD 6.2)
`sim/trade.holdOn`, `sim/tradeView.withheldBy`, `DiplomacyView.withheldBy`.
**The defect**: a sanction shrinks the very trade `dependencyOn` measures, so the
harder a state was sanctioned, the LESS leverage the formula said its
sanctioner held. Measured: an American embargo moved Iran from "negotiate"
(0.401) to "defy" (0.393); Cuba 0.483 → 0.419.

**The fix, with no new constant**: the dependency term now reads the issuer's
hold on the target's WOULD-BE imports — what the issuer supplies plus what its
camp (pact partners, treaty allies) withholds, against what the target would
import with those sanctions lifted. The gravity model applies its barriers after
the flows balance, so the flow that would come back is the flow there is divided
by its barrier: derived, and monotone — a sanction can only raise it. With no
sanctions it is the old dependency exactly. Embargoed by the issuer's camp:
Iran 0.401 → 0.446, Syria 0.407 → 0.455, Cuba 0.483 → 0.507, Saudi Arabia
0.349 → 0.393 (still just defies), Taiwan unmoved (its holdouts are outside
China's camp).

**Recorded, not fixed — the GDD's ceiling**: with every lever maxed, a demand
costing 1 (land, or a programme) scores 0.35 + 0.2 + 0.2 − 0.15 = **0.60** against
a **0.70** comply bar; tribute tops out at 0.68. No state can be made to give up
land or a programme under GDD 6.2 as written. A check states it. Changing it is
a GDD decision (the bar, or the cost weight), not a tuning one.

## DONE (2026-10-01) — the arms market, slice 1 (GDD Ch.09)
`config/arms.ts`, `sim/arms.ts` (pure), `sim/armsChannel.ts`, `store/armsStore.ts`,
Forces tab "Arms Procurement". A contract is money for EQUIPMENT STOCK in one
domain at the SELLER's generation — the Hardware Registry's own terms
(`$ × genQuality / 1e9`, worn out over the 25-year service life, no domestic
price edge). That is the case for buying abroad: newer hardware per dollar.
- **Sellers**: SIPRI's ten largest exporters 2019–23 (data, not a rule).
- **Six categories** from 9.1's table, each with the GDD's delivery range; where
  an order lands in it is its size against the seller's yearly procurement.
- **Seller evaluation** (9.2): the stance band each category demands
  (neutral → cordial → friendly, existing bands); never to a state it
  sanctions, has cut, or fights; a buyer at war only from allies; and **no one
  arms its allies' enemies** — a recorded rival of the seller or its pact
  partners is refused (Iran: only Russia and China will sell).
- **Paid at signing, delivered when due.** Poland, $20bn of US aircraft: 13
  months, +21% air power, Gen 4.8 against its own 4.2.
- **The parts (9.3)**: a seller that sanctions, severs, fights or turns hostile
  stops them; readiness falls 5/10/15% a month by complexity (six months:
  US aircraft to 38%), and recovers when they return.

**Ceilings**: the player buys; AI states do not trade hardware yet. No
negotiation, munitions resupply or satellites; of 9.3's five EULA levers only
the parts embargo. The UI is deliberately bare (frontend will be reworked).

## DONE (2026-10-01) — the arms market, slice 2: who arms whom (GDD Ch.09)
`config/arms.ts` IMPORTERS, `sim/arms.ts` (Link, lostShare, mergeLinks),
`armsStore` web + withheld, `sim/military.importedFraction`, `sim/dialogue`
`armsHeldBy`. Forces tab lists our suppliers and the states we arm (bare).
- **The supply web is the world's**: SIPRI's largest importers 2019–23 and
  their main suppliers (26 buyers). Each is bound for its imports ($138bn world
  trade × its share) over its yearly equipment spend, capped at all of it —
  India 0.30, Pakistan, Qatar, Egypt 1.0; the US and Russia 0.
- **It adds no power** (the seeded budgets already bought it) — it says whose
  parts keep that share running. Untouched, nobody's strength moves.
- **9.3 for everyone**: a supplier that sanctions, severs, fights, turns
  hostile, or just withholds grounds its share at 10%/month (the middle of
  5–15%). Russia sanctioning a played India: −4.8% of total power in six months.
- **AI buyers re-source**: cut, they move the share to the newest-generation
  exporter that clears the tank bar and is not cutting them (India → Israel);
  the new hardware comes in at the recovery rate. The seller's lever is spent
  and the customer does not come back when the sanction lifts.
  **No alternative, no escape**: nobody else sells Pakistan tanks, so a
  Chinese parts cut costs it 30% of its force in six months.
- **The player as seller**: stop/resume the parts to any state we arm, at a
  sanction's opinion cost (−15).
- **Who arms you holds you (GDD 6.2)**: the share of the target's force on
  the issuer's camp's parts joins the dependency term. China → Pakistan
  tribute: 0.473 → 0.637. Nothing changes where no arms flow.
  **Behaviour moved (owner may veto)**: Saudi Arabia under American pressure
  to halt a programme went 0.349 (defy) → 0.431 (negotiate/freeze); the
  nuclear check now records the freeze.

**Ceilings**: AI states do not sign new contracts except to replace a
supplier; no growth of the web. Of 9.3's five levers still only the parts
(software kill, ammunition, intelligence, personnel are the next slice).
`SHOW_OK=1 pnpm check` now prints every passing check's measurement.

## DONE (2026-10-01) — GDD 6.2's ceiling, decided
Owner's call: the comply bar is **0.55**, not the GDD's 0.70. As written a
demand costing 1 (land, a programme) topped out at 0.60 and nobody could ever
be made to give one up. Now a state overmatched, alone, and dependent on the
issuer for 75% of what it cannot do without gives way.
- **The target's protectors count** in the coalition term (its pact partners
  that can reach it). Measured first: embargoed Libya and North Korea scored
  0.479 vs 0.469 — indistinguishable. With China's 1961 treaty seeded
  (`blocs.json`, the only defence treaty Beijing has), North Korea is 0.417.
- Measured: Cuba now pays the US a tribute (0.566); Ukraine still will not
  hand Russia land (0.255); no programme halt complies without that kind of
  dependency.

## DONE (2026-10-01) — the arms market, slice 3: the five levers (GDD 9.3)
`config/arms.ts` EULA, `sim/arms.ts` (leverFactor, decayRate, linkDecayRate,
readinessStep), `armsStore` levers/chosen (persist v3; slice 2's withheld
migrates to a chosen parts lever), per-domain losses through `armsChannel`.
Every figure is the GDD's, or the middle of its range:
- **Software deactivation**: the seller's Gen 4+ hardware stops, at once.
  Washington locking Saudi Arabia's: 21.1% of its air power the same day —
  exactly the American share of its force.
- **Ammunition cutoff**: nothing until the stocks run out (2 months, the
  middle of 9.1's 4–12-week resupply), then a generation down ("basic
  capability"). Japan: −9.6% of its strength.
- **Intelligence withdrawal**: −55% (40–70%) on the air arm only. Japan's air
  arm −10.8%, army and navy untouched.
- **Personnel recall**: aircraft and ships wear at their 9.3 rate with the
  parts still flowing; tanks do not. Japan, six months: 70% vs 53% for a parts
  embargo.
- **Parts embargo**: as before; with the recall too, it compounds.
- **Who pulls them**: the player, per lever per customer (Forces tab, bare),
  at a sanction's opinion cost each. A seller **at war with its customer pulls
  all five** the day the war starts (Russia on India: −10.3% that day);
  sanctioning, severed or hostile, the parts. Reconciled whenever diplomacy
  changes.
- **No escape from a kill switch by re-sourcing**: a buyer that moves its
  custom keeps the old hardware's state — locked or unarmed hardware is scrap
  to the new seller, rebuilt at 10%/month (Saudi Arabia → China, a year).

**Ceilings**: no munitions as a separate purchase, no satellites, no
negotiation (9.2 step 3); AI sellers pull levers only through war and
hostility, never as calculated coercion; reverse engineering to break a
dependency is Ch.10.

## DONE (2026-10-01) — reverse engineering, slice 1 (GDD Ch.10)
`config/reverse.ts`, `sim/reverse.ts` (pure, closed form), `armsStore` re +
revoked (persist v4). Forces tab: "Copy X's hardware" per supplier (bare).
- **Five phases, the GDD's ranges.** Where in each range is the buyer's
  defence industry (Military Assets Reference 4.1's tiers): near-full at the
  fast end, intermediate at the slow end; a basic industry cannot try. The
  prototype phase carries 10.3's 60% rebuild rate as its expectation (no
  dice). India 7.2 years, Pakistan 11.6.
- **Detection is the nuclear evidence clock**: the seller learns of a phase
  `signatureDays / coverage` after it began, in the phase's discipline. The
  GDD's risk words read off the nuclear scale (Low 540, High 90; Medium and
  Low-Medium geometric between). Suppliers watch customers closely: Russia
  caught India in 1.9 years, China caught Pakistan in 1.1.
- **Caught (10.4)**: cut off for good — all five levers, permanently — and
  accused before every arms exporter (a sanction's −15 with each). The work
  is kept and the programme goes on.
- **Done**: the copied supplier's link is gone, its contracts are the
  buyer's own, the seller's hold (and its 6.2 leverage) ends. Pakistan's force
  is whole again; China's 0.82 hold on its army is 0.
- **AI**: a state cut off with nowhere else to buy, whose industry can,
  begins one.

**Ceilings**: none of 10.1's other pathways (licensed production,
co-development, technology transfer), no IP litigation or black-market
completion, no phase 6 surpassing the original.

## DONE (2026-10-01) — the grey zone, slice 1: the ladder (GDD Ch.20)
`config/greyZone.ts`: the chapter's seven rungs with their attribution and
escalation columns, and where every existing instrument stands (tariffs 1,
sanctions 2, disinformation and election interference 3, insurgency funding
and coups 5).
- **The escalation column decides what a traced act earns.** Before, every
  exposed covert operation handed its victim a casus belli. Now:
  information warfare ("Medium") is answered one rung up — the victim
  sanctions the culprit (the 2016 anchor: sanctions and expulsions, not war);
  war by proxy ("High") still earns grounds for war; tariffs a grudge.
  Venezuela meddling in a German election: traced on day 168, sanctioned,
  no casus belli. A player victim is told the proportionate answer and
  given no grounds for war.
- **Measured on the way — deniability is real**: no service traces a US
  information operation inside its run (Russia 609 days for election
  interference, China 492); a disinformation campaign (180 days, Low-Medium
  240 at perfect coverage) can never be traced by anyone.

**Ceilings**: rungs 4 (cyber), 6 (border provocations), 7 (covert military)
have no instrument — cyber needs a damageable AI economy, provocations need
forces that move on the map, covert military needs named figures and supply
lines. AI climbing the ladder rung by rung is not modelled.

## DONE (2026-10-01) — historical memory, slice 1 (GDD Ch.22)
`config/memory.ts`, `sim/memory.ts` (pure), `sim/memoryChannel.ts`,
`store/memoryStore.ts` (`aetherion-memory`). No UI.
- **Fluid tier** is what the opinion deltas already were — nothing added.
- **Epochal tier**: permanent memories of invasions, atrocities and
  betrayals, **bound to the perpetrator's regime family** (electoral /
  hybrid / closed — the framework the game already runs on), not its name.
  Live only while that framework rules; worth a permanent −18 (the
  revanchism grievance, without its forty-year fade).
- **History is seeded** (Nazi Germany, imperial Japan, the Soviet Union, 1962,
  Cyprus, Iraq 2003, …) but **moves nothing on day one** — today's baselines
  already hold it. It moves only when a framework changes: a Germany turned
  junta loses 18 in Warsaw, Paris and Jerusalem on top of the regime's own
  cost; a Russia turned electoral gains 18 in Warsaw, and 2014/2022 go
  dormant with the framework that did them.
- **Made in the campaign**: every annexation is an INVASION (checked across
  the 20-year world); war on a state you hold an alliance, a non-aggression
  pact or a defence pact with is a BETRAYAL. They count in full.
- **GDD 6.2's pride is now epochal memory** — the old approximation (land
  lost to the issuer this campaign) is what an annexation's memory now
  carries, and history counts too: Poland's pride against Moscow, India's
  against Beijing; none against Berlin or Tokyo.

**Ceilings**: colonizations are not seeded (every colonial power is
electoral now and was at home then — the families cannot tell the
frameworks apart); no "defensive mobilisation" beyond what opinion already
drives; frameworks are three families, not ideologies.

## DONE (2026-10-01) — undeclared war, slice 1 (GDD Ch.27)
A new action, **Attack Without Declaration** (`config/diplomacy`), on the
diplomacy panel with the rest. Nothing on paper stops it — no casus belli
needed, no non-aggression pact or alliance in the way; only a peace treaty's
truce binds.
- **Unprovoked** (attacked with no standing grounds — the same test the
  declare-war gate uses): GDD 27.3's weekly bleed with every fence-sitter
  (every sovereign not fighting and not bound to the attacker). The rate is
  derived, not picked: by the first day such a war could end (45 days) the
  aggressor has lost with every bystander what a finished conquest costs
  (−14) — Paris marks Brazil down −12.2 net of decay — and it keeps going.
- **Nobody backs an unprovoked aggressor for being liked**: a friendly
  bystander sits on the fence (`globalSupport`), and the support is re-read
  every week as the bleed lands — "shrinking the coalition supporting you".
  Brazil on Argentina: 3% → 2% two months on.
- **With grounds**, an undeclared attack is only a surprise: nothing bleeds.
- **A pact broken is a betrayal** (Ch.22) — Argentina never forgets.

**Ceilings**: the AI never attacks undeclared (its menu is unchanged); no
deniability window or "border incident" statement (27.1 T+1–T+6), no
emergency channels beyond Ch.28's existing contact; 27.3's costs are the
existing war costs.

## DONE (2026-10-01) — neutral nations and peacemakers, slice 1 (GDD Ch.07)
`config/neutrality.ts`: the states that have DECLARED neutrality, with the
chapter's stance — Switzerland and Austria armed, Ireland, Malta and
Turkmenistan strict, Costa Rica benevolent (no army since 1948).
- **They never join a war**, in any coalition pass.
- **They are asked first to host.** Before, only bloc powers could mediate
  and Switzerland never could; now a declared neutral on speaking terms with
  both sides is preferred (India–Pakistan: Switzerland).
- **The host stakes its name** (Active Mediator): a signed peace earns it the
  world's +14 (the mirror of what a collapse costs the one who let it lapse);
  a collapse costs it 14 with both belligerents — "absorbs blame from both
  sides".
- **Protected status**: a war on a benevolent neutral is unprovoked whatever
  its grounds — Ch.27's weekly bleed, and no friendly bystander backs it.

**Ceilings**: strict neutrality's transit revenue, armed neutrality's budget
drain, the chapter's mediator actions (confidence-building proposals, draft
frameworks) and neutrals adjacent to a war re-assessing their stance are not
modelled; the player cannot volunteer to host.

## DONE (2026-10-01) — the war model, slice 1: the graph and the order of battle
Design: `WAR_MODEL.md` (owner's decisions: brigade/squadron/ship granularity;
the player's wars first; derived forces with generic names; icons and names,
no animation; renameable units with service records; experience and awards
EARNED, never granted; exercises, joint ones worth more).
- **Province graph** (`scripts/etl/build-adjacency.mjs` → `adjacency.bin`,
  `sim/graph`): shared border vertices in the shipped fills. 136,931 pairs,
  median six neighbours, 511 islands (they join by sea). 1.5 s to build.
- **Order of battle** (`config/units`, `sim/orbat`): brigades from land
  personnel over a 10,000 brigade slice in the US Army's mix; squadrons and
  ships from real counts for the 26 largest forces (IISS / World Air Forces
  2024, approximate), else derived at what the US pays per airframe and hull
  of its generation; SAM batteries with the air arm. US: 93 brigades, 150
  squadrons, 186 ships, 180 batteries; Russia 81/66/81. **A nation's units add
  up exactly to its power in each domain** — the map and the rest of the game
  are one force.
- **Units** (`sim/units`, `store/unitStore`): generic names ("12th Armoured
  Brigade", "No. 7 Fighter Squadron", "DDG-12"), renameable by the player
  (shown everywhere); a service record; experience computed from it — combat
  deeds up to Dupuy's +25%, drills to half that, replacements dilute it;
  awards conferrable ONLY when the record meets their criteria, once each,
  +2% morale, all capped together at +25%; exercises (a month, a twelfth of
  the unit's year), joint ones with a friendly partner count double and are
  worth an "improve relations" with it.
- **Installations** (`config/installations`, owner's request): academies raise
  brigades, air bases station and raise squadrons (a wing of three per level;
  a squadron rebases only to a base with room), naval yards build and station
  ships (ten hulls per level). Capacity grows with the airfield and port
  slots the economy already sells; every nation starts with the bases its
  forces occupy (India: 11 academies, 14 air bases, 5 yards). A raised unit
  costs what the arms market charges for that much power, with the domestic
  price edge, and takes GDD 9.1's mid delivery time — an Indian fighter
  squadron: $5.5B, two years, +1.5% air power; per $1bn, 1.51 power raised at
  home against 1.74 bought from America. The units still add up to the force.
- Forces tab: a bare Order of Battle — by domain, rename, exercise, confer,
  rebase, raise at a base, found an academy in the selected province.

**Ceilings**: no movement, combat or map icons yet (slices 2–3); ballistic,
cruise, drone and recon units are defined but not fielded (slice 7); enemy
forces are raised but do nothing; active-duty seeds make militia armies
(Switzerland: one brigade) thin.

## DONE (2026-10-01) — the war model, slice 2: brigades march
`sim/movement.ts` (A* over the province graph), `config/units` march rates,
`unitStore` move/halt/routeTo, `store/unitMarkerStore`, `GlobeScene.projectUnits`,
`features/map/UnitMarkers.tsx`.
- **A leg** is the centroid distance at the unit's march rate (wheeled ~100
  km/day, tracked ~70, with halts), times GDD 18.1's terrain where the
  chapter states it (mountains −60%, jungle/swamp −50%, armour ×2 on open
  plains), times the roads at both ends (the infrastructure slot's own +10% a
  tier). Delhi→Chennai: 24 provinces, armour 14 days, infantry 19; route found
  in 4 ms; the same order always takes the same road.
- **Where**: our own provinces and those of states bound to us (pact or
  alliance) — a Polish brigade may march into Germany; into Pakistan is an act
  of war (slice 3). Islands are unreachable by land. Squadrons and ships
  rebase, they do not march.
- **The march** advances on the daily pass; halting stops it where it stands.
- **On the map** (bare): a glyph and a name per province where our units
  stand, "N units" for a stack, a dashed line to a marching unit's
  destination. Click a marker to pick a unit (again to cycle the stack),
  click a province, "March". A campaign saved before units existed raises its
  order of battle on load. Verified in the browser on a saved Poland campaign.
- **Roles** written into `WAR_MODEL.md` (owner's request): every type's job,
  strengths and vulnerabilities — the matrix combat will run on.

**Ceilings**: markers overlap where stacks are close (no decluttering yet);
movement steps once a game-day, so markers jump rather than glide; no
movement into enemy territory or combat until slice 3.

## DONE (2026-10-01) — the war model, slice 3: battle, ground taken, the front from the map
`config/combat.ts`, `sim/combat.ts` (one day of battle, pure), `store/landWar.ts`
(the daily land-war pass), `sim/controlChannel.ts`, `unitStore` control.
- **Scope** (owner's decision): wars the player is a principal of are fought
  on the map; the enemy's order of battle is raised the day the war starts.
  AI-vs-AI wars keep the abstract front.
- **A battle** is opposing brigades in one province, one day at a time.
  Each side brings its units' share of national power (`unitPower`), shaped by
  the owner's role matrix (attack, defence, armour, anti-armour; artillery
  fires from adjacent provinces and never takes ground), GDD 18.1's terrain
  (combat width in brigades, mountain +80% defence, jungle +20%, urban −30%
  armour and +50% infantry — urban is the UN's 1,500/km² density), the
  fortification slot's +25% a tier, and the war model's defender edge.
  Losses follow Lanchester's square law, ~2% a day between equals (Dupuy).
  Armour wins in the open and bleeds in a city; a pass admits four brigades.
- **Broken** (below half strength) a brigade falls back to adjacent ground
  its side holds — or, with none, surrenders, and the kill goes on the
  record of the enemy unit that took it.
- **Ground**: an undefended province is taken by walking into it (a march
  takes empty enemy ground as it goes and halts on contact); a battle with one
  side left gives the province to the attacker or the defender has held it —
  engagements, wins, provinces taken and held go on every record.
- **The front is the map**: the share of each side's provinces the other
  holds, read through the existing settlement rule backwards (a fifth of the
  enemy held is front 100; nothing transfers below 25). The war's exhaustion,
  peace process and outcome run unchanged on it, and **the peace transfers the
  provinces actually held** (capital excepted, the usual cap).
- **The enemy defends** (minimal, until slice 8's commanders): its idle
  brigades march on ours inside its country, nearest first, six orders a day.
  Pakistan retook Umerkot; 13 brigades converged on six Indian ones that
  broke on day 31.
- **Peace** ends occupation and sends every brigade home; a march stops at
  ground it may no longer enter.
- **Replacements**: out of contact on its own ground a brigade recovers 1% a
  day — strangers to the unit, diluting its experience.
- Map: enemy brigades in red, held ground marked ⚑.

**Ceilings**: no supply or encirclement (slice 4); no AI offensives; the
enemy's allies do not field units; air, missiles and naval are not in the
battle yet; river crossings (GDD 18.1) are not detected.

## DONE (2026-10-01) — the war model, slice 4: supply and encirclement (GDD 18.2)
`config/combat` SUPPLY, `sim/supply.ts` (multi-source Dijkstra, pure),
supply in `store/landWar`.
- **Traced**, as the GDD says, over the graph back to domestic hubs: from
  the home ground still joined to the capital, through ground the side or
  an ally holds. A home pocket the enemy has closed around is cut off on its
  own soil.
- **Full** within ~150 km of that ground (a supply truck's daily round trip,
  US Army planning); **partial** beyond, down the GDD's 50–80% band to its
  floor by 300 km; a unit fights at its supply. A 1,023 km corridor into
  Pakistan: full at the border, 50% at the end.
- **Cut** (no line home): −5% fighting strength a day (16.2), and surrender
  on day 21 (18.2's "mass surrender within 21 daily ticks"). Retaking one
  province behind a corridor cut a brigade off; it surrendered on day 22.
  Encirclement needs no special case: hold the ground around a Pakistani
  brigade and it is cut.
- Markers and the order bar show "supply 60%" / "cut off N days"; the player
  is told when brigades are cut off or encircle the enemy's.
- Cost: the United States at war, its lines traced through every NATO ally:
  1.5 ms of a game-day. One search from the capital (home ground free to
  cross), cached until control or the treaties change — found in the
  measurement: the daily pass had been copying the control map whether or not
  ground changed hands, so the cache never held.

**Ceilings**: no air resupply or airlift to a pocket (slice 5); no attrition
in the partial band beyond the strength factor (the GDD names "attrition
begins" without a rate); supply is unlimited along a line, not a capacity.

## DONE (2026-10-01) — the war model, slice 5: the air war
`config/air.ts`, `sim/air.ts` (one strike, pure), `store/airWar.ts` (the
daily pass and `forecastStrike`), `unitStore.fly/ground`.
- **Missions** flown daily from a squadron's base within its combat radius
  (fighters ~800 km, strike ~700, bombers ~3,000): combat air PATROL over a
  province, STRIKE at enemy brigades, an air base or air defences, ESCORT for
  our strikes there. Out of range is refused with the distance.
- **A strike is a sequence**: escorts tie up the defending fighters
  (patrols over the area, fighters scrambled from bases in reach at half
  effect, an AEW making them deadlier); the interceptors not tied up fall on
  the strike aircraft; every SAM in range fires on what is left; what gets
  through hits the target. Each stage is the land model's Lanchester step at
  ~2% a day between equals (the RAF's ~1.3%/day, summer 1940).
- **The forecast is the day**: what the order bar shows before the order
  (Khairpur: ~0.4 aircraft lost, 4.9% of the brigade hit) is what happens.
  An escort cut the strike aircraft's losses from 0.38 to 0.02 airframes.
- **Records**: aircraft downed for fighters, intercepts for SAM batteries
  (in airframes, 18 to a squadron) — the Air Superiority and Shield awards
  can now be earned. A squadron under 30% is grounded to rebuild; under 5%
  it is gone.
- **The enemy flies**: its idle strike squadrons hit our brigades on its
  ground; its fighters scramble and its batteries fire on our strikes.
- Order bar (bare): patrol / escort / strike buttons, each strike with its
  forecast.

**Ceilings**: no infrastructure targets yet (slice 6); no reconnaissance
missions or stealth/EW (detection is total); aircraft carriers' air wings
are not flown (slice 7); no fuel, sortie rates or weather.

## DONE (2026-10-01) — the war model, slice 6: power, rail and ports (GDD 18.3)
`config/air` INFRA_TARGETS, `sim/damageChannel.ts`, strikes and repairs in
`store/airWar`, `unitStore.infra` (persist v4).
- **Three new strike targets**, the GDD 18.3 rows this simulation has a
  system for, each doing what the chapter says until repaired (the middle
  of its repair range):
  - **Power grid** (60 days): the province's industry stops (the economy's
    own levels) and its **air defences go dark** — strike the grid, then the
    batteries it fed cannot fire. Three Indian strike squadrons took Lahore's
    grid down in two days; the SAM batteries covering it went from 5 to 1.
  - **Rail** (30 days): supply that must pass the province falls 70%
    (traced again around every severed line: 71% → 21%), and its roads carry
    marches at tier 0.
  - **Port** (120 days): its port does nothing (trade, basing); an inland
    province has none to strike.
- Infrastructure stands up to a strike as one average brigade of its owner
  and falls at half; struck again while down, the repair starts over;
  damage short of that is patched a little each day; repairs go on after the
  war.

**Ceilings**: refinery fires and semiconductor fabs (18.3's other rows) need
refineries and fabs on the map; repairs cost time, not money; the enemy does
not strike infrastructure; the economy picks up damage at its next recompute.

## DONE (2026-10-01) — the war model, slice 7a: missiles and drones
`config/units` MISSILE_FORCES / DRONE_OPERATORS, `config/air` MISSILE and
ranges, missile strikes in `store/airWar`.
- **Fielded** where they exist (IISS, approximate): China 40 ballistic and
  10 cruise missile batteries, Russia 12/6, Iran 12/4, North Korea 12, India
  8/6, Pakistan 8/3, … Drone squadrons for twenty operators (Turkey, the US,
  Israel, Iran, …) at 15% of their combat squadrons, half strike, half
  reconnaissance. The units still add up to the force.
- **Missile strikes**: a battery on a strike mission fires a 12-missile salvo
  a day at its target (ballistic ~500 km, cruise ~1,000), from a stock of 10
  salvos brought up at one in three days — the missiles run out, not the
  launchers. SAMs in range intercept by capacity against salvo (capped at
  90%): a ballistic missile only area defence engages, at half effect; a
  cruise missile any SAM can. Karachi's defences stopped 5.1 of a 12-missile
  cruise salvo. Intercepts go on the batteries' records.
- **Drones** fly as aircraft within ~300 km (a TB2's line of sight or relay),
  strike at 0.6 of a strike aircraft's weight, and die to fighters and SAMs.
- The enemy fires its batteries at our brigades on its ground too.

**Ceilings**: no forecast for missile strikes yet; reconnaissance drones and
recon assets do nothing until detection (7b); no counter-battery against
launchers.

## DONE (2026-10-01) — the war model, slice 7b: what each side sees, and ambushes
`sim/detection.ts` (pure), `config/combat` DETECTION, the view in
`store/landWar` (`seenBy`).
- **An enemy brigade is seen** when it stands on ground we hold, is in or
  next to a province our brigades are in, is within 150 km of one of our
  reconnaissance drones on patrol, or is among the share of its force our
  GEOINT coverage of that country picks out (sim/intelligence — the same
  units every day, by a hash of their id). India sees 39 of Pakistan's 46.
- **What is not seen cannot be struck** (aircraft or missiles: a strike finds
  nothing at an unfound brigade's province), and is **not on the map**.
- **Ambush**: the first day of a battle in close terrain against defenders
  the attacker had not seen (judged on the day before — once in contact,
  everything is seen) — defenders fire at 1.5× (a modelling choice: the
  larger of the jungle's and the city's GDD bonuses). Three Indian armoured
  brigades walked into one at Peshawar; the attacker's first day costs 7.8%
  rather than 5.2%.
- Found on the way: the satellite share used FNV-1a alone, which clusters on
  ids that differ only at the end — every one of 46 brigades hashed under
  76%. MurmurHash3's finaliser fixed it.

**Ceilings**: aircraft, ships and installations are always seen; no
satellite, SIGINT-aircraft or recon-team assets as units yet; no stealth or
electronic warfare; the AI does not reason about what it has not seen.

## DONE (2026-10-01) — the war model, slice 7c: the war at sea
`sea_adjacency.bin` (etl:adj), `sim/graph` sea graph, `sim/geography.nearestSea`,
`config/naval.ts`, `sim/naval.ts` (sea routes, a day of naval battle, pure),
`store/navalWar.ts`, `unitStore.sail`.
- **A sea graph of its own** (18,816 pairs between the 7,148 sea cells, from
  their shared edges); brigades never route over water, ships never over
  land. A port puts to sea into its nearest sea cell (the coast test's own
  reach). Mumbai to Chennai sails round Cape Comorin: 10 cells, 2,153 km.
- **Ships sail** at a surface group's ~16 knots (600 km/day), submarines ~12
  (450), from a naval yard to a sea cell and home to any of our yards.
- **Naval battles** in a sea cell, on the owner's roles: destroyers hold the
  air over the fleet, frigates hunt submarines, submarines kill ships unseen
  — a submarine with no enemy anti-submarine escort in the cell fires and
  takes nothing back — and carriers strike with their air wing. Below half
  strength a ship makes for its nearest yard; below a tenth it is sunk, the
  kill on the record of the strongest ship it faced.
- **Blockade**: a coastal province whose sea cell holds the enemy's warships
  and none of its side's has its port shut — it does nothing, as a port
  knocked out does. Two Indian frigates blockade Karachi; Pakistan's fleet
  comes out to fight. A Pakistani warship off Mumbai shuts its port.
- **Air against ships**: a STRIKE on warships at sea meets the fleet's own
  air defence (its anti-air as a SAM belt; against missiles, area defence).
- **The enemy sorties** against our ships in its waters.
- Order bar: sail to the selected sea cell, return to a yard; the map shows
  enemy surface ships at sea (submarines never).

**Ceilings**: carriers do not yet fly their air wing from sea; no amphibious
landings; no mines, maritime patrol aircraft or anti-ship missiles as their
own class; supply by sea and trade routes are not cut by sea control beyond
the blockaded port.

## DONE (2026-10-01) — the war model, slice 8a: the enemy commander
`config/combat` OFFENSIVE, `planOffensive` / `enemyAttacks` in
`store/landWar`, frontier strikes in `store/airWar`.
- **Weekly, the enemy plans its offensive**: of our frontier provinces (held
  by us, next to ground it holds), it attacks where its idle brigades within
  ~300 km (three days' march) can bring **three times** the holding fire it
  sees there — the doctrinal 3:1 (FM 3-0) — weighed with terrain,
  fortification and the defender's edge; undefended ground first goes to the
  most valuable. At most twelve brigades a week; never its capital's
  garrison; brigades under 80% are left to recover. It only counts what it
  has seen (7b).
- **It defends first** (the day-by-day counter-march on our incursions) and
  **its air arm strikes** our brigades it can see massing on its frontier as
  well as on its ground.
- Measured: Pakistan's first week, twelve single-brigade thrusts at
  undefended Indian border districts; fifteen Indian brigades at Leh turn it
  elsewhere; left alone, it holds 19 Indian provinces after three weeks.

**For the owner**: the starting garrisons sit in each nation's most populous
provinces, so a frontier is empty at the outbreak of war — a passive player
loses border districts fast, and has to deploy. Whether starting deployments
should lean toward hostile borders is a design call.

**Ceilings**: AI-vs-AI wars still fight on the abstract front (moving them
onto the map is the owner's call — every war's orders of battle, every day);
the enemy does not use its navy offensively beyond sorties, nor plan
encirclements; no amphibious landings or carrier air wings yet.

## DONE (2026-10-01) — the war model, slice 7d: carriers and amphibious landings
- **Carriers fly their air wing** from wherever they are, port or sea, within
  an air wing's ~700 km: strike, patrol, escort. The wing fights as 2.5 of
  the nation's average squadrons (~45 aircraft, between a Nimitz's ~44 strike
  fighters and Vikramaditya's ~26) — not the carrier's whole worth, which is
  the ship; measured first, the whole worth hit a brigade for 49% a day.
  What the wing loses, the carrier loses. Ships are rebuilt only in port.
- **Amphibious landings**: a brigade on ground we hold on the coast is carried
  to an enemy coast at a surface group's speed — only where our warships
  hold the sea off the beach and the enemy's do not. If that has changed by
  the day it is due, the landing is turned back. An opposed landing's first
  day is fought at GDD 18.1's river-crossing penalty (−40% attack). An Indian
  brigade landed at Lasbela under the guns of the frigates off Karachi.
- Order bar: "Land at …" for brigades.

**Ceilings**: the AI does not land or fly its carriers; landings carry one
brigade at a time, with no amphibious-shipping capacity limit.

## DONE (2026-10-02) — the war model, slice 8b: every war on the map
- **AI-vs-AI wars are fought with units.** `mapWars()` is every war between
  its two principals; `mapEnemies` no longer asks whether the player is in
  it. Both orders of battle are raised the day a war starts, and every side
  the player does not command has the commander (8a): it counter-marches on
  incursions, attacks weekly at 3:1, its air arm strikes, its navy sorties.
  The front of every war now comes from the ground held (controlChannel), so
  `tickWars` reads the map for AI wars too; exhaustion still decides most.
  Co-belligerents still fight on the abstract side of the model.
- **The covering force** (`config/combat COVER`, `coverFrontier`): once at
  war, an AI side puts a brigade in every frontier province that has none,
  most valuable first, nearest idle brigade, never the capital's garrison,
  at most half the army (FM 3-90's fixing force and striking force).
- **Peacetime deployment leans toward hostile borders** (the owner's open
  question from 8a, decided): `buildOrbat` places up to `ORBAT.frontierShare`
  (half) of a nation's brigades one per province on the borders of its
  rivals on the record (`rivalsOf`, blocs.json) — and, for an army raised at
  war, its enemy's. India starts with a covering force on the Pakistani and
  Chinese borders; Brazil, with no rival, garrisons by population as before.
  Measured: three weeks into Pakistan's war, India loses fewer provinces with
  it than with its frontier stripped.
- **Performance — what made it affordable.** First run: 100–500 ms a
  game-day. (1) zustand `persist` re-serialised the whole unit list on EVERY
  `set` (every march order): 38% of the simulation. All campaign stores now
  use `lib/deferredStorage` — kept in memory, written at most 2 s after a change or
  by `flushDeferred()` with every autosave and on `pagehide`. That also took
  the diplomacy store's 112 MB of JSON per two game-years off the main
  thread (a pre-existing cost). (2) Supply fields were retraced for every
  side whenever ANY province or treaty anywhere changed; the key is now per
  side (its allies + occupations touching them). (3) `frontierWith` only
  examines the owners' shared border plus ground the occupation touched,
  cached on the control map. (4) GEOINT coverage read monthly (at the
  month's first hour, so a reload sees the same figure). (5) the commander's
  counter-march measured each distance once instead of inside a sort.
  India–Pakistan with both sides AI, sustained: 1.7 ms a day median, the
  outbreak week heavier (~5–14 ms) while both armies redeploy. (6) the
  blockade pass keeps each nation's coast cached instead of walking every
  province daily; supply copies only brigades whose line changed.
- **Bug it surfaced**: the air pass deleted any non-land unit under 5%
  strength — including squadrons and ships still FORMING (strength 0). It
  only ran during the player's wars, so it rarely bit; with AI wars running
  every day it deleted every unit the player was raising.

**Open — the frame budget** (`pnpm check`: 822/823, this one fails). A/B
against the deferred-storage commit, interleaved, same machine: p95
game-day 13.7–15.0 ms before, 18.3–19.1 ms now; sustained load at top
speed 3.3 → 5.0 ms per real second. Profiling only the slowest 5% of days
(the sim is deterministic: one run finds them, a second profiles just
those): the war passes themselves are ~2 ms of such a day (land 1.5, air
<0.3); the rest is the world being busier — AI wars now end in conquests,
so more peace settlements, annexations and world-opinion shifts, and the
daily decay of every stored opinion delta (`decayBatch`, O(all deltas))
has more to do. Not loosened. Levers, in order: make opinion decay lazy
(closed-form per delta, not a daily rewrite); rebuild the player's ledger
weekly rather than daily in `tickGrowth` (~1 ms of a p95 day).
- **A latent V8 trap the war ends exposed**: `decayBatch` spread the deltas
  object and then deleted/assigned keys on the clone; a spread clone
  shares the source's hidden-class history, and late in a campaign each
  delete cost ~1 ms — the day a war ended and ~200 nations re-judged the
  winner, 150 ms. It now builds a fresh object (`Object.fromEntries`):
  worst day 161 → 46 ms.

**Ceilings**: co-belligerents do not put units on the map; the AI does not
land or fly its carriers; AI orders of battle stay on the map after peace
(their losses heal at the replacement rate).

## DONE (2026-10-02) — GDD 14.2: a war in a producer region moves the world price
`sim/shock.ts` (pure), `store/marketWatch.ts` (daily), `config/market.ts`
PRODUCERS + SHOCK.
- **What is behind the lines does not reach the market.** Each day every
  province occupied, with power/rail/port knocked out, or blockaded is
  collected; each nation loses that share of its output of each commodity
  (by deposit points; by area for a real producer the map gave none of it).
- **Weighted by the REAL producers.** The deposit index tracks acreage, not
  extraction (the market.ts ceiling), so supply shares come from
  `PRODUCERS` — USGS MCS 2024 / EIA 2023 / FAO 2022, approximate, for the
  27 commodities that have a meaningful producer list; the rest of the world
  is spread by deposit points.
- **The price answers at the short-run elasticity**: lost share /
  (supply + demand elasticity) — fuel and food 0.2 (Caldara–Cavallo–
  Iacoviello 2019, Baumeister–Hamilton 2019; Roberts–Schlenker 2013),
  metals 0.35; capped at 2.5x (1979, 1990). Saudi Arabia's oilfields
  occupied = 11% of world oil gone = oil +55%; its associated gas moves +13%,
  what it does not really produce barely moves.
- **Who pays**: `priceIndex` carries today's premium, so every ledger in the
  world reprices: Japan's terms of trade fall, Norway's rise, and the
  occupied producer's own lost volume counts against it as a lower price
  would (`commodityPosition`, `pricedResourceOutput(..., nation)`). The
  player's books are rebuilt when a price moves ≥0.5%. The world desk
  reports a shock crossing 10% and its easing. Bare UI: "War premium" rows
  under Statecraft > Budget > Commodity Market.
- Pure in today's saved state, so a reload prices the world the same (the
  blockade set is republished by the first naval pass).

**Ceilings**: sanctions and embargoes do not take supply off the market
here (trade handles them bilaterally); no spare-capacity response — OPEC
does not open the taps; the six-tier industrial chain (14.1) is still not
modelled, so a shock reaches industry only through prices and the terms of
trade.

## DONE (2026-10-02) — GDD 14.1: the industrial registry, and a shortage climbs the chain
`config/industry.ts` (data), `sim/industry.ts` (pure), computed daily in
`store/marketWatch.ts` after the supply shock.
- **Seven processed goods on the chapter's tiers**: steel, refined fuel,
  aluminium (T2); semiconductors, aerospace & optics (T4); consumer goods
  (T5); defence industry (T6). Tier 3 — power, rail, ports — is what a
  strike or an occupation switches off. Who makes each is real data
  (worldsteel, Energy Institute, IAI, SIA/BCG, UNIDO, SIPRI; approximate);
  unnamed nations share the rest by the size of their manufacturing.
- **A factory makes what its scarcest critical input allows** (Leontief),
  goods computed in tier order so a shortage climbs: of each input a nation
  has its own output (self-sufficiency vs its use, less what is behind the
  lines) plus imports (less the world's shortage, less a blockade's share of
  its ports, less — for tier-4+ technology only — what its embargoers make).
  Factories stop where a province is occupied or its grid is down, weighted
  by each province's industry tier.
- **Calibration decisions, measured first**: Leontief over EVERY input was
  too harsh (an 11% oil shortage cut Japan's arms output 11%), so only
  inputs a factory cannot run without are listed. An embargo on fungible
  commodities (oil, ore) does not bind — the cargo is sold to someone else —
  while chips, aerospace, finished goods and arms are export-controlled and
  it does (`INDUSTRY.embargoFromTier`). China's and Russia's aerospace shares
  carry their closed military aerospace, which civil revenue understates.
- **What it does**: idle manufacturing cuts GDP (manufacturing share of GDP
  × the value-weighted shortfall) in every ledger; the defence industry's
  output divides the player's raising cost and time (floor 0.25) and slows
  every arms seller's deliveries; the world desk reports a good's world
  output falling 10%, the player hears when one of its industries drops
  below 80% and what it is short of. Bare UI: Statecraft > Budget > Industry.
- **Measured**: Taiwan occupied → world chips −22%; America's own fabs run
  but its consumer and defence output fall to ~89%; Japan, self-sufficient,
  barely notices; India's defence industry 79% (raising costs ×1.27, US
  fighters arrive later). A Western embargo on China: oil and ore
  untouched, Chinese aerospace 85% and defence 64%, China's GDP −2.9%.
- At peace with no embargo every output is exactly 1 and no ledger moves —
  the validated opening figures stand (checked).

`pnpm check`: **840/840**, frame budget included (p95 14.9–15.5 ms, worst
day ~40 ms, on a quieter machine than slice 8b's A/B — not a like-for-like
improvement claim).

**Ceilings**: no stockpiles — a shortage bites the day it starts and ends
the day it ends; AI nations do not raise units, so the defence-industry
limit reaches them only through arms deliveries; no "trade priority queue"
(14.2) — a shortage falls on every importer in proportion; consumer-goods
prices are not on the board.

## DONE (2026-10-02) — the war model, slice 8c: allies who can reach a war fight it on the map
- **Who fights on the map** (`unitStore.mapSides`): each war's principals,
  and every co-belligerent that shares a land border with either of them —
  the allies whose armies can reach the theatre. An ally across an ocean
  still adds strength, exhaustion and sanctions (sim/coalition) but puts no
  brigades on this map. Russia–Ukraine with Belarus and Cuba beside Russia
  and Poland beside Ukraine: Belarus and Poland fight; Cuba does not.
- **One side, many flags**: `mapEnemies` is now side against side (an
  index rebuilt when the wars change) and `coBelligerents` side with side.
  Allies march through each other's ground, share supply lines, defend a
  province together, fire artillery for each other, see together, strike
  and sortie against the whole opposing side, and blockade together.
- **Liberation**: ground of our own or a co-belligerent's that we retake
  goes back to its owner — a Polish brigade retaking a Ukrainian district
  hands it to Ukraine, not Poland.
- **An ally's gains move the front** as the principal's do (each side's
  holdings of the other principal's ground).
- **Commanders** for every AI belligerent, against the opposing principal
  and any opposing ally it borders.
- **Peace, generalised** (`settle`): whenever the wars change, occupation by
  anyone no longer at war with the owner goes back and brigades stranded on
  ground they may not stand on go home — one rule for a peace, an ally
  leaving and a coalition dissolving (it replaced the per-war end step).

`pnpm check`: 849/850 — the frame budget. A/B against the previous commit,
interleaved: p95 18.9 / 19.6 ms before, 19.5 / 19.7 ms now — this slice is
within noise; the machine is busier today than when 840/840 passed (15 ms).

**Ceilings**: an ally with no border to the enemy principal (China beside
North Korea) is on the map but plans no route through its partner to the
front; allies from across an ocean do not ship armies in; occupied ground is
only ever annexed to the principal at a peace.

## DONE (2026-10-02) — the war model, slice 8d: the AI's navy
`store/navalWar.navalCommander`, weekly for every AI side; `config/naval
NAVAL_AI`.
- **Sea control**: surface groups of three sail to the sea off the enemy's
  most valuable ports (up to six stations, at most half the fleet forward).
  Holding that sea is also a blockade — America's groups shut 118 Cuban
  coastal provinces.
- **Carriers** go to within an air wing's reach (700 km) of the enemy capital
  and fly their wing; AI strikes now also hit enemy brigades in contact with
  its own brigades anywhere — a beachhead, not only its own frontier.
- **Landings**, only against an enemy it shares no land border with (by the
  map's borders — a beachhead is not a land route): the least-defended beach
  where its ships hold the sea and the enemy's do not, opposed landings
  allowed (fought at the crossing penalty), three brigades a week — about a
  MEB, the largest force the US plans to put ashore in one wave — embarked
  from the nearest home ports with brigades ready, the next wave marched to
  the quay. US–Cuba: troops ashore by day 13, Cuba cedes ground within two
  months. China–Taiwan: waves every few weeks, beachheads grow, Taiwan cedes
  74 districts around day 105.
- **Beachheads are supplied over the beach** while their side holds the sea
  off them, at the bottom of GDD 18.2's partial band — no longer cut off and
  surrendering after 21 days.
- **Landmasses** (`sim/graph.landmass`): an order across water is refused
  without a search, and planners count only brigades that can march there.
  A failing route search from mainland China to a Taiwan beachhead walked
  all of China several times a day — 150–360 ms days until this.
- Perf on the way: the industrial cascade runs on flat arrays; the player's
  books are rebuilt on an industrial move of 0.5% (the price rule), not on
  every change; the peace sweep keys on who is at war, not on the wars
  object (replaced daily); failed sortie courses are remembered.

`pnpm check`: 856/857 — **the frame budget, and this slice tipped it**. A/B
against the previous commit, interleaved: p95 15.3 / 15.8 ms before, 18.2 /
18.5 ms now; sustained load 4.1 → 4.6 ms per real second. A whole-campaign
differential profile puts it in the navy's own passes (sorties, routing),
the air war's larger target list, the industrial cascade running more often
(blockades now happen), and a busier world (more wars resolve, so diplomacy,
arms levers and regimes recompute more). Not loosened. The largest single
lever left is pre-existing: the daily rewrite of every stored opinion delta
(`decayBatch`, 1.24 ms a day, up to 1,504 keys) — make it lazy.

**Ceilings**: the player's own carriers and landings are unchanged (one
brigade at a time, no lift limit); allies do not ship armies in; the AI
does not plan landings against a neighbour to outflank it.

**Follow-up (same day)**: `decayBatch` now decays the delta object in place
(every other writer copies before writing): 1.24 → 0.09 ms a day; mean
game-day 9.1 → 7.7 ms in the CHN probe, sustained load 4.6 → 4.0 ms per real
second. p95 is 17.3–18.5 ms — still just over the 16.7 ms budget.

## DONE (2026-10-02) — GDD 14.2's remainder: the trade priority queue and autarky
- **The priority queue** ("constrained supply served first to FTA partners →
  aligned nations → proximity → open market"): in a shortage a producer
  serves the buyers it favours first — trade treaty or alliance, a pact or
  partnership on the record, a shared bloc, a shared land border; never an
  enemy or a state it sanctions. The loss falls on open-market purchases at
  the rate that keeps the world's total what was actually lost:
  `w_n` = share of remaining supply from producers favouring n (served in
  full), `L' = L·D / Σ D_n(1−w_n)`, n receives `1 − (1−w_n)·L'`. No weights
  invented — favoured or not. Taiwan occupied: America, served first by
  Japan's and Korea's fabs, makes 93% of its consumer goods (89% before the
  queue); Argentina, favoured by none, 74%.
- Built sparse (`store/marketWatch.favouredBy`): the static ties once per
  map (borders in one pass over the province graph), treaties, sanctions and
  war line-ups applied on top only when they change. The first version asked
  a predicate for every buyer–producer pair and its cache emptied daily — it
  doubled the whole campaign's cost (10.6 s vs 5.7 s for two CHN years).
- **Autarky** (GDD 14.2: "avoids import shocks but incurs 20–35% efficiency
  loss"): a player policy — `economyStore.setAutarky`, bare toggle on the
  Industry panel. Its factories run on home inputs only (no import shock,
  embargo or blockade reaches them) at 27.5% of manufacturing efficiency, the
  middle of the GDD's range. Australia: −1.65% of output at peace; when Taiwan
  falls its defence industry runs on at 100% while Argentina's drops to 74%.
- Port economics: already in the ledger (ports amplify tariff and transit
  revenue, config/economy TRADE); not extended here.

Also this stretch (perf): opinion decay in place (1.24 → 0.09 ms a day); a
province's sorted deposits and starting development computed once (−2%).

`pnpm check`: 859/860 — the frame budget, p95 17.1 ms against 16.7 on a
machine with other apps holding ~45% CPU; interleaved A/B against the
previous commit: p95 15.8–17.9 before, 17.4 now; sustained load +8%.

## DONE (2026-10-02) — the war model, slice 8e: allies march through their partners
- An ally with no front of its own against the enemy (China beside North
  Korea against the South) marches its spare brigades through its partners'
  ground to THEIR front with the enemy (`landWar.reinforce`): the nearest
  first, six orders a day, no more than half its army, never the capital's
  garrison. Its offensives now count the enemy's border with any of its
  co-belligerents as a front (`planOffensive`). Three weeks into a North
  Korean war with China beside it: 62 Chinese brigades in or bound for North
  Korea, 42 of them for the front with the South.
- `pnpm check` 862/863 (the frame budget, at its edge); A/B shows no change.

## DONE (2026-10-02) — AI autarky; one amphibious lift for everyone
- **AI autarky** (GDD 14.2), stateless and rational: an AI state that is
  embargoed or blockaded closes its economy exactly when its factories would
  lose more open than closed — compared directly (a second cascade pass), so
  a state losing output to occupation, which autarky cannot restart, never
  does. It reopens when that stops being true; the world desk reports both.
  Iran, embargoed by every maker of technology: autarky, −3.3% of output
  rather than more.
- **The amphibious lift** (`config/naval AMPHIBIOUS.lift`, 3 brigades at sea
  at once, ~a MEB) now binds the player's landings as it does the AI's.
- `pnpm check` 866/867 (the frame budget at its edge; A/B within noise).

## DONE (2026-10-12) — allies' sealift; the map wraps for distance and the sea
- **Who fights on the map** (`unitStore.mapSides`): an ally reaches the war
  by land (a border with either principal) or by SEA — a coast of its own
  and its partner's. A landlocked ally across the world (Bolivia beside
  Russia) still only adds strength, exhaustion and sanctions.
- **Sealift** (`unitStore.land` into a co-belligerent's port): unopposed,
  docks unless the enemy's surface ships hold the sea off the port (the
  blockade rule, `unitStore.seaOpen`), checked again on arrival. Shares the
  amphibious lift — 3 brigades at sea at once — with landings.
- **The AI** (`navalWar.sealift`, weekly, every AI ally that is not a
  principal): no land route to the front → embark for the partner's open
  port nearest the partners' front with the enemy, on that front's
  landmass, within the covering force's half of its army. Docked brigades
  march on to the front (`landWar.reinforce` now moves a brigade already in
  a partner's country, without using the day's room) and draw on the
  host's supply lines (the best line of any co-belligerent that reaches
  them). PRK–KOR with America beside the South: Americans dock by day 20
  and march to the front.
- **Embarking** (`navalWar.embark`, shared with landings): the quay is the
  port nearest the destination on the capital's landmass; brigades load
  there or nearer, never farther — before this the US shipped to Korea
  from Maine because a brigade happened to sit there.
- **Three fixes the measurement turned up**, each pre-existing:
  - `distanceKm` did not wrap east–west: Korea was nearer Maine than
    Alaska. It now wraps on `MAP.worldPeriod` (defined, never used). Every
    planner's "nearest" changes across the Pacific.
  - The sea graph had no edges across 180° (`etl:adj`,
    `linkAntimeridian`: 108 pairs from each cell's stretch of the analytic
    Equal-Earth edge — the edge vertices are not symmetric, only 6 matched
    exactly). Alaska→Busan: 38,480 km the long way → 9,651 km.
  - Home ground on another landmass than the capital (Hawaii, Kyushu,
    Indonesia's islands) had no line home: its garrison counted as cut off
    and surrendered after 21 days of any war. It is now its own depot
    (`landWar.hubs`); a pocket encircled on the capital's landmass still
    starves.

`pnpm check` 875/876 — the frame budget. Interleaved A/B against the
previous commit: p95 23.0 / 22.9 ms before, 22.7 / 24.1 ms now — within
noise; the machine is busier today than at the last commit (17 ms).

**Ceilings**: distance is planar Equal-Earth, which stretches high-latitude
crossings (Alaska–Korea ~2× real), so a Pacific sealift runs ~20 days a
trip and three brigades at a time — slow next to Desert Shield; an
overseas ally's navy is not commanded (only principals'); an ally of a
landlocked principal does not ship into a third partner's port; a
blockaded island's depot keeps supplying.

## NEXT
- Perf: p95 sits at the budget's edge on this machine. Measured 2026-10-12
  (CHN, 2 years, per-phase timers in aiTick): the slowest 10% of days are
  wartime (days 164–220) at ~23–27 ms, spread across the land war (~5 ms),
  the market/industry pass (~4.3: the favour map rebuild ~1.2 when a trade
  deal, sanction or war line-up changes, the cascade ~1.2, shock ~0.5),
  the daily pass (~4.6), navy (~1.8–2.3), air (~2.2), regimes (~1.8),
  nuclear (~1.7). No single lever is worth more than ~1.5 ms; the machine's
  background load moved p90 15.8 → 27 ms between identical runs, so any
  fix must be A/B'd interleaved, several times.
- Still outstanding from before: naval movement polish, river names on
  hover, seasonal terrain; the UI/HUD pass (owner: last).

## Map / key files
- `scripts/etl/` — geo pipeline. `build-map.mjs` (main), `flags.mjs`, `config.mjs`
  (`PROVINCE_SOURCE` toggles districts↔provinces), `simplify-adm2.md` (district data setup).
- `src/config/` — **single source of truth**: `tokens.ts` (all colors/motion),
  `gameConfig.ts` (camera/zoom/data paths), `overlays.ts`, `keybindings.ts`.
- `src/map/core/GlobeScene.ts` — the 3D renderer (camera, layers, picking, reveals).
  `OrbitCamera.ts` (perspective orbit+dolly), `OverlayController.ts` (palette).
  `src/map/data/sphere.ts` (load-time spherification). Shaders in
  `src/map/shaders/globe.glsl.ts`. Hard-coded colours: `scripts/etl/country-colors.json`.
- `src/features/` — HUD, panels, frame, cursor, notifications. `src/store/` — zustand.
- Memory: `~/.claude/projects/C--Users-areeb-Aetherion/memory/` (project + conventions).
