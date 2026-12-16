# Aetherion — completion progress (master: integrator)

> History log. Current state and next steps: docs/HANDOVER.md.
Updated 2026-12-15. Baseline 8e23563: ~74% of GDD, 929 checks green. Handover: docs/HANDOVER.md.

**Concurrency rule (owner, 2026-12-15): at most 2 sub-sessions running at once.** Five were already running when the rule arrived; they are left to finish, no new session starts until <=2 are running. Queue order below.

| # | Worker (branch worker/<name>) | Owns | Status |
|---|---|---|---|
| 1 | w-playable-ui | menu, new campaign, tutorial, save/load, settings, game over, desktop build | merged (see WAR_MODEL "Front of house"); final report pending |
| 2 | w-escalation | 4.1 locks, Summit/Risk panel, UN follow-ups, save/load oddity | running |
| 3 | w-perf-arch | worker split, frame budget, perf de-flake | running |
| 4 | w-domestic | policy sliders, elections, POP unrest | running |
| 5 | w-orbital-maps | orbital layer, ASAT, overlays | running |
| 6 | w-intel-events | intel/cyber/grey-zone, event feed, dev tools | queued |
| 7 | w-qa-balance | straits, soak, balance | queued |
| 8 | w-war (worker/w-war, worktree .claude/worktrees/w-war) | slice 12 *the hard war* (spec: codebase/WAR_MODEL.md "slice 12"): 12a hold/doctrine, 12b roads+highways, 12c raids/artillery/drones, 12d AI + David proofs, 12e perf audit, 12f stats page | running — owner AFK, solo; local merge only, never push |
| 9 | (integration) | full check, desktop build, playthrough, UI restyle | after all |

### w-war slice log (newest last)
- 12 spec written, worktree + branch created. Baseline: `node --expose-gc scripts/check.mjs --only "war model: battle"` green (use node directly in the worktree; `pnpm check` tries to reinstall because node_modules is a junction).

Shared hot files (append only): scripts/check/run.ts, codebase/WAR_MODEL.md, src/sim/aiScheduler.ts, src/store/diplomacyStore.ts.
- 12a hold/dig-in/postures/combined arms/obstacles/air cover + forecast harness: DONE (6bb1bab). Experience fades with age (glory 20%), cohesion: DONE.
- 12b roads/highways: DONE. 12c raids/fire missions/drones: DONE. 12d AI doctrine: DONE (A/B perf vs main: AI-vs-AI month median 2.5→3.0 ms, p90 5.3→6.5).
- Next: bare order UI, 12e perf audit, 12f stats page, then other domains (economy, diplomacy, domestic, QA) per owner's order.
- worktree .claude/worktrees/w-base = main for A/B timing (`--detach`). Delete when done.
- 12e perf audit DONE (see WAR_MODEL.md 12e). 12f stats history store DONE; the stats PAGE is the UI master's (pin P-007). Merged origin/main into worker/w-war (UI restyle + perf worker's copy-on-write landed; conflicts resolved: theirs for diplomacyStore, mine+theirs for aiScheduler/WAR_MODEL). UI-owned edits reverted; contracts pinned P-002..P-008.

## Map art (worker/map-art, 2026-12-15)
**DIRECTION CHANGE (owner, 2026-12-15): the primary art source is now the licensed painted tile pack "Hex and Tile Samples 1.0.1" (per-province baked multi-piece layouts by terrain class, farms, modern-repainted cities). The Kenney stamp pipeline below is superseded: do not extend it.**
**Done.** The close-up map now has the Calm Brutal look in day and night: flat quiet sea, muted terrain ground, hillshade softened, no glow, backdrop = `--page`. Stamps (trees, crags, cactus, shrubs, boulders) from the CC0 Kenney Map Pack are scattered deterministically in every land province (seed = province centroid, so province-id changes from the merge do not matter), kept off borders and off the centroid, never overlapping, drawn as one GPU-instanced layer with an ink outline in the shader. Ground detail texture from the same pack for the Terrain view. Setting `Map art: auto | full | light | off` (auto follows the graphics tier). New files: `src/map/art/*`, `src/config/mapTheme.ts`, `scripts/art/build-map-art.mjs`, `public/assets/kenney/` (ATTRIBUTION.md), `public/assets/map-art/`. Screenshots: `docs/img/map-art/`. New check section: "map art".
**Left.** Houses/towns for city provinces (the pack has only a castle and tower); a second mountain sprite (the pack has one crag, so ranges repeat); a real frame-time measurement on a discrete GPU (the preview here is software GL); sea provinces still show their faint EEZ cell patchwork when zoomed out; nation fills are still the old saturated palette at world zoom; stamps do not yet follow the Sovereignty view's selection or hover.
## Province merge — LANDED on main 2026-12-16 (darth, P-014)

