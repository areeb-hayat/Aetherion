# GDD coverage: where the 29 chapters stand (2026-12-18)

Source: `docs/aetherion.md` (GDD v3.0), the "DONE" sections of `codebase/PHASE1_STATUS.md`, the 21 `ponytail:` ceilings written into the code (each names what was left out and why), and the checks. **The GDD is not complete.** It is broad and playable; the table says exactly what is missing so it can be finished in the order that matters for play. "Built" means a store or sim module, a screen where the player acts, and checks; "Built, with ceilings" means the chapter works but the code names parts left out.

| Ch | Title | Status | Where it lives | What is missing (named in code) |
|---|---|---|---|---|
| 01 | Core philosophy | Built | people and ministers (`store/peopleStore`), decisions (`store/dilemmas`), objectives, legacy | none: the player is the state apparatus, not a ruler |
| 02 | Tick engine | Built | `engine/`, `sim/aiScheduler` (a day cut into jobs) | game-day speed p95 sits at the limit on a loaded machine (see PLAYABILITY.md) |
| 03 | 200-nation AI | Built | `sim/aiScheduler`, `sim/aiForeignPolicy`, `store/aiDoctrine` | AI has no treasury of its own (it is read off its books) |
| 04 | War spectrum | Built | raids, assaults, air and sea war, coalitions, world-war summit (`store/wwpiStore`) | none named |
| 05 | Coalition warfare | Built | `sim/coalition`, `config/coalition` | none named |
| 06 | Dialogue | Built, with ceilings | `sim/dialogue` | **3 of the 8 dialogue types** ship |
| 07 | Neutral nations | Built, with ceilings | `config/neutrality` | strict neutrality's transit revenue; armed neutrality |
| 08 | Escalation ladder | Built | `config/escalation`, `sim/escalationNow` | none named |
| 09 | Arms market | Built, with ceilings | `store/armsStore`, `config/arms` | no negotiation or counter-offers (9.2 step 3); munitions not a traded good |
| 10 | Technology transfer, reverse engineering | Built (slice 1) | `config/reverse`, `sim/reverse` | licensed production, co-development, technology transfer |
| 11 | Peacetime trade | Built, with ceilings | `sim/trade`, `store/tradeViews` | trade is aggregate value by four resource categories, not goods |
| 12 | Diplomatic action menu | **Partial** | `config/diplomacy` (14 actions), `sim/dialogue`, pledges, overseas bases | the 12.1 list also has formal protest, warning, request meeting, apology and reparation, FOB lease, debt relief; 12.2 multilateral actions are only the UN and summit paths |
| 13 | Population and domestic politics | Built, with ceilings | `sim/pops`, `sim/election`, `sim/regime` | POPs are **national**, not per province as the chapter describes |
| 14 | Macro economy, resources, industry | Built | `sim/economy`, `sim/industry`, `sim/market`, buildings | none named |
| 15 | Sovereign finance | Built | `store/economyStore` (bonds, IMF, default), `sim/finance` | none named; A2 added borrowing past a dry treasury |
| 16 | Military hardware and doctrine | Built | `config/models`, `store/recruit`, `sim/orbat` | missile, drone and recon batteries are not in the order of battle |
| 17 | Nuclear lifecycle | Built, with ceilings | `store/nuclearStore`, `config/nuclear` | two of Sagan's three motives (domestic politics) |
| 18 | Operational warfare | Built, with ceilings | `store/landWar`, `sim/supply`, `config/warfare` | refinery fire and semiconductor fab strikes need refineries and fabs modelled |
| 19 | Intelligence | Built, with ceilings | `store/covertStore`, `config/covert` | **4 of the 7 covert operations** ship |
| 20 | Grey zone | Built, with ceilings | `config/greyZone` | **rungs 4 (cyber), 6 (border provocations), 7 (covert military)** of the ladder; cyber exists as a war action (`store/warfare`) |
| 21 | Unrest, insurgency, coups | Built | `store/coups`, `store/politicsStore`, `store/regimeStore` | none named |
| 22 | Historical memory | Built, with ceilings | `store/memoryStore`, `config/memory` | colonisations are not seeded |
| 23 | National development | Built | `store/buildings`, zones, roads, `store/economyStore` | none named |
| 24 | Map views | Built, with ceilings | `config/overlays`, `features/map` | overlay ramps for the opening years |
| 25 | Roadmap | n/a | `docs/PROGRESS.md`, `codebase/PHASE1_STATUS.md` | desktop build not done (Part B3 of brief 2) |
| 26 | Notifications and event feed | Built | `store/notificationStore` (world desk folded to one line a day), alerts, Inbox | none named |
| 27 | Undeclared war | Built (slice 1) | `store/pretexts`, `act('attack')` | further slices |
| 28 | Peace process | Built, with ceilings | `sim/peace`, `config/peace`, `store/peaceOutlook` | humanitarian pause; security guarantees and prisoners tracks |
| 29 | Dev tools | n/a | `pnpm dev`, `pnpm check`, `scripts/check/bots.ts` | `pnpm desktop` not built on a clean machine this session |

## How the additions from the other documents fit the chapters
Everything added by the play-test and interlock work was built on chapter systems, not beside them:
- **Economy you can win** (boosts, budget decision, election-year spending): chapters 14, 15, 21.
- **Decisions by kind of state, new government card, rival**: chapters 13, 21, 26.
- **Objectives with growth payouts**: chapters 14 and 21 (stability and legitimacy).
- **War screens, odds before committing, group assault, peace outlook**: chapters 18 and 28; **missile stocks, cyber, mines**: chapters 16, 18, 20.
- **Army needs money and people** (upkeep a ledger line, borrowing past a dry treasury, workers in uniform): chapters 14, 15, 16.
- **Terrain steps per zone** and **Nation drawer lists**: chapters 23 and 24, and the player's one-screen view of chapters 13 to 15.
- **Legacy score** (growth, sound money, lost governments): the measure the bots use for "did this strategy win".

## Order to finish the GDD (by what it adds to play)
1. Ch 12 full action menu (protest, warning, meeting, apology, FOB lease, debt relief) and Ch 6 dialogue types: they are the player's voice in every other chapter.
2. Ch 20 grey-zone rungs and Ch 19 covert operations (the three missing): deniable play is the alternative to open war the interlock report asks for.
3. Ch 13 per-province POPs (the national model hides regional anger from the election and unrest rules).
4. Ch 28 humanitarian pause, guarantees and prisoners; Ch 10 licensed production; Ch 9 negotiation.
5. Ch 16 batteries, drones and recon in the order of battle.
