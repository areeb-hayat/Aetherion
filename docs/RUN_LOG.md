# Run 6 log (claude-darth, unattended)

Started 2026-12-21. Prompt: `docs/DARTH_PROMPT_6.md`. Read this file first after any context compaction.

## Progress
| Slice | State |
|---|---|
| S0 | done, 7652dc4 |
| E2 | done (full suite 3430/3430 before the save-version lines; those pass in the menu check) |
| E1 | done (full suite 3448/3448) |

## S0 baseline (before any change, full suite, 1064 s)
3416 of 3418 checks. Failures: the game-day p95 (41.8 ms against 19.7) and "strikes by click" (0 developments damaged), both as the prompt expected. Figures: `docs/perf/s0-before.json`. Per-slice harness: `node scripts/perf.mjs <label>` then `node scripts/perf.mjs --diff s0-before <label>`.

## S0 after
Game-day mean 14.8 ms, p95 39 ms (limit 3 frames, about 53), worst 78 ms (monthly day, now spread); frame p95 7.9 ms, p99 24 ms, max 63 ms (limit 500); eight-year Nigeria campaign 32 s (was 38 s). Figures: `docs/perf/s0-after.json`. The cheap neighbour lookup (`unitStore.borderingNations`) cut the monthly objectives pass.

## E2
One pace (BUILD_PACE 0.4, whole turns, two at least) for slots and bases through buildTimeDays; overseas posts have no building time so nothing changes there. Slots return money by price (outputScale in the live ledger and in payback). Special-economic-zone taxPerTier now raises treasury tax. Save rules version 1. Checks: developments: E2 ... (3 parts), menu save slots. Year-zero books unchanged. Full suite 3430/3430.

## E1
AI nations now hold money (store/aiTreasury, saved): open at the ledger reserves, settle monthly (surplus plus a 1% of revenue set-aside, less the upkeep of units they raised, capped at a year of revenue), pay for what they build (money and materials), raise (money, stock, and each unit carries an upkeep) and repair. Settled lazily at first use: no daily pass. After five years: 96 AI nations, none negative or over the cap, 3 broke, 17 at the cap. World totals year 3 (India start): output $100.95T (was $100.73T before E1, within the pinned tolerance), unrest 28.0. War openings: the first full run moved five checks (PAK ammunition frozen at zero when an AI build first wrote its depot); fixed by leaving an unwritten depot's ammunition as the flows give it (store/stockpiles spendBag), no pin changed. Perf: scripts/perf.mjs diff against s0-after, nothing worse.
Open under E1: AI research and overseas posts still cost the AI nothing; the AI buys nothing on the market with money yet (A4/S7c).

## For the owner
(none yet)

## Unfinished
(none yet)
