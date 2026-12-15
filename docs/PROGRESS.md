# Aetherion — completion progress (master: integrator)
Updated 2026-12-15. Baseline 8e23563: ~74% of GDD, 929 checks green.

| Worker (branch worker/<name>) | Owns | Status |
|---|---|---|
| w-playable-ui | main menu, new campaign/onboarding, tutorial, save/load menu, game over, settings, desktop build | launched |
| w-orbital-maps | orbital layer + ASAT, map overlays (tension, trade, ideology, satellite) | launched |
| w-escalation | GDD 4.1 escalation locks, Summit/Escalation Risk panel, UN/club follow-ups, save/load summit oddity | launched |
| w-domestic | policy sliders, elections, POP strikes polish (Ch.13/21) | launched |
| w-perf-arch | worker split (5 workers), frame budget, perf check de-flake | launched |
| w-intel-events | intelligence/grey-zone/cyber (Ch.19-20), notifications/event feed (Ch.26), dev tools (Ch.29) | queued (cap: 5 concurrent) |
| w-qa-balance | long-run AI soak, terrain follow-ups (straits, AI crossing cost), balance | queued (cap: 5 concurrent) |

Shared hot files (append only): scripts/check/run.ts, codebase/WAR_MODEL.md, src/sim/aiScheduler.ts, src/store/diplomacyStore.ts.
