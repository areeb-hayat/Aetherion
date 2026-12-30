# Trace: every requirement, its slice and its check

Specs: `docs/SPEC_WAR_AND_DIPLOMACY.md` 0 to 24, `docs/SPEC_ARMS.md` 1 to 11, `docs/SPEC_HUD.md` 1 to 10, and the checklist of `docs/SHIP_REPORT.md` 9 and 10. The slice traces beside this file say where in the code each one lives.

The last column holds the beginning of the name of each check, as `node scripts/check.mjs --only "..."` takes it. The check "late: 8" reads this page and fails if a line names no check, or one that does not exist. "play:" are the scripted playtests; what happened in each is in `docs/trace/plays/`.

Not built, on purpose, with the reason in `docs/DECISIONS_WHILE_AWAY.md`: a toll on a strait, levels of a base, zones of one province held by different countries, a command to harm civilians, chemical weapons. Sections 10 and 11 of the war spec, 9 of the arms spec and 8 of the HUD spec are the order of building, and ask for nothing themselves.

## SPEC_WAR_AND_DIPLOMACY

| Spec | It asks | Slice | Checks |
|---|---|---|---|
| 0 | Every layer reads only the layers below it; the day runs diplomacy, orders, air, sea, land, score, economy, reports | S1 to S10 | `determinism: replaying a campaign reproduces it exactly`, `determinism: a sliced game-day is the whole game-day` |
| 0 | Blockade is set from ships alone and trade reads it after | S6, S8 | `naval: a blockade stops the share`, `trade web: 2.` |
| 0 | War reaches diplomacy only as war score; peace is read off the score | S1, S7 | `war ledger`, `statecraft: a war of ours ends at the table` |
| 0 | A battle changes who holds the ground, and supply reads it the next day | S2, S3 | `movement in zones: the season`, `war model: supply lines and encirclement` |
| 0 | The AI issues the player's own orders, with no shortcuts | S11 | `ai: 3.` |
| 1 | Seeded luck per fight; small, bounded; same save, same result | S1 | `seeded luck` |
| 1 | Upsets about 1 in 100, only with several causes, never smoothed, named in the report | S1, S10 | `seeded luck`, `reports: 9.` |
| 1 | Unit state: strength, age and wear, supply, morale, skills | S1, A6 | `competence and unit state`, `arms: 31.`, `arms: 32.` |
| 1 | Thirteen skills from 0 to 100, each used where it belongs | S1, S9 | `competence and unit state`, `training: 2.` |
| 1 | Exercises cost money and stocks and take the unit off the line; joint ones raise regard | S9 | `training: 1.`, `training: 5.` |
| 1 | Fighting teaches more than drill; veterans fade | S9 | `training: 2.`, `training: 3.` |
| 1 | Doctrine and named commanders add skill; commanders gain, fall and are sacked | S9 | `training: 7.`, `training: 8.`, `training: 9.`, `training: 10.` |
| 1 | War ledger: sides, reason, aims, score by cause, tiredness, ceasefire | S1 | `war ledger` |
| 1 | Turn account: one record a turn | S10 | `reports: 5.`, `reports: 6.` |
| 2 | Movement by hops; supply reaches so far; past it a unit suffers each turn | S2 | `movement in zones: hop costs`, `movement in zones: the season` |
| 2 | Ground is held, contested or cut off; an army with no way home is encircled | S2 | `ground battles: the war model records`, `trapped brigades` |
| 2 | Reach by kind: foot short, mechanised long, aircraft and ships by base | S2, S5 | `combat dictionary: every live model`, `war model: the air war` |
| 2 | Speed per model in zones a turn, scaled by ground, roads, weather, supply and health | S2 | `movement in zones: hop costs`, `combat dictionary: every live model` |
| 2 | Movement makes battles, meeting fights on the road included | S2, S3 | `marches: enemy columns` |
| 2 | Surprise, ambush and scouting | S2 | `war model: what each side sees`, `war map: seen by whom` |
| 2 | A refused order gives a plain reason | S2, S13 | `movement in zones: hop costs`, `hud: 4.` |
| 3 | Battles are for land; a province falls when its ground falls. Zones inside a province are not held one by one: see the decisions | S2, S3 | `war model: battle, ground taken`, `battles B1 to B5` |
| 3.1 | Five stages in daily steps, for as long as it takes | S3 | `ground battles: phases`, `ground battles: the war model records` |
| 3.1 | The line breaks, holds into a stalemate or is encircled | S3 | `ground battles: phases`, `trapped brigades` |
| 3.1 | The beaten side falls back if it can; the winner pursues with mobile units | S3 | `ground battles: phases`, `battles: a report to the commander` |
| 3.1 | Aftermath: control, damage, prisoners, lost equipment, recovery | S3, A6 | `arms: 38.`, `recovery`, `spec damage: strikes` |
| 3.1 | Between turns: reinforce, commit reserves, retreat, change stance | S3, S13 | `battles B1 to B5`, `ground battles: a unit ordered to fall back`, `hud: 2.` |
| 3.2 | Roles on the line: front, support, mobile, reserve, command | S3 | `battles B1 to B5`, `combat: a mixed force` |
| 3.2 | Combined arms help, a missing arm hurts | S3 | `combat: a mixed force`, `combat dictionary: measured rules` |
| 3.2 | Flanks from several sides; encirclement cuts supply and traps | S3 | `ground battles: phases`, `ai: 12.` |
| 3.2 | Reserves commit when the line tires; a broken line lets mobile units through | S3 | `ground battles: phases`, `ground battles: the war model records` |
| 3.2 | Digging in and fieldworks grow; crossings cost | S3 | `war model: the hard war`, `terrain: what the ground serves` |
| 3.2 | Stances: attack, defend, hold, delay, withdraw | S3 | `ground battles: a unit ordered to fall back`, `war model: the hard war` |
| 3.3 | A siege begins when every way in is shut and nobody can relieve; a port needs the sea shut too | S4 | `sieges: a ring`, `sieges: a city is surrounded`, `sieges: a port eats` |
| 3.3 | Its works stop, its share is lost, food runs out, civilians die, hearts fall, shelling wears it down | S4 | `sieges: a city is surrounded`, `play: a city is ringed` |
| 3.3 | It ends by surrender, assault, relief or a breakout | S4 | `sieges: a port eats`, `ai: 14.` |
| 3.3 | A fallen city moves both governments' standing | S4 | `sieges: a city is surrounded` |
| 4 | Aircraft fly from a base within reach | S5 | `war model: the air war`, `leases: moving to a base` |
| 4 | Contest of a sky each day; the winner's troops and ships fight better | S5 | `air: fighters on guard contest a sky` |
| 4 | Interception on the way in, by fighters and shield sites | S5 | `air: what a strike meets`, `play: an air battle` |
| 4 | Air over fleets and carriers | S5 | `air: fighters guard by themselves`, `ships: carriers` |
| 4 | Bases hit: aircraft on the ground, damaged runways | S5 | `war model: runways`, `air: what a strike meets` |
| 4 | Generation, numbers, skill, supply, early warning, luck; rare upsets | S5 | `air: the rules of the air table` |
| 4 | Shield sites hurt aircraft, stop missiles until their shots run out, and take part of the blow | S5 | `air: missiles against shields`, `shield sites`, `play: a missile salvo` |
| 4 | Hitting the sites first opens the sky | S5 | `play: an air battle`, `ai: 16.` |
| 4 | Missiles by type and range, from launchers, silos and ships; the type is picked at launch | S5, A2 | `arms: 12.`, `arms: 13.`, `ships: carriers` |
| 5 | Sea battles with stages, air cover, submarines and carriers | S6 | `naval: a battle has phases`, `naval: the rules` |
| 5 | Port blockade: a share by strength, up to all of it, against one country | S6 | `naval: a blockade stops the share`, `play: a port is shut` |
| 5 | Strait blockade: for everyone or one country, with ships sent round | S6, S8 | `naval: a line along a coast`, `trade web: 4.`, `play: a port is shut` |
| 5 | A line along a coast, as good as its weakest link | S6 | `naval: a line along a coast` |
| 5 | Neutral ships: turned back; seized or sunk only at war; incidents | S6 | `naval: the rules`, `trade web: 20.` |
| 5 | Strength on station by health, supply, skill, weather; reduced by enemy ships, aircraft and submarines; the sea must be held | S6 | `naval: a blockade stops the share` |
| 5 | Blockading a country at peace is a reason for war | S6 | `naval: a line along a coast`, `statecraft: a war costs` |
| 5 | Smuggling | S8 | `trade web: 9.` |
| 5 | Landing from the sea: escort, shore defence, supply by sea, odds and one confirm | S6, S13 | `naval: troops at sea`, `hud: 12.` |
| 6 | Regard, trust, fear and prestige | S7 | `statecraft: the table obeys`, `fear and build-ups` |
| 6 | Treaties with obligations and a price for breaking, told on the card | S7 | `statecraft: treaties run` |
| 6 | Reasons for war; a poor one costs more; the stakes are shown first | S7 | `statecraft: a war costs` |
| 6 | Ultimatums with a deadline and limited aims | S7 | `statecraft: ultimatums`, `play: an ultimatum` |
| 6 | Blocs, the UN and world opinion | S7 | `orgs`, `statecraft: friends are asked` |
| 6 | War score and tiredness, seen by both sides | S7 | `war score and weather`, `statecraft: a war of ours ends` |
| 6 | A table for ceasefire and terms; mediators, us among them | S7 | `statecraft: a war of ours ends`, `statecraft: friends are asked` |
| 6 | Holding what we went for: an end both must agree to, not binding | S7 | `statecraft: the other side offers` |
| 6 | Losing: provinces go one at a time, on the map and in a notice | S7 | `statecraft: vassals` |
| 6 | The costs of war scale with the war | S7 | `statecraft: a war costs`, `govern: 21.` |
| 7 | Routes through ports, straits and canals; closed links reroute or stop at a price | S8 | `trade web: 1.`, `trade web: 4.`, `trade web: 5.` |
| 7 | Tariffs, embargoes, export controls, sanctions that cost both sides | S8 | `trade web: 6.`, `trade web: 7.`, `trade web: 8.` |
| 7 | Dependence and leverage | S8 | `trade web: 13.`, `trade: dependency` |
| 7 | Smuggling through neutral ports at a cost and a risk | S8 | `trade web: 9.`, `trade web: 10.` |
| 7 | A market earns by local demand | S8 | `trade web: 16.` |
| 7 | Deals state terms and consequences | S7c, S8 | `trade web: 14.`, `deals: how close we are` |
| 8 | Campaigns: objectives, concentration, flanks, landings, depth, withdrawal | S11 | `ai: 11.`, `ai: 12.`, `ai: 13.`, `ai: 15.` |
| 8 | Blockades and sieges; guards its own ports and straits | S11 | `ai: 14.`, `ai: 15.` |
| 8 | The sky first, then strikes, then ground; shield sites | S11 | `ai: 16.`, `shield sites` |
| 8 | Diplomatic play: alliances, ultimatums, mediation, peace, betrayal, arms, sanctions | S11 | `ai: 4.`, `ai: 5.`, `ai: 6.`, `ai: 7.`, `ai: 8.` |
| 8 | Same information as the player: what is hidden from us is hidden from it | S11 | `ai: 12.`, `war map: seen by whom` |
| 8 | Bounded cost | S11, S0 | `performance: the frame`, `performance: a game-day` |
| 9 | Battle report: before, the story, losses and gains, why | S10 | `reports: 7.`, `reports: 8.`, `reports: 9.` |
| 9 | Plain words | S10 | `reports: 11.`, `text diet` |
| 9 | Turn account by cause | S10 | `reports: 5.`, `reports: 6.` |
| 9 | Our own country only, one card for one kind | S10 | `reports: 1.`, `reports: 2.` |
| 11 | Every line of the ship report has a home | all | `late: 8.` |
| 12.1 | A battle lasts as long as needed and is always for land | S3 | `ground battles: phases`, `battles B1 to B5` |
| 12.2 | Neutral ships: stopped and turned back; seized or sunk only at war | S6 | `naval: the rules` |
| 12.3 | Civilians die in a siege and standing falls with its length, less with a corridor | S4 | `sieges: a ring` |
| 12.4 | Upsets are really random: independent draws | S1 | `seeded luck` |
| 12.5 | Exercises give prestige and regard, and partners sell us arms sooner | S9 | `training: 5.`, `training: 6.` |
| 12.6 | The AI sees by the player's rules | S11 | `ai: 12.` |
| 13 | A stalemate ends by tiredness and supply | S3 | `ground battles: phases`, `movement in zones: the running engine` |
| 14 | A lease is one zone; the host loses its use and gets rent | S7b | `leases: a zone changes hands` |
| 14 | What it holds by kind, and its berths | S7b | `leases: a garrison abroad`, `leases: moving to a base` |
| 14 | Setup, rent, term, renewal, removal, resentment, a rival's alarm | S7b | `leases: the term runs out`, `leases: a host that has had enough`, `leases: a rival next door` |
| 14 | War: struck on the host's soil, war with the host, a conquered host | S7b | `leases: a base struck`, `leases: war with the host` |
| 14 | A source of supply, of flights and of blockades | S7b | `leases: a garrison abroad`, `play: a base is leased` |
| 14 | Deploy to a base, with plain refusals | S7b | `leases: moving to a base`, `play: a base is leased` |
| 14 | Exercises abroad and with the host | S9 | `training: 4.`, `training: 5.` |
| 15 | One table of developments that siege, blockade and strikes cut | before S1 | `developments: one row`, `sieges: a city is surrounded` |
| 15 | Repair, pillage, stock to build and to run | before S1, E1 | `developments: a development costs stock`, `building: every kind` |
| 16 | Hop costs, river, weather, leftover movement | S2 | `movement in zones: hop costs` |
| 16 | A stack moves at its slowest; one click splits | S2, S13 | `movement in zones: hop costs`, `hud: 2.` |
| 16.1 | A raid slips through a screen or is caught, by strength, sight, speed, ground and luck | S2 | `movement in zones: hop costs`, `war model: raids` |
| 16.1 | A raider strikes depots and fields and pillages, for loot, supplies and a price in standing | S2 | `war model: raids`, `strikes by click` |
| 16.2 | Supply graded: ammunition first, fuel before food; carried supply, then it must turn back | S2 | `movement in zones: hop costs`, `movement in zones: the season` |
| 17 | Neighbouring fights are one battle, bounded by borders hard to cross and by size | S3 | `ground battles: phases`, `ground battles: the war model records`, `play: a land war` |
| 17 | One mark, one record, one report | S3, S10 | `reports: 7.`, `reports: 10.` |
| 17 | The loser goes past the battle and pays; those cut off are trapped | S3 | `trapped brigades`, `ground battles: phases` |
| 17 | Cost by the fight, not by the province | S3 | `performance: a game-day` |
| 18 | Front commanders by our aim | S12 | `govern: 13.` |
| 18 | Standing orders that ask when stuck, all revocable and logged | S12 | `govern: 14.` |
| 19 | A sandbox that ends when the world is ours and quiet; goals | S12 | `govern: 15.` |
| 19 | An advisor, reasons on numbers, a safe start, difficulty | S12, S13, D6 | `govern: 16.`, `hud: 6.`, `difficulty: one set of rules` |
| 20 | Price, effect and risk first, or a plain reason | S7, S13 | `hud: 3.` |
| 20 | Each act moves regard, trust, fear, prestige as its row says | S7 | `late: 6.` |
| 20 | Third parties notice; repeated acts lose worth; deeds are remembered | S7 | `statecraft: friendship cannot be bought`, `statecraft: treaties run` |
| 20 | Answers by leader, interest, bloc, wars and fear, with the reason | S7, S7c | `deals: a hungry buyer`, `statecraft: ultimatums` |
| 20.1 | Improve, envoy, gift, crisis aid, exchange, share intelligence | S7 | `late: 6.`, `statecraft: friendship cannot be bought` |
| 20.1 | Joint exercises | S9 | `training: 5.` |
| 20.1 | A summit | S7 | `statecraft: friendship cannot be bought`, `hud: 3.` |
| 20.2 | Trade, non-aggression, defence, alliance, transit, basing, licence, vassalage | S7, S7b, S7c | `statecraft: treaties run`, `statecraft: vassals`, `leases: a zone changes hands`, `deals: knowledge is bought` |
| 20.3 | Denounce, sanctions, embargo, controls, expel, sever and rebuild, borders and sky, show of force | S7, S8 | `late: 6.`, `trade web: 6.` |
| 20.3 | A private demand and an ultimatum; nuclear weapons and old rivalry weigh | S7 | `statecraft: ultimatums`, `late: 7.` |
| 20.3 | Recognise a breakaway | S7 | `statecraft: vassals`, `hud: 3.` |
| 20.3 | Support a faction, traced or not | before S1 | `covert influence on people`, `covert operations` |
| 20.3 | Blockade as an act short of war | S6 | `naval: a line along a coast` |
| 20.4 | Declare, attack without declaring, mobilise, call allies | S7, S12 | `statecraft: a war costs`, `undeclared war`, `govern: 6.`, `statecraft: friends are asked` |
| 20.4 | Ceasefire, talks, mediation, terms, prisoners, reparations | S7 | `statecraft: a war of ours ends`, `statecraft: the other side offers` |
| 20.5 | Join, leave, lead a bloc; motions and votes | S7 | `orgs`, `wwpi: the emergency summit` |
| 20.5 | Ask for help | S7 | `late: 6.` |
| 20.5 | Loans and forgiving a debt | S7c | `deals: money we lend`, `deals: a loan is paid out` |
| 20.5 | Asylum and handing back | final pass | `late: 4.` |
| 20.6 | The others do the same to us, with a reason and three answers | S11 | `ai: 4.`, `ai: 5.`, `ai: 10.` |
| 20.8 | Leaders matter; a new one resets part of it | S7 | `statecraft: vassals`, `deals: a hungry buyer` |
| 20.8 | Long memory | S7 | `statecraft: treaties run`, `historical memory` |
| 21.1 | One engine for packages of any kind, one-off or standing | S7c | `deals: every counter`, `market: a contract delivers` |
| 21.2 | Closeness decides what may be asked and how much | S7c | `deals: how close we are` |
| 21.3 | Four reasons, counters, delay, no trap, seeded mood, honour | S7c | `deals: a hungry buyer`, `deals: every counter`, `deals: a great deal is answered` |
| 21.4 | Loans both ways: risk, strings, missed payments, new terms, seizure, forgiveness | S7c | `deals: a loan is paid out`, `deals: payments missed`, `deals: money we lend`, `play: a loan is taken` |
| 21.5 | Order what a seller has the design and the plant for; the promise; their needs first | S7c, A4 | `deals: units ordered`, `arms: 19.`, `arms: 20.`, `play: aircraft ordered` |
| 21.6 | Buy, swap or work on knowledge together; steal it | S7c | `deals: knowledge is bought`, `play: aircraft ordered` |
| 21.7 | The card lists the acts; the desk answers live; the advisor suggests a deal | S13, final pass | `hud: 3.`, `hud: 6.`, `deals: how close we are` |
| 22.1 | Land taken: yield, police, a unit, rebels, requisition, annexing | S12 | `govern: 1.`, `govern: 2.`, `pillage: 1.`, `govern: 4.` |
| 22.2 | People of service age, calling up, volunteers or draft, war factories | S12 | `govern: 5.`, `govern: 6.`, `govern: 7.` |
| 22.3 | Morale of a unit; veterans hold longer; it routs or gives up | S3 | `competence and unit state`, `ground battles: phases` |
| 22.3 | The will of the nation, and talks when it is gone | S7 | `statecraft: a whole war`, `interlock: an army needs people` |
| 22.3 | What we tell our people, and what a lie costs | final pass | `late: 3.` |
| 22.4 | Commander skill only, no headquarters | S9 | `training: 9.`, `training: 10.` |
| 22.5 | Seasons by latitude and daily weather, on the ground, in the air and at sea | S2, S5, S6 | `war score and weather`, `air: what a strike meets`, `movement in zones: the season`, `naval: a blockade stops the share` |
| 22.6 | Allies are asked, and join, send supplies or stay out | S7 | `statecraft: friends are asked` |
| 22.7 | Open-ended wars, aims that count, spoils, a bill for the winner | S7, S12 | `statecraft: a whole war`, `statecraft: the other side offers`, `govern: 8.` |
| 22.8 | Losses are real; prisoners and captured weapons; wear | S3, A6 | `recovery`, `arms: 38.`, `arms: 32.` |
| 22.9 | Civilians die, people flee, rebuilding costs | before S1, S12 | `war model: runways`, `refugees`, `govern: 8.` |
| 22.9 | Crimes against civilians cost standing and bring sanctions; the report names it | final pass | `late: 5.` |
| 22.9 | Nuclear weapons stand apart and change the world | S12, S13 | `nuclear: 3.`, `nuclear: 5.`, `govern: 18.` |
| 22.10 | Temper by country, quiet first years, the strongest avoid each other | S11 | `ai: 1.` |
| 23.1 | The others have a treasury and pay for everything | E1 | `ai economy: an AI nation opens`, `ai economy: after years`, `ai economy: reserves settle` |
| 23.2 | New plants are rows of the same table, and pay back in their class | A1 to A5 | `developments: no row is a free lunch`, `arms: 4.` |
| 23.4 | A budget of time for every slice | S0 | `performance: a game-day`, `performance: the frame` |
| 23.6 | One pace, slots on the same footing, materials to build, small growth told | E2 | `developments: E2`, `hud: 10.` |
| 24.1 | Combat table and its rules (D1) | D1 | `combat dictionary: ground`, `combat dictionary: measured rules` |
| 24.1 | Diplomacy table (D2) | D2, S7 | `statecraft: the table obeys`, `statecraft: friendship cannot be bought` |
| 24.1 | Arms table (D3) | D3 | `arms: 0.`, `arms: 9.`, `developments: no row is a free lunch` |
| 24.1 | Deals table (D4) | D4, S7c | `deals: the table obeys`, `deals: every counter`, `deals: a loan is paid out` |
| 24.1 | Air and sea table (D5) | D5 | `air: the rules of the air table`, `naval: the rules` |
| 24.1 | Difficulty table (D6) | D6 | `difficulty: one set of rules`, `real: start 1.` |
| 24.2 | Three units to a zone in quiet, the ground's limit in battle | S3 | `ground battles: the war model records`, `stacks: no province` |
| 24.2 | No fog since 2026-12-23: the map is open, hidden units show only as odds; units, radar, ships and drones find them | ship 4 | `war map: seen by whom`, `war map: what we do not know` |
| 24.2 | Digging in and built forts; no engineer unit | S3 | `war model: the hard war`, `combat dictionary: ground` |
| 24.2 | Landings, drops and what transports carry | S6 | `naval: troops at sea`, `hud: 12.` |
| 24.2 | A salvo is met shot by shot, and leaks | S5 | `air: missiles against shields` |
| 24.3 | Detection, submarines, convoys, carriers with their aircraft | S6, S8 | `naval: the rules`, `trade web: 12.`, `ships: carriers` |
| 24.3 | Spies reuse the covert system; counter-intelligence | before S1, S7c | `covert operations`, `intelligence: who sees whom`, `deals: knowledge is bought` |
| 24.3 | Saboteurs against depots, plants, shield sites and bridges | final pass | `late: 1.`, `late: 2.` |
| 24.3 | War score by ground, battles, sieges, blockades, strikes and aims | S7 | `war score and weather`, `war ledger`, `play: a land war` |
| 24.4 | Scales and stances | S7 | `statecraft: the table obeys` |
| 24.4 | Four families of reasons for war | S7, S8 | `statecraft: a war costs`, `trade web: 11.`, `late: 2.` |
| 24.4 | Blocs, votes, vetoes, world opinion, coalitions against aggressors | S7 | `orgs`, `statecraft: friends are asked`, `coalitions` |
| 24.4 | Treaties for a term, renewed, with notice | S7 | `statecraft: treaties run` |
| 24.5 | A branch for each kind of weapon with generations and years | A2 to A5 | `arms: 8.`, `arms: 15.`, `arms: 25.` |
| 24.5 | Lifetimes, and a question when a unit is worn out | A6 | `arms: 31.`, `arms: 33.` |
| 24.7 | Each slice a new save version; an older save says so | every slice | `menu: save slots`, `save/load: a reloaded campaign` |
| 24.8 | Four knobs only; Hard hides some help | D6, S13 | `difficulty: one set of rules`, `late: 9.` |
| 24.9 | Desktop, 1024 by 768 at the least; numbered checks; done means done | S13 | `hud: 7.`, `late: 8.` |