48,886 ADM2 districts → **16,710 land provinces** (+7,148 sea = **23,858**, target 20–25k). Method, constants, per-nation table, quality report: `codebase/scripts/etl/merge-provinces.md`. 0 river/crest/chokehold borders merged across. Saves: `SAVES.dataVersion = 2`; old slots refuse to load, boot guard drops an old live campaign.

**Bloc**Landed, `node --expose-gc scripts/check.mjs` 1149/1149.** The "failures" were mostly one stale data file: committed `sea_adjacency.bin` was built against other sea ids (ships sailed 150,000 km, war/sea tests and save drift followed). Regenerated by `node scripts/etl/build-adjacency.mjs` (run etl:adj last after any ETL). Then: SUPPLY.fullKm/floorKm 150/300 -> 250/500 and the first leg out of home counts half a hop (provinces ~1.7x wider); `seaRoute` memoised (a connected sea graph cost 30 ms/day, back to ~5); tests: ground-taken credit is `>= 1` (a tank may take the province on the way), sealift docks by day 40 (staging + ~20-day Pacific voyage); tile art rebaked.
## Hard war + stats landed on main (darth, 2026-12-16)
worker/w-war (slices 12a-d: capture clock, dig-in, fatigue, postures, roads, raids, fire missions, AI doctrine, war views P-011, stats store P-006 with tallies, perf passes) merged onto the province-merged main. Conflicts: art/map files kept main's (v3); supply.ts keeps both the border half-hop and `linkSupplyCost`. Test fixes for the 17k-province world: occupation check ignores unrelated AI wars (a Serbian hold in the Balkans), Belarus's commander is watched for a fortnight (provinces are wide). pnpm check 1209/1209 (node --expose-gc scripts/check.mjs). New persisted, province-keyed stores (aetherion-roads, aetherion-stats, unit v5) start clean under dataVersion 2.

## Queue v2 items 3-6 (darth, 2026-12-16) - pnpm check 1234/1234
- 3 terrain = movement: art RECIPES and sim TERRAINS proven the same 16 classes; TERRAIN_NAMES + plain words (terrainWords, legReason in sim/terrain), warViews.routePlan and districtWar groundNotes/ground resistance reasons. P-020.
- 4 flags in the sim: Unit.insigniaId + useUnitStore.setInsignia; useEmblemStore (config/flags.ts): decree/assembly/referendum by change size, vassal consent, unrest channel (sim/regime), 18-month decay. P-017.
- 5 strike feed: useStrikeStore (store/strikeStore.ts) fed by air, missile, naval, nuke, ground battles/raids/shelling/hold; bounded 300, not saved. P-018.
- 6 fallout view: contaminationView(now)/contaminationOf(pid, now) in sim/nuclearChannel (0..1, nukedAt). P-019.
## Map art v7 - painted ground (map-art-tiles, 2026-12-16)
Default ground = the licensed pack's painted swatches, splat-blended by baked weights (`public/assets/ground/*`, regenerate with `node --max-old-space-size=12000 scripts/art/build-ground.mjs` after province ids change), DEM hillshade, nation tint, zoom crossfade to political colours, carved river channel, terrain-matched coast banks, wasteland ash. No props (`GROUND.props=false`; the old prop bake is kept, not drawn). Check: `pnpm check --only "tile map art"` (dominant ground = data terrain class per province, stale ids, files).
Knobs (`src/config/mapArt.ts` `GROUND`): `style` 'painted' | 'classes' (flat posterised look; also auto on the Terrain overlay via `classesOnTerrainOverlay`), `paper` (0.42 fade toward paper tone), `nightLift` (1.55), `chroma`, `shade`/`ao` (hillshade), `period` (swatch world size), `swatch` (bake size), `tones`/`mark` (classes mode), `reveal` (zoom crossfade altitudes). `RIVER_WATER` (day/night river colours); river ribbons: `minImportance` and `widthPow` in tokens, narrowing by elevation in the river vertex shader. Anti-tiling: two turned copies blended by slow noise plus macro brightness (GroundLayer fragment); swatch highlights capped at bake. Open: frame time not profiled on a real GPU; river ribbons not valley-snapped; faint mark rows can remain on the Tibetan plateau. Screenshots: `docs/img/map-art/v5..v7`.
- 3b local defence (P-016/P-022, check 1250/1250): density, size and development raise district resistance (config HOLD.devUrban/city/local); every district fields an implicit local force (store/localDefence.ts, config LOCAL) that bleeds an occupier and is overrun by the capture clock; useUnitStore.armLocal(pid, tier) arms it for money + unrest; districtWar gets localForces and armOptions. Deterministic: no module-cache inputs (a reload must replan identically).

