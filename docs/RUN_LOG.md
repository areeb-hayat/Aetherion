# Run 6 log (claude-darth, unattended)

Started 2026-12-21. Prompt: `docs/DARTH_PROMPT_6.md`. Read this file first after any context compaction.

## Progress
| Slice | State |
|---|---|
| S0 | done, 7652dc4 |
| E2 | done (full suite 3430/3430 before the save-version lines; those pass in the menu check) |
| E1 | done, dcd5bf4 (full suite 3448/3448) |
| D1 | tables, generated doc and checks done; the measured-battle rules wait for S3 (full suite 3505/3505) |
| S1 | done (full suite 3505/3505) |
| S2 | done (second pass); deploy-to-base order moved to S7b |
| S3 | done |
| D6 | done (full suite 3538 of 3539 then the one stale menu check, which asserted the removed treasury scaling, was updated and passes) |

## S0 baseline (before any change, full suite, 1064 s)
3416 of 3418 checks. Failures: the game-day p95 (41.8 ms against 19.7) and "strikes by click" (0 developments damaged), both as the prompt expected. Figures: `docs/perf/s0-before.json`. Per-slice harness: `node scripts/perf.mjs <label>` then `node scripts/perf.mjs --diff s0-before <label>`.

## S0 after
Game-day mean 14.8 ms, p95 39 ms (limit 3 frames, about 53), worst 78 ms (monthly day, now spread); frame p95 7.9 ms, p99 24 ms, max 63 ms (limit 500); eight-year Nigeria campaign 32 s (was 38 s). Figures: `docs/perf/s0-after.json`. The cheap neighbour lookup (`unitStore.borderingNations`) cut the monthly objectives pass.

## E2
One pace (BUILD_PACE 0.4, whole turns, two at least) for slots and bases through buildTimeDays; overseas posts have no building time so nothing changes there. Slots return money by price (outputScale in the live ledger and in payback). Special-economic-zone taxPerTier now raises treasury tax. Save rules version 1. Checks: developments: E2 ... (3 parts), menu save slots. Year-zero books unchanged. Full suite 3430/3430.

## E1
AI nations now hold money (store/aiTreasury, saved): open at the ledger reserves, settle monthly (surplus plus a 1% of revenue set-aside, less the upkeep of units they raised, capped at a year of revenue), pay for what they build (money and materials), raise (money, stock, and each unit carries an upkeep) and repair. Settled lazily at first use: no daily pass. After five years: 96 AI nations, none negative or over the cap, 3 broke, 17 at the cap. World totals year 3 (India start): output $100.95T (was $100.73T before E1, within the pinned tolerance), unrest 28.0. War openings: the first full run moved five checks (PAK ammunition frozen at zero when an AI build first wrote its depot); fixed by leaving an unwritten depot's ammunition as the flows give it (store/stockpiles spendBag), no pin changed. Perf: scripts/perf.mjs diff against s0-after, nothing worse.
Open under E1: AI research and overseas posts still cost the AI nothing; the AI buys nothing on the market with money yet (A4/S7c).

## D1, S1, S2 rules
D1: config/combatDictionary.ts (speed per live model, hop costs, zone caps, lethality, entrenchment, seasons, supply, luck, competence, morale), docs/COMBAT_DICTIONARY.md (node scripts/combat-dict.mjs), 28 checks. S1: sim/luck.ts (seeded, independent, upsets 1 in 100 only with the lined-up factors, measured 0.8-1.2% over 200k draws, streaks and long gaps present), sim/competence.ts (13 skills, learn, fade, fire factor, veteran hold, age, wear, morale), store/warLedger.ts (record per war, score by cause, exhaustion, ceasefire state, saved), Unit gains born, wear, morale, skills. Save rules version 3. S2: sim/zoneMove.ts has the pure rules (hop cost, speed and carry-over, supply and attrition, catch chance, plain refusals) with 19 checks; the engine still moves by province and distance. Perf unchanged (war ledger syncs once a day).

## D6
config/difficulty.ts (four knob groups, Normal all 1), wired to the player's build and raise prices (and so upkeep), loan interest, luck swing width, AI war appetite and AI skill; generated docs/DIFFICULTY.md; the old starting-treasury multiplier removed. Checks: difficulty: (15).

## For the owner
(none yet)

## Unfinished
- D1: the siege length rule waits for S4 (the other measured rules are checked: `combat dictionary: measured rules`).
- S2 and S3 open items: stack speed for a group order (S13), captured equipment (A-track), zones inside a province are not separate holders (map shows province level).
- S4 to S13, D2 to D5, A1 to A6, S7b, S7c, S8 to S12: not started.

## S1 to S3 second pass (run 6)
Every open item of S0 to S3 was worked: E1 (nothing to charge yet, decision logged), D1 measured rules (dailyLoss 0.025), S1 wired into battle (luck, competence, morale, wear, learning), S2 engine (season, model speed, supply in zones with attrition and turn back, zone caps with funnelling, raid catch roll, control state, plain range refusals), S3 (reserves both sides, trapped, prisoners, withdraw stance, retreat morale and mud), D6 help knob read by order cards. Save rules version 6.