## SPEC_ARMS

| Spec | It asks | Slice | Checks |
|---|---|---|---|
| 1 | Designs, factories, stockpile, market, materials | A1 to A5 | `arms: 0.`, `arms: 9.` |
| 2 | Four made stocks, each out of ore and power or oil | A1 | `arms: 1.`, `arms: 3.`, `arms: 6.` |
| 3 | Missiles: seven types, each with its range, year and need | A2 | `arms: 8.` |
| 3 | Aircraft by generation | A3 | `arms: 15.` |
| 3 | Ships, vehicles and infantry weapons | A5 | `arms: 25.`, `arms: 28.` |
| 3 | Buying needs only that the seller has it; a start by real generation | A2, A4 | `arms: 9.`, `arms: 19.` |
| 4 | A plant makes only its own kind; levels are lines; tooling up takes turns and money | A2 to A5 | `arms: 11.`, `arms: 4.` |
| 4 | Each turn: wages, materials, power; short stock slows it and it says so | A2 | `arms: 10.`, `arms: 3.` |
| 4 | It employs people and is a target | A1 | `arms: 4.`, `late: 1.` |
| 4 | Output per line as set | A3, A5 | `arms: 16.`, `arms: 26.`, `arms: 27.` |
| 5 | What each design costs, and a world that balances | D3 | `arms: 0.`, `arms: 2.`, `arms: 7.` |
| 6 | Orders to us, delivered and paid; late or recalled costs our name | A4 | `arms: 21.`, `arms: 22.` |
| 6 | Purchases: price, time, conditions, what is not for sale | A4 | `arms: 19.`, `arms: 20.` |
| 6 | Used units sold for less | A4 | `arms: 24.` |
| 6 | Three roads to a unit: make, buy, use stock | A3 to A5 | `arms: 17.`, `arms: 20.`, `arms: 27.` |
| 7 | Missiles by type; the type picked when firing; plants fill the stock | A2 | `arms: 12.`, `arms: 13.`, `arms: 10.` |
| 8 | Recruiting reads the pipeline; the stocks grow to eleven | A1, A3 | `arms: 5.`, `arms: 16.` |
| 8 | The others research, build, order, at a bounded pace | A4, A6 | `arms: 23.`, `arms: 36.`, `arms: 37.` |
| 8 | Checks: balance, no free units, payback, nothing runs away | A1 to A6 | `arms: 7.`, `arms: 14.`, `developments: no row is a free lunch` |
| 10 | One button when something is made or arrives | A3, A4 | `arms: 17.`, `arms: 20.` |
| 10 | Posted orders and negotiated deals | A4 | `arms: 21.`, `arms: 20.` |
| 10 | Only militia and basic infantry the old way | A5 | `arms: 27.`, `arms: 30.` |
| 10 | Age and wear of every unit | A6 | `arms: 31.`, `arms: 32.` |
| 11 | Retire, refurbish or upgrade by a question; missiles expire | A6 | `arms: 33.`, `arms: 34.`, `arms: 35.` |
| 11 | Nine kinds of plant, each with fixed products | A1 to A5 | `arms: 11.`, `arms: 28.` |
| 11 | No room: the button says where to build a base | A3 | `arms: 17.` |