## Queue v3 A: personalities core (darth, 2026-12-16) - check 1269/1269
Fourteen offices in each of ~200 sovereign nations (head, 5 ministers, 4 generals, 2 opposition, party boss, spy chief), people generated deterministically from PEOPLE.seed (sim/people.ts, config/people.ts, data/names.ts: 11 naming cultures, ~40 male/40 female/55-70 family names each, male and female, culture appearance ranges, skills with plain-words effects). store/peopleStore.ts saves only changes (who holds which office, who left, event feed); monthly pass: natural death by age and health, retirement, instant succession with plain-words reasons by regime. Views/actions in store/peopleViews.ts. Pin P-024.

## Queue v3 B + C (darth, 2026-12-16) - check 1308/1308
- B commanders: Unit.commanderId, assignCommander/commandOf/commanderOf (store/command.ts, config/command.ts): span of control, competence and skills (tactician, armour, gunnery, logistician) move combat and supply via sim/commandChannel (fightPower in battle sites; unitPower stays pure accounting); default junior officer; AI nations assigned by the high command; units revert when a general leaves. P-025.
- C1 coups: store/coups.ts + config/coups.ts: named plotter leads (ambition, army popularity, units commanded), odds from the people, win = he becomes head of state (same person, new office), lose = arrested and the corps purged; coupView(nation) with plain-words drivers. Hooked into the regime pass (regimeStore).
- C2 covert on people: store/shadow.ts + config/shadow.ts: fundOpposition, bribe, supportCoup, five assassination types with cost/odds/exposure/attribution, backfire (opinion, casus belli, lost asset), martyr effect, AI services monthly (hash-driven), assets/funded lists. P-026.
- Perf note: AI-services pass uses 3 hash-chosen candidates a month; scanning all power pairs cost +15 s in the 2-year CHN replay.

## Queue v3 D + E (darth, 2026-12-16) - check 1330/1330
- D fear + build-ups: store/fear.ts, config/fear.ts, sim/fearChannel.ts. fearView(a,b) {value 0..100, band, ratio, drivers[], effects[], buildup}, fearOfList(me), whoFears(me), buildupView(a,b). Pure per game day (no stored state, reload-stable). Effects: opinion (resentment of a feared neighbour, and brigades at the border, none for allies, declared neutrals exempt) and the AI (appeasement skips denounce/sanctions, bandwagon alliance, pact-seeking, pre-emption margin). P-027.
- E foreign investment + bases: store/overseas.ts, config/overseas.ts: invest/divest with returns, influence, nationalisation and sanction freeze; request/close bases (air/naval = installations we can rebase to), consent by opinion, upkeep, local resentment, rival alarm, ejection; opening map of real presences. P-028.
- F(a) river reaches ETL started: scripts/etl/build-reaches.mjs -> public/data/map/reaches.json (790 reaches, ids from 23859).

