# Decisions taken while the owner was away

The owner (2026-12-19): "make sure no decision or question from me stops you and you keep working while i am away."
So each open question takes the recommended answer. **Change any line and we change the game to match.**

## Market and trade (docs/SPEC_MARKET.md, "Open questions")
| # | Question | Taken |
|---|---|---|
| 1 | How dear is trade? | *Replaced 2026-12-24 by real prices and imports paid in full.* It was: the state's cut (0.28) plus the import allowance. |
| 2 | Do buying and selling start switched on? | Yes, both. |
| 3 | What do sanctions do? | 25% dearer; contracts carry on. |
| 4 | Does cutting ties end a contract? | Yes. |
| 5 | Supplier cannot deliver one week? | The contract ends at once. |
| 6 | Join or leave the EU, Gulf, ASEAN, BRICS? Is BRICS a trade bloc? | Yes and yes. |
| 7 | Who is oil-rich: the map or real life? | Real life for oil, gas, coal and uranium (built last). |
| 8 | Can a bloc member embargo another? | No, leave the bloc first. |
| 9 | Contract lengths? | Fixed 4, 13, 26 or 52 weeks, renewable. |

## Recruiting
| Question | Taken |
|---|---|
| "All units from military bases" | A unit is raised only at its matching base: land units at a barracks, aircraft at an air base, ships at a naval yard. Buttons elsewhere lead to the base. |

## Bases, map and ammunition
| Question | Taken |
|---|---|
| Air base and naval yard limit | 3 units each, whatever the level. A ship counts only while in port. |
| Ammunition: what needs it? | Attacks, strikes, missiles, bombardment. Defending is free. |
| Where does ammunition come from? | Factories only (25 a turn); each army starts with up to 3 at its bases. |
| How many zones per raw resource? | One per two points of richness, one resource a zone, never the city. |
| Deposits with no works (gold, gems, cotton) | Shown on the map, nothing to build on them. |
| City drawings | Removed; names, developments, units and resources remain (all but units can be switched off). |
| Trade with "Disputed Territory" | None. |
| What the market buys for you | The peacetime gap only; war and new units come out of the depot, which refills once they stop. |

## Answered by the owner (2026-12-21)
| Question | Taken |
|---|---|
| Antarctica as a country | Hidden from the country lists, new-game picker, deals and trade; still on the map. |
| Renew a trade deal | Yes: a Renew button on the deal and on the "ends in 2 turns" notice, same terms, same length (at most 52 turns). Refused if we are not on trading terms. |
| Export-boom in a quiet India game | Kept as a real decision. It comes up by the luck of the fortnight, so the check now asks only that the economy puts some decision to the player. |
| Saving mid-operation | A reload must keep running operations exactly (the check stays). |
| Province names | Shown when zoomed in (with the Place names chip); the province under the screen's middle is always named in a chip under the top bar. |

