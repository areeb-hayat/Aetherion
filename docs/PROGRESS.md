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
