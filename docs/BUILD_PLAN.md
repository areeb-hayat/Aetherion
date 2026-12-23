# Aetherion build plan (start here for the war, arms, diplomacy and HUD build)

Written 2026-12-21. Any Claude session can pick up work from this file alone. It indexes the specs, lists the slices in build order, and says how to claim one. **Update the status table in the same commit as your work.**

## 1. The specs (all owner-approved, all answers recorded inside)
| Doc | What it decides | State |
|---|---|---|
| `docs/SPEC_ARMS.md` | Arms research (missiles, aircraft, ships, tanks, small arms), plants, typed stockpile, four new stocks (steel, aluminium, electronics, energetics), arms market (orders, purchases, selling used units), unit age and wear | FINAL, nothing built |
| `docs/SPEC_WAR_AND_DIPLOMACY.md` | Pipeline order and no-circle rules (section 0), seeded luck and competence, movement and supply, ground battles in phases, battle clusters, sieges, air, blockades, diplomacy, trade, AI, reports, leased bases and deploy-to-base, unit speed (zones per turn), raids, regions and ministers, goal and help, puzzle map (19.1), slices S1-S13 (section 10), ship-report fixes (section 11) | FINAL, nothing built |
| `docs/SPEC_SHIP.md` | The game that goes out to friends: map, colours, icons, screen, the living week, peace, victories, sound, installer; 17 slices, three looks. Goes before `SPEC_HUD.md` where they differ | Approved, being built since 2026-12-23 (state per slice in its section 15); picture `docs/mockups/ship.jpg` |
| `docs/SPEC_HUD.md` | The new HUD and controls (click a thing, get a card of verbs; four lenses; advisor; first minute), second-pass fixes (section 10) | FINAL, nothing built; mock-up `docs/mockups/hud.html` |
| `docs/UNIT_SPECS.md` + `config/unitSpecs.ts` | The 36 live unit models (health, reach, damage, upkeep, terrain, height), cut models | BUILT |
| `docs/DEVELOPMENT_SPECS.md` + `config/developments.ts` | 69 developments (jobs, growth, unrest, output, payback, stock) | BUILT and PUSHED by claude-darth (e88be33, e15e2b3, fbd6a62) |
| `docs/SHIP_REPORT.md`, `docs/PLAYTEST_LOG.md` | Playtest findings and the ten owner decisions (section 10 of the ship report) | Source for the fixes; mapped in the war spec section 11 |
| `docs/DECISIONS_WHILE_AWAY.md` | Every decision made without the owner, with why | Append, never invent silently |
| `docs/DARTH_PROMPT_5.md` | The prompt that produced the development dictionary | Done |

## 2. Binding rules (from the specs and the owner)
1. **Distance is provinces and zones, time is turns.** No km or days in the game or its text. Speed is zones per turn.
2. **No circular dependencies.** Layers L0-L9 read only lower layers or last turn. Turn phase order is in the war spec section 0. If you need to break it, stop and ask.
3. **Plain words on every screen** (registry labels; no ids or warehouse names); each slice ships a check that scans for them.
4. **Python-free.** Patch with node scripts. Run `node_modules/.bin/tsc --noEmit -p .` and `node --expose-gc scripts/check.mjs --only "..."` from `codebase/`. Never run pnpm in a worktree.
5. **Determinism**: seeded luck; same save, same result.
6. **Performance**: no per-province daily scans; schedule through the AI scheduler; no frame over 500 ms in a turn.
7. **Never invent a decision**: record it in `docs/DECISIONS_WHILE_AWAY.md` and tell the owner.
8. **Commits**: no Claude trailer and no "generated with" line. Push: fetch, merge origin/main (never rebase), `git push origin HEAD:main`, never force. Never commit `*.log`, `graphify-out/`, `codebase/vite.local.config.ts`.
9. **Ownership**: claude-darth owns `src/sim`, `src/store`, `src/config`, ETL and `scripts/check`; the UI session owns `src/ui`, `src/features`, `src/map`. Slices that touch both are allowed when tightly scoped (pins P-070, P-075). Two writers never touch the same files.

## 3. Slices, in build order
Mechanics first, the HUD last. A slice is done when it is pushed, playable, has checks, and this table is updated.

**Arms track (SPEC_ARMS section 9)**
| # | Slice | Needs | Status |
|---|---|---|---|
| A1 | Four new stocks + industry plants (steelworks, smelter, fab, chemical works) as rows in `config/developments.ts`; stock arrays grow 7 to 11, save migration on top of economy save v5 | developments pushed (done) | done (siege session, 2026-12-22); no migration: save rules 16 |
| A2 | Missile research, missile plant, typed stockpile, silo fire picker | A1 | done (siege session, 2026-12-23) |
| A3 | Aircraft research, plant, tooling, build then recruit by one notification button | A1 | done (siege session, 2026-12-23) |
| A4 | Arms market: orders to us, negotiated deals, purchases, selling used units, exercise-driven willingness | A3, S7c, E1 | done (siege session, 2026-12-23) |
| A5 | Ships (shipyards, carriers, subs), then land vehicles, then small arms | A3 | done (siege session, 2026-12-23) |
| A6 | Unit age, wear, retire or upgrade decisions; AI research and plants | A3 | done (siege session, 2026-12-23) |