## Queue v3 F: river reaches (darth, 2026-12-16) - check 1345/1345
- a) public/data/map/reaches.json (790 reaches, ids 23859.., P-029). b) sim/reaches.ts + config/reaches.ts: reach graph, opposite-bank crossing (speed x0.55-0.75, defender x1.18-1.3 unless bridged, wired into sim/terrain crossingSpeed/Defence), bank districts harder to take (HOLD.river), barge pace (140 km/day) between two river ports on one river (movement.speedInto). c) store/riverPorts.ts: natural ports (big towns on great rivers), build/enlarge landing/port/great port, portView, riverCapacity, riverRoutesOf (trade by water between nations), ports lift the hinterland trade measure. P-030.
- Not wired: a river-route pull on the trade model beyond the hinterland (needs the trade pass to ask for partners by water); the loader call in src/map (ASK in P-029).

## Queue v3 G1-G3 + H1/H2 (darth, 2026-12-16) - check 1368/1368
- G1 store/tradeViews.ts: tradeRoutes(nation), portView(pid) (river one renamed riverPortView), economyView(nation), portsShut(nation). Sits on the existing gravity model, sanctions, blockade and strike damage.
- G2 store/diplomacyViews.ts: relationView(a,b) (opinion, treaties, casus belli, who is dragged in, five ultimatums with odds and biggest factor, war costs), unFloor() (open UN votes with veto warnings).
- G3 store/refugees.ts + config/refugees.ts: monthly displacement from occupation, strikes, weariness; neighbours shelter, strain host and home, peace sends them home. refugeesOf(nation).
- H1/H2 store/timeline.ts + config/timeline.ts: persistent chronicle (aetherion-timeline v1), unique names, battle/war/treaty records, timeline(query). Fed by a daily watch and landWar battle ends.
- Not done: G4 soak, G5 save/load proof and perf numbers, G6 strategist initiative; H3-H5 (development, pollution, SYSTEMS.md).

## Queue v3 J1-J3 + I1-I5 (darth, 2026-12-16) - check 1399/1399 (the one failing line was my own test, fixed and re-run alone)
- J1 store/transition.ts: onRegimeChange hook in the regime pass; opinion shifts by system distance, coup recognition withheld then restored, part of the ministry replaced, instability decays; transitionView(nation) before/after.
- J2 store/warnings.ts: warnings() for coup, attack, shortage, terror, unrest, foreign agents; confidence from intelligence quality and the minister's competence; false alarms and misses.
- J3 store/security.ts + config/security.ts: police/intel/counter-terror dials, three laws (freedom trade-off), groups with causes, foreign funding, cells, attacks foiled or landing (strike feed kind 'terror', chronicle, unrest, treasury), foreign agents caught or not, crackdown. AI raises its guard under threat. Also landWar.activeBattles().
- I1 store/objectives.ts, I2 store/dilemmas.ts, I3 store/reputation.ts, I4+I5 store/legacy.ts (legacyView, newspaper). AI nations pick ambitions, decide dilemmas and carry reputation too.
- Not done: G4 soak runs, G5 save/load proof and perf numbers, G6 strategist initiative, H3-H5, ultimatums tracked as promises, civil war after a failed coup, effects of terror on a living-standard stat (H3 not built).
- P-040/P-041 (buildings and transport): config/buildings.ts (BUILD_RULES moved from the UI, 41 buildings with terrain/water/size/tech rules and effects, damage figures), sim/buildings.ts, store/buildings.ts (build, repair, pillage by capture/raid/strike, states intact/building/pillaged/repairing, national effects, light AI), sim/buildingChannel.ts; rail (tier 3) and canal (tier 4) in the road store; config/research.ts + store/research.ts (12 techs gate NXT/GOV-06 and future units). OFFER P-042. Not done: unit types per asset code, animation feed, living/pollution consumers (H3/H4).
- P-042 (zones): scripts/etl/build-zones.mjs (zones.json + zones_poly.bin: 92,678 straight-edged zones, own terrain, coast/river/lake/frontier tags, river chords), config/zones.ts, sim/zones.ts (gate, linkZones), sim/zoneRules.ts; building rules ask the zone, one development per zone, Unit.zone hides a development, growthOf, economicZones. OFFER P-044. Not done: roads stored per zone border, river provinces (waits for dataVersion 3).
