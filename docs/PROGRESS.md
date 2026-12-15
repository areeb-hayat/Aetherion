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