**War, diplomacy and economy track (war spec section 10)**
| # | Slice | Needs | Status |
|---|---|---|---|
| S0 | Performance first: clear the game-day p95 and 'strikes by click' failures, set a per-slice performance budget and a before/after measure (war spec 23.4) | none | done, S0 commit (run 6) |
| E1 | Full AI economy: AI treasuries, stocks, pays for everything it builds; re-baseline checks and war openings (war spec 23.1) | S0 | done, E1 commit (run 6) |
| E2 | Darth's rulings applied: one build pace for slots, bases and posts; slots on the same footing as buildings; special-economic-zone tax wired (war spec 23.6) | none | done, E2 commit (run 6) |
| S1 | Seeded luck, unit state, per-skill competence, war ledger, `speed` field in the unit spec | S0 | done, S1 commit (run 6) |
| S2 | Reach, supply, zone control, encirclement, hop costs, raids, plain refusals, deploy-to-base order | S1 | done, second pass (run 6); the deploy-to-base order came with S7b |
| S3 | Ground battle phases, flanks, reserves, pursuit, stances, battle clusters, retreat | S1, S2 | done (run 6) |
| S4 | Sieges | S2, S3 | done (siege session, 2026-12-22); reports in S10, more AI use in S11 |
| S5 | Air bases range, sky contest, raids, shield effect on aircraft and missiles | S1, S2 | done (siege session, 2026-12-22), with the air half of D5; more AI use in S11 |
| S6 | Naval phases, blockades (port, strait, wall), neutral rules, amphibious | S1, S2, S5 | done (siege session, 2026-12-22), with the naval half of D5; trade reroutes in S8, more AI use in S11 |
| S7 | War score, diplomacy (relations, treaties, casus belli, ultimatums, talks, mediation, limited aims) | S1; reads S3-S6 | done (siege session, 2026-12-22), with D2; more AI use in S11, reports in S10 |
| S7b | Leased foreign bases (zone lease, rent, term, cancel) | S7 | done (siege session, 2026-12-22), with the deploy-to-base order; other countries leasing from each other in S11 |
| S7c | Deal engine: bundles, relation tiers, AI acceptance score, counters, loans, unit orders, research trade (war spec 21) | S7, E1 | done (siege session, 2026-12-22), with D4; AI countries dealing with each other in S11, the arms market moves onto it in A4 |
| S8 | Trade routes, embargo, tariffs, dependence, smuggling | S6, S7, S7c | done (siege session, 2026-12-22); other countries using the new acts in S11 |
| S9 | Exercises, doctrine, commanders | S3 | done (siege session, 2026-12-22); other countries proposing exercises in S11 |
| S10 | Battle reports, turn account, clubbed notices | S3-S8 | done (siege session, 2026-12-22) |
| S11 | AI: campaigns, blockades, air, diplomacy | S3-S8 | done (siege session, 2026-12-23) |
| S12 | Ship-report fixes not covered above; regions and ministers; delegation; goal and difficulty | per fix | done (siege session, 2026-12-23) |
| S13 | UI and HUD (U1-U9 in SPEC_HUD section 8) | all | done (siege session, 2026-12-23) |
| Final | Every requirement with its check, what no slice had built, scripted playtests | all | done (siege session, 2026-12-23) |


**Dictionary sessions (war spec 24.1)** set every number under calibration rules, before or alongside the slice that reads them: **D1** combat, **D2** diplomacy, **D3** arms, **D4** deals, **D5** naval and air, **D6** difficulty. A slice coder reads the table; it does not invent numbers. Suggested order: D1 with S1-S3, D5 with S5-S6, D2 with S7, D4 with S7c, D3 with A1-A3, D6 last.

**Parallel**: S3 and S5 together after S2; S7 and S8 overlap after S6; A-track after darth's developments push, in parallel with S1-S3 (different files). The owner also wants a **joint military-and-economy spec** after darth's economy work lands: written, `docs/SPEC_WAR_ECONOMY.md`.

**Definition of done**: war spec 24.9.

## 4. How to start a session on a slice
1. Read this file, `docs/HANDOVER.md`, the spec sections the slice names, and `docs/pinboard/BOARD.md`.
2. `git fetch`, check the status table above: if the slice is "claimed", pick another.
3. **Claim it**: change its status to `claimed by <session>, <date>` and push that one-line commit first.
4. Build it, test it with the checks, verify in the real game for anything visual.
5. Record decisions you made in `docs/DECISIONS_WHILE_AWAY.md`; set the status to `done, <commit>`; push.
6. Ask the owner when a request can mean two things; never pick one silently.

## 5. Owner decisions on darth's report (2026-12-21)
Full AI economy (slice E1); one build pace for all, slots on the same footing, special zone tax wired (slice E2); materials to build stay; growth stays small. Details: war spec 23 and 23.1. **E1 must land before S7c, A4 and S12.**

## 6. Also still open (not part of the slices)
- Perf: the game-day p95 check and "strikes by click" fail on clean main.
- Orphan unit-art PNGs of cut models in `src/features/paper/unitArt`.
- `graphify update .` after code changes (never commit `graphify-out/`).

**Run 6 status of the dictionaries**: D1 tables, generated doc and checks done (rules that need the new battle engine are open); D6 done; D5 done with S5 and S6, D2 done with S7, D4 done with S7c; D3 done with A1 to A6.
