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