## SPEC_HUD

| Spec | It asks | Slice | Checks |
|---|---|---|---|
| 1 | Click the thing, get its verbs | S13 | `hud: 1.`, `hud: 2.` |
| 1 | Four things always on screen, nothing else | S13 | `hud: 1.`, `hud: 10.` |
| 1 | Lenses, not drawers | S13 | `hud: 1.` |
| 1 | Every number explains itself | S13 | `hud: 1.`, `hud: 10.` |
| 1 | Said before it happens | S13 | `hud: 4.`, `hud: 12.` |
| 1 | Words, not icons alone; no jargon | S13 | `hud: 1.`, `hud: 11.` |
| 1 | All by mouse, readable, comfortable | S13 | `hud: 7.` |
| 2 | Top strip, lens column, advisor, card, notices | S13 | `hud: 10.`, `hud: 6.`, `reports: 1.` |
| 3 | Land, ours and theirs | S13 | `hud: 2.`, `hud: 9.` |
| 3 | A city under siege | S13 | `sieges: a port eats`, `hud: 2.` |
| 3 | A unit, a stack, a battle | S13 | `hud: 2.`, `attack options` |
| 3 | The sea, a port, a strait | S13 | `hud: 2.`, `naval: the order to blockade` |
| 3 | A base, a country, a war, a region | S13 | `hud: 1.`, `hud: 3.` |
| 4 | Each lens: its colours, four numbers, its things; search for the rest | S13 | `hud: 1.`, `hud: 8.`, `hud: 10.` |
| 5 | Click, gold place, one confirm; plain refusals | S13 | `hud: 4.`, `one-click orders` |
| 5 | Box select, groups, right click, keys | S13 | `hud: 9.`, `right click and queue`, `war screens: box-select` |
| 6 | The first minute: one lit place, pulses, the next step | S13 | `hud: 6.`, `hud: 10.`, `play: the first minutes` |
| 7 | The old drawers, rail and ring are gone | S13 | `hud: 1.` |
| 9 | First building and first move alone | S13 | `hud: 6.`, `play: the first minutes` |
| 9 | Tab reaches everything; 12 px; contrast | S13 | `hud: 7.` |
| 9 | No frame over half a second in a turn | S0, S13 | `performance: the frame` |
| 9 | The same card from map, search and notice | S13 | `hud: 8.` |
| 10 | The card beside the map, names on it, one flow, undo, what the turn will do | S13 | `hud: 4.`, `hud: 5.`, `hud: 10.` |
| 10 | Needs-us notices on top; advisor with Do it, Why, Another | S13 | `reports: 4.`, `hud: 6.` |
| 10 | The strip opens its fix; lens names say what they hold; bigger text | S13 | `hud: 10.`, `hud: 7.` |

