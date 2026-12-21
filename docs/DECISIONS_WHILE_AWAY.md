# Decisions taken while the owner was away

The owner (2026-12-19): "make sure no decision or question from me stops you and you keep working while i am away."
So each open question takes the recommended answer. **Change any line and we change the game to match.**

## Market and trade (docs/SPEC_MARKET.md, "Open questions")
| # | Question | Taken |
|---|---|---|
| 1 | How dear is trade? | The state's cut (0.28) plus the import allowance. Big sellers like Russia get much richer. |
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
| What is a "development"? | Every building (55), the six slots per tier, the three military bases per level, the three overseas bases per tier, and one reserved row for the air-defence development another session is building. Nothing retired. Price, time, ground and national effects stay where they were (config/buildings, infrastructure, installations, overseas); the new table is joined to them by code. |
| Where do the new numbers live? | `config/developments.ts`: jobs, growth, unrest (with fade and anger), stock to build and run, payback class. The effects of what the player sees come from `sim/developments` (one function, read by the building store, the unrest model and the checks). |
| What does a building return in money? | **Its return follows what it cost, not how rich the people around it are** (`outputScale`: price level over income, read at $12,000 a head). Before, a building's `trade` was a share of the province's OUTPUT paid whole into the treasury: a $30M market returned its price in weeks in a rich nation. Now `trade` is a share of the province's trade revenue (1.2% of output), like a slot's, and about 25 `gdp` shares were refitted: roads, farms, suburbs, skylines, markets and airports pay back in about 2-3 years (a market in 1.8), a refinery, a tunnel, a hospital, a school, a university in about 15-25, power plants, police, parks, bases and silos never in money (40+ years). No row pays back in under nine months in a rich nation. |
| Markets everywhere? | Limited by demand (the owner's answer to playtest question 4). Two buildings of one kind cover the same people, capped at everyone in the province; a second market in a town of 300,000 adds no output and no staff. A building earns money from at most 5 million people. |
| What is the most one province can feel? | Jobs at 35% of its workforce, calm or grievance at 14 unrest points, growth +3 / -2 points a year (for 8 years each), output and growth lift together at 30% of the province, people drawn in at 20%. |
| Unrest from buildings | Province by province, every day, from the table, faded by age and reversed when the building is bombed or closed (a civil calm turns into anger at 0.4-0.8 of itself while it is out of service; a grievance just goes). It replaces the monthly nation-wide pulse, which was worth between a ten-thousandth of a point (a big nation) and a few hundredths (a small one) a month. A state building (parliament, cyber command) spreads over every province of the nation, by the people it covers over the nation's. Slots keep the calm province unrest already gives (2 points a tier delivered), now zero while the tier is knocked out. |
| Jobs | A building is staffed for its size; a service (hospital, school, market, police, stadium, worship, airport, arcology, vertical farm) for the people it really serves. A crew of 2,000 job-years per $1bn of table price works on it while it is built. Jobs fill the people out of work first (14% of the workforce in a poor nation, 5% in a rich one); each point of the workforce put to work takes 0.6 points off unrest (at most 6); jobs beyond that draw households in (2.4 people a job, half of them come, never more than 20% of the province), who join the nation's people. |
| Growth | Points a year a development adds to its own province for 8 years after it opens (negative drains it), scaled by the people it serves; it shows as a level (the lift so far) in output. The numbers are small (a university 0.03, a hospital 0.08, rail 0.25 a tier): what a building does to growth in the real world is small. |
| Bases | Only what is built from now on counts (seeded bases are inside the nation's figures). Army base 1,500 jobs a level, +0.6 unrest, -0.05 growth, local trade 1% of output; air base 1,100 / +0.5 / -0.03; naval yard 2,400 / +0.2 / **+0.04** (a harbour grows). Each level after the first adds 25% of the base's unrest to every level (an overbuilt base is a worse neighbour). Upkeep is the share of its price the slot it is priced as takes (4-5% a year), charged in the defence line of the ledger. Overseas posts we ask for (not the 19 seeded ones) bring jobs, trade and 1.5-2 unrest a tier to the host's capital province. |
| Stock to build and to run | Materials 4 per $1bn of table price, plus the row's own (uranium and rare parts for reactors, silos and spaceports). A depot that lacks them refuses the build with the reason, for the AI too; cancelling gives half back. Running burns: coal plants 4 gas-and-coal a turn, refineries 1, ammunition factories 5 materials, forts 0.4 materials and 0.3 food a tier, bases 1-1.5 of fuel or food a level, mines a little fuel. Burns are added to the nation's flows only for what is built from now on. |
| `BUILD_PACE` | Stays at 0.4 for buildings. It does NOT apply to the six slots (150 to 428 days a tier), the bases or overseas posts, which take their table time (an overseas post is a request, no build). **Owner to rule.** |
| Starting ammunition factories | Marked `seed`: they stand up in no time at the start and are inside the nation's figures, so the table does not count them. |
| The air-defence development | One reserved row (`ADA-RESERVED`, pending); the checks skip it until its session fills it. The existing Air defence site (MIL-04) has its row. |
| Found, not changed | The special economic zone's `taxPerTier` is in the table and nothing reads it. A slot's money return is much slower in a poor nation (27 years at $2,500 a head) than a building's (about 3): owner may want the slots on the same footing. |
