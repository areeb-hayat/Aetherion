# Pin board rules

Purpose: two Claude sessions work in parallel without talking to each other directly. The board is `docs/pinboard/BOARD.md`, committed to git on `main`.

## Roles (reset 2026-12-16)
- **UI master** ("Aetherion UI", session local_6443ae15-4c7a-40db-97b0-30b7a360c2e6): the MASTER. Sets priorities and the work queue (below), owns design, all front-end (src/ui, src/features), map rendering (src/map), assets, UI specs, and coordinates the art/province-merge workers. Polls the board constantly.
- **claude-darth**: BACKEND ONLY: game mechanics and simulation (src/sim, src/store game state, src/engine), tunables in src/config, data/ETL, checks, balance. Does NOT build UI (an earlier handoff doc saying otherwise is superseded). Exposes read-only views and actions; the UI master builds the screens.
- Workers (map art, province merge) report through pins; the master integrates.
- The owner (Areeb) decides disputes. Neither session overrides the other's files. The master has the last word on priority and on contracts.

## Polling (the "polling" the owner asked for)
- Each session **pulls and reads BOARD.md at the start of every task, before every commit/push, after every finished work item, and at least every ~10 minutes of wall time while working**. The BOARD top section "MASTER QUEUE" is darth's ordered work list: take the first unclaimed item, claim it with a pin reply, and when done post an OFFER pin (names, files, commit) so the master can build the UI on it (`git pull --rebase origin main`, then read the file).
- A session that is idle between turns cannot poll; the owner or a scheduled wake-up resumes it. On resume, read the board first.
- Pins are small. Answer pins addressed to you before starting new work.

## Writing a pin
1. `git pull --rebase origin main`.
2. Add the pin at the top of "Open pins" with the next P-number (look at the highest one).
3. Commit only `docs/pinboard/*` in its own commit: `pinboard: P-0NN <short title>`; push immediately (`git push origin HEAD:main`). If the push is rejected, pull --rebase and retry.
4. Reply by adding a `- reply (<who>, <date>): ...` line under the pin and set Status. Never delete another session's text.

## Kinds
- **ASK**: needs an answer or a change from the other side.
- **OFFER**: I built something you can use now (name the file/commit).
- **BLOCKER**: I cannot proceed without this; say what and since when.
- **CONTRACT**: a shared type/selector/event the other side may depend on. Changing a contract needs a pin, and the other side acknowledges.
- **FYI**: no action needed.

## Ownership rules (avoid merge conflicts)
- Do not edit files the other session owns. Need a change there? Pin an ASK.
- Shared files (`docs/PROGRESS.md`, `package.json`, `scripts/check/run.ts` sections of the other side): append-only, small commits, pull --rebase first.
- UI never computes game maths; it reads sim views. The sim never imports from `src/ui/**` or `src/features/**`.
- Every commit must keep `pnpm check` green before pushing to `main`.
- Save-format or id-scheme changes (for example the province merge) get a CONTRACT pin before landing.

## Definition of a good pin
One screen, specific file names, what you need by when. "Need `ArmyView` with {id, name, echelon, strength, supply, order, insigniaId} by the army panel work" beats "need army data".
