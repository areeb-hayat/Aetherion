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