## The ship report checklist: every box ticked

| Spec | It asks | Slice | Checks |
|---|---|---|---|
| B1 | A war we start can be ended or won by clicking, and the cost is shown first | S7, S13 | `statecraft: a whole war`, `statecraft: a war costs`, `play: an ultimatum` |
| B2 | A war on a small neighbour does not wreck the country in a turn or two | S7, S12 | `govern: 21.` |
| B3 | Stability 0 loses one province at a time, on the map and in a notice | S7, S10 | `statecraft: vassals` |
| B4 | An empty stock is announced, felt and can be fixed from the warning | S10, S13 | `stockpiles: the player is told`, `stockpiles: a shortage bites`, `hud: 10.` |
| B5 | One account a turn; the money adds up | S10, S12 | `reports: 5.`, `govern: 18.` |
| B6 | A price on every button that spends; the place picked is the thing built | S12, S13 | `building: every kind`, `hud: 3.`, `hud: 4.` |
| B7 | The nuclear button says what it is | S12 | `govern: 18.` |
| B8 | Attacks show odds and cost, refusals say why, the front shows who wins | S3, S13 | `hud: 4.`, `war screens: box-select` |
| B9 | Notices few, sorted, answerable, nothing stale | S10 | `reports: 1.`, `reports: 4.`, `reports: 12.` |
| B10 | Offers show terms and consequences; deals open without a resource | S7c, S13 | `deals: how close we are`, `statecraft: treaties run` |
| B11 | Recruit in about three clicks, free places seen, at the start too | S12, S13 | `govern: 17.`, `recruiting and roads` |
| B12 | The first words teach the turns and the goal, nothing in real time | S13 | `hud: 6.`, `hud: 11.` |
| B13 | A live screen in a turn; no frame over 500 ms | S0 | `performance: the frame` |
| B14 | Text and contrast; Tab reaches it | S13 | `hud: 7.` |
| B15 | Seen at 1024 by 768 and 1440 by 900 (`s13-1024x768.jpg`, `s13-military.jpg`) | S13 | `hud: 7.` |
| B16 | A small nation starts with a force; quiet turns still ask something | S11, S12 | `govern: 17.`, `decisions that are yours`, `play: the first minutes` |
| C1 | Lost provinces one at a time, each with a notice | S7, S10 | `statecraft: vassals` |
| C2 | Third parties offer, we can offer, and a table where terms are chosen | S7 | `statecraft: friends are asked`, `statecraft: a war of ours ends` |
| C3 | Our own country only, one report for one kind | S10 | `reports: 1.`, `reports: 2.` |
| C4 | A landing by sea ordered, or refused with a reason | S6, S13 | `hud: 12.` |
| C5 | Every nation starts with a force and free places | S12 | `govern: 17.` |
| C6 | A market earns by local demand | S8 | `trade web: 16.` |

