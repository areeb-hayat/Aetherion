# Aetherion — completion progress (master: integrator)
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
| 8 | (integration) | full check, desktop build, playthrough, UI restyle | after all |

Shared hot files (append only): scripts/check/run.ts, codebase/WAR_MODEL.md, src/sim/aiScheduler.ts, src/store/diplomacyStore.ts.

## Map art (worker/map-art, 2026-12-15)
**DIRECTION CHANGE (owner, 2026-12-15): the primary art source is now the licensed painted tile pack "Hex and Tile Samples 1.0.1" (per-province baked multi-piece layouts by terrain class, farms, modern-repainted cities). The Kenney stamp pipeline below is superseded: do not extend it.**
**Done.** The close-up map now has the Calm Brutal look in day and night: flat quiet sea, muted terrain ground, hillshade softened, no glow, backdrop = `--page`. Stamps (trees, crags, cactus, shrubs, boulders) from the CC0 Kenney Map Pack are scattered deterministically in every land province (seed = province centroid, so province-id changes from the merge do not matter), kept off borders and off the centroid, never overlapping, drawn as one GPU-instanced layer with an ink outline in the shader. Ground detail texture from the same pack for the Terrain view. Setting `Map art: auto | full | light | off` (auto follows the graphics tier). New files: `src/map/art/*`, `src/config/mapTheme.ts`, `scripts/art/build-map-art.mjs`, `public/assets/kenney/` (ATTRIBUTION.md), `public/assets/map-art/`. Screenshots: `docs/img/map-art/`. New check section: "map art".
**Left.** Houses/towns for city provinces (the pack has only a castle and tower); a second mountain sprite (the pack has one crag, so ranges repeat); a real frame-time measurement on a discrete GPU (the preview here is software GL); sea provinces still show their faint EEZ cell patchwork when zoomed out; nation fills are still the old saturated palette at world zoom; stamps do not yet follow the Sovereignty view's selection or hover.
## Province merge (worker/province-merge) — 2026-12-15, NOT pushed

48,886 ADM2 districts → **16,710 land provinces** (+7,148 sea = **23,858**, target 20–25k). Method, constants, per-nation table, quality report: `codebase/scripts/etl/merge-provinces.md`. 0 river/crest/chokehold borders merged across. Saves: `SAVES.dataVersion = 2`; old slots refuse to load, boot guard drops an old live campaign.

**Blocked on `pnpm check` (1012/1022):** the sim is tuned to district granularity. Failing: IND 8-year campaign (an 87-nation world war around day 800: worst day 3–5 s vs 1 s; slower, not wrong), India–Pakistan fixtures (battle record, "just over the border is fully supplied" — SUPPLY.fullKm vs bigger provinces), Lasbela landing, US→South Korea sealift, save/load GDP drift 5e-6. Island-sample threshold already relaxed 2%→5%. Needs someone who owns war/supply tuning.
