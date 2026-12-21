# Run 6 log (claude-darth, unattended)

Started 2026-12-21. Prompt: `docs/DARTH_PROMPT_6.md`. Read this file first after any context compaction.

## Progress
| Slice | State |
|---|---|
| S0 | done, 7652dc4 |
| E2 | done (full suite 3430/3430 before the save-version lines; those pass in the menu check) |
| E1 | in progress |

## S0 baseline (before any change, full suite, 1064 s)
3416 of 3418 checks. Failures: the game-day p95 (41.8 ms against 19.7) and "strikes by click" (0 developments damaged), both as the prompt expected. Figures: `docs/perf/s0-before.json`. Per-slice harness: `node scripts/perf.mjs <label>` then `node scripts/perf.mjs --diff s0-before <label>`.

## S0 after
Game-day mean 14.8 ms, p95 39 ms (limit 3 frames, about 53), worst 78 ms (monthly day, now spread); frame p95 7.9 ms, p99 24 ms, max 63 ms (limit 500); eight-year Nigeria campaign 32 s (was 38 s). Figures: `docs/perf/s0-after.json`. The cheap neighbour lookup (`unitStore.borderingNations`) cut the monthly objectives pass.

## E2
One pace (BUILD_PACE 0.4, whole turns, two at least) for slots and bases through buildTimeDays; overseas posts have no building time so nothing changes there. Slots return money by price (outputScale in the live ledger and in payback). Special-economic-zone taxPerTier now raises treasury tax. Save rules version 1. Checks: developments: E2 ... (3 parts), menu save slots. Year-zero books unchanged. Full suite 3430/3430.

## For the owner
(none yet)

## Unfinished
(none yet)
