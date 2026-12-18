# Brief for claude-darth: make Aetherion fun (paste this)

Read `docs/HANDOVER.md`, then `docs/PLAYABILITY.md` (sections 1-2). Answers: brief, ADHD-friendly, lead with the result. Ask the owner when a request can mean two things; never invent a decision. Show real screenshots for anything visual; never claim unverified. At most 2 sub-sessions at once. Small commits, `git pull --rebase origin main`, `git push origin HEAD:main`. Never commit `*.log` in the repo root, `graphify-out/` or `codebase/vite.local.config.ts`. Do not touch `src/map` (a map session owns it).

Verdict so far: stable, controllable, **not yet fun**. Work the list below in order. Finish and verify one item before the next. Each item ends with: a check in `scripts/check.mjs` that enforces it, a measured before/after number, and a PLAYABILITY.md update in the same commit.

## 1. Economy you can win (highest value)
- Early payback: the first three buildings visibly pay back within a year ("that worked" within ten minutes of play).
- "Balance the budget" decision when debt service passes 15% of revenue (IMF programme, tax rise, cut). India opens at -3.9% of GDP; two dial moves must be able to reach balance.
- Auto boost (`store/boosts.ts`) when the player builds three economic zones in a cluster (`economicZones`), with a notice "an industrial belt is forming".
- Nation drawer: one sentence saying what moves GDP and the balance ("growth -0.6%: war scar, high debt service").
- Done when: a peaceful India run for 3 years is not voted out for the treasury alone, and a boom decision (`export-boom`) appears at least once.

## 2. A decision every few weeks that is yours
- Per-nation decision pools: rich democracy, poor state, fragile state, great power.
- Never the same template twice in 120 days; at most one decision per fortnight.
- Fold world noise ("X moves against Iran...") into one line per day with a count.

## 3. A change of government is a new phase
- Banner plus "new government" card: who, what changed, which treaties lapsed. A rival to run against. Fix the chronicle name ("Revolution of 1952" for a 2028 election).

## 4. Goals after the first-hour checklist
- Three rotating objectives per nation type in the Nation drawer (`store/objectives.ts`): e.g. double the treasury in two years, take the capital zone of X, treaties with three neighbours. Each pays a boost or a decision.

## 5. War screens
- Show the odds before the player commits (`assaultPlan` / `attackOptions`, P-067), box-select for brigades, clickable squadrons and fleets.
- Peace table: victory matters (ceded districts, reparations, legacy score).

## 6. Say what things are
- Label the top-bar figures (heart, scales); one population figure everywhere; Treaties count bloc partners (`treatyCountOf`); the clock pauses behind a dialog; speed buttons stay put when the nation name is long (P-062, P-066).

## Commands (cwd `codebase/`)
```
pnpm dev
node --expose-gc scripts/check.mjs          # ~7 min, --only "<text>"
LONGRUN=IND,USA YEARS=12 node --expose-gc scripts/check.mjs --only longrun
node node_modules/typescript/bin/tsc --noEmit -p .
```
Known failing check: game-day speed p95 (25-31 ms vs limit 19-24); do not loosen it, report it.