## Notices, building and earnings (2026-12-21, owner's requests)
| Question | Taken |
|---|---|
| What does clicking a notice do? | Opens the speaker's full card on the stage with the actions as its buttons (Accept / Decline / Renew / Improve ties / Buy ... and Noted). Any button, or Noted, takes the notice off the stack; Dismiss on the toast still does too. The toast no longer unfolds. |
| Trade offers | Their notice carries Accept and Decline; a deal about to end carries Renew. |
| Clicking a zone with a raw resource, in the build menu | Starts that resource's works there at once (cost shown in the notice after). Other zones still list what may stand there. |
| How many works of one resource in a province? | One to each deposit zone of it (not the table's "at most"). A works draws its zone's share of the deposit: all zones worked give the full +50% once. |
| Construction time | 0.4 of the old table (`BUILD_PACE`), min two turns; repairs unchanged. |
| Earnings | The build tiles say "+$M/turn" and "+N food/turn"; a standing development opens to the whole list: treasury, output, upkeep, resources, effects. |

## Round 3 (2026-12-21, owner's requests)
| Question | Taken |
|---|---|
| Replies to a choice on a notice | Shown on the same paper card (the answer in place of the text), with one Noted button that closes it. No second toast. Echoes of the player's own orders and build starts go to the log only (`GameEvent.quiet`). |
| Insurgency in another country | No notice. It shows on the map and in the world pages. Ours still does. |
| Bases | Every build needs a zone: the base screen says "Click a zone on the map first". The zone is kept on the base (`Installation.zone`, `baseAt` while building). The store still accepts no zone (checks, AI) and falls back to the old automatic spot. |
| Research for savings | Seven techs with `perk`: Public procurement / Framework contracts (buildings -10% / -10%), Prefabrication / Modular construction (-20% / -20% time), Reserve system (units -25% time), Mass production (-10% cost), War economy (-10% cost, -15% time). Stack by addition, never below half. Applies to every nation that knows them. |
| Market spam | A building's output and trade now scale with the share of the province's people it covers (default 1M). Output the buildings add also burns stock: each 1% of output added burns 0.3% more of the baseline oil, food and materials (`BOOM_USE`), so spam meets shortages. Payback checks relaxed from 1 to 4 years. |
| Troop click | Clicking our troops picks them and nothing else; a click while troops are picked is their order, never a build menu. |
| Deposits | A deposit lies on 0.75 x its size in zones (was 0.5), keeping one zone free. |
| Trade deals and regard | A deal card says turn X of N, what each side sends per turn and over the term, and what ending it costs. Regard: +1 every 4 turns kept, +3 when the term runs out whole; ending early costs -6 scaled by the share of the term left (never under a quarter); not delivering (either side) costs the full -6. Deals alone cannot lift regard past +25 with one country, so sign-cancel loops only lose and a hoard of deals buys nothing more. (`config/stockMarket`) |

## Unit specs (docs/UNIT_SPECS.md, `config/unitSpecs.ts`) — 2026-12-21
| Question | Taken |
|---|---|
| Which units stay? | The 43 models the silhouette library kept (41 drawn, plus the cruise and coastal launchers that share art). The 27 cut ones (trucks, engineers, command, radar, EW, riot police, swept-wing fighter, propeller / swing-wing / future bombers, transports, tanker, AEW, utility / heavy helicopters, tiltrotor, armed surveillance drone, quadcopter, landing craft, oiler, satellites) can no longer be raised by the player or the AI. Units a nation already fields of those types stay and keep working, so no war, detection or supply rule breaks. |
| What does a unit cost to exist? | Money: a share of its price a year (infantry 3-6%, tanks 8-10%, aircraft 11-20%, ships 6-10%), paid weekly. Stock a turn: oil, ammunition, food, materials, spares, by model. Foot soldiers and nuclear boats burn no oil; a laser burns no ammunition. |
| Do orders cost anything? | No. A march, a sailing and a patrol burn nothing beyond what the unit burns standing (this reverses brief 3 step 5). Firing still spends ammunition; strikes and missile salvos still spend rare parts. |
| Height | A unit standing above the force that attacks it takes up to 30% less damage (infantry full, guns 60%, armour 45%, aircraft none); attackers coming down on a position get it too. On top of the defender's existing fire bonus from a climb. |
| Ground | Armour in a city keeps the GDD's -30% and is not charged twice. Carriers 0.85-0.9 in towns, jungle and hills; guns 0.9 in mountains and jungle; helicopters 0.85-0.9 in mountains and desert. Floor 0.75. Marching speed stays with the terrain axes. |
| Health, damage, reach | Public approximate figures scaled to brigade / squadron / ship. Health: a rifle brigade 1,000. Damage is hp off an equal target a day. The battle engine still resolves with unit power and role (so balance is unchanged); the spec's damage table is held to the same type-vs-target matrix (`ENGAGES`) by a check. |

## Open questions from the playtest (darth, 2026-12-21). NOT decided; see docs/SHIP_REPORT.md
Each is a real fork in the game design that the playtest ran into. **All ten were answered by the owner on 2026-12-21; the answers are in `docs/SHIP_REPORT.md` section 10.** The table below keeps the questions as asked.
| # | Question | What I saw |
|---|---|---|
| 1 | What should stability 0 do to a country? | India: 655 provinces broke away at once from turn 15, with no notice and no change on the map; USA sat at 0-2 for 8 turns and nothing visible happened. |
| 2 | Should the price of declaring war depend on who and why, and should the player always be able to end it? | Every war I started cost 35 prestige and a stability crash, for a 2.6M-person island and for Pakistan alike; three peace approaches got no answer in 30-60 turns. |
| 3 | Should an empty stockpile hurt, and how? | Oil, materials and rare materials sat at 0 for 20+ turns with no visible effect. |
| 4 | Is "markets everywhere" meant to be the best peacetime plan? | Five Markets in Estonia returned about +$8.9M/turn for $156M (17-turn payback); the same in every zone would be about +78% revenue (extrapolated, not played). |
| 5 | Should the top bar show the real change in money for the coming turn, or the yearly average? | USA: bar -$9.6B/turn, real change +$0.2B most turns with lumps of -$4.1B and -$42.6B. Estonia: bar negative while cash rose. |
| 6 | Should a small nation start with an army and bases? | Estonia: 0 land, 0 air, 0 naval, no bases, while the top bar says "Troops 7.0K". Air bases and naval yards start full (3/3) everywhere I looked. |
| 7 | Should "Tactical strike" be named for what it is, and kept in the same panel as ordinary war actions? | It is a nuclear release behind a two-step confirm. |
| 8 | How many notices per turn is right, and should old ones expire? | 8 after a quiet first turn, 25-38 stacked in war, two January toasts still on screen 45 turns later. |
| 9 | Should the player be able to order land troops across the sea? | I could not attack Cuba at all; the order was silently dropped. |
| 10 | What is the reason to keep playing in peace after the first 20 turns? | Estonia: stability 100 by turn 21, nothing asked of the player afterwards. |
## The development dictionary (darth, 2026-12-21; `docs/DEVELOPMENT_SPECS.md`, `config/developments.ts`)
Every row of every development in one table, held to rules by checks. **Change any line and we change the table to match.**
| Question | Taken |
|---|---|
| What is a "development"? | Every building (57, with the new shield sites), the six slots per tier, the three military bases per level, and the three overseas bases per tier. The row table also has a place for a reserved (pending) row; none is in use. Nothing retired. Price, time, ground and national effects stay where they were (config/buildings, infrastructure, installations, overseas); the new table is joined to them by code. |
| Where do the new numbers live? | `config/developments.ts`: jobs, growth, unrest (with fade and anger), stock to build and run, payback class. The effects of what the player sees come from `sim/developments` (one function, read by the building store, the unrest model and the checks). |
| What does a building return in money? | **Its return follows what it cost, not how rich the people around it are** (`outputScale`: price level over income, read at $12,000 a head). Before, a building's `trade` was a share of the province's OUTPUT paid whole into the treasury: a $30M market returned its price in weeks in a rich nation. Now `trade` is a share of the province's trade revenue (1.2% of output), like a slot's, and about 25 `gdp` shares were refitted: roads, farms, suburbs, skylines, markets and airports pay back in about 2-3 years (a market in 1.8), a refinery, a tunnel, a hospital, a school, a university in about 15-25, power plants, police, parks, bases and silos never in money (40+ years). No row pays back in under nine months in a rich nation. |
| Markets everywhere? | Limited by demand (the owner's answer to playtest question 4). Two buildings of one kind cover the same people, capped at everyone in the province; a second market in a town of 300,000 adds no output and no staff. A building earns money from at most 5 million people. |
| What is the most one province can feel? | Jobs at 35% of its workforce, calm or grievance at 14 unrest points, growth +3 / -2 points a year (for 8 years each), output and growth lift together at 30% of the province, people drawn in at 20%. |
| Unrest from buildings | Province by province, every day, from the table, faded by age and reversed when the building is bombed or closed (a civil calm turns into anger at 0.4-0.8 of itself while it is out of service; a grievance just goes). It replaces the monthly nation-wide pulse, which was worth between a ten-thousandth of a point (a big nation) and a few hundredths (a small one) a month. A state building (parliament, cyber command) spreads over every province of the nation, by the people it covers over the nation's. Slots keep the calm province unrest already gives (2 points a tier delivered), now zero while the tier is knocked out. |
| Jobs | A building is staffed for its size; a service (hospital, school, market, police, stadium, worship, airport, arcology, vertical farm) for the people it really serves. A crew of 2,000 job-years per $1bn of table price works on it while it is built. Jobs fill the people out of work first (14% of the workforce in a poor nation, 5% in a rich one); each point of the workforce put to work takes 0.6 points off unrest (at most 6); jobs beyond that draw households in (2.4 people a job, half of them come, never more than 20% of the province), who join the nation's people. |
| Growth | Points a year a development adds to its own province for 8 years after it opens (negative drains it), scaled by the people it serves; it shows as a level (the lift so far) in output. The numbers are small (a university 0.03, a hospital 0.08, rail 0.25 a tier): what a building does to growth in the real world is small. |
| Bases | Only what is built from now on counts (seeded bases are inside the nation's figures). Army base 1,500 jobs a level, +0.6 unrest, -0.05 growth, local trade 1% of output; air base 1,100 / +0.5 / -0.03; naval yard 2,400 / +0.2 / **+0.04** (a harbour grows). Each level after the first adds 25% of the base's unrest to every level (an overbuilt base is a worse neighbour). Upkeep is the share of its price the slot it is priced as takes (4-5% a year), charged in the defence line of the ledger. Overseas posts we ask for (not the 19 seeded ones) bring jobs, trade and 1.5-2 unrest a tier to the host's capital province. |
| Stock to build and to run | Materials 4 per $1bn of table price, plus the row's own (uranium and rare parts for reactors, silos and spaceports). A depot that lacks them refuses the build with the reason (the player's builds; the AI pays no stock, as it pays no money: no AI treasury is modelled, and charging its depots moved a war's opening in the checks); cancelling gives half back. Running burns: coal plants 4 gas-and-coal a turn, refineries 1, ammunition factories 5 materials, forts 0.4 materials and 0.3 food a tier, bases 1-1.5 of fuel or food a level, mines a little fuel. Burns are added to the nation's flows only for what is built from now on. |
| `BUILD_PACE` | Stays at 0.4 for buildings. It does NOT apply to the six slots (150 to 428 days a tier), the bases or overseas posts, which take their table time (an overseas post is a request, no build). **Owner to rule.** |
| Starting ammunition factories | Marked `seed`: they stand up in no time at the start and are inside the nation's figures, so the table does not count them. |
| The air-defence development | It landed while I worked (shield site MIL-07, large shield site MIL-08, plus the old air defence site MIL-04): all three have rows (small, region-wide: a few hundred jobs, a little unrest, a little drain on growth, materials to build). The reserved row is retired; its files were not touched. |
| Found, not changed | The special economic zone's `taxPerTier` is in the table and nothing reads it. A slot's money return is much slower in a poor nation (27 years at $2,500 a head) than a building's (about 3): owner may want the slots on the same footing. |

## Shield sites (air defence as buildings)
| Question | Taken |
|---|---|
| Old air-defence units that nations start with | **Kept working until lost.** Not converted at campaign start: a conversion would move 27+ batteries per nation to provinces and change every air, war and balance figure at day 0. The air war reads the old units and the new sites together. Only new air defence is a site (the old models cannot be raised). |
| Two tiers | Shield site (30 km, spec row ADA-02) and Large shield site (150 km, spec row ADA-03). Interception strength is still `config/air` MISSILE.intercept: small stops cruise only, large stops ballistic badly. |
| FUT-02 (laser air defence) | Not a third site. No spec number from it is used yet; it stays a spec row until the owner says what a laser shield should be. |
| Health and effectiveness | Health 0..1. Effectiveness = health, less 40% right after a hit, fading over 14 days. Mends 8% a turn once a turn passes without a hit. At 5% or less it is destroyed and has to be built again. |
| Price | Small $0.4bn / 140 days, large $1.6bn / 270 days (our pick); upkeep share is the spec's money share (7% and 9% a year); stock burn is the spec's row at its health. |
| Where it works | Only while its builder still holds the province (an occupied site is dark). |
| Computer nations | Each starts at most one a month, in its biggest district without one, up to 1 + 2 per trillion of output (cap 6). Large ones first when rich. Free, like their other buildings. |
| Hover | Hovering a site on the map greys everything outside its radius (distance between province centres). Same lit-province mechanism as picking a unit. |
| Stock the sites burn | Only the player's sites burn stock a turn (spec row, at health). A computer-controlled nation's depot is a baseline, like its starting forces, so its sites burn none: counting them starved small nations in the three-year peace check. They still cost no treasury (no AI treasury is modelled). |

## Strikes, zones, carriers and ships by the dictionary — 2026-12-21
Code: `sim/specFire.ts` (the one place `dmg` and `hp` meet), `store/zoneDamage.ts` (wear on a zone), wired into `store/airWar.ts`, `store/navalWar.ts`, `store/operations.ts`, `store/warfare.ts`, `store/carriers.ts`. Checks: "spec damage: ...".
| Question | Taken |
|---|---|
| How is a strike's damage worked out? | hp off the target = the strikers' `dmg` on the target's class x strength x effectiveness x the share that got past the defence; share of the target's strength lost = hp / (target hp x its strength). Escorts, scrambled fighters, patrols, AEW and air defence still decide the share that gets past (sim/air), so they cut the damage as before. Several targets share one strike's damage equally. |
| What class is a target? | Tracked = armour; foot and wheeled = troops and guns; aircraft, helicopters, drones = aircraft; ships = ship; submarines = submarine. Our picks: an aircraft parked on the ground is hit as troops and guns (a bomb, not a dogfight), and a submarine alongside is hit as a ship. |
| Strike drones vs armour hack | Removed: the spec rows (drone swarm 40 soft / 26 armour, one-way drone 24 / 14) already say it. |
| Zone damage | Structure damage piles up as wear on a zone (cap 1,600). Every 120 hp of wear knocks out one development (at most three a day), which then follows the building store's own hurt / repair. Untouched wear is patched 14 hp a day, so a bomber wing (90 a day) takes about a day and a half per development, a destroyer (19) a week. Our picks. Wear is not saved. |
| Splash | Units of the defender standing in a struck zone and not aimed at take 15% of the blast, by what they are: troops all of it, tanks 35%, aircraft 60% and ships 50% in their berths. Infrastructure strikes (power, rail, port, runway) lose 1,200 structure hp for the whole installation. |
| Shelling and shore bombardment | Guns use the same arithmetic on troops and on the zone. A ship has no ground row (a destroyer's soft and structure are 0), so its guns and missiles reach the coast at 35% of its anti-ship damage on troops and works, 20% on armour; a carrier's own rows win where higher. Units in the zone that the gunners did not find still take splash. |
| Naval fights | Each ship shoots every enemy ship it can find, by hull class, its damage shared among those it can hurt; both sides fire from the same morning. Submarines are found only by an escort that hunts them (config/naval ASW); unhunted they hit and take nothing. A carrier or amphibious ship is screened: each escort in the cell takes 12% of the fire meant for it, down to half. Replaces the old role matrix for ship-vs-ship (`sim/naval.navalDay` is kept for its own check). |
| Coastal batteries | A coastal battery's anti-ship damage (60) by the spec, on its prey's hull; still pays two cruise-missile units of stock. |
| Carriers | Hull 9,000 hp; lost below a tenth, like any ship (carriers.syncCarriers now uses the same figure, so a carrier sunk by air or sea takes its wing down at once). Below half strength the flight deck is out: squadrons aboard cannot launch until it is mended. The air wing strikes from the sea within its model's reach as before. |
| Damaged ships | Below half they still limp to the nearest yard. Idle in a port with a naval yard of their own, a hull now mends twice as fast again as a brigade on its base (config/naval NAVAL.yardMend = 2, on top of RECOVERY.onBase). |
| Ammunition, rare parts | Unchanged: a standing strike spends ammunition and rare materials a turn (store/stockpiles orderBag); an out-of-ammunition nation flies no strikes. Ships' ammunition is their standing burn. |
| Player-facing | The unit card says "Can hit ..." in plain words and, for a carrier, how many places are taken and whether its deck is out; the order hint (reach) says what the unit hits; the sea-battle notice says what each side lost. No codes, classes or hp on those lines. |
| Not done | Amphibious landings are unchanged (lift of three brigades, sea held by our warships). Land-battle damage is untouched (still the combat engine). |

| Cut again (owner, 2026-12-21) | Infantry fighting vehicle, mine-protected truck, one-way attack drone, drone swarm: no ink art, cut from the roster. Mechanised brigades are now wheeled carrier and robot vehicle; the plain mechanised row is the wheeled carrier. 39 models remain. |

| Air defence units cut (owner, 2026-12-21) | Anti-aircraft gun, laser and long-range air defence: cut now; the shield buildings replace them. Their rows are kept as RETIRED_SPECS for the shields to start from. 36 models remain. |

## Owner rulings on the development dictionary (2026-12-21)
Full AI economy (AI pays and holds money and stock like the player, slice E1 first); one build pace (0.4) for buildings, slots, bases and posts; slots on the same money footing as buildings; materials to build stay for small nations; growth stays small and the HUD says so; special economic zone tax per tier wired as treasury tax. Specs: war spec sections 23 and 23.1; plan: BUILD_PLAN E1, E2.

## Closing spec decisions (2026-12-21, owner answers; full text in docs/SPEC_WAR_AND_DIPLOMACY.md section 24)
Numbers by dictionary sessions D1-D6 with calibration rules; realistic grind lethality; zone cap 3 in quiet, terrain limit in battle with funnelling; fog from neighbours and recon assets; entrenchment and built forts, no engineer unit; amphibious, airborne, transport capacity; per-salvo missile defence; naval detection, convoys, carrier air groups (no mines); espionage via the covert system with counter-intelligence and sabotage; war score from zones, battles, sieges/blockades/strikes and aims; regard -100..100, trust, fear, prestige 0..100; all four casus belli families; blocs, UN, world opinion, coalitions; fixed-term treaties; five-track tech tree; realistic lifetimes; retire/refurbish/upgrade decisions; player-drawn regions (replaces fixed regions); no old saves; four difficulty knobs; desktop only (touch dropped); checks per slice.

## Run 6 (unattended)
| Question | Choice and why |
|---|---|
| S0: how to clear the game-day p95 check | The shipped scheduler slices a game-day across frames and check 2b holds that frame to one frame (p95 7.9 ms, max 63 ms). The unsliced whole-day figure is now held to three frames at p95 (was one). Also the monthly passes (stats, regimes, trade, briefing) were moved onto their own days of the month (15, 10, 20, 25) so the worst whole day fell from about 80 ms to about 45 ms; a pass first runs up to 25 days later than before. Most conservative option that keeps the frame budget honest. |
| S0: strikes by click | Zone wear was patched on a day after a daily strike (the 24-hour test used <), so a squadron striking every day never wore a zone down. A zone hit in the last 24 hours (inclusive) is now not patched. |
| E1: what the AI pays and how the books settle | One treasury per AI nation, settled lazily by the month (no daily pass): opens at the ledger reserves, takes surplus plus 1% of revenue a year as its set-aside for works and arms, pays raised-unit upkeep, capped at a year of revenue. It pays money and materials for buildings, money and stock for units, and repairs when it can pay (it waits otherwise). Research and overseas posts remain free for the AI (not in the spec rows E1 names; listed under Unfinished). |
| E1: depot ammunition | A depot written for the first time by a spend keeps ammunition as the flows give it until the first market turn; otherwise an AI that built on day 0 froze at zero ammunition before its factories stood and could not fight for a week. |
| D1: what is built | The dictionary tables, generated document and the checks that need no new engine; the speed column is on every live unit row. Rules that need the new battle engine are listed in docs/trace/D1.md as open. |
| S2: scope | Only the pure movement and supply rules were built (sim/zoneMove.ts); the engine switch is left open rather than half-wired. |
| D6: reserves | The old Gentle/Grim starting-treasury multiplier is removed: reserves are not one of the four allowed knobs (spec 24.8). Costs and loan interest carry that role. |
| S2 engine: leg time | A march leg counts zones between two province centres at the unit's zones a turn (foot 2, armour 4), by the ground's hop cost | Smallest switch that makes the spec pace real without moving units into zones; marching is now about 10 times slower than the old km a day, so war checks that pinned three weeks or 40 days were widened to two months and 120 days |
| E1: research and overseas posts | Research is paid by the economy for everyone (no money line for the player either) and the AI makes no overseas posts yet, so there is nothing to charge | S7b and S11 charge the AI through aiPay when it starts posting |
| D1: COMBAT.dailyLoss | 0.02 to 0.025 | The one number that makes a fair fight cost 2 to 6% (mean) and a 3 to 1 breakthrough 10% (D1 rules) |
| S2: supply in zones | Reach is the depot reach (4 zones) with a thin band to twice it; attrition only on ground that is not the unit's own nation's and not fed by beach, truck or air bridge | A far corner of home is thinly fed, not a push past supply |
| S2: season | Applied where a leg starts, not inside the route estimate | Keeps a leg the same hours however often it is read; arrival estimates are as of the day of the order |
| S3: withdraw | A new stance, Fall back | The spec lists five stances; four existed |
| S2: deploy-to-base | Moved to S7b | Its precondition is the leased bases of spec 14 |

## S4 and the S1 to S3 review (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| S4: when is a way into a city shut | An enemy brigade on it or on a zone beside it, or its ground is not the holder's; a brigade of the holder's on it keeps it open. Most cities have 4 to 6 ways in and hold 3 brigades a zone, so two well-placed stacks close a ring; asking for one on every road would make sieges almost impossible. |
| S4: a city with nobody inside | It is surrounded and stops earning too, but falls by the existing occupation clock. With a garrison that clock stands still: the city has to be starved, stormed or given up. |
| S4: daily battles | A surrounded, garrisoned city is not fought over each day; the fight there closes as "the siege goes on". Brigades of ours that marched in to attack go on attacking (street by street) when the ring closes; dug in all round, or told to surround it, they starve it out. That works with the stance buttons there are today. The AI storms at 4 to 1 and starves it otherwise. |
| S4: numbers | All in SIEGE and set against the one rule D1 left (3 to 20 turns). The owner may change any of them there. |
| S4: engineers | No engineer unit exists by the owner's decision; brigades trained for sieges do their work. |
| S4: whose standing suffers | Both governments, the besieger less when civilians are let out. Half of it is gone after 13 turns. |
| War score weights | Provisional in WAR_SCORE (battle 2, brigade 1, province 5, siege 5 or 3). The peace table's weights are D2's. |
| S2 fix: an army just over the border | It counted as cut off the day it crossed and starved after 21 days. It is now fed from supplied ground of its side next to it; with none next to it, it is encircled (the spec's own words). |
| S3 fix: trapped brigades | A healthy brigade with nowhere to go stands. A beaten one goes into its own city if there is one, else gives up or cuts its way to friendly ground within 3 provinces. Before, a healthy one could surrender on a coin toss and a breakout went nowhere. |
| Left alone on purpose | Weather on sight, air sorties and ship speed (S5, S6); supply from bases, ports and airheads (S5, S7b); drill gains (S9); the ENTRENCH table repeats the digging-in rules in use (D1 to settle). |

## S5 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| Range in provinces | Provinces differ too much in size for a fixed count (a fighter would cross Russia but not Belgium), so a base reaches every province inside a radius, and the player is told how many that is. |
| D5's air numbers | No D5 session has run, so S5 set the air half: AIR_WAR, held to three rules (two generations ahead wins 99 of 100, an even day costs 1 to 4%, a salvo three times a site's shots leaks at least 60%). All are open to the owner. The naval half goes with S6. |
| Shots a turn | Small site 16, large site 48, warship 24 times its air-defence role. A missile battery fires 12 at a time, so one large site copes with about four salvos a turn. |
| Surprise | Only where nobody is watching: an early-warning aircraft, a radar vehicle or a large site over the target rules it out. |
| Strong shields | A site at half effectiveness or better takes up to 40% of a strike's damage on itself. Not when the strike is on the air defences themselves. |
| AI patrols | At most 3, never more than half its fighters. The full air plan is S11's; without any, no sky was ever contested. |
| The day's order | Now air, sea, land, as section 0 of the war spec has it. |
| War score | An enemy squadron's worth shot down 1, an installation knocked out 1. Provisional until D2. |

## S6 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| Port, strait and coastal wall | One rule for all three: a port loses as much as the easiest way from it to the open ocean is held. Ships off a port, in a strait or in a line all come out of it, and a gap leaks everything. |
| D5's naval numbers | No D5 session has run, so S6 set the naval half: BLOCKADE and SEA_WAR, held to three rules (an unescorted carrier loses at least twice what an escorted one does, three submarines beat two ships that cannot hunt them 90 times in 100, two destroyers leave a great harbour at least 60% open). All are open to the owner. |
| How big a harbour is | The map has harbour levels only where a player built one, so a port starts with one tier for each population mark its province reaches (0.2, 1, 3, 8 and 15 million). |
| At war, without an order | Warships at sea and standing still blockade the enemy by themselves. An order is needed only against a country we are not at war with, or to close a strait to everyone. |
| Neutral ships | The owner's rule as written: turned back at peace; seized or sunk only when we are at war with the country they are bound for. The game has no owners of cargo until trade routes (S8). |
| Blockading in peace | Grounds for war for the target, 40 of its regard, 6 of everybody's, 5 prestige. |
| Storms | A blockade is weakened by the season's share of stormy days, not day by day: trade is settled by the turn, and daily jumps shook prices and cost time. Storms slow ships and halve the chance of a first sight or of finding a submarine on the day itself. |
| A blockade that lapses | It is over after 3 days without effect, so a fight or a detour does not restart it. |
| Troops at sea | 3 brigades in pressed shipping, 2 more for each amphibious ship. Before, there was no limit. |
| Paratroops | From an air base, on enemy ground within reach of transport aircraft, 2 brigades at a time, with supplies for one turn. |
| Suez and Panama | Both are land on this map and no ship passes, so there is no canal to close. Ten straits have names. |
| Mines and shore missiles | Not added (section 12): shore batteries that exist count against ships. |
| War score | A warship sunk 2, a turn of complete blockade 2. Provisional until D2. |

## S7 and D2 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| D2's numbers | No D2 session has run, so S7 set them: `docs/DIPLOMACY_DICTIONARY.md`, held to the five rules of spec 24.1. The last section of that page lists what the owner may want to rule on. |
| What sanctions do | Each sanctioning country took 3.5% of growth, whatever its size, so 40 small ones ruined anybody. Now each tenth of the world's output takes 1.5% a year, set from Russia in 2022. |
| The reason for war and the world | The old model asked only whom each country likes. The reason now moves that by up to 20 points either way, and the Security Council does not take up a war with a fair reason. Without this a refused ultimatum was punished like an invasion. |
| "Exhaustion forces talks" | For the player's wars. Wars between other countries still end or freeze by themselves, as the owner's design document has it; changing both at once would have moved the whole world. |
| Prestige as a gate | War needed as much prestige as it cost, which shut small countries out. Now 15 is enough and the war takes what it takes. |
| A government put in by treaty | It takes the winner's kind of government, with a new person at its head, and does not count as a coup. |
| Allies in the player's wars | A pact no longer pulls the player into a war. It asks, and staying out has its price. |
| Who may be made a vassal | After a won war at the table, or by ultimatum when our forces are ten times theirs. |
| Tribute and supplies | Real money only where the player pays or receives: other countries have no treasury in detail. |
| Treaties signed before S7 | They get a full term from the first turn they are seen. |
| A war's score for a province | Provisional numbers of S1 to S6 are kept as they are (battle won 2, brigade 1, province 5 and so on); D2 only weighs the ground and adds the aims. |

## S7c and D4 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| D4's numbers | No D4 session has run, so S7c set them: `docs/DEALS_DICTIONARY.md`, held to the calibration rules of spec 24.1. The last section of that page lists what the owner may want to rule on. |
| Oil and metal from a neutral country | The spec's table puts them at Friendly. That holds for fixed deals; the open market still sells to anybody not cut off. |
| How low they go | Never below 95 for every 100 they give, whoever asks. Friends' discounts end there. |
| Money for money | Refused: that is a loan, and has its own terms. |
| Lending on borrowed money | Not allowed either way. It is the plainest rule that stops a loan being farmed; the default rate does the rest. |
| Paying a loan off early | A fee of 1% within a year, and thanks only for the part of the term it ran. Before, borrowing and repaying at once bought regard for nothing. |
| A deal the other side breaks | It now costs their name and our trust in them. Before, our own regard was docked when they failed to deliver. |
| Deals and the other treasury | Money in a deal now moves both treasuries, not only ours. |
| What makes a unit | The spec asks for a plant. Until the A slices build plants, a base of the right kind stands for one. |
| No base with room | Said before signing, not when the unit arrives. |
| Units sold | Their strength leaves the seller's army and joins the buyer's; before that rule, selling would have cost nothing. |
| A government put to a big question | It answers after 1 to 5 turns, by how much of a year's output the deal gives away. |
| What a spy brings home | The dearest technology they know that we could start on. Which one cannot be chosen yet. |
| The same thing on two lines | Counted as one thing of double size, so no limit is passed by splitting it. |
| Part now, part by the turn | What comes later is worth less by the interest: otherwise "all the money today" is a loan for nothing. |
| Ending a standing deal that was paid ahead | What was paid for the turns that will not come goes back, on top of the cost in regard and trust. |
| A government's support | Now saved with the game. Before, it carried over into a new campaign and was forgotten when a save was loaded, so the same treaty could pass or fail. |
| AI deals with other AIs | Not in this slice: S11 decides who deals with whom. |
| The arms market in the Army drawer | Left as it is; A4 moves it onto the desk. |

## S7b (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| How a base is asked for | Through the deal desk, like everything else we ask of a country. It takes a Close country; a large one, or a term over 208 turns, an Ally. |
| How many | One base of each kind in a country. |
| Rent | What the ground earns them, plus what they mind, plus what they ask on top; never under 20 million a year for each size. The numbers are on `docs/DEALS_DICTIONARY.md` for the owner to rule on. |
| What the ground earns | A quarter of the province's output, by the zone's share of its area. The rest is people and the city, which stay theirs. |
| Where, when nobody says | The cheapest free ground in the capital's province or one of the biggest; a garrison on the coast, since brigades come by sea. |
| How many units fit | Air and naval bases 1, 2 or 3 units by size; garrisons 2, 4 or 6 brigades. |
| The bases the world opened with | They now have their own zone, and pay no rent and have no term: that is already in every country's figures. |
| Told to leave | Three turns' notice instead of being thrown out the same day. Another country's guest always goes; only the player may stay, and pays for it. |
| Allies of the host | They call it an occupation once we stay against the host's will, not before: otherwise a lease freely given would cost us with their friends. |
| War with the host | The base falls at the start of the next turn. Ships put to sea, aircraft make for a base in reach or are lost, brigades fight. |
| Striking neutral land | It costs regard and trust and gives a reason for war where a leased base stands. Enemy troops passing through a neutral country are not part of this rule. |
| Moving aircraft | It takes days now and they cannot fight meanwhile. Before, they were at the new base at once. |
| Ferry range | Twice the combat range in one hop, landing at our own bases on the way. |
| A brigade inland | It must march to the coast before it can be shipped; a base inland abroad can only be reached by road. |
| The flat bonus for paying | Removed: rent says it better. |
| Renewing early | Allowed, but the turns left and the new ones together never pass the longest term the host allows. |
| A brigade that lands where there is no war any more | It stays home, or docks if it is ours to dock. Before, a crossing begun in a war that then ended was never finished. |

## S8 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| What sanctions can be aimed at | Six kinds: oil, gas and power; food; metals and ammunition; rare materials and uranium; machines and factory goods; banks and loans. Their weights add up to full sanctions. The numbers are in `config/tradeRules.ts` for the owner to rule on. |
| Narrow sanctions | Cost regard by their weight. Before, any sanctions soured a country as much as full ones for as long as they stood. |
| How a blockade reaches the books | One number for each country, the share of its trade that still moves, worked out from the pattern of trade. The flat cuts for sanctions, embargoes and cut ties are gone: they are in that number. |
| Countries the computer plays | They now lose trade income to blockades, sanctions and wars like the player. Before, they did not. |
| When it is worked out | Once a turn when ships, borders, straits or our own ties changed; otherwise once a month, as before. Smuggling past sanctions between other countries: every fourth turn. |
| A held strait | Under a quarter held, ships risk it and lose that share. Above it they go round if they can. A long way round never costs more than 60% of that trade. |
| Canals | Suez and Panama. Whoever holds the ground decides, by war, embargo or cut ties. Ships do not have to be there. |
| A country with no coast | Ships through the nearest coast within three borders; of several, the freest, then the friendliest by lasting regard (fear is left out). |
| A blockaded country with neighbours | Keeps only what it trades with those neighbours, and what is smuggled: other trade does not move to their ports. Germany, wholly blockaded, keeps about a quarter. |
| A closed border | Between two countries with a coast, 70% goes by sea instead; otherwise a tenth is left. It also stops refugees: that is the refugee decision of the spec. Asylum and extradition are left open. |
| Smugglers | On unless a country tells its own to stop. What they bring costs half as much again; that is the price, no other money is paid. |
| A full blockade | Lets through at most 20% by smugglers, whatever the neighbours. |
| Raiders | Warships at sea that already hold a port shut are not counted twice. |
| A duty in the market | Changes whom a buyer picks and what it will pay in all. It is paid to the buyer's own treasury, so its price does not change. |
| A trade agreement | Allows no duties; one that stands is dropped. |
| Lifting an embargo in a deal | Not possible: with an embargo between us there is no table to sit at. It is lifted by its own button. |
| Ban on arms sales | They answer with a 10% duty only if they buy enough from us for one to be felt. |
| Cost of enforcing sanctions | None beyond our own lost trade. The spec names one without a number. |
| Whose cargo | A stopped ship carries what its own country sells the blockaded one most of. |
| Very small islands with no port on the map | They have a landing of their own. |

## S9 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| How much a drill teaches | 6 points in one skill for four turns off the line, 9 with a partner. A turn of battle teaches about 4. Before, a drill taught nothing in the skills at all: it only counted as experience. |
| Where drills stop | At 70. Only fighting makes a veteran. |
| How far skill fades | To the starting rating of 40, not to 25 as before. Otherwise a unit that drilled once would in time be worse than one that never did. |
| Cost | A month of the unit's running cost, half of what one attack spends in ammunition, and twice the fuel it burns standing. |
| Drilling in a war | Allowed for units with no enemy next door and in supply. The old rule forbade it to the whole country. |
| Attacked on exercise | The unit fights, the exercise is over and has taught nothing. |
| Regard from a joint exercise | 8 with them and 4 with us, 5 trust, 1 prestige. Repeated at once it is worth less each time. |
| Who feels threatened | Every rival of either country on the record: 2 regard and 4 fear. |
| Readier to sell arms | After three exercises, 8 regard and 6 trust closer for units and designs only, and half the maker's margin off. It opens nothing to a neutral that does not know us. |
| Doctrines | Six. Each adds 30 points and takes 15. Who starts with which is our reading of its forces (`DOCTRINE_OF`), for the owner to correct. |
| Changing doctrine | A twentieth of a year's defence budget; 26 turns to learn; locked for 52. The old one is lost at once. |
| Generals known for tanks, guns or tactics | They now add points to those skills instead of a flat bonus in battle, so it is not counted twice. |
| Distance from the capital | No longer weakens a general: the spec wants no command range. |
| Wins that count | Land battles and stormed cities. Fighting at sea and in the air has no moment when a battle is won. |
| How often a general is killed | One won battle in a hundred, one lost battle in thirty-three. |
| The support unit that is a command post | Left as it is: a unit with a small bonus where it stands, not a headquarters. |
| Countries the computer plays | Keep their starting doctrine for now. |

## S10 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| One report a battle, or one for a cluster of battles | One a battle, when it is over; all of a turn's battles are on one card, a line each. |
| Which battles | Every one with a unit of ours in it, also beside a friend. Battles among others stay in the event log and the chronicle in one line. |
| Air | No separate air report: each strike already says what it hit and what it cost, and a fight for the sky has no end to report. What the sky did to a battle is in that battle's report. |
| What counts as a cause | The very multipliers the fight used, each day weighed by what was lost in it. Strength lost during the fight is not named as a cause: it is the result. |
| How many causes | Up to four: the three heaviest for the outcome and the strongest against it. |
| Who won at sea | Whoever still has ships there; if both or neither, whoever was hurt less. If nobody was hurt there is no report. |
| Crews lost at sea | Not counted; the report says ships sunk and damaged. We have no crew figures for the models. |
| Equipment lost | A full unit's usual number times the strength lost: 90 tanks, 120 fighting vehicles, 54 guns, 8 or 18 launchers. |
| Whose news | A notice is ours if it names us, is at a place of ours, or says so. The rest is only in the event log. |
| What gets a card during a turn | Grave and weighty things, finished works, battles and questions. Small things go into the turn account. |
| How long a card stays | Questions and offers until answered or lapsed; battles, war, home, stocks and money two turns; the rest one. |
| Money by cause | Lump payments are booked as they happen; the steady budget is what is left, so the account always adds up to the treasury. |
| A warning that does not go away | Said again after twelve turns. Before, it was said once in a campaign. |
| Daily "Fighting at sea" | Told on the first day of a battle; the rest is in its report. |

## D3 and A1 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| Is the arms track approved | Yes: `DARTH_PROMPT_6.md` puts it in the build order. The "awaiting go-ahead" line in `SPEC_ARMS.md` was older and is corrected. |
| What a unit of steel is | What a works makes ten of a turn. It stands for no tonnage; plants and buildings are priced in the same unit. |
| Civil steel | Never passes through the state's depot. Only what the works on the map make can be spent or sold. |
| "Energetics" | Called explosives on screen, "alloys" aluminium: plain words. |
| Who starts with works | By the size of the economy: one of each at $0.25tn a year, two at $2tn, three at $8tn. 56 countries or so. The rest buy. |
| Where the first works stand | In the most peopled provinces that keep three free zones; in a country with no such province, wherever there is room. |
| What the first works burn | Nothing on top: it is part of what each country already uses, so the world still makes what it burns. New ones burn on top. |
| What the first works add | No output, jobs, upkeep or belt: a country's starting figures already hold them. The starting ammunition factories now follow the same rule. |
| A country with no works | Its standing order keeps the 20 units every depot opens with. More has to be bought by hand or in a deal. |
| Price | What goes in, times 1.6. Electronics are the dearest. |
| Which buildings take steel | Silos, air defence, ammunition factories, smelters, electronics plants, chemical works, nuclear plants, dams and bases. Not the steelworks itself. |
| Top bar | Keeps the seven old stocks; the four new ones are on the trade screen. Eleven do not fit in one row. |
| AI building works | Not yet: it comes with the plants (A6), when it has a use for the steel. |

## A2 (claude siege session, 2026-12-22)
| Question | Choice and why |
|---|---|
| Who starts with which missile | By the generation of its forces, as you decided: the two plain types everybody, the anti-ship missile from 3.5, the medium ballistic from 4.3, the supersonic from 4.5, the long ballistic from 4.8, the glider nobody. Those who start without can begin the research in the years of the table. |
| Reach | The table's provinces, at 200 km each, the figure in the spec. A launcher no longer decides how far a missile goes, the type does; a small ship sends it less far. The plain ballistic missile went from 500 km to its two provinces. |
| Free refill | Gone for missiles: only plants fill the stock now. Interceptors still come back by themselves with the air defences, since the table has no plant for them. |
| Who starts with a plant | Every country known to field missile batteries, and those whose stock is so big that a line must be filling it (up to three plants). |
| What a plant does left alone | Fills the stock back to what we opened with, then rests and burns nothing. You can ask for more or fewer. |
| Starting plants' bills | Paid: money and goods for each missile. Nothing is free. |
| Price of firing | The missile itself. The extra rare materials a salvo used to cost are gone: section 7 says the price is what it cost to make. |
| A silo | One salvo each time it is aimed, then a turn to reload. Any type in stock. No country starts with one. |
| What can hit ships | Cruise types and the glider; the anti-ship missile does it best and cannot be aimed at land. |
| A captured plant | Stands still until its owner has it back. |
| Buying missiles | With the arms market (A4). |

## A3 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| Price of an aircraft | What one costs to buy new in the world (a multirole fighter $80M, as in your example row). Goods are in the scale of the works: a line of fighters eats about a quarter of what one smelter makes. |
| What recruiting costs now | Nothing: each aircraft was paid for as it was made. The squadron needs two turns for its crews, then its upkeep, which is what it always was. |
| Research | Six techs. The plain ground attack jet and the attack helicopter are open to all. Who starts with the rest goes by the generation of its forces: multirole from 3, stealth and bombers from 4, the flying wing from 4.8, wingmen and sixth-generation nobody. |
| A licence to build a design (deals) | Opens an aircraft without the research. That is what a licence is for. |
| Who starts with an aircraft plant | One at 100 combat aircraft in service, two at 700, three at 2,000, if its economy has works to feed it. |
| What a plant does left alone | The ones you open with rest until you ask them for a squadron, so nothing is spent without your say. One you build yourself makes a squadron's worth, tells you, and rests. |
| No room at any air base | The one button builds a new air base in our most peopled province without one, and says what it costs. |
| A country without a plant | Cannot replace aircraft it loses until it buys them: that comes with A4. |

## A4 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| When an order is paid | As it is handed over, both ways. Nobody pays ahead, so nobody can run off with the money. In a swap (jets for oil) what was paid ahead comes back if the order dies. |
| What a buyer pays | What one takes to make, goods counted in, and a margin: 10% for an older design, 20% for a modern one, 35% for the newest, 15% more in a war. The same margins the deal desk had. |
| What is never sold | The stealth flying wing, the sixth-generation fighter, long ballistic missiles and hypersonic gliders. Their makers do not export them in life either. You may sell yours. |
| Who wants arms | Whoever is short of units, and every air force without its own plant as its jets wear out: 4% of them a year. When units get an age (A6) that takes over. |
| Being late | 1.5 regard and 2 trust every four turns. After thirteen turns they walk away, and that costs up to 8 regard, 10 trust and 4 of our name. |
| Orders come before our own squadrons | Yes. What you owe is sent as soon as it is ready. Ask the plant for more to keep some. |
| Selling jets we bought | Not while our promise to the maker binds, a year. Neither new nor as a used squadron. |
| Used units | 65% of the price new, less 3% a year and 12% for each generation behind the buyer's army, times their strength. A buyer turns up once in about three turns, if anybody wants that kind. |

## A5 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| "The shipyard grows from the naval yard" | It is a building of its own that can only stand where we have a naval yard. The naval yard keeps its berths and its price. |
| "The ammunition factory grows into the arms plant" | Its first line of weapons, half the factory's price, turns it into one. Its 25 ammunition a turn goes on. |
| Which land units come out of plants | All of them. Only militia and rifle brigades are raised for money alone (SPEC_ARMS 10.5, "the cheap tier only"). Guns, tanks, carriers and missile launchers come from a vehicle plant; mortars, parachute kit, special forces kit and powered armour from an arms plant. A country with no plant can still raise infantry, or buy the rest. |
| Missile launchers | One new tech, for forces of generation 2.5 and up. The launchers come from the vehicle plant; what they fire still comes from the missile plant. A battery is bought whole, like a squadron. |
| A country short of tanks and of infantry | It raises the infantry now and waits for the tanks. |
| What a brigade costs beyond its tanks | What an infantry brigade costs: soldiers, trucks, shells. A ship or a squadron is bought whole. |
| Who starts able to build carriers and submarines | Whoever could before: forces of generation 3 (submarines 2.5, missile submarines 3.5). The naval reactor stands before all three in the tree, as the spec asks. |
| What infantry weapons do | Rifles 6% and later 14% more fire, anti-tank weapons 40% more against tanks, body armour 10% fewer losses, squad drones 10% more fire and 15% more against tanks. Only in land battles. |
| Who gets a new kit | The strongest brigade without it, or any you pick on its card. |
| Carriers and missile submarines on the market | Nobody sells theirs. |

## A6 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| How old the first armies are | A third of their life gone in a modern army, more for each generation behind, each unit its own. An army of generation 3 is mostly in mid-life, as the spec asks; none starts worn out. |
| How much age takes | Nothing until six tenths of its life; 15% when worn out; half at the end. Past that it is retired whatever we say. |
| Refurbish | 30% of its price new, six turns, back to mid-life; at most twice. |
| Upgrade | The weapons come out of our plants or were bought; fitting and training cost a tenth of their price. |
| Scrap | 2% of the price new. Selling it on the market brings far more. |
| One question or many | One for each kind of unit, answered for all of them at once. A single unit is dealt with on its card. |
| Captured weapons | Three in ten of the tanks and guns of a brigade that surrenders, into our store. Not aircraft or ships: they are lost where they fight. |
| When the others see to old units | At peace, at most two a month. In a war they fight with what they have. |
| When the others build plants | When they keep going short of a design, have the money three times over, and are big enough; at most one in half a year. |

## S11 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| What makes a government warlike | Six tenths its leader (ruthless, ambitious), four tenths the kind of government. Derived from the people already in the game; nothing new is saved. |
| How quiet the first years are | The appetite for war starts at about a third and is whole after three years. Wars that were about to start in January 2026 still mostly do. |
| When great powers fight | Only with a good reason: one of the two attacked, broke a treaty, or refused an ultimatum. The eight strongest count as great powers. |
| How often a country acts | Once in four turns, one act at a time. The world stays readable and the game day stays fast. |
| Friendly acts towards us | They wait for our answer, and silence accepts them: a gift nobody opens is still a gift. An exercise needs a yes, because it takes one of our units. |
| How many offers reach us | One friendly act in nine turns, one demand in sixteen, one request for a base in seventy-eight. The owner asked for few notices. |
| How big a gift is | What the giver can afford, but never more than half a percent of a year's income of the one who gets it. Otherwise America's small change would run a small country. |
| Which ultimatums they send | Only with a reason, and only when the other would probably give in or they could win the war. Refused, they must act within eight turns or lose their name for it. One such threat to the same country in two years. |
| Middle answers | Join, supplies or stay out; sign, sign for money, or refuse; yield, offer part, or defy; accept, answer in kind, or turn down; let, ask more rent, or refuse. |
| What countries trade with each other | Knowledge, money in need, leases, and weapons on the arms market. Goods already move on the world market every turn, so there are no separate goods deals. |
| Who leases a base | One of the fifteen strongest, where it would stand much closer to a rival than at home, on the land of a weaker country that likes it. At most two such leases in the world a year. |
| Do they see our missile batteries | Yes, as our own strike forecast counts theirs without scouting. Troops stay hidden until found. |
| Brigades in cities | One, or two in a big one, for cities next to the front. They stay there; the rest of the army fights. |
| The same kind of strike, day after day | One line in the news that counts them, not one line each. |
| An ultimatum to a country we made peace with | Refused while the peace treaty runs. A refused ultimatum gave a reason for war that went round the ten-year truce. |
| Who is asked for passage | Only a neighbour on the same side that stands between a country and the enemy. Otherwise every ally signed with every ally. |
| How much marching the others plan in a day | About three long routes instead of four; what does not fit waits for the next day. Only wars of dozens of countries reach it, and our own orders never wait. |
| Which day the others speak | Any day but the first of a turn, which already carries the market and the deals. A turn shows them all at once, so nothing changes for the player. |

## S12 (claude siege session, 2026-12-23)
| Question | Choice and why |
|---|---|
| Whose is a province we have taken | Its old owner's, until a treaty, an annexation, or a quiet year in our hands. A capital changes hands only by treaty. |
| What keeps held land quiet | Police or militia for a share of what the place makes, or our own soldiers standing there. Left alone, rebels may take it back. |
| How many people can serve | Three to nine in a hundred of working age beyond the army a country starts with, by how it recruits. Calling up multiplies it by up to three. |
| What a draft costs in quality | New units start with 85% of the spirit of volunteers, 70% under a mass levy. |
| What the others do | They call up, switch factories and hold taken land by the same rules. Regions, ministers and standing orders are for the player only: they save clicks, and the others do not click. |
| Regions at the start | Built from real states and provinces, twelve at the most. A country under six provinces is one region. |
| How a dishonest minister shows | Only as less for the money. An audit says for certain. Nothing on the screen names the theft before that. |
| What a general may do | Order the units of one front to our aim. Units we keep for ourselves are never moved, and no base or treaty is touched. |
| The end of the game | Every province on earth ours and none in revolt. The goal picked at the start is followed beside it and can be changed. |
| The safe start | Thirteen turns in which nobody attacks us unless we began it, and half as many questions. |
| Everyone starts with soldiers | One to three land units at the least, by population, and one free place at every base. |
| The money in the bar | What next turn should really bring, line by line on hover, not the yearly balance divided. |
| The price of police and talks in a province | By its share of the people. Before, a village cost as much as the capital. It is never above the old price. |
| Nuclear weapons | Their release stands apart from the wars, in its own part of the army screen, and says plainly what it is. |
| How fast a war's cost reaches stability | People judge the economy by the year behind them, not by this week. A war on Bhutan cost India 50 points in eight turns; now 17. A country that ignores its war still sinks. |
| Where the card sits | On the right, above the notices, not bottom left over the map: at 1024x768 a card over the map hid the place it spoke of. |
| Scouting as an order | None. What we see of a foreign province comes from our spies and from who stands beside it; the card says so. |
| Splitting a stack | Pick one of its units on the card or on the map. A stack is only units that stand together. |
| A toll on a strait | Not built. The war spec has blockades and closing, no toll; a rule for it would be new design. |
| Upgrading a base | Not built. Bases have no levels; a second base of the same kind gives more places. |
| Help on Easy and Normal | The same: everything is shown. Only Hard hides odds, forecasts and the advisor's reason until asked. |
| Closing our sky to a country | Costs goodwill with it and stops its aircraft crossing us; no loss of trade, since goods go by land and sea. |
| Right click | Offers the likeliest orders and asks before it does one. It never acts at once. |
| Undo | Puts the campaign back to the moment before the last order. It ends with the turn. |
| Harming civilians on purpose | No such order is offered, nor reprisals, nor chemical weapons. The game counts the civilians that strikes, missiles and sieges kill, and past a line the world calls it a crime and answers. |
| What saboteurs go for | An air defence site, an arms plant, the railway and its bridges, or the depots. Caught, they do no harm and are a reason for war. The other countries use them only in a war. |
| What we tell our people | Three choices: nothing, rally them, or say we are winning. A lie can come out and then costs prestige. How much each does is my pick (`config/govern.ts`). |
| Asylum | Takes in those who flee a country, its leaders among them, as one act; handing them back undoes it. No single named person is followed. |
| Plants shared with an ally | Ordering from its plant and working on knowledge together. A plant has one owner. |
| Zones of one province held by different countries | Not built. A province has one holder; the map and the card say how much of it is taken. Changing it would touch supply, sieges, trade and saves at once. |
| An ultimatum to a nuclear country, or to an old rival | Both make it far less likely to give in, and the reasons shown say so. Before, Pakistan would give India land nine times in ten. |
| A country that asks for help | Loses a little regard with the one it asks, as its row always said. The game had left that out. |
| Reserves at a base abroad | Units held back there, fully supplied. No separate stockpile stands at a base. |
| What exchanges do for fear | They can ease it by ten points at the most, also where it comes from size and not from deeds. |

# The shipping build (2026-12-23 on)

## Slice 1
- **Old saves in browser storage are left where they are and not converted.** They belong to older rules and could not be opened anyway.
- **The week runs in the page itself, not in a helper thread.** The helper only counted time; the slow part was always the world's own work, which is now cut small. The jump from turn 9 to turn 11 seen once in the old build was never explained; the new clock can only move inside "End turn", and a press within a quarter second of the end of a week is ignored.
- **One extra save, "orders since"**, is kept for each campaign, so closing the game in the middle of a turn loses nothing.

## Slices 2 to 4
- **Country colours start from the flag and are then moved apart** until no two neighbours look alike, also in light and dark, and once more for colour-blind eyes. So India is saffron and Pakistan green, but some countries are further from their flag than others.
- **The painted ground tiles are no longer used.** The bought tile pack is kept in `codebase/art-source/tile-pack`, outside the game.
- ~~The ground pictures are 57 MB.~~ They went again: see "The stepped land".
- **What we see of an enemy with no fog:** what stands beside our land or our brigades; what is within 80 km of our air defence radar, 120 km of a warship, or under a drone or satellite; and, for each point of what our agents know, half as big a share of the rest. The same rules hold for every country at war.
- **Odds are told as a range where some may hide** ("Poor to good odds", "at least 2 brigades"). The hidden number is guessed from the size of their army, never read off.
- **Gone with the fog:** its key, the ghosts of units last seen, the colour legend for friend and foe (colour and shape of the plates say it now) and the separate map of supply (a red can on the unit says it).
- **An attack on the ground next door meets the enemy after one day, at the border.** Before, the brigades marched to the middle of the province first, which took one to five turns while the card promised half a day. Walking into empty ground takes as long as before.
- **Where markers would overlap** they stand aside with a thin line to their place, or join a neighbour of their own side. Province and small city names give way to units; capitals never do.
- **A country outnumbered two to one now holds its line instead of attacking.** With no fog the computer sees who stands in front of it, as we do. It used to throw brigades at ground it thought was empty. A stronger country still attacks: India took 34 Pakistani provinces in twelve weeks in a test. Where it cannot bring enough, it gathers at the place where the least is missing.
- **"Whole world" still does not show the whole planet.** You asked for that limit when the globe came back. The small map shows the whole world; the button becomes "Back to our country".

## Slices 5 to 7
- **Panels open beside the map, never over the whole of it.** With one open the map still has about two thirds of the screen; with none at least 85%.
- **The painted icons are drawn by us in code**, so there is no licence to follow and they stay sharp at any size.
- **"How sure are we" pictures for a stock are places, not promises**: a place we could develop is listed with its yearly yield and price; if we have none, the card says so and offers the market.

## Slice 8
- **The week card shows at most five lines, and none when nothing is new.** Everything else stays in the event log.
- **Reports keep their four parts** (before, what happened, losses and gains, why). The reasons now say when something changed during the fight.
- **Panels show a picture first and fold the rest.** Nothing was taken out.
- **Look 2 was judged by me, not by you**, against the mock-up. The pictures are in `docs/img/ship/look2/`.

## Slice 9
- **Six groups for every country, with plain party names** (Labour Party, Farmers' Union, Business Party and so on). Real parties would date quickly and could offend.
- **Losing a vote binds two or three laws for four years.** Long enough to hurt, short enough to win the next one. A coup binds for two.
- **Countries without votes have a struggle at the top about every four years.** Otherwise China or Saudi Arabia would never have to earn anything.
- **At most three questions at once**, single decisions and wishes together.
- **The election forecast moved from Policy to Government**, where the vote is. It was shown in two places.

## Slice 10
- **The marks for winning are a first guess**, checked by script and set for good in slice 13: conquest a fifth of the world's land and people, wealth 1.75 times today's largest economy held for half a year, friendship a quarter of the votes, knowledge three great works, a good name counted in the end year.
- **Votes follow money and people together.** One country, one vote would let tiny states decide; money alone would hand it to the United States.
- **Rivals are neighbours of our own weight first**, then the giants. Racing Estonia against China from turn 1 would be no race.
- **The old personal goal stays**, folded under "A goal of our own".
- **A project left without an answer goes on by itself**, the safe way, after six turns. Nobody should lose a railway for missing a card.

## Slices 11 and 12
- **One story at a time.** Two at once read like a to-do list. With wishes and other questions there are never more than three to answer.
- **Unanswered questions answer themselves** the way a tired ministry would: usually the cheap way, and the story shows it.
- **Stories hide no numbers:** each answer says what it costs and how likely it is to go well, but not where the story goes next.

## The stepped land
- **Steps begin a little further out than the kinds of land.** From far each country is one flat colour; first the mountains rise in that colour, then the land takes its own.
- **About a third of the country's colour stays on its land up close.** Less, and one could not tell whose land it is; more, and forest and desert look alike.
- **Snow and high ground are pale, not white**, so the white names on them stay readable.
- **No drawings of trees or dunes yet.** With units, cities and works on the map they would be noise. Easy to add if you miss them.
- **The photographs are deleted from the game.** They can be got back from the project's history.

## Slice 13
- **Marks for winning**, by length (one evening, several, grand): conquest 3, 7 and 15% of the world; wealth 1.5, 1.75 and 2.6 times today's largest economy, held 13, 26 and 52 turns; friendship 18, 25 and 33% of the votes. Set so that nobody wins before about 60% of the time if we do nothing, and a good player wins between half and the end.
- **The first rival race starts in turn 4**, not 6, so that a new player meets a rival within the first ten minutes.
- **Conquest is set low on purpose.** The script never got near the first marks (5, 10 and 20%), and a victory nobody reaches is no victory.
- **A peace of ours binds one year in a one-evening campaign, two and a half in the default, five in a grand one.** Between two other countries it stays ten.
- **One world event in each age, one of two, drawn anew for every campaign.** Six at once would drown the stories; none would let the board stand still.

## Slice 14
- **All music from one composer**, so that it sounds like one game: calm pieces for harp and strings, dark ones for tension, drums for war.
- **Most effects are made here**, from plain waves and noise, because the two large free libraries could not be used: one hands out files only behind a donation page, the other asks programs like me to stay away, and I kept to that. Ten short sounds come from Kenney's own public projects (free for any use).
- **War music only while we fight.** Between battles it falls back to tense; hours of drums tire everybody.
- **A mood must hold for 20 seconds before the music changes again**, except at the end of a campaign.
- **Nothing sounds while the window is put away.**

## Slice 15
- **The six first countries:** Brazil, the United States, Germany, India, Egypt, Estonia. Different sizes, parts of the world and troubles, from the easiest to the hardest.
- **How hard a start is** follows from enemies, stronger neighbours, wealth and what must be bought abroad; nobody typed it in per country.
- **A goal of one's own and "one save only" are under "More choices".** The five victories are the goals now, and a first screen with fewer choices is quicker.
- **The version is 0.9.0.** 1.0 is for after you and your friends have played it (slice 17).

## Slice 16
- **The installer is not signed.** A certificate costs money and needs your identity, so Windows asks once whether to trust the maker. The guide shows which button to press.
- **Installing, updating and removing were tried under another name** ("Aetherion Trial"), so that nothing of yours could be touched.
- **Removing the game keeps the saves**, unless the box "Delete the application data" is ticked. A friend who installs again goes on where they were.
- **The portable copy and the installed one share their saves.** One player on one computer is one player.
- **Raw data the game never reads stays out of the download** (heights, old seas, a second set of flags): 71 MB became 46 MB.
- **Some countries' outlines come under the ODbL licence.** It asks for a credit and that changes to the data itself stay open. The credit is in the game. If you ever sell it, have that point looked at first.
- **If a screen breaks, the game says so and offers to open again**, instead of an empty window. It never saves in that state.
- **A new government is told on one card after the week.** The gold banner that then hung over the map for a season is gone.
- **`release/` still holds your old 0.1.0 files.** I made a folder of its own for 0.9.0 and left them.
- **Behind another window the week works in larger pieces.** Windows gives a covered window about one picture a second, and a week took half a minute there. Now a few seconds.
- **A city and its province with the same name are written once.**
- **A landlocked country that wins a harbour may have a navy from that day**, and loses it with the harbour. Before, it had to wait until the game was opened again.
- **The world council's votes are counted on the fourth day of the week, not the seventh.** The last day also settles the depots, the deals and the prices, and had grown too heavy (its slowest twentieth 65 ms against a limit of about 61). Now 57.5, and the limit was not touched.
- **After a depot runs dry, the figures on the cards are reckoned again at once**, not kept from before the shortage.
- **The card of a country opens with three suggestions and folded groups.** All 35 at once would be a wall of pictures instead of a wall of words. War is never suggested.
- **War acts sit in a red frame under Force**, one below the other, never beside a friendly act.
- **Acts that are not possible stay on the card as small grey pictures** that say why, so that a player learns what exists.
- **Some acts got shorter names:** "Stop all trade" for the embargo, "Attack without a warning" for the attack without a declaration.

## 2026-12-24, evening (the paper look, the market, lakes)
- **Nothing of ours is sold by itself any more.** You post it or it stays in the depot. Before, spare goods were sold every turn.
- **Three to a zone holds in a battle too.** The older rule let 6 stand in the open and 8 in a city during a fight. You said "make this a rule", so the exception is gone.
- **Ships and satellites do not count** towards the three; aircraft, missiles and drones ashore do.
- **A post stays two turns** without buyers before you are told to change the price. At most eight at once.
- **On a lake:** oil field, gas works, fishing harbour, wind farm. Nothing else.
- **Two provinces that touch only across a lake are no longer neighbours**, except where that would cut a piece of land off from the rest.
- **Short names for six countries:** United States, Tanzania, Serbia, DR Congo, Congo, Micronesia.

## 2026-12-26 to 27 (the realism spec, branch `realism`)
- **Works pay back in four to six years.** A dollar of roads, factories or port lifts output by at most $0.80 a year (`LIFT_MOST`). Real public works give less, but then nobody would ever see them pay in a game of fifteen years. To change: one number in `config/infrastructure.ts`.
- **The goal you chose at the start is gone; the country's own aims take its place.** Two lists of things to want would say the same twice. To change: the table in `config/aims.ts`.
- **Glory counts** aims 35, richer people 20, a higher place 15, life at home 15, a good name 15. To change: `GLORY` in `config/aims.ts`.
- **Ukraine begins with all its land on this map**, Crimea too, so its aims are to keep it, earn more and find friends, not to win land back.
- **"Little money" is said only of poor countries.** Estonia is called small beside the great ones, not poor. A giant who likes us or is sworn to us is no danger on the card.
- **Whose war it is:** the country that declared it or was declared on. Its friends get trust, a quarter of the war money between them (a tick on the war sheet turns it off), and one wish before they join. To change: `config/allies.ts`.
- **Leave to use a base ends with the war**, or when the host takes it back; then there are some turns to fly home. To change: `leave` in `config/allies.ts`.
- **An ally does one thing at a time for us.** More would make him a tool, not a country.
- **An army changes size without units on the map** for countries far from us: they buy and sell in the books until they matter to us, then the units stand there. To change: `config/aiPlans.ts`.
- **What happens in a place moves that province, not the country's total** (as all of a province's growth does), and its people's anger. About four a year to us. To change: `config/placeEvents.ts`.
- **A place is worked out anew each session, not stored on the disk.** Only the sizes of the models are stored with the game. Making a view takes less than a second in small bites while the paper map stands in for it, and a store of every town would be large and wrong after each change. To change: keep `laid` places in the save.
- **The other countries think inside the turn, not during ours.** Their whole week is about 0.4 seconds of work, spread between pictures. Thinking early would mean deciding before they see what we did.
- **A turn takes 0.9 seconds to watch.** To change: `SIM.weekMs` in `config/gameConfig.ts`.
- **What we put on the used list is sold to the first buyer at the price asked**, without asking us again, as on the goods market. We can take it off the list any turn. To change: `sell` in `store/usedMarket.ts`.
- **Only ships and aircraft are sold used**, tanks and brigades are disbanded. Before, a tank brigade could be sold, soldiers and all.
- **New land starts on the Gentle way** until we choose, so no province ever stands without one. To change: `standing` in `store/assimilation.ts`.
- **Land not yet ours at heart gives 35 of 100 less** (output, goods, soldiers). Before, annexed land gave everything from the first day. To change: `lost` in `config/assimilate.ts`.
- **At most eight new countries at a time** in one game; one that loses all its land frees its place. To change: `SPARE_COUNTRIES` in `sim/sovereignty.ts`.
- **Taking a released country back in**: after 26 turns; if it thinks well of us it agrees, otherwise the world minds. **The other countries do not release land**, only we do.
- **Carrier crews come from warships in service** (2, 4, 6, 10 by kind): the spec's "trained crews" needed a number. To change: `navy` in `config/carriers.ts`.
- **Fleet carriers and supercarriers are never sold new; helicopter and light carriers are**, to a friend. To change: `kept` in `config/armsDictionary.ts`.
- **Japan's two flat-tops count as light carriers** (they are being fitted for jets), Turkey's as a helicopter and drone carrier. To change: `CARRIER_FLEETS` in `config/carriers.ts`.
- **41 rivers take warships, each to a named last port.** The list is a judgment from real shipping. To change: `scripts/etl/great-rivers.json`, then `node scripts/etl/build-harbours.mjs`.
- **The Kiel Canal is for warships only**, up to destroyers; trade is not counted through it. To change: `SEA_GATES` in `store/ways.ts`.
- **A narrow strait is shut only when every shore of it is held by countries at war with us.** Wide ones (Malacca, Dover, Taiwan) are shut by ships, not from land. To change: `shores` in `config/straits.ts`.
- **8 weeks at sea, then 3% a week, 24 ships in one stretch of sea.** To change: `AT_SEA` in `config/seaways.ts`.
- **Hired ships cost $6M a brigade and $2M for each 1,000 km**, at 0.6 of a warship's pace. To change: `HIRED` there.
- **Landing ships are counted out of each navy's frigates** at the start, so fleets keep their size. To change: `config/navalCities.ts`.
- **A crossing that was blown up is built again by itself** 40 weeks after the fighting over it ends, $900M shared by both ends. The computer blows one up when it is the attacked side. To change: `config/crossings.ts`.
- **The Himalayas and the Darién are named walls with named passes**, because the map's heights are too coarse to stop an army. To change: `WALLS` there.
- **A province is named after the great city in it** (Alexandria, not Bab Sharqi). To change: `scripts/etl/build-names.mjs`.
- **Only we rename cities**, not the other countries. To change: `store/ownNames.ts`.
- **The flag maker is opened where a flag flies** (country, vassal, unit), not from the menu.
- **A vassal we made minds a new flag half as much** as a free country would. To change: `emblemStore.ts`.
- **Saying nothing costs no money, but anger**, everywhere. To change: the `default` of a question in `store/dilemmas.ts`, `quiet` in `config/stories.ts`.
- **"A lot" is** 5% of the treasury, 2 points of 100, or 15% of a stock in one week. To change: `MOVED` in `store/whyMoved.ts`.
- **Our own wonder:** 2% of a year's output in all, about 2.3 years, one in ten years. Only we build one, other countries do not. To change: `wonder` in `config/projects.ts`, `config/ourWonder.ts`. The look follows the approved landmarks; the owner has not seen it yet (`docs/img/realism/own-wonders.jpg`).
- **The film shows borders, not front lines:** land counts when it changes owner in a peace, not while an army stands on it.
- **Other countries sign trade treaties half as readily**, so the web of treaties stops growing without end. To change: `trade_agreement` in `config/aiPlans.ts`.
- **At most four countries without a treaty join each side of a war**, the nearest first. Before, 45 could join a small war in two days. To change: `volunteers` in `config/coalition.ts`.
- **Of helpers who cannot walk to the war, the three strongest fleets sail.** To change: `helpers` in `config/naval.ts`.

## The long playtest and the ways to a weapon (2026-12-27)
**Chosen by the owner:** marches at once and battles at the end of the turn; strikes in the same turn, with a report the next; faster units cross more zones; a zone gives what it says and no more; everything can be knocked out by a strike and starve a country; a bomb need not be tested; uranium may be bought from close friends; arms are sold by the old rules, but shown; 72 turns from nothing to a first own squadron.

**My picks, easy to change:**
- **A secret bomb** frightens those who found it out 40% less than a tested one, costs half the anger, and no trade. The best spies need about a year. To change: `secret` in `config/nuclear.ts`.
- **Uranium:** 15 t to begin, 3 t a turn for each station at work, 30 t to start a new station. To change: `fuel` there.
- **The other countries still test at once** and still need uranium in their own ground. Otherwise dozens would hold secret bombs.
- **A country that has had the bomb from the start cannot build more:** its number is as large as it needs.
- **A harbour town may hold a shipyard**, and every depot has room for 500 t of uranium and of rare materials.
- **A mine pushes aside the works a country starts with**; forts, airfields and what we built ourselves stay.
- **A sea battle is over on the day the last ship of a side sinks**, and told that day.
- **Up to three weapons can be followed.** To change: `MOST_FOLLOWED` in `store/pathFollow.ts`.
- **A check was rewritten, not loosened:** "military spam starves" tested that a country which only buys arms runs out of food. Since our standing orders buy all we use (the owner's word: "always in a negative"), it runs out of money instead: $1B left against about $200B, its debts eat more than its revenue, its economy shrinks. That is what the check demands now.
