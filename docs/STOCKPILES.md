# Stockpiles and the resource war (brief 3, built 2026-12-19)

Six resources (OIL, POWER, FOOD, METAL "Materials", RARE, URANIUM) are made, burnt, spent and held by every nation. A turn is one week of the campaign clock. The screens call only `store/stockpiles.ts`.

**Since 2026-12-24 every amount is a real one**: thousands of barrels of oil, thousands of tonnes of food, materials and coal/gas, tonnes of rare materials (`config/realGoods.ts`; words in `lib/amount.ts`). What a deposit gives follows what its country really makes (`groundYield`, `worksYield`), what a country uses follows its people, industry and army. World making a turn: oil 683,776, power 220,432, food 68,083, materials 70,530, rare 25,306, uranium 1,048. Older numbers below are in points and kept for the reasons only.

## Files
| File | What |
|---|---|
| `config/stockpiles.ts` | types, `STOCKS` (what feeds each), calibration (measured numbers in the comment), `STOCK_USE`, `STOCK_RULES` (cap, start, blockade/damage cuts, the bites), `UNIT_INTENSITY`, `BURN_PER_WEIGHT`, `WAR_TEMPO`, `RECIPE_*`, `ORDER_MULT` |
| `config/installations.ts` | `RAISE_TURNS` (turns to raise a unit, by type) |
| `sim/stockpiles.ts` | pure: what the ground makes, what each nation burns, the open-market top-up (`computeFlows`), `unitBurn`, `recipeOf`, `capOf`, `openingOf` |
| `sim/stockChannel.ts` | the share of each need left unmet last turn, published for the systems that feel it (oil pace and refusal, power multiplier, build pace, recruit refusal) |
| `store/stockpiles.ts` | the contract with the screens + state (`aetherion-stockpiles` v1): `stockView`, `recruitPrice`, `orderCost`, `payOrder`, `bagShort`, `spendBag`, `tickStockpiles` (once a turn), notices, `slowBuilds` |
| `lib/turnText.ts` | `turnsOf`, `turnWord`: every duration the player reads |

## The turn (`tickStockpiles`, run by the daily pass, acts once per 168 h)
For each nation: stock += made + bought - (baseline + extra), to a cap; a short is the share of the need left unmet.
- **made**: deposits (`STOCKS[id].from`, one point = one unit a turn) in the provinces the nation CONTROLS; an occupier gets `OCCUPIED.yield` (0.4), the owner nothing; a blockaded province yields 70%, one with something knocked out 50%. Times `yield follows use` (new mines open as fast as the world's use grows, so peace never starves the world).
- **baseline use**: provinces and industry by people and GDP, forces by defence budget (`STOCK_USE`), split so that at year zero world making == world use (OIL 3,278, POWER 7,452, FOOD 28,862, METAL 14,377, RARE 2,028 a turn; URANIUM 688 is made and kept).
- **extra use**: units raised this campaign burn FOOD, OIL, METAL by type; units on a standing mission or fire order burn `ORDER_MULT` x as much while it stands; a nation at war burns `WAR_TEMPO` more on all its forces.
- **bought** (the open market, P-068/P-070: the UI session may replace it): covers the nation's PEACETIME import need (what it burns less what its own ground makes at full yield) while the world has a surplus, less what comes from enemies and embargoers, less the nation's ports under blockade. Ground lost in a war does not add to the need (the loss falls on the depot) and ground taken does not subtract from it (the gain goes into the depot), so conquering oil helps. It costs no money (the GDP model carries it). It does not restock a drained depot.

## What a shortage does (all proportional to the share unmet, config `STOCK_RULES.bite`)
FOOD: unrest. POWER: up to 15% off output and tax. OIL: units slow to 40% of pace; `fly`, `sail` refused and squadrons grounded over half unmet. METAL or RARE: builds, projects and forming units slow by the share unmet; `raise` refused over half. The player is told first: "Oil runs out in 3 turns", "Oil has run out", "Oil is back".

## Spending
- `raise`: money (`priceOf`) AND the recipe (`RECIPE_TURNS` = 52 turns of the unit's own burn, in the stocks of its kind) AND whole turns (`RAISE_TURNS`). The AI pays the recipe too.
- orders: `orderCost(unitId, target)` = `ORDER_MULT` x burn x turns (the straight line over the unit's speed). `move`, `sail`, `land`, `raid` pay it now; `fly`, `fire` check it and then burn it each turn they stand. No money.

## Tuning knobs (our picks; the bots decide)
`STOCK_USE.*.mil`, `WAR_TEMPO`, `ORDER_MULT`, `RECIPE_TURNS`, `UNIT_INTENSITY`, `STOCK_RULES` (cap 26 turns, start 8, blockade 30%, damage 50%, the bites).

## Checks
`stockpiles: ...` (nine) and `turn-based:` in `scripts/check/run.ts`; `scripts/check/turn-text.json` is the allowance for day/month words in stores and sim (may only shrink).

## Open
- Trade, money prices, restocking and the AI's deals: `docs/SPEC_MARKET.md` (UI session, P-070).
- Screen texts that still say days/months: `docs/TURN_TEXT.md`.
