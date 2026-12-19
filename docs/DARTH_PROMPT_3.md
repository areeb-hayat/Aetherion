# Brief 3 for claude-darth: recruitment and the resource war economy (paste this)

`git pull --rebase origin main`, then read `docs/HANDOVER.md`, `docs/pinboard/README.md`, `codebase/src/config/stockpiles.ts` and `codebase/src/store/stockpiles.ts`.

**Owner's goal (2026-12-19):** finish the engine and the game. Recruiting from an army base where unit types cost different resources, money and turns. Everything turn-based. Resources in the top bar, consumed every turn; moving troops and missions cost resources, not money; provinces burn resources to keep industry and the economy going, so war has real complications. Trade is in resources, paid in money or bartered.

## Who does what (running in parallel)
- **You (backend only):** `src/sim`, `src/store`, `src/config`, ETL, `scripts/check`.
- **UI session (the other Claude):** `src/ui`, `src/features`, `src/map`, icons. Do not edit these. Need something there? Pin an ASK.
- The meeting point is `src/store/stockpiles.ts`: the screens call only that. Replace the bodies, keep the names and shapes, add fields if you need them.

## Build, in this order. Commit and push after each, with a pin (OFFER) on the board
1. **Stockpiles live** (the UI is waiting on this, so do it first): `stockView` real for every nation. Made each turn from the deposits in provinces the nation controls (`STOCKS[id].from`); occupied ground follows `OCCUPIED.yield`, blockade and damage cut it. Stock is saved and loaded. Calibrate so that at the start world production of each resource about equals world use (measure it, as `sim/market.marketScale` does); write the measured numbers in the config comment.
2. **Consumption:** provinces and industry burn OIL, POWER, FOOD, METAL, RARE each turn by population and GDP; standing units burn FOOD, OIL and METAL upkeep. Money upkeep stays.
3. **Shortages bite, visibly, softly:** FOOD short -> unrest; POWER short -> output and tax fall; OIL short -> units slow, sorties and sailing refused; METAL or RARE short -> builds and recruiting pause. Each is a plain-words notice before it bites ("Oil runs out in 3 turns") and a `short`/`turnsLeft` on the row.
4. **Recruitment:** `recruitPrice` and `useUnitStore.raise` charge money AND resources and take whole turns. Today infantry takes 12 months (52 turns) and a carrier 42 months: far too long. Start from this table (turns), keep it in config, tune it with the bots: infantry 2, support 2, drones 2, airborne/mechanised/special forces/artillery 3, short SAM 3, armoured 4, helicopter/transport/cruise/coastal 4, long SAM 5, fighter/strike/tanker/AEW/SIGINT/ballistic/auxiliary 6, bomber/frigate/satellites 8, destroyer/amphibious/ASAT 10, submarine 12, carrier 20. Recipes: infantry FOOD+METAL; armour METAL+OIL; aircraft METAL+OIL+RARE; ships METAL+OIL; missiles and satellites METAL+RARE; carriers and warheads also URANIUM. Recruiting stays at a base (academy, air base, naval yard).
5. **Orders cost resources:** march, sail, air mission, strike, missile. `orderCost` previews it; the order refuses with a plain reason if the stock is not there. No money charge for moving.
6. **ON HOLD (pin P-068): wait for docs/SPEC_MARKET.md.** ~~Trade:~~ `tradeQuote`, `trade`, `deals`, `cancelDeal`. Buy or sell for money at the market price (`sim/market.priceIndex`), or barter resource for resource; one-off or every turn. The partner needs the surplus, its opinion moves the price, war/sanctions/blockade cut deals. AI nations hold stocks, buy what they are short of, and may offer the player deals.
7. **Turn-based, completely:** nothing may advance outside `endTurn`. Audit every timer in `src/sim`, `src/store`, `src/engine`; durations the player sees are turns. Pin an ASK for any "days/months" text on screens.
8. **AI and balance:** AI recruits and fights under the same costs. Bots (`scripts/check/bots.ts`): military spam must starve; an oil-poor nation at war must feel it and be able to trade or take oil to survive. A 20-year soak must not starve the whole world.

## Rules
- Owner prefers brief answers. Ask (pin) when something can mean two things; never invent a decision. New numbers are measured or marked "our pick".
- Every step leaves `tsc --noEmit` and `node --expose-gc scripts/check.mjs` no worse than before; add a check for each new rule.
- Small commits, `git pull --rebase origin main`, `git push origin HEAD:main`, never force. No co-author trailer. Never commit `*.log`, `graphify-out/`, `codebase/vite.local.config.ts`.
- Old saves may stop loading: bump the version and say so in your pin.