## Things that must make sense (`docs/SPEC_REALISM.md`), 2026-12-27

| Spec | What was built | Checks |
|---|---|---|
| 1 | Rivers, harbours, canals, ice, no river as a short cut | `real: ways 1`, `real: ways 2`, `real: ways 3`, `real: ways 4` |
| 2 | The open sea: straits, weeks at sea, room at sea, hired ships, closed seas, the way over the date line | `real: ways 5`, `real: ways 6`, `real: ways 7`, `real: ways 10` |
| 3, 4.4 | Four kinds of aircraft carrier, who may build them, squadrons on deck | `real: carriers 1` to `real: carriers 5` |
| 4.1 to 4.3 | Any country can start a navy or air force; prices by the thing itself | `real: small countries 1`, `real: small countries 2`, `real: small countries 3` |
| 5 | Tunnels, bridges, mountain roads and passes | `real: ways 8`, `real: ways 9` |
| 6 | Disband, sell and buy used; the others trade too | `real: used 1`, `real: used 2`, `real: used 3` |
| 7 | Soldiers calm a province; three ways to win it over; releasing a country | `real: land 1` to `real: land 6` |
| 8 | Real names, renamed cities, our flag, flags of units and vassals | `real: names 1`, `real: names 2`, `real: flags 1`, `real: flags 2` |
| 9 | The home screen | `real: flags 2` |
| 10 | Letters, offers of peace, sheet titles, reeds in the marsh | `real: letters 1`, `real: letters 2`, `real: letters 3`, `real: letters 4` |
| 14 | Provinces that grow by themselves and show their books | `real: provinces 1`, `real: provinces 2`, `real: provinces 3` |
| 15.1 to 15.4 | Every country has a plan, errs for a reason, and now and then makes a great move | `real: others 1`, `real: others 2`, `real: others 3`, `real: great moves 1` |
| 15.5 | Allies fight as one | `real: allies 1` to `real: allies 9` |
| 16 | The country is the difficulty; one length | `real: start 1`, `real: start 2` |
| 17 | Speed: a turn in about a second, the ground ready before we come | `real: speed 1`, `real: speed 2`, `performance: a game-day`, `performance: the frame` |
| 18.1 | Advice, never automatic | `real: advice 1`, `real: advice 2` |
| 18.2, 18.3 | Aims of our own and glory by where we began | `real: aims 1`, `real: aims 2`, `real: glory 1` |
| 18.4 | The world's front page | `real: great moves 1` |
| 18.5 | Things that happen in a place | `real: places 1` |
| 18.6 | The film of the map and a picture to send | `real: film 1` |
| 18.7 | Our own wonder | `real: wonder 1`, `real: wonder 2` |
| 18.8 | Why did that happen? | `real: why 1` |

