# Aetherion — handover spec (any Claude/session can take over from this)
Keep this file current. Live status table: docs/PROGRESS.md. Design: docs/aetherion.md (GDD, 29 ch). Sim slices: codebase/WAR_MODEL.md. Memory/conventions: C:\Users\areeb\.claude\projects\C--Users-areeb-Aetherion\memory\ and C:\Users\areeb\CLAUDE.md.

## Goal
Complete, playable game: new campaign -> years of play with living AI nations -> wars/diplomacy/UN/economy/domestic politics all reachable from UI -> save/load -> working desktop build.

## Stack & commands (cwd codebase/)
Vite + React + TS + Three.js + Zustand + Tailwind; Tauri desktop. `pnpm check` (headless, ~4 min; `--only <text>` for a section; 929 passing at 8e23563). Desktop: `export PATH=$PATH:/c/Users/areeb/.cargo/bin`, then `pnpm release` / `pnpm desktop`. After code changes: `graphify update .`.

## Rules
- Tunables live in src/config/. Frontend stays bare: structure + behaviour only; colours/fonts/spacing come from src/config/tokens.ts / cssVars (a design-language overhaul is pending; no restyling, no hard-coded styles; treaty/talks/trade screens as swappable components).
- Deterministic sim: same seed -> identical ledgers, also across save/load.
- Worker protocol: branch worker/<name> in own worktree; small commits ending with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`; `pnpm check --only <section>` + tsc before merge, full check before final merge; `git fetch origin && git rebase origin/main` then `git push origin HEAD:main` (fast-forward only, never force). Hot files (scripts/check/run.ts, WAR_MODEL.md, aiScheduler.ts, diplomacyStore.ts): minimal, append-only edits.
- Perf checks are flaky under CPU load: rerun alone before calling it a regression.
- UI: follow docs/DESIGN.md ("Calm Brutal", day+night, approved 2026-12-15); shared components owned by w-playable-ui; w-intel-events brief must include this.
- Max 2 sub-sessions running at once (owner decision 2026-12-15).

## Work packages (owner area -> done criteria) — status in PROGRESS.md
1. w-playable-ui: menu, new campaign, tutorial, save/load, settings, game over, desktop build.
2. w-orbital-maps: orbital layer, ASAT, live overlays (tension, trade, ideology, satellite).
3. w-escalation: GDD 4.1 locks, Summit/Risk panel, UN/clubs follow-ups, summit save/load 0.003% oddity.
4. w-domestic: policy sliders, elections, POP strikes (Ch.13/21).
5. w-perf-arch: 5-worker split, frame budget, perf de-flake.
6. w-intel-events: intel/cyber/grey-zone (Ch.19-20), event feed (Ch.26), dev tools (Ch.29).
7. w-qa-balance: terrain straits, AI crossing cost, soak tests, balance.
Final: integration pass (full check on main, desktop build, playthrough via preview tools), then UI restyle once design spec lands.

## Taking over
Read PROGRESS.md for who owns what and the launch queue; `git log origin/main` for what landed; branches worker/*; workers' final reports in the session notes folder. Do not invent decisions; ask the owner.