## The owner's long playtest (2026-12-27)
| Spec | Checks |
|---|---|
| A missile factory takes an order for any number of one type, tells how long it takes, and the count goes up as they are made | `play: 1` |
| Army, air force, navy and missiles are counted, and each lights its bases and the factories that make for it | `play: 2` |
| The finder: every raw good, works, base and defence can be ticked, for us, our enemies or everyone | `play: 3` |
| Works on raw ground bring in what their card says, the turn they stand; a fishery at sea brings food | `play: 4` |
| A power station shows what it is for: fuel saved every turn, as much as its card says | `play: 5` |
| Raw ground that is hit gives nothing, for its holder and for nobody else, and comes back | `play: 6` |
| An attack walks into the zone at once and shows as a battle to come; a refused one says why and leaves nothing behind | `play: 7` |
| When a province falls, what cannot hold ground gets out or is lost; nothing stays whole behind their lines | `play: 8` |
| Ships strike ships at once, in the same turn; who is stronger is one number, the same from both sides | `play: 9` |
| A saved game opens with the same forecast, and a question asked again keeps one line in the log | `play: 10` |
| A ring round the capital does not starve the army of the whole country; a small pocket still starves | `play: 11` |
| A sea battle is over on the day the last of them sinks, and told that day | `play: 12` |
| A brigade that has used up its supplies is told so at once when it is sent further, and is let home | `play: 13` |

## SPEC_WORKFLOWS.md: the way to every weapon (2026-12-27)
| Spec | Checks |
|---|---|
| Every weapon has its way, in plain words, and the list holds just what can be recruited or made | `path: 1` |
| A player who only presses the buttons gets there, in the turns the card said | `path: 2` |
| From nothing to a first squadron of fighters takes about 72 turns, the know-how with it (the owner's choice) | `path: 3` |
| Nearly every navy can build its own ships | `path: 4` |
| Who sells it: what a seller says yes to he signs, and who refuses tells how far off he is | `path: 5` |
| Up to three are followed, and a notice comes when the next step waits for us | `path: 6` |
| Uranium: our own ground, or a close friend; a depot has room for it; a mine moves the works aside | `nuclear: 2.` |
| A bomb kept secret frightens only those who find it out, and a test tells everyone | `nuclear: 7.` |
| A secret bomb can still be given up, and its first use tells everyone | `nuclear: 7.` |
| The way to the bomb, from the first stone to the weapon, by its buttons | `nuclear: 10.` |
| Every province has a true mix of peoples and faiths, as in life | `folk: 1.` |
| People who move bring their people and faith, and change the place they come to | `folk: 2.` |
| Another decision for each people and each faith, also for one province alone | `folk: 3.` |
| Pressure is quick and hurts, peaceful change is slow; the driven flee to kin | `folk: 4.` |
| The wish to leave with its causes; content and support of each province; five map views | `folk: 5.` |
| A region asks for a vote first; then self-rule, money, letting go as a vassal or free, or a rising | `folk: 6.` |
| Border regions may join their kin next door | `folk: 7.` |
| Kin and faith bring countries together, and pressing kin turns them away | `folk: 8.` |
| Harsh governments, above all generals, press minorities to win support | `folk: 9.` |
| The place of religion in the state, five steps | `folk: 10.` |
| A town can be razed: its people move, are driven out or are killed, and every one is counted once | `deeds: 1.` |
| One people can be driven from a province, and goes to its kin | `deeds: 2.` |
| Every government weighs a cruel deed by its own reasons | `deeds: 3.` |
| Sanctions and embargoes come in waves, cost trade, and end when mended or forgotten | `deeds: 4.` |
| A new town with a name of our own, on free ground or on ruins; a crime on taken land | `deeds: 5.` |
| The other countries raze, drive out and are judged by the same rules | `deeds: 6.` |
| Seasons by date and place; snow on heights and in cold lands; the south turned round | `seasons: 1.` |
| Snow slows marches, uses supplies, weakens attacks in the mountains; mountain troops mind less | `seasons: 2.` |
| Food follows the harvest, fuel the cold; barns carry a country through winter | `seasons: 3.` |
| Each disaster only on its own ground and in its season; floods only on river zones | `seasons: 4.` |
| A disaster takes what is there: people, homes, buildings, fields, roads; walls and shelters help | `seasons: 5.` |
| What we do before and after a disaster counts, and is remembered | `seasons: 6.` |
| A large country has a disaster once in twenty turns or more | `seasons: 7.` |
| A view of the map for everything, with figures and a key | `views: 1.` |
| Close by every zone has its own figure, and they add up | `views: 2.` |
| The views follow what happens | `views: 3.` |
| A vassal is released by choosing its provinces on the map | `views: 4.` |
| Whoever loses their home is a demand with a number, a cause and a deadline; its places lie near | `camps: 1.` |
| A camp takes them in; nobody is counted twice; it costs money and food by how it is run | `camps: 2.` |
| After the deadline people die, more in the cold; sickness spreads to our own | `camps: 3.` |
| A camp becomes a settlement, a village, a suburb and a second town, by itself or for money | `camps: 4.` |
| People at the border are let in or turned away, each with its price | `camps: 5.` |
| Most go home when it is safe; a camp torn down drives them out again | `camps: 6.` |
| The others face the same demands by the same rules | `camps: 7.` |
| A report finds its place by the province, town or unit it names | `alerts: 1.` |
| The place carries a sign until it is seen; one kind in one region is one sign | `alerts: 2.` |
| Every alert with a place has a button that goes there; open matters stand on the map | `alerts: 3.` |
| Technology first, then the design, then the factory, then the unit; who knows what is as in the world | `chain: 1.` |
| About a hundred turns to a jet fighter of our own; it costs prestige, money and goods | `chain: 2.` |
| Among the first with something great brings prestige back; the way there can be begun in one go | `chain: 3.` |
| Any number of projects at once; beyond what the universities carry all go slower | `projects: any number at once` |
| A war is declared with a goal, which counts in the score and costs less at the table | `peace: 1.` |
| Every country has a goal that fits its reason | `peace: 2.` |
| Peace on the map: keep, set free, no troops, hand to a friend; the colours and the words say what is too much | `peace: 3.` |
| What is signed happens: land, a new country, bases, rights, years without war | `peace: 4.` |
| Their offers lie on the same table and can be changed | `peace: 5.` |
| Who wants what: every wish has a purse and somebody to fear, and our offer shows their answer before it is sent | `market place: 1.` |
| The world hears of a new design and asks for it; kept secret it is neither sold nor stolen | `market place: 2.` |
| Arms prices follow the order books; whoever is at war does not wait | `market place: 3.` |
| Licences and technologies are bought and sold in the same place | `market place: 4.` |
| A good has a price line, who has it and who needs it; a standing order runs on by itself | `market place: 5.` |
| Others build what they lack, on their own ground, before what they would like | `rivals: 1.` |
| Their research follows their plan | `rivals: 2.` |
| Easy, normal and hard change how well they play and never a price | `rivals: 3.` |
| Weapons, money or advisers for one side of a war that is not ours | `proxy: 1.` |
| It may be found out: a reason for war, colder friends, a worse name | `proxy: 2.` |
| Other countries help a side too, and pay for it | `proxy: 3.` |
| Wars of others end on land, a vassal, money, a trade or nothing; some treaties bind nobody | `others: 1.` |
| A named place asks for what it really lacks and could have; at most three at once; promise, offer something smaller, or say no with a reason | `pleas: 1.` |
| A kept word makes a place loyal and grow for years, a broken one is heard next door; a tale is not believed | `pleas: 2.` |
| Building what places ask for leaves a better country than silence | `pleas: 3.` |
| Fifty-three stories out of what really happened, two at once at most, one question every few turns, not twice in three years | `stories: 1.` `stories: 3.` `stories: 4.` |
| What we answered comes back years later; we can sit between two neighbours before their war | `stories: 5.` |
| Wars between others begin for a reason, in a place, a few a year, some settled by talks | `rivals: 4.` |
| A fallen capital moves to the next largest town and costs support, money and Influence | `win: 6.` |
| Land that wants to leave counts half; the game is lost when all we have is held by others | `win: 7.` |
| A vassal can break free by war, by a friend's help, or when its lord is weak; we can help one | `win: 8.` |
| Great works, one at a time, each with a bonus for ever | `win: 5.` `win: 9.` |
| After a turn one page: battles, losses, land, what is finished, what runs short, what others did, and what needs an answer with its button | `win: 10.` |
| Header grouped by meaning, similar figures together | `hud: 1.` |
| Minorities ask for schools and holy places; fewer volunteers; half a heart against kin | `pleas: 4.` |
| Police hold caught agents | `agents: 6.` |
| Cyber command attacks grids and factories, and guards ours | `war model: runways, stocks` |
| Others send a clinic to a sick camp; one epidemic out of the camps of a country at a time | `camps: 8.` |
