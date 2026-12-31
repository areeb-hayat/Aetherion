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
| S3 | done, corrected in the S4 session (below) |
| S4 | done |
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
The questions are at the end of this file.

## Unfinished
- D1: every calibration rule is now checked (siege length: `sieges: a ring...`).
- S2 and S3: zones inside a province are not separate holders (the map and the card say how much of a province is taken).

## S1 to S3 second pass (run 6)
Every open item of S0 to S3 was worked: E1 (nothing to charge yet, decision logged), D1 measured rules (dailyLoss 0.025), S1 wired into battle (luck, competence, morale, wear, learning), S2 engine (season, model speed, supply in zones with attrition and turn back, zone caps with funnelling, raid catch roll, control state, plain range refusals), S3 (reserves both sides, trapped, prisoners, withdraw stance, retreat morale and mud), D6 help knob read by order cards. Save rules version 6.

## Review of S0 to S3 (siege session, 2026-12-22)
Run 6's last full run was 3584 of 3586, which was not written here. The two: the Saudi campaign's worst day (1186 ms) and a source check of the battle report. Both pass on the pushed code; the timing checks pass when nothing else runs. Found and fixed:
- **An army that crossed a border was cut off at once** and starved after 21 days. Now fed from supplied ground of its side beside it (`sim/supply reachFrom`).
- **Consumption crept up each time anybody looked** (from 19 December, before S1): a country with dependencies had their use added to the day's kept baseline on every read (`sim/stockpiles computeFlows`).
- **A new campaign after a short one was not the same campaign**: air-defence shields and research kept the last day and month they ran, and the shock of a fallen city stayed. All cleared now. Check: `determinism: a new campaign is the same whatever was played before it`.
- **Battles in progress were not saved**; a load started them again from day one. Now `store/landBattles`.
- **The war ledger was never written to** by battles or ground taken. Now it is, with provisional weights.
- **Trapped brigades**: a healthy one could surrender on a coin toss, and a breakout cost strength but went nowhere.
- **Guns left alone with the enemy** held a province for ever: no line to break, nothing to hit. They now fall back or are taken.
- An enemy strike on our troops was reported as one on "enemy brigades".
- Bad weather days, prisoners from a broken line and from starvation, morale in a home base and the slower march of a weak or unsupplied brigade were in the dictionary but not in the game.
Left, with the slice that owns it: weather on sight, sorties and ships (S5, S6); supply from bases, ports and airheads (S5, S7b); drill gains (S9); a province still falls as a whole (S3 trace 1).

## S4
`sim/siege.ts` (rules), `sim/siegeChannel.ts` (what other layers read), `store/siegeWar.ts` (state, orders), `store/landWar` (rings in the morning, the siege's day after the fighting). A siege starts when every way into a city is shut, stops what stands in and round it, eats its food, then kills, starves and unsettles; it ends by hunger, storm, order, relief or breakout, and moves both governments' standing. Lasts 3 to 20 turns over 48 cases. Save rules version 7. Trace: `docs/trace/S4.md`. Orders are functions with no buttons yet (S13), but the stance buttons work today: troops sent to attack storm the city, dug in all round it they starve it out.
In six-year campaigns 11 to 16 cities are ringed by AI armies, but nearly all with no garrison inside, and a port held out 42 turns because the AI does not shut the sea. Both are for S11. As many wars start as before (11 in each of three campaigns, old and new code).
Two older checks were changed: the war dispatches are collected over the whole campaign (the log keeps 200 notices), and four brigades that take an undefended target pass without having been hurt.
Full suite on the final code, run in five parallel parts and the timing checks alone: every check passes but one speed check that five parts at once slowed down (9.6 ms against 8.4); alone it passes three times out of three, at the speed of the old code (6.5 to 7.2 ms, old 6.6 to 6.9).
Speed, before to after: game-day mean 15.8 to 16.2 ms, longest frame 84.7 to 84.2 ms (limit 500), eight-year Nigeria campaign 39.1 to 39.4 s (`docs/perf/s4-before.json`, `s4-after.json`). From S0 to S3 that campaign had gone from 32 to 39 s.

## S5
`sim/airFight.ts` (rules), `store/airWar.ts` (engine), `store/sky.ts` (who holds a sky, shared by land and sea). Patrols now fight each other; strikes meet the sites on their way in, bad weather, damaged runways, luck, skill and surprise; each missile is shot at on its own and a site runs out of shots for the turn; a strong shield takes part of the blow. The war's day runs in the spec's order at last: air, sea, land (it was land first).
The AI flies patrols over its fronts for the first time, so the player's troops can lose the sky. In half a year of India against Pakistan each AI kept 2 to 3 patrols up.
Older checks changed: the shield table check reads the new interception table, and the reach text is held to provinces, not kilometres.
Full suite on the final code, five parts in parallel: 3624 of 3624. The timing checks run alone after them (their result, and the final speed figures, are in the S6 section).
Speed against S4: game-day mean 16.2 to 15.9 ms, worst day 89.2 to 71.2 ms, longest frame 84.2 to 63.2 ms (limit 500), eight-year Nigeria campaign 39.4 to 40.6 s (`docs/perf/s4-after.json`, `s5-after.json`). The first measurement had the worst day at 142 ms: the land war mapped the whole cover of every shield in the world to ask about one battlefield. It asks each shield directly now.
The first full run on that code caught the air day at 6.5 ms in an India and Pakistan war run by the AI, over the budget for a typical war day (three times out of three alone, so not load). Reach is now settled by distance before a tanker is looked for, a strike looks through the defender's units once, and who fears whom is worked out only where it can matter: 4.2 ms, with the war after a month identical to the last digit.

## S6
`sim/blockade.ts` and `sim/seaFight.ts` (rules), `store/blockades.ts` and `store/navalWar.ts` (engine), `config/straits.ts` (ten named straits). A blockade now stops a share of a port's trade, by the ships on station against the harbour; ships off a port, in a strait or in a line along a coast follow one rule. The economy, prices, stocks and a besieged city lose that share, where a single ship used to shut a port completely. Sea battles have a first sight, submarines that must be found, luck and breaking off. Troops at sea can be sunk, amphibious ships set how many can sail, and paratroops can jump from an air base. Save rules version 9. Trace: `docs/trace/S6.md`.
Orders come from the store only until S13 gives them a screen: `blockadeOrder`, `previewBlockade`, `endBlockade`, `drop`.
Found on the way: the player's books skipped price moves under half a percent, measured against the day before, so a slow drift was never booked and a reloaded campaign could differ from the one saved. They are rebuilt every day now (0.15 ms).
In half a year of Pakistan against India run by the AI, India's fleet held back up to 64% of Pakistan's sea trade, and 28 neutral ships were turned back, 9 seized and 2 sunk (measured before the last tuning of storms). AI fleets do this only because they stand off enemy ports; choosing whom to blockade is S11's.
Older check changed: a lone Pakistani warship off Mumbai holds back part of its trade and no longer closes it.
Full suite on the final code, five parts in parallel: 3695 of 3695; the timing checks alone after them: 96 of 96.
Speed against S5: game-day mean 15.9 to 16.4 ms, worst day 71.2 to 74.3 ms, longest frame 63.2 to 63.3 ms (limit 500), eight-year Nigeria campaign 40.6 to 49.2 s (`docs/perf/s5-after.json`, `s6-after.json`). That campaign is 21% slower, inside the 25% a slice may cost but the largest step so far; the first place to look if S7 adds to it.
S5's timing checks, promised above: 96 of 96.

## S7 and D2
`config/diplomacyDictionary.ts` (D2: every number, page `docs/DIPLOMACY_DICTIONARY.md`), `sim/peaceTerms.ts` (rules of the table), `store/statecraft.ts`, `store/peaceTable.ts`, `store/bonds.ts` (engine), `sim/statecraftChannel.ts` (what lower layers may ask). Goodwill, trust and fear fade at their own speeds and cannot be farmed; treaties oblige, run out, are renewed, end with notice or are torn up; a war needs a reason and costs by the reason and by its size; ultimatums are given in to, answered with less or refused, and a bluff is remembered; a war of the player's ends only when terms are signed; friends are asked and answer for themselves; a third country can host; an aggressor meets a coalition; a country breaks up one province a turn. Bare screens only: the peace table is in the Army drawer, treaties, demands and hosting under "Where we stand".
Found on the way:
- **Any war without a perfect reason ruined the attacker.** Every sanctioning country took 3.5% of growth whatever its size, the weekly anger did not look at the size of the war, and the UN vote and the world's support never asked for the reason. India attacking Pakistan ended with 85 countries sanctioning it, growth of -23% and no stability. With no reason it is still ruinous (81 countries, -17%); with a refused ultimatum nobody sanctions it. The United States against Cuba with no reason: 60 countries before, 5 now.
- **An alliance pulled the player into wars unasked**; now it asks.
- **After the other side made an offer, our own was turned away** as if it had refused us. Offers and refusals now keep separate clocks.
- What the world thinks of a country was kept for a day, so opening a screen could have changed what a coalition did. It is counted again whenever something changed.
World totals, a quiet campaign as Chile, two years, old rules to new: output 95.49 to 95.52 trillion, revenue 29.00 to 29.01, growth 1.86% both, people 7.853 billion both, unrest 26.9 to 26.7, mean regard 5.4 to 5.3, wars begun 9 and 9, ended 5 and 6, trade pacts 294 and 293. Provinces broken away 361 to 50, by the spec's one a turn. Sanctions between countries 115 to 165.
Older checks changed: the player's own war stops at a ceasefire and its land changes hands by signature (two checks); a war with a reason costs a little and says why; the anger over an undeclared war is held to its size; eight demands instead of five.
Full suite, five parts in parallel: 3844 of 3844; the timing checks alone after them: 96 of 96. After that run only three sentences on screen and the start-up self-test of the diplomacy rules changed (it failed when a campaign was resumed in the middle of a war); the checks around them were run again and pass.
Played in the browser: a war begun, the peace table opened, an ultimatum to Nepal sent and given in to a turn later.
Speed against S6: game-day mean 16.4 to 15.2 ms, worst day 74.3 to 73.8 ms, longest frame 63.3 to 66.8 ms (limit 500), eight-year Nigeria campaign 49.2 to 44.4 s; the first day of a campaign 73 to 91 ms (`docs/perf/s6-after.json`, `s7-after.json`).

## S7c and D4
`config/dealsDictionary.ts` (D4: every number, page `docs/DEALS_DICTIONARY.md`), `sim/deals.ts` (rules), `store/dealDesk.ts` (answers, counters, signing, offers), `store/dealItems.ts` (one entry for each kind of thing), `store/dealCase.ts`, `store/loans.ts`, `store/dealState.ts` (saved). One desk for everything two countries can give each other: money, goods, loans both ways, treaties, passage, bases, units, the right to build a design, technology, joint work, votes and sanctions. The other side says yes, asks for more, asks for time, or says no, and says why in four parts. A counter is a deal it has already agreed to. Bare screens only: Trade, Deals, and what may be asked on the country card.
Found on the way:
- **A government's support carried over into the next campaign and was forgotten when a save was loaded**, so the same peace could be ratified or not. It is saved now. This was there before S7c.
- Borrowing and repaying at once bought regard for nothing; a deal the other side broke cost us regard; money in a deal moved only our treasury. All three corrected.
- Ways round the new desk, closed before release: the same goods on two lines passed the limit; all the money today for goods some day was a loan for nothing; ending a deal at once kept what was paid ahead.
- On screen the loan first suggested was refused by the country that suggested it, and the price of a gun could be hidden in 157% interest. Both corrected.
World totals, a quiet campaign as Chile, two years: identical to S7 in every figure. The desk only acts between the player and the others until S11.
Older checks changed: the market's contract checks go through the desk; the interest check asks the desk for the rate.
Full suite, seven parts in parallel: 3989 of 3989; the timing checks alone after them: 96 of 96. While that suite ran, the suggested loan rate, the interest counter and three deal checks changed; every deal, market and difficulty check was run again after that and passes (141 and 121).
Played in the browser: tanks priced by Russia, a loan and guns asked for together, a loan of 4.15 billion signed and paid into the treasury.
Speed against S7: game-day mean 15.2 to 15.8 ms, worst day 73.8 to 79.6 ms, longest frame 66.8 to 59.4 ms (limit 500), eight-year Nigeria campaign 44.4 to 44.8 s, the first day of a campaign 91 to 94 ms (`docs/perf/s7-after.json`, `s7c-after.json`).

## S7b
Numbers: `config/overseas.ts` (`BASES.lease`), `config/installations.ts` (`REBASE`), page `docs/DEALS_DICTIONARY.md`. `store/overseas.ts` keeps the bases, `store/leaseTerms.ts` prices the ground, `store/leases.ts` runs the turn, `sim/leaseChannel.ts` is what every other layer reads. Traced in `docs/trace/S7b.md`; decisions in `docs/DECISIONS_WHILE_AWAY.md`.
Found on the way:
- **The deal desk's interest counter was wrong for close friends** (S7c): they take 95 for every 100, the counter did not allow for it, turned its own offer down and asked for cash instead. Cooler lenders were quoted a little too much. Corrected, with a check over many lenders at three levels of regard; it failed 18 times before.
- Whenever any war began or ended, brigades at a base abroad were sent home. They stay now.
- A crossing by sea was only finished while there was a war somewhere. It is finished in peace too.
- Pressing Renew again and again stacked terms past the longest the host allows. Closed before release.
World totals, a quiet campaign as Chile, two years: as S7c, but for world output, 0.03% lower: the bases the world opened with now stand on a zone, which can no longer be built on. Shown by taking that one rule out: identical again.
Older checks changed: moving a battery or squadron takes days, so three checks let it arrive first; a host that turns on its guest gives notice before the base closes.
Full suite, seven parts in parallel: 4077 of 4077; the timing checks alone: 96 of 96, run before the interest counter was corrected.
Played in the browser: an air base leased from Oman, kept through a reload, a fighter squadron sent there and arrived a turn later, the lease row in the deal form.
Speed against S7c: game-day mean 15.8 to 17.3 ms, worst day 79.6 to 82.1 ms, longest frame 59.4 to 61.2 ms (limit 500), eight-year Nigeria campaign 44.8 to 54.6 s (`docs/perf/s7c-after.json`, `s7b-after.json`). The computer was slower that day: S7c and S7b run in turns, twice each, took 47.0 and 49.1 s, so the slice itself costs about 5%.

## S8
Numbers: `config/tradeRules.ts`; the acts' cost in regard and trust on `docs/DIPLOMACY_DICTIONARY.md`. `sim/lanes.ts`, `sim/smuggle.ts`, `sim/raids.ts` (rules), `store/tradeLanes.ts` (how goods get there), `store/tradeTurn.ts` (once a turn), `store/tradeActs.ts` (what a country can do), `store/tradeState.ts` (saved), `sim/tradeChannel.ts` (what the books read). Traced in `docs/trace/S8.md`; decisions in `docs/DECISIONS_WHILE_AWAY.md`.
What it does: goods go over borders, by sea through ten straits and two canals, or through a neighbour's ports; a blockade cuts trade and the market by its share, for every country; a held strait or a shut canal sends ships round at a price; sanctions can be aimed at six kinds of goods and show what both sides lose; bans on arms and technology sales, closed borders, duties that an agreement or a promise forbids; smugglers, and pressing a neighbour to stop them; raiders and escorts; who depends on whom, which counts at the deal desk and can be a reason for war.
Found on the way:
- **Countries the computer plays lost no trade income to blockades, sanctions or wars.** They do now.
- Narrow sanctions would have soured a country as much as full ones; they count by their weight.
- A dropped duty was worth nothing in a deal with a country outside our ten biggest partners. Closed before release.
- Islands with no port on the map would have been cut off from all trade. Closed before release; a check asks it of every country.
- A country behind a 60% blockade could still buy nearly all it wanted by going from seller to seller. The market now lets through the share and no more.
Measured: an island with 30, 60 and 100% of its sea trade stopped keeps 70, 40 and 0% of its trade and 70, 39 and 0% of what it earns by it. Germany, wholly blockaded, keeps 26% by land. Germany stops selling Poland machines and factory goods: Poland keeps 92% of its trade, Germany 98.6%; sanctions on everything leave Poland 90%.
World totals, a quiet campaign as Chile, two years, S7b to S8: output 95.49 to 95.51 trillion, revenue 29.00 to 28.99, unrest 26.7 to 26.8, wars, sanctions and alliances the same.
Older checks changed: three checks on blockades and depots let the turn of trade run first; the reload checks restore the trade store and each country's share of blockaded trade; a tariff's answer is looked for through the year, since a trade agreement signed later drops both duties; the frozen stake uses real sanctions.
Full suite on the final code, seven parts in parallel: 4219 of 4219; the timing checks alone after them: 96 of 96.
Played in the browser: India blockaded with Malacca held against it, its routes, dependence and smugglers on the Abroad tab; food sanctions put on Nepal and kept through a reload.
Speed against S7b: game-day mean 17.3 to 17.4 ms, worst day 82.1 to 90.7 ms, longest frame 61.2 to 59.4 ms (limit 500), slowest 1% of frames 22.8 to 25.6 ms, eight-year Nigeria campaign 54.6 to 49.4 s (`docs/perf/s7b-after.json`, `s8-after.json`). S7b was measured on a slower day: old and new code run in turns on the same day give 16.6 and 17.4 ms a day, 82 and 91 ms for the worst, 46.0 and 49.4 s for Nigeria, so the slice costs about 5 to 7%. The first version cost more; now a coast that changes hands only has its own routes found again, and smuggling past sanctions between others is looked at every fourth turn. Several runs were thrown away because the computer dozed while they ran.

## S9
Numbers: `config/combatDictionary.ts`, page `docs/COMBAT_DICTIONARY.md` (Training); the regard and trust of a joint exercise on `docs/DIPLOMACY_DICTIONARY.md`. `store/training.ts` keeps doctrine, exercises and wins (saved), `sim/commandChannel.ts` is what the fights read. Traced in `docs/trace/S9.md`; decisions in `docs/DECISIONS_WHILE_AWAY.md`.
What it does: an exercise drills one skill for four turns, costs money, fuel and ammunition and takes the unit off the line; with a partner it teaches half as much again, brings regard and trust, frightens rivals and makes the partner readier to sell arms; six national doctrines, each strong in some skills and weak in others, slow and dear to change; generals add to the skills they are known for, steady their units, gain from wins, and are killed or sacked.
Found on the way:
- **An exercise taught none of the nine skills**; it only counted as experience. It teaches the skill drilled now.
- Skills faded below the starting level, so a unit that had trained once became worse than one that never had. They fade to the starting level.
- Skills of countries the computer plays grew by the difficulty's factor again each time they learnt. Corrected.
World totals, a quiet campaign as Chile, two years, S8 to S9: output 95.51 to 95.51 trillion, revenue 28.99 both, growth 1.86% both, unrest 26.8 both, provinces with an uprising 114 to 119, wars and treaties the same (`node scripts/totals.mjs`).
Full suite on the final code, shared among ten workers: 4368 of 4368; the timing checks alone: 96 of 96. One time limit (every war on the map) failed when run beside other work and passed three times of three alone; it is a timing section now.
Played in a headless copy of the browser with real clicks (the browser extension was not connected): India drilled an armoured brigade with Russia for four turns (40 to 49), was told who would take it as a threat, and adopted a new doctrine. Pictures in `docs/img/run6`. One warning on the console, about the notice cards; it was there before and is mended in S10.
Speed against a baseline taken the same day: game-day mean 18.7 to 16.9 ms, worst day 117.5 to 93.3 ms, longest frame 62.4 to 58.6 ms (limit 500), eight-year Nigeria campaign 48.1 to 47.2 s (`docs/perf/s9-before.json`, `s9-after.json`).

## S10
Numbers: `config/notices.ts`. What is told: `store/notificationStore.ts` (cards, log), `store/noticeRules.ts` (whose news, what kind), `store/turnAccount.ts` (the account), `sim/battleReport.ts` (pure: causes, story, words), `store/battleNews.ts`. Traced in `docs/trace/S10.md`; decisions in `docs/DECISIONS_WHILE_AWAY.md`.
What it does: every battle of ours, on land and at sea, is one report when it is over: before, what happened, losses and gains, and why; it opens from its card and stays in the chronicle. One account a turn: money by cause to the dollar, what waits for an answer, stocks, trade, warnings with what would help, the war, what was finished. Only our own country has cards, one for each kind of thing in a turn: ten markets are one card of ten lines. Questions stay on top until answered.
Found on the way:
- A warning was said once in a campaign and never again, even when the danger came back. Said again after twelve turns.
- An offer card answered whichever offer of that country came first, not its own, when two were open.
- After a load no open question had a card. They are put back.
- A battle at sea never had an end to report; one is told now when the fleets part.
- The causes first named "more strength" for whoever was winning, since losses during a fight tilt the numbers. Strength is counted as it arrived.
- In the checks, the bots left their own people behind for every section after them, so one deals check failed or passed by the order of the sections. Mended in the harness; the game itself was not affected.
- Found by playing after the gate had passed: an offer that names only the country making it ("Brazil offers a deal") was taken for foreign news and had no card; and after a load the open questions were put back before the names and the clock were in ("BRA offers a deal", 1 January). Both mended, with a check; the whole suite was run again after.
Gate: full suite on the final code, shared among six workers: 4427 of 4427; the timing checks alone: 96 of 96.
Speed against S9 of the same day: game-day mean 16.9 to 17.1 ms, worst day 93.3 to 91.3 ms, longest frame 58.6 to 62.2 ms (limit 500), eight-year Nigeria campaign 47.2 to 47.2 s (`docs/perf/s10-after.json`). World totals after two years as Chile are the same as S9 to the last digit: a report changes nothing in the world.
Measured: two years as India bring at most four cards a turn on average and nine at most, none of them foreign.
Played in a headless copy of the browser with real clicks: ten finished works on one card, the turn account, "Victory at Agra" in its four parts, a campaign loaded again with its question and two offers back on their cards. Pictures in `docs/img/run6`.
For whoever runs the suite: with the terminal in the background Windows keeps every check on its four slow cores and time limits fail; and start the dev server from the folder as it is spelled on disk (`Aetherion`), or the page loads two copies of the game's state.

## D3 (first part) and A1
Numbers: `config/armsDictionary.ts`. Works: rows IND-01 to IND-04 in `config/buildings.ts` and `config/developments.ts`; what they make: `store/arsenals.ts` (`ensureWorks`, `workingMakers`) into `sim/stockpiles.ts`. Traced in `docs/trace/A1.md`; decisions in `docs/DECISIONS_WHILE_AWAY.md`. Save rules version 16.
What it does: steel, aluminium, electronics and explosives, each from its own works, out of raw goods and power. Ore alone makes nothing. Short of an input, a works makes that much less. Big military buildings, dams and reactors take steel. All four can be bought, sold and sanctioned.
Found on the way:
- The first works counted as new industrial belts and gave dozens of countries three years of extra growth: world output was 11% too high after three years. What a country starts with now adds nothing twice.
- A new works made its full output on its first day while it burnt next to nothing. Both fill up together now.
- "3 works finished" on the first turn announced the ammunition factories we start with. Gone.
- The top bar did not follow a purchase until the next day passed. It does now.
- Every building's card showed its pollution a hundred times too high. Mended.
- The first works took the last free zones of big cities (nothing could be built in Mumbai). They leave three free now, unless the whole country is that crowded.
- The card for a building ran its goods together and cut long names. Mended.
Gate: whole suite 4503 of 4503, timing 96 of 96. Speed against S10: mean day 17.1 to 18.6 ms, longest frame 62 to 76 ms, eight years of Nigeria 47 to 52 s. World output after two years 95.6 trillion against 95.5. Played as India: `docs/img/run6/a1-*.jpg`, no page errors.
D3 is one table that grows with each arms slice; it is done when A6 is.

## A2
Numbers: `config/armsDictionary.ts` (page: `docs/ARMS_DICTIONARY.md`). The stock by type is in `store/warfare.ts`, plants in `store/plants.ts` (every later kind of plant goes there), silos and what a launcher may load in `store/silos.ts`, the salvos in `store/airWar.ts`. Traced in `docs/trace/A2.md`. Save rules version 17.
What it does: seven missile types with their own reach, research, price and goods. A missile plant makes one type at a time, on up to three lines, and says what it is short of. A battery, a ship or a silo is loaded with a type from the stock; the ring on the map follows the pick. A silo can be aimed with a click; before this it could not fire at all.
Found on the way:
- A salvo fired twelve missiles a battery even when fewer were left. It fires what there is now.
- The silo's card showed a planning code to the player. Gone.
- The line that says what the next click does was white on cream. It can be read now.
- With a silo picked the whole map went grey. The provinces it reaches keep their colour now.
- Israel and Iran are two years at war in the quiet test campaign. Iran has far more provinces in revolt than before (218 against 6): Israel's medium missile reaches it now, and the old one could not.
- One old check asked for a general with wins at the end of a war. The general had won twenty battles and then fell, and wins go with the general. The check watches the whole war now.
Gate: whole suite 4570 of 4570, timing 96 of 96. Speed against A1: mean day 18.6 to 19.8 ms, longest frame 76 to 74 ms, eight years of Nigeria the same 52 s. World output the same 95.7 trillion. Played as India against Pakistan: `docs/img/run6/a2-*.jpg`, no page errors.

## A3
Numbers: AIRCRAFT, UNIT_OF and START_AIRCRAFT in `config/armsDictionary.ts`. What was made waits in `store/plants.ts` (`made`); recruiting takes it from there (`unitStore.raise`, `store/recruit.ts` for the AI). The one button is `madeButton`. Traced in `docs/trace/A3.md`. Save rules version 18.
What it does: eight aircraft are made one by one in an aircraft plant. Eighteen of a kind are a squadron. A notice says so, with one button that recruits it at a base with room, or builds the base when there is none. The recruiting screen shows how many are made instead of a price. Research decides what a country may make.
Found on the way:
- Notices never had their button on the card: you had to open them first. This kind has it on the card.
- India starts with every air base full, so its first new squadron needs a base. The button says so.
- The aircraft plants a country opens with ran from the first turn and burnt metal and money nobody had asked for. Five old checks caught it. They rest now until somebody asks for a squadron; other countries ask when they lose one.
- The check that a country which only raises troops runs dry looked at one day's shortage. Its army is too small by the fourth year to show one, though its depots of oil, food, metal and rare metals are empty. The check now looks at the depots.
Gate: whole suite 4609 of 4609, timing 96 of 96. Speed against A2: mean day the same 19.8 ms, longest frame 74 to 73 ms, eight years of Nigeria the same 53 s. World output the same 95.6 trillion. Played as India: `docs/img/run6/a3-*.jpg`, no page errors.

## A4
Numbers: ARMS_TRADE in `config/armsDictionary.ts`; margins stay in `config/dealsDictionary.ts`. Rules in `store/armsOrders.ts`; the talking is a new thing on the deal desk ("built to order", `made`). Orders are saved with the deals. Traced in `docs/trace/A4.md`. Save rules version 19.
What it does: Trade has an Arms tab. Pick a weapon and see who would build it for us, at what price, how soon, or why not. Jets we buy arrive eighteen at a time with the same one button; missiles go into our stock. Other countries ask us for what our plants make, in the inbox. We can offer a design to a named country and they answer with a price. We pay and are paid on delivery. Being late or walking out costs our name. Any idle unit can be put up for sale on its card, and a buyer's offer comes when one is found.
Found on the way:
- Only the fourteen countries whose armies are on the map ever wanted anything, so the market was dead: two orders in four years. Air forces without a plant now replace what they wear out. The world signs about five orders a year, and India is asked about twice a year.
- The first price left out the goods a plant burns, so exporting lost money. It counts them now, and nobody offers us less than it takes to build.
- A plant could promise two countries different jets at once and fail one. A busy plant takes no second design.
- Jets bought under a promise could have been sold on as a used squadron. They cannot now.
- One old check sold a brigade to the first country in the list, which was Albania, with no army on record. It picks a country that can buy.
Gate: type check clean; whole suite 4,676 of 4,676 and timing 96 of 96. Against A3: the average game day 19.8 to 19.3 ms, the slowest twentieth 57.2 to 54.6 ms, the longest frame 73.1 to 79.3 ms, eight years as Nigeria 52.9 to 53.7 s. World totals did not move: output $95.60T, revenue $29.02T, growth 1.86%, unrest 26.81, 123 insurgencies, 3 wars, 308 treaties. Played as India: eighteen fighters ordered from France and flown home, an order from Bangladesh signed, a tank brigade listed for sale, no page errors. Pictures: docs/img/run6/a4-*.jpg.

## A5
Numbers: SHIPS, VEHICLES and KITS in `config/armsDictionary.ts`. Rules stay in `store/plants.ts` and `store/recruit.ts`; the battle reads what the infantry carries in `sim/combat.ts`. Traced in `docs/trace/A5.md`. Save rules version 20.
What it does: warships are built hull by hull in a shipyard, which needs a naval yard beside it. Tanks, guns and carriers leave a vehicle plant one by one, and ninety tanks or fifty-four guns are recruited as a brigade with one button. An ammunition factory can grow into an arms plant that makes rifles, anti-tank weapons, body armour and squad drones; forty company sets go to one brigade, and the battle shows it. All of it is for sale and for order on the arms market. Sixteen new techs. Only militia and rifle brigades are still raised for money alone; every other unit is made in a plant or bought.
Found on the way:
- A carrier would have been paid for in one lump on the day it was finished. Everything a plant makes is now paid for as it goes up, turn by turn.
- Ninety tanks cost a sixth of what the same army pays for infantry, so tanks would have been the cheap way to a big army. A brigade out of a plant now also pays for its soldiers, trucks and shells, as much as an infantry brigade.
- Once the ammunition factory counted as a plant, countries that had one opened without their steelworks. Fixed before it was committed.
- In a war the other countries would have waited half a year for tanks with holes in their lines. Infantry fills the gap until the tanks come.
- My first version still raised towed guns, mortars, picked troops and launchers for money. The owner's decision (SPEC_ARMS 10.5) says the cheap tier only, so I stopped the first full run and changed it.
- Checks changed with the rule: five in `run.ts` raise infantry or militia where they raised tanks or mortars. In `dealsChecks.ts` the deals check asks for at least 50 counter-offers out of 240 deals; it asked for more than 60 and there are now exactly 60. That number only makes sure enough counters were tried; every counter must still be signed when sent.
- The new designs made the other countries' look round the arms market three times dearer, and the slowest game days went from 54.6 to 62 ms: the first full run failed the frame check. How close a buyer is to us is now worked out once a look, every country's stocks are laid out once while no stock moves, and the developed zones once a pass. World totals are the same to the last digit before and after those three changes.
Checks: 4,836 of 4,836 and timing 96 of 96. Against A4: mean game day 19.3 to 19.0 ms, the slowest twentieth 54.6 to 55.1, longest frame 79.3 to 68.4, eight years of Nigeria 53.7 to 51.0 s.
World after two quiet years: output 95.60T (the same), revenue 28.99T (29.02T), growth 1.86% (the same), unrest 27.05 (26.81), 3 wars, 308 treaties. Provinces near revolt: 335 (123). That is Iran alone, whose war goes another way with the new weapons: its unrest is 83 against 61, and no other country's moves by more than 2.
Played as India: a shipyard, a vehicle plant and an ammunition factory grown into an arms plant; tanks, a destroyer and anti-tank weapons finished and handed over with their buttons. No page errors. Pictures: `docs/img/run6/a5-*.jpg`.

## A6
Numbers: UNIT_STATE and UNIT_LIFE in `config/combatDictionary.ts`, AI_ARMS in `config/armsDictionary.ts`, AI_RESEARCH in `config/research.ts`. Rules in `store/aging.ts` and `store/aiArms.ts`. Traced in `docs/trace/A6.md`. Save rules version 21.
What it does: every unit has an age and a length of life of its own kind. It is as good as new for most of it, then weakens gently, then steeply. Damage and missing materials age it faster. Worn out, it comes to us as one question for each kind: new weapons out of our plants, the workshops, keep it a while, sell it, or retire it. The same is on the unit's card. Old missiles are scrapped once a year. A brigade that gives up leaves three in ten of its tanks and guns to the winner. The other countries see to their old units by the same rules, choose research they can use, and build the plants and works they keep going short of.
Found on the way:
- Two old checks said a country's units add up to its strength on paper. With real ages they fall a little short: nothing for the United States, 1% for Iran, 5% for the air force of Syria. The checks now add the units up as if new, and a new one holds the starting ages to less than a tenth.
- Playing it showed that after new tanks went to one brigade of three, the question about the other two vanished: the answer cleared the card after the game had put it back. Fixed for every notice that asks again.
- "Make new tanks" was asked again the very next month. It now rests twelve turns.
- The card of a unit that shoots only next door said "in 0 provinces". It says "next door".
Checks: 4,898 of 4,898 and timing 96 of 96. Against A5: mean game day 19.0 ms both, the slowest twentieth 55.1 to 57.2, longest frame 68.4 to 69.2, eight years of Nigeria 51.0 to 53.0 s.
World after two quiet years: output 95.61T (95.60T), growth, unrest, wars, treaties and provinces near revolt the same.
Played as India: three tank brigades, two gun brigades and a frigate made old; all five answers given; no page errors. Pictures: `docs/img/run6/a6-*.jpg`.

## S11
Numbers: `config/aiDictionary.ts`. Rules in `store/aiTemper.ts` (temperament), `store/aiStatecraft.ts` (what they do to each other and to us), `store/answers.ts` (our three answers) and `store/aiCampaign.ts` (objectives, gathering, sieges, relief). Traced in `docs/trace/S11.md`. Save rules version 22.
What it does: every government has a temperament of its own, from its leader and its kind of rule. Once in four turns a country does one thing that suits it: a gift, an exercise, a pact, a lease, help in a war, a closed border, an ultimatum. They pay for it and are refused by the same rules as we are. What they put to us can be accepted, refused or met halfway. In a war they pick an objective, gather for it, come from more than one side, surround cities, relieve their own, shut ports and straits, land behind a stuck front, and go for the guns and airfields first from the air.
Found on the way:
- A country that attacked again while an old peace was being settled got a war that never tired anyone and never ended. The old settlement now ends when the war starts.
- Refusing an ultimatum gave a reason for war that went round the ten-year truce. No ultimatum may be sent while a peace treaty binds.
- A province that changed hands twice in one campaign kept its last owner in the next one. A new campaign now starts on the old borders.
- In a war of a hundred countries every ally signed a right of passage with every other: 561 treaties in eight years. It is asked only of a neighbour that stands between a country and the enemy: 337.
- The days of that war took up to a quarter of a second. Supply lines are now traced only as far as somebody stands on them, units are placed only when somebody moved, and the air plans read each unit once. The slowest twentieth of days in eight American years went from 199 ms to 81.
- Five strikes on one place were five notices. They are one line that counts them.
Checks: 5,022 of 5,022 and timing 96 of 96. Against A6: mean game day 19.0 to 20.3 ms, the slowest twentieth 57.2 to 52.9, longest frame 69.2 to 72.1, eight years of Nigeria 53.0 to 60.3 s.
World after two quiet years: output 95.44T (95.61T), growth 1.86%, unrest 26.99 (27.04), provinces near revolt 117 (335), no war (3), treaties 337 (308).
Played as India: an ultimatum from China answered with less than it asked, a gift from Japan accepted, a border closed by Pakistan, nine turns; no page errors. Pictures: `docs/img/run6/s11-*.jpg`.

## S12
Numbers: `config/govern.ts`. Rules in `store/regions.ts` (regions and ministers), `store/occupation.ts` (land we took), `store/manpower.ts` (people and war factories), `store/standing.ts` (front commanders and standing orders), `store/goals.ts` and `store/advisor.ts`. The joint spec the owner asked for is `docs/SPEC_WAR_ECONOMY.md`. Traced in `docs/trace/S12.md`. Save rules version 23.
What it does: a country is cut into regions along its real states, and a minister can run one on a yearly budget: some build well, some steal, and an audit tells which. A province taken in war stays its owner's until a treaty, an annexation or a quiet year; it is angry, costs a guard, and rebels may take it back. A war takes people from a pool that empties; calling up, a draft and war factories widen it at a price at home, for every country by the same rules. A general can be given a front with an aim, and standing orders keep so many units or so much stock. There is a goal to play for, one line of advice under the top bar, and thirteen quiet turns at the start.
Found on the way:
- Building an air-defence site made the sky easier to enter: its weight thinned out the fighters it stood beside. Sites now add to them.
- A war on Bhutan cost India 50 points of stability in eight turns, since one bad week counted as a bad economy. People now judge by the year behind them: 17 points.
- The rules kept the date of the last campaign when a new one was loaded.
- Police and talks in a village cost as much as in the capital. They are priced by the people who live there.
- Every country now starts with soldiers and a free place at each base, so the stock use of a unit was measured again (4,920 starting units).
- The check that saves a campaign and loads it again never applied the conquests as the game does. It does now, and it covers every store of the campaign from one list (`store/campaignStores.ts`).
Checks: 5,250 of 5,250 and timing 96 of 96. Against S11: mean game day 20.3 to 22.0 ms, the slowest twentieth 52.9 to 57.8, longest frame 72.1 to 74.4, eight years of Nigeria 60.3 to 69.9 s (65.5 in the run before it).
World after two quiet years: output 95.39T (95.44T), growth 1.86%, unrest 27.09 (26.99), provinces near revolt 141 (117), one war (none), treaties 338 (337).
Played as India: a minister put over a region and audited, a front given to a general, a taken province guarded, a goal picked, rebels shown on the map; no page errors. Pictures: `docs/img/run6/s12-*.jpg`.

## S13
Numbers and layout: `config/hud.ts`. The shell is `features/hud/Shell.tsx` (top strip, lenses, advisor, orders of this turn, the order bar), the card is `features/hud/Dock.tsx` with `Cards.tsx` and `Topics.tsx`. Every order goes through `store/askOrder.ts`: pick, a gold place, one sentence of what will happen, confirm; `store/undo.ts` takes the last one back. Traced in `docs/trace/S13.md`. Save rules version 24.
What it does: the six drawers, the rail, the old top bar and the ring are gone. Four lenses recolour the map and say its four key numbers; whatever is clicked opens one card with what can be done now, its price, time and odds, or why not. The gold bar says what to do next, and its button does it. A new player gets one lit place, one sentence and a goal. Search finds a country, a place, a unit or a thing to do. Everything is in words and in turns.
Found on the way:
- Land over the sea and parachute drops had rules since S6 and no button. They are orders on the unit's card now, and light only the places that would really take them.
- A click on an enemy's marker did nothing, and our own markers took clicks meant for the ground under them. The first now means the ground it stands on; the second let the click through while a place is asked for.
- The places an order can go to kept the colour of whatever map was up, while the words said gold. They are gold on every map.
- The last missiles of a stock, already fired, gave a strike without a number in it.
- About a hundred notices still spoke of treasuries, sovereign states and days.
- The first move the advisor offers existed for few countries. It does for every country with a soldier.
- The interface has its own checks now (`hud: 1` to `hud: 12`): they draw the real cards without a browser and read every word in them.
Checks: 5,998 in the four shares and 96 of 96 timed ones. In the closing run one timed check (every war on the map, AI against AI) went over its limit while the game server and other programs were running; run again without the server it passed, as did the other 95.
World after a quiet campaign: output 95.39T, growth 1.862% a year, unrest 27.10, 142 provinces near revolt, 1 war, 339 treaties.
Speed: readings on this machine moved by a third within the hour, so S12 and S13 were measured in turn, twice. S13 takes 10 to 14% longer for a game day (22.2 to 24.5 ms, 24.2 to 27.7 ms), its worst frame is 87 to 92 ms against 73 to 76 ms, and eight years take the same time (67.0 against 66.5 s, 74.1 against 78.2 s). Inside the limits (25%, no frame over 500 ms), except that one of the two worst-frame readings was 26% up. Part of it may be that S13 always ran second.
Played: every lens and card, five turns of war, a landing and a parachute drop by real clicks, an attack by clicking the enemy, at 1440 and 1024 wide: no page errors, nothing overflowing, everything reached by Tab. Pictures `docs/img/run6/s13-*.jpg`.

## Final pass
What the specs asked for and no slice had built is built now: saboteurs, what a government tells its people, asylum and handing people back, crimes against civilians, and a deal among the advisor's suggestions. `docs/trace/ALL.md` lists all 258 requirements of the war, arms and HUD specs and of the ship report, each with its slice and its check; the check "late: 8" fails if a line names no check or one that does not exist. Save rules version 25.
Eleven scripted playtests ("play: ...") play what the specs describe, from a land war to the first minutes of the poorest country with an output above a billion (Barbados). What happened in each is in `docs/trace/plays/`.
Found on the way:
- Pakistan, a nuclear country, would give land up to an ultimatum with odds of 93%. Nuclear weapons and an old rivalry now weigh in the answer, and the reasons shown say so.
- Nine units falling back the same way were nine notices. They are one.
- The advisor suggested buildings we could not pay for, and the list of buildings said so only after the click.
- Asking a country for help cost none of its regard, though its row says it does. An exchange never eased fear, though its row says it does.
- Until S13 the civilians killed by missiles were not a number at all, so the world never condemned anybody in a long air war. Since S13 it does, and that work made the largest war between two others miss its time limit (8.8 to 11.8 ms on a typical day, limit about 8.3). The limit was kept. Instead: the sea is searched only around the ships unless something is really shut in (400 random placings give the same answer as the full search), a country's air force is counted once a day and not once a strike, and sites and silos are picked out of all buildings only when a building changes. The war goes exactly as before. Timed in turn, five times each: 7.7 to 9.1 ms now, 8.1 to 9.4 ms for S12.
- The machine ran out of memory during the first full run, which was stopped and started again with fewer workers.
Checks: the full suite ran twice on the finished code: 6,180 of 6,180 and 96 of 96 timed ones, both times.
Speed: against S13, mean game day 25.5 to 22.2 ms, the slowest twentieth 70.4 to 58.0, longest frame 109 to 88 ms, eight years of Nigeria 98.9 to 62.4 s (that S13 reading was taken on a busy machine). Against the start of the run (S0): mean game day 14.8 to 22.2 ms, the slowest twentieth 39.2 to 58.0, longest frame 63 to 88 ms, eight years 32.1 to 62.4 s. So a day costs half as much again as before the war, arms, trade and diplomacy rules, and a long campaign twice as much. Each slice stayed inside its own 25%; no frame comes near the 500 ms limit. Figures: `docs/perf/final-pass.json`.
World after a quiet campaign: output 95.39T, growth 1.862% a year, unrest 27.10, 142 provinces near revolt, 1 war, 339 treaties, as after S13.
Played: saboteurs, what we tell our people, and asylum given and taken back, by real clicks; no page errors. Pictures: `docs/img/run6/final-*.jpg`.

## Run 6 summary
**Done:** every slice of `docs/BUILD_PLAN.md`: S0 to S13 with S7b and S7c, E1, E2, D1 to D6, A1 to A6, and the final pass.
**Checks:** 3,418 before the run, 6,276 now, 96 of them timed.
**Decisions taken while the owner was away:** all in `docs/DECISIONS_WHILE_AWAY.md`. The numbers of new rules (how much a lie costs, how strongly nuclear weapons weigh in an ultimatum, how often a saboteur succeeds) are first picks and stand in `codebase/src/config`.
**Failures left:** none known. The time limit of the largest war between two others is met with little to spare, so it can miss on a busy machine.
**Not built, on purpose:**
- A toll on a strait, levels of a base, and zones of one province held by different countries.
- Sounds for the new screens, and a set of colours for colour-blind players.
- An order to harm civilians, and chemical weapons.

**Questions for the owner:**
1. A toll on a strait: should whoever holds one be able to charge ships, instead of only stopping them?
2. Bases: should they have levels, or is a second base of the same kind enough?
3. Zones: should the two sides be able to hold parts of the same province? It would touch supply, sieges, trade and saves at once.
4. Sounds and colours for colour-blind players: wanted for the first release?

## Before the shipping build (2026-12-23)
The owner asked for a desktop build on the strong graphics card, whole weeks, no long diagonal line, better fog, and a spec for a game that can be sent to friends: `docs/SPEC_SHIP.md` (waiting for the owner's go).
- A turn is one whole week. The clock stops itself on the last hour (`engine/workers/tick.worker`); before, the screen stopped it, and a slow frame let a week run to twelve days. Battles and grave news no longer end a week early. One check asked for the old early stop and now asks for the whole week.
- The corner map repaints only the provinces that changed colour, after the week. It used to repaint the world every game day: 4.6 of the 6.4 seconds of a turn.
- The world map recolours at most once a frame, and not at all for unit moves while nothing is picked. The market table of every country is kept until a stock moves. India at war: longest freeze 2,074 to 259 ms (eight turns in the desktop app).
- The line between the capitals of two countries at war is gone, and so are the grey squares over ground we have not scouted.
- The desktop app asks Windows for the strong graphics card.

# The shipping build (docs/SPEC_SHIP.md), from 2026-12-23
Pictures of the three looks: `docs/img/ship/look1`, `look2`, `look3`. Choices made alone: `docs/DECISIONS_WHILE_AWAY.md`, last part.

## Slice 1: fast and safe
- **The week** is seven whole days played on the map's own frames (`engine/week.ts`): each day starts only when the world's work for the last one is done, and that work is cut into 7 ms pieces. A second press skips to the end.
- **Saves are files** in the game's data folder: every week (the last five kept), named ones with a small picture, and one of the orders given since. Written whole or not at all. A save that fails says so in a red bar with "Save now". A save from other rules is shown but not opened by "Continue". Any save can be deleted. If the game did not close properly it offers the last save.
- Closing the window waits for the orders to be written.
Measured in the desktop app (debug shell, RTX 5050, 1540 x 844 at 125%):

| Campaign | Week | Longest gap, usual | Worst |
|---|---|---|---|
| Estonia, 6 turns | 1.52 s | 28 ms | 76 (first turn) |
| India in peace | 1.52 s | 28 ms | 69 (first turn) |
| India at war with Pakistan, 22 turns | 1.52 s | 35 to 42 ms | 97, once |
| India, turns 27 to 37 | 1.53 s | 35 ms | 42 |
| Skipped week | 0.6 s | 56 ms | 76 |

By real clicks: a named save made and loaded, money spent and the window closed (the order was there on return), the save folder broken on purpose (the red bar came), and mended (saves went on).
Checks: 6,190 of 6,190. Changed on purpose: the menu and save checks (files instead of browser storage), and the pace checks (the world's work for a week must fit in a third of the 1.5 s, instead of a limit for each day), because the old clock is gone. New: the week's section, and one that plays 60 turns with 20 named saves and loses none.

## Slice 2: colours
- 276 countries have a colour of their own: 42 powers near the colour people know them by, the rest from sixty shades of paint. No neon. A second set is for red-green colour blindness (switch in the settings).
- Neighbours differ by at least 40 (the spec asked for 30; before, the closest pair was 11.6), also in light and dark. Colours are chosen by `scripts/art/build-colours.mjs`, the same every time.
- Taken land has stripes in both colours; land being taken shows how far.

## Slice 3: the map in high detail
- One mesh of the real land with sharp lines at every zoom, three levels of real ground (57 MB), relief, curved rivers, names bent along the land. The painted tiles, the old line textures and the fog layer are gone.
- Panning, pictures a second at 1925 x 1055 with the window in front: world 144, region 144, country 143, province 139 (the screen's limit is 144). Before: 20, 20, 15 and 10.
- Found while playing: ground pictures could be fetched twice and then took places on the graphics card for good, so after long play the land stayed blurred. Mended, with a check of its own.
- Measuring lesson: Windows runs a covered window on slow cores (three times slower). `scripts/play/front.ps1` puts the game in front first.

## Slice 4: the war map
- One thick front line in both colours, plates by shape and colour (ours square, theirs six-sided), battle markers with the strength of both sides, orders as arrows coloured by their odds, a red can where supply fails. Nothing overlaps: markers stand aside or join.
- No fog. What we cannot see is not drawn, and counts say "5+" where some may hide. The computer plays by the same rule.
- India at war with Pakistan, turns 34 to 38: week 1.53 s, longest gap 42 to 49 ms.
- Mended on the way: a country's total output was remembered from before its borders moved, so a running game and a loaded one differed by a hair.

Checks changed on purpose, all for the same reason (no fog, so the computer sees who stands in front of it, and an outnumbered side now waits): the enemy commander is tested with the stronger side; the ceasefire check accepts any stage of talks past the first contact; a land-war play uses 40 brigades instead of 24. The check of the richest countries' books looks just after a month's end, when the books are closed.

Also mended after look 1: our own brigades vanished from the map after zooming in and out again, and "Hopeless, facing no brigade" now says how many wait next door. Look 1 is in `docs/img/ship/look1/`.

## Slices 5 to 7: the new interface
- **Measures and icons.** Six text sizes, six gaps, two grounds (dark bars, paper cards), one gold button. 96 painted icons in one set (sheet: `docs/img/ship/look2/icons.jpg`), used everywhere; the thin line icons for goods are gone.
- **Top bar.** Six country values and eleven stocks, each with the change next turn. Money shows the real change, not the borrowing. A click opens a card with what adds and what takes, the best places to get more, and rings on the map; the rest of the map goes grey.
- **Layout.** Four views and twelve panels instead of 36 windows; one card at a time beside the map; notices are icons on the right that open where they are; every order can be undone from the top bar, buildings placed on the map too.
- Nothing from the old interface is lost: a list of 543 old actions and words was taken before the change, and a check looks for each.
- Mended on the way: a loaded game showed other unrest and support than the running one (several figures were worked out only at the end of a turn).
- Seen in the desktop app by real clicks: every value and stock, all panels, and 1366 x 768 to 3840 x 2160. Panning 141 to 144 pictures a second; week 1.6 s with two wars on, no gap above 73 ms.
- Checks: 6,588 run. Four fell in the full run: two sections with one cause each, both mended and passed since. Changed on purpose: the interface checks look for views and panels instead of the old menus, because the menus are gone.

## Slice 8: cards and charts
- **Pictures instead of lists:** a support dial with what pushes it up and down, money in and out on one scale, a research tree, a tug of war for each war, a ring of friends and foes, faces for the people, odds as a bar.
- **The week on one paper card:** five lines at most, worst first, with the button to answer on it. A thing that goes on is not told every week; nothing new, no card.
- **Attack orders say the price first:** "We may lose about 20% of what we send, they about 35%." Tested against 17 real battles: ours within 12 points, theirs within 15, on average.
- Battle reports cannot contradict themselves: a check reads a thousand made-up ones.
- Interface size: automatic, or 90 to 150%, sharp at every size.
- Mended while playing by hand: a building promised in 4 turns took 5 when metal was short (it now counts the shortage and says so); the mouse wheel was dead over markers; labels had no colours; "the world is at peace" during our own war; places we could attack were not gold when the land was disputed; a card at the pointer lay over End turn.
- LOOK 2 is in `docs/img/ship/look2/`, from the desktop app. Judged against the mock-up: closer in than it asked, richer map, same bars and cards. Six shortfalls found and mended (active view, hover card, trade list, country list, shortages, standing).
- Speed: week 1.65 s, no gap over 61 ms; panning 144 pictures a second.
- The full run found four things, each mended and passed since: a report called the bigger force "fewer" when the odds were against it; one missing picture file could have stopped the ground from loading; two checks looked for "needs Close", which now reads "must be close to us first".

## Slice 9: politics at home
- **Support fades by itself and is earned.** Six groups with parties of their own ask for named things (two new farms, a cut in taxes, a pact that holds); 20 kinds of wish, read off the real state of the country. Meet it, promise it, or let it lie. Promises are written down and fall due; a broken one costs four times what giving it brought.
- **A vote, or a struggle at the top where nobody votes.** One bar shows how it would go today. Losing does not end the game: we govern on under the winner's programme for a term (208 turns after a vote), with two or three laws out of our hands and one promise at a time.
- **Played in the desktop app:** India, 135 turns without a single order: support fell from 57 to 20, the vote was lost to the Labour Party, and the game went on under it. By script, six years without orders in India, Estonia, Brazil, China and Nigeria: support falls in all five, and 306 of 308 turns have something to decide, never more than three at once.
- Week in the app during that run: 1.66 s in the middle of the field.
- Mended on the way: a parliament could vote down a peace that only gave it land (after a long war nobody liked its government enough); a worn out squadron was reported anew every year; the count of provinces in revolt was the whole world's, not ours; a junta whose leader was replaced never became anything else.
- Checks: 37 of its own. The full run of 6,689 found four sections red: the first two faults above, one check that relied on the campaign of the section before it, and one that counts decisions in a year, which now counts what the people ask for as well, because those took the place of some of the single questions. A fifth section had the same fault as the third; it was mended one commit later. All five pass since.

## Slice 10: rivals, five victories, an ending
- **Five ways to win, open from the first turn:** conquest, wealth, friendship, knowledge, a good name. One card shows us and the best three others in each. Rivals can win too, and we are told three times before they do.
- **Three to five rivals with a face and an aim**, near us and about our size, plus the giants. They race us for markets, allies, projects and records; a race can be won, lost, hindered, shared, or ended by catching them cheating.
- **An ending in four pages** (who won, the map then and now, our story, our rank), then "Play on". Pictures: `docs/img/ship/slices/10-ending.jpg` and `10-winning-rivals-projects.jpg`.
- **Three lengths to choose at the start:** 260, 780 or 2,000 turns. The "fog of war" switch went, because it did nothing any more.
- Each victory is reached by a script: conquest after taking 1,200 provinces, wealth and friendship as soon as the marks are held, knowledge in 489 of 780 turns on the safe way, a good name at the end year.
- Played in the desktop app: India, 53 turns. Week 1.67 s in the middle of the field, 1.69 s at worst.
- Mended on the way: one click on a project counted as two orders; the round button did not show which map is on once its panel was closed.
- Checks: 57 of its own. Of the full run (6,804) one section was red: a saved and loaded campaign had a slightly different budget. The game was right and the check was not: it rebuilt part of a loaded campaign by hand. It now uses the step the game itself uses at every turn's end and after loading.

## Slices 11 and 12: great works on the map, twelve stories
- **National projects stand on the map**: a round of paper with the thing itself on it, and a rim that fills stage by stage. Fourteen, plus the three great works that win by knowledge. Picture: `docs/img/ship/slices/11-great-works.jpg`.
- **Found by the new check:** India was offered neither a great port nor a space programme, because the game looked for the sea the wrong way. It gets both now, and so does every country with a coast.
- **Twelve crises and stories**, each three to six questions long: drought, flood, strike, fever, people at the border, missing money, the officers, hunger next door, the dark winter, the silent attack, the run on the banks, the cloud. 793 ways through them, and every one ends. Picture: `docs/img/ship/slices/12-story.jpg`.
- **The state of the world sets them off**: no river, no flood; no poor neighbour, no hunger next door; no dark winter in the tropics. The first comes in turn 4 or 5. How each ended is kept in the chronicle, and the next one recalls it.
- Questions with a deadline now come first in "Waiting", above trade offers.
- Played in the desktop app: India, 27 turns, one story to its end by real clicks and orders, two works begun. Week 1.66 to 1.68 s.
- Checks: 114 for the stories, 26 for the projects; the full run is green, 6,921 of 6,921.

## The stepped land is back (a wish of the owner, between slices 12 and 13)
- **The owner missed our own cut terrain**, which the photo-like ground of slice 3 had replaced. It is back, and better: every zone is one flat piece with a side face, an inked edge and a small hard shadow, sharp at any screen size.
- **Kept:** the colour that glows along the borders and fades inward, the country colours, the lines, the names.
- **Forest, desert, snow and farmland** still show, as flat colours of our own, one a zone.
- **Gone:** all ground photographs, 57 MB of the download. The steps take 6 MB.
- Found by it: the lakes had been drawn under the land all along, and only the photographs hid it. Lake Titicaca and the lakes of Tibet are there now.
- Seen in the desktop app: Himalaya, Alps, Andes and Sahara, near and middle, old beside new (`docs/img/ship/look1/9-…`), the first steps beside the new ones (`10-…`), and a war with markers, front line, glow and steps together (`6` to `8`).
- Speed: moving the map draws 144 pictures a second at every zoom, also at 3840 x 2160.
- A new check reads the shapes: no step crosses a border, flat land stays flat, the high mountains stand high, they are drawn when the map is near, and no photograph lies over them. The two checks of the ground pictures went with the pictures.

## Slice 13: pace and balance
- **Whole campaigns were played by a script, in all three lengths**, and the marks for winning come from them: by countries from Estonia to the United States, playing for friends, a good name, wealth, knowledge or conquest, or giving no orders at all.
- **One evening (260 turns):** left alone, somebody else wins between turn 181 and 252. The United States playing for wealth win at 154; the Netherlands with friends at the end year.
- **Several evenings (780 turns):** India wins by its good name at the end year, the Netherlands by knowledge at turn 656, the United States by wealth at 548.
- **Grand (2,000 turns):** with no orders given, Canada wins by knowledge at turn 1,585; an India that only builds loses to Pakistan's good name at the end year.
- **Three ages** (rise, rivalry, reckoning), each with its own card. Each opens new projects, weapons and crises, and one great world event changes the board, one of two for each age: oil that runs dry or a year without a harvest, a fever or a giant that stumbles, the long summer or the machine that thinks. Pictures: `docs/img/ship/slices/13-ages.jpg`, `13-world-event.jpg`.
- **Building, research, projects and growth** go three times as fast in one evening and at six tenths in a grand campaign. Units and battles keep one speed.
- Changed by what the numbers showed: a good name grows more slowly above 60 (before, everybody stood at 100); a peace treaty of ours binds for a shorter time in a short campaign (ten years was two whole campaigns of one evening); the share of the world to conquer is lower; rivals do not chase the same aim in every campaign.
- **Not proven: winning by conquest at these marks.** The script fights badly: its India took 1.0% of the world in an evening, where 3% wins. A person masses and surrounds; the script does not. This one waits for your own play.

## Slice 14: sound
- **Ten pieces of music for eight situations:** the title, calm by day, calm by night (by the clock of your own computer), tense, war, victory, defeat. By Kevin MacLeod, free to use with his name (CC BY 4.0).
- **The music follows the game:** an ultimatum or a war without fighting is tense, a battle of ours is war. A new piece comes in on a beat of the old one and takes four seconds. Measured in the desktop app: calm to tense 10 s after war was declared, the change itself 4.0 s.
- **22 effects:** clicks, panels, nine kinds of order (march, attack, air, sea, build, recruit, deal, research, money), taking an order back, a building finished, news in three weights, three sizes of battle, war, peace, the end of a quiet week. A week makes one sound for its news, the gravest.
- **Settings, Sound:** three sliders, what is playing now, and seven sounds to try. **Settings, Credits:** everybody whose work is in the game.
- The old humming made by the game itself is gone.
- Checks: 22 of its own: every file is there, has its author and licence, is used, and belongs to a moment.
- **Not proven: how it sounds to a person.** Loudness, order of weight and timing are measured; whether you like it needs your ears. The three sliders are the quick remedy.

## Slice 15: the first ten minutes
- **The title:** the globe turns slowly, and one click goes on with the last campaign, with its flag, turn and date. Picture: `docs/img/ship/slices/15-title.jpg`.
- **Choosing a country on one screen:** six good first countries, from gentle to very hard, a search for the other 244, and a card with five bars, strengths, dangers and how hard the start is, all worked out from the real country. Picture: `15-choose.jpg`.
- **Three lit steps instead of a page to read:** a stock, a ring on the map, End turn. Each names what this country really lacks and lights the very place. Skip is always there. Picture: `15-first-steps.jpg`.
- **Something happens at once:** a building and a deal in turn 1 or 2, the first story by turn 5, the first rival in turn 5.
- **Started by hand in the desktop app:** Estonia, the Netherlands, Egypt, Brazil, the United States, each from the title to turn 5 by real clicks. Playable 0.15 to 0.5 s after Start (aim: 10 s).
- **A speed test in Settings, Display:** 20 seconds, moves the map and gives a text to send. On this computer: 144 pictures a second at every zoom, longest stop 9 ms.
- Found and mended: the United States got no story in the first turns because other questions filled the desk; one place is now kept for the first story. A setting for "map art" did nothing any more and is gone. "−0" is "0".
- Checks: 70 of its own (250 country cards, the three steps in seven countries, the first five turns in five). The full run: 7,068 of 7,069. The red one compared a saved and an opened campaign after rounding to whole hundreds of millions, and a difference of 0.0003% fell across the edge. It now compares the money itself, more strictly than before.

## Slice 16: the installer
- **One file to share:** `release/Aetherion-0.9.0-windows.zip`, 87 MB: the installer (43 MB), the game that runs without installing (45 MB) and a one-page guide. Made by `pnpm release`. Nothing was published.
- **Tested here under a trial name**, so that the owner's own game and saves were never touched: installs in 4.8 s, starts, an update keeps the saves, removing keeps the saves, and only the ticked box deletes them. The real one was not run on this computer; opened up, it holds the measured game, but for the 3 bytes that mark it as installed.
- **Not signed.** Windows warns about an "unknown publisher" the first time. The guide says what to click.
- **Nothing leaves the player stuck.** A summit could stop the week for good: mended, and a check guards it. If a screen breaks, the game says so and offers a way on. No save is written while the game is half open: before, closing it in that state could write "turn 1" over a good campaign.
- **The first click after loading** took 152 to 256 ms, now 32.
- **Behind another window** a week took half a minute, because Windows gives a covered window one picture a second. Now a few seconds.
- **The heaviest day of the week** had grown from slice to slice until its timed check went red (65 ms, limit about 61). The work was made lighter, not the limit: 57.5 ms.
- Looked at in four sizes, 1366 x 768 to 3840 x 2160: nothing cut off or over an edge.
- Tools and pictures that players do not need stay out of the build.

# The ship run: report (2026-12-24)

**Slices 1 to 16 of `docs/SPEC_SHIP.md` are built, version 0.9.0.** Slice 17 is the owner and friends playing.

**Checks on the final code:** 7,104 of 7,104, and 97 of 97 timed ones. Two timed ones were red at the end; the work was made lighter, the limits stayed.

**Speed, measured in the finished game on the RTX 5050 by real clicks** (Estonia, India and China 200 turns each; India against Pakistan 25 turns, over 99 battle reports, a ceasefire near the end):

| Thing | Target | Estonia | India | China | War |
|---|---|---|---|---|---|
| Week, middle / longest | 1.5 s (war 2.5) | 1.54 / 1.56 | 1.54 / 1.56 | 1.54 / 1.56 | 1.54 / 1.56 |
| Pictures a second while moving the map | 60 | 144 | 144 | 144 | 141 to 144 |
| Longest stop in a week | 50 ms | **under 50** | 55 ms | 65 ms | 51 ms |
| Weeks with a stop over 50 ms | none | 0 of 200 | 3 of 200 | 2 of 200 | 1 of 25 |
| Click to the next picture | under 100 ms | 16 to 40 | 24 | 24 | 24 to 40 |
| Title / playable after Start | 10 s | 0.8 / 0.5 s | 0.8 / 0.5 s | 0.8 / 0.5 s | opens in about 0.5 s |
| Memory, turn 1 / 50 / 201 | steady | 98 / 125 / 135 MB | 101 / 128 / 135 | 101 / 128 / 136 | 99 / 125 (turn 33) |

**Missed, slightly:** the 50 ms limit, in 6 of 625 weeks, by at most 15 ms.

**Pictures of the three looks:** `docs/img/ship/look1/` (the map), `look2/` (bars, cards, icons), `look3/` (the whole game). One for each later slice: `docs/img/ship/slices/`.

**Choices made while the owner was away:** `docs/DECISIONS_WHILE_AWAY.md`, each with its reason. The ones most worth a look: the marks for winning in the three lengths, our own peace treaties binding for a shorter time in short campaigns, the ten pieces of music.

**Not proven**
- **An RTX 3060.** There is none here. A friend with one runs the speed test in Settings, Display, and sends the text.
- **Winning by conquest at the present marks.** The script fights too badly to say. It needs a person.
- **How it sounds.** Loudness, order and timing are measured; nobody has listened.
- **A war of many great powers.** Parliament refuses to start one, so India against Pakistan was the largest measured.
- **Whether it is fun for a whole evening.** That is slice 17.

**To know before sharing**
- The installer is not signed (see above).
- The outlines of some countries come under an open licence (ODbL) that asks for credit and that changes to the data stay open. The credit is in the game and in `CREDITS.md`. Fine among friends; read it again before selling the game.

## Slice 8, finished: pictures before words (2026-12-24)
Asked for after the game was played once more: too many bare words were left.

- **The card of another country.** 35 acts, each with its own painted icon, in three groups: friendly, pressure, force. Three that make sense today stand first. Declare war and Attack without a warning have a red frame of their own under Force, and still ask to confirm. What cannot be done is a grey picture that says why when clicked. Nothing was taken away.
- **Sellers in the market:** a flag and a bar of what each has on sale. The round dots are gone.
- **The war map:** SHELLING and the nine other words became icons. A test plays all ten and finds no letter.
- **All 12 panels gone through again. Fixed:**
  - *Country:* state, regions and world standing have icons and bars; promises are buttons; the chronicle shows a picture for each kind of news.
  - *People:* the five laws have icons; police, spies and special laws are rising steps to click instead of 0 1 2 3.
  - *Money:* world prices, industries and trade partners have icons, flags and bars.
  - *Build, Stocks, Research:* were already good.
  - *Wars:* battles, sieges and taken land are rows with a picture, a flag and a bar; allies are flags; fronts and guards have icons.
  - *Forces:* unit kinds, doctrines, special weapons; the five strongest armies as flags and bars.
  - *Recruit:* sixty bare base names became three kinds of base, the five with most room first.
  - *Countries:* who fears whom, who depends on whom, treaties and sanctions as flags and bars.
  - *Trade:* arms, deals, debts and offers show the flag; "Rearm a whole branch" is six pictures, and the sellers who refuse are grouped by reason.
  - *Council:* flags for wars, votes and clubs, a bar for how a vote stands.
  - *Cards of places, units, battles and spies:* an icon on every order and every heading.
- **Kosovo and Western Sahara** now show their flags; the map data had left them out. Somaliland and Northern Cyprus have no flag file and show a plain box.
- **New checks:** six ("pictures: 1" to "6"). One reads every panel in a war and fails if a country stands alone without its flag.
- **The heaviest days are lighter.** The timed checks had gone red (the version before fails them too when the machine runs slower, as it did today). The limits were not touched; the work was cut:
  - the market does again only the pairs of countries something changed for, not all of them each time a sanction moves;
  - an army remembers where no road leads until borders, wars or treaties change, instead of searching again every day of a war;
  - what many countries think of one is written once, not once each.
  - Two new checks hold the first two to the truth: the kept table equals one built afresh for every pair, and every road remembered as shut is shut.
  - The slowest twentieth of days: 66 to 56 ms.
- **Checks:** 7,202 of 7,202 ordinary, 97 of 97 timed.
- **Build:** new `Aetherion.exe` and `release/Aetherion-0.9.0-windows.zip` (87 MB, not published). The finished app was started with saves of its own and played eleven weeks as India: a week 1.54 s, no stop over 50 ms, 144 pictures a second.
- **Seen, not touched:** South Sudan is in the map data twice, and the second one has no people.
- Pictures: `docs/img/ship/look3/15` to `19`.

## 2026-12-24, evening: the owner's word on the look (SPEC_SHIP section 0)
- **The look:** textured paper and neo-brutalism are back, by day and by night, for the whole screen at once. 146 signs in one ink; units, works and goods on the map in the same ink. No coloured toys left.
- **The screen:** search, views, undo, orders, light, menu, small map and End turn in one block at the bottom left. Cards and notices at the right.
- **The map:** zones in one solid colour by their ground, on our own stepped terrain. A click on a good lights who makes it, dims who could, greys the rest. The bar is parted in Natural and Made.
- **Lakes** are 362 zones in 214 provinces (`scripts/art/build-lakes.mjs`). 177 borders that ran only over water are shut, so units go round.
- **The market:** post goods at a price, choose among the buyers next turn. A country that cannot stand us offers more, as few others sell to it; one that likes us offers less; one that runs short thanks us.
- **Three units to a zone** for every kind ashore. All starting armies of the world fit.
- **Unit cards** are filled for all kinds.
- **A fault found by the checks:** the file of what lies between provinces (ridges, rivers) goes by the order of the list of neighbours. Shutting borders over lakes moved one and not the other, and mountains and rivers were lost to the rules. Both are now made together, and a check holds them together.
- **A slowdown found by the speed checks:** units were placed anew over the whole world at every change; now only where something changed.
- **Seen only in the finished app, and put right:** the squares for reports were blank by day (light sign on light paper); a sea area stayed lit after the pointer had left the map; places a unit can go to hardly stood out up close; town names showed as grey smudges while fading in; the same buyer could be sold to twice over two posts of the same goods.
- **Checks:** the ordinary run in seven parts, and 97 of 97 speed checks. Pictures: `docs/img/ship/look4/`.

## 2026-12-24, late: the game is called Daisy Doctrine
- **The name and the daisy** are in the window, the icon, the installer, the menu, the credits and the guide. Saves stay where they were. A check holds that the old name is shown nowhere.
- **The opening film** goes round while the world is read, at 60 pictures a second, and has no cut and no seam. Every picture was measured against the next: only the flash of the blast is sudden.
- **The home screen** is new: the menu left, the name right, one complete daisy, nothing moves.
- **Two flaws of the branding film are not in ours:** the dust blinked back in its last four pictures, and one stray picture stood where the dust cleared.
- **Checks:** all of them pass; in the finished app no picture of 2,170 was dropped, and the turn from the last picture to the first costs one refresh of the screen. Pictures: `docs/img/ship/opening/`.

## 2026-12-24, night: the Pakistan playtest answered
A session played Pakistan by clicks for 52 turns (stopped by the owner): `docs/reports/qa-pakistan/LOG.md`, about 230 notes.

- **The header** says what the *next turn* brings, money and goods alike, and moves at once with a deal, a plant order, a tax, a standing order. New sign for electronics.
- **War:** beating a country in the field no longer ends the war by itself, we name the terms. A ceasefire silences every gun on land, at sea and in the air. A general attacks only at fair or good odds, with the troops of his own front, and waits longer each time he was thrown back; his units stop when we take command back. The attack box counts the march.
- **Things that piled up without end:** foreign lies (forty countries took support from 55 to 0 in two weeks) and the outcry at home over bombed civilians. Each further one now counts for less.
- **Free gifts closed:** Undo takes back what they think of us too; one treaty at a time with the same country; no gift of money from a country when we hold more than it would send.
- **Words and figures:** growth, budget and header say the same number; a letter is signed by whoever raised it and each answer says what it does; loans and the rescue loan ask first; an empty battle says so.
- **The world:** Western Sahara and South Sudan stood on the map twice and are one country each. Goals fit into the length of the campaign.
- **Found on the way:** after three years China attacked Taiwan and 1,039 of its 1,082 provinces rose, through the endless outcry named above. Now 52 provinces in the whole world.
- **One check was changed in what it measures:** the world after three years is compared for the countries at peace, since a war of a great power moves the mean by itself. Same limit as before.
- **Left for the spec** (`docs/SPEC_LIVING_MAP.md`, section 7): a Build panel, calming all revolts at once, why a province is angry, marching by rail or air, calling allies, the odds before a war.
- **Not fixed yet:** 3D pieces that stay among the flat markers when zooming out; the name tag of a place that covers a panel; Escape that needs a second press after a letter; "Cordial" in the list against "neutral" at the deal desk; big buildings bought by one click (Undo works); the money that jumps by about $1.8B in some weeks without a reason given.
- **Checks:** 7,215 of 7,215 ordinary and 97 of 97 speed checks on the main part; after a last batch of small word and screen fixes, the 1,631 checks of the screens, the government and diplomacy again. In the finished app: Pakistan to turn 5 by clicks. Pictures: `docs/img/qa-fixes/`.

## 2026-12-25: 55,000 zones, defences with levels, buildings that keep their word
- **Zones:** 55,316 instead of 108,949, each larger. 85% of the provinces keep two or more free ones after the start; 4 of 17,588 starting developments found no room. Rivers run along zone borders. A country earns within 2% of what it did (a balanced bot over five years, old map against new, in four countries).
- **Towns** hold several town buildings on one zone.
- **Air defence and bunkers** take no zone: they stand beside what is there and are raised level by level: guns, shield site, large shield site; trenches, bunkers, deep bunkers. A base or a fort still takes the whole zone. The others build and raise them too, bunkers along the front once at war.
- **A city at the edge of its province** can be surrounded: once its own roads are shut, spare brigades patrol those from next door.
- **Buildings that promised something nothing did** now do it: hospital (brigades recover faster, fewer fevers), dam (fewer floods), supply depot (more room for oil, food and shells, and longer supply), radar station (no surprise from the air, better air defence), central bank (a tenth less interest), police, prison and cyber command (more foreign agents caught).
- **The others build with sense:** what they have least of, in the largest of their provinces without one. Before it was the first thing on a list, always in the capital: 305 hospitals in three years, up to four in one city.
- **Found on the way:** a second purchase of ammunition on the first day left a country with none for good, so wars between others stood still. Put right.
- **Checks changed in what they measure:** the world after three years has a new reference (95.2 trillion, was 100.4; the limit of 5% stays). The last 1.4% are industrial belts, which used to count shield sites as industry. The check on spies now asks whether the blind misjudge the risk, not who happened to be caught in one world.
- **Speed:** a turn day took a fifth less time once prices were kept for the day and developments indexed by kind; the long Saudi campaign is inside its limit again.
- **Checks:** 7,393 of 7,393 ordinary and 97 of 97 speed checks. Pictures of the finished app: `docs/img/zones55/`.
- **Old saves** do not open any more (another set of zones); the home screen says so.

## 2026-12-25: the living map comes in
Pictures: `docs/img/living-in-app/`. The owner said "Bring it in". Merged from `claude/living-map-art-b47d1a`; how it hangs together: `docs/LIVING_MAP_WIRING.md`. Played in the Windows app as Pakistan: zooming, dragging, picking a zone, building, night, the coast, a war, a strike, two turns, a save opened again.
- **Found and put right while playing:**
  - A click on a base with batteries on it showed only its zone. A click on our base now always opens the base: who is there, who can strike, its health.
  - A click on ground where our troops stand picks them again: the map's own click used to let go of them at once.
  - "Strike with all 3 together" sent only one kind of weapon, and the question named the wrong unit. Now the missiles go first, then the aircraft, on one word. New check "strikes: 7".
  - The strike question said nothing stood in a zone where the map drew an enemy brigade: the sign stood in the middle of the province, not on the brigade's zone, and scouting was judged by two rules. Signs now stand on their own zone, and there is one rule. New check "strikes: 8", and one more in the war map checks.
  - After a strike the card still offered to send the aircraft marching. It now says they have struck.
  - On low graphics, signs that a panel had covered stayed away after it closed, until the map moved.
  - The box beside the pointer kept the old place after zooming.
  - The finance minister said the treasury was bleeding while money grew: he now speaks of the debt.
- **By design:** the first level of industry and small rail hubs have no drawing. A building that is destroyed is gone at once, and its ground shows again.

## 2026-12-26: India played in the new interface, and marches drawn zone by zone
Played by clicks as India for 54 turns: money, people, laws, talks, a war with Pakistan to a signed peace, a second one with Bangladesh, both ended by treaty. Pictures: `docs/img/marches/`.
- **The big white arrows are gone.** Every unit on the move has a thin line through the zones it crosses: solid for this week, dashed for later, a small stitch in each zone, and a block at the end with the weeks to go. Gold for marches, blue for ships, pale for squadrons between bases, the colour of the odds for attacks. The marker walks on the line. Of an enemy we see only the direction, as far as the next province.
- **An attack comes up on our own side** of the border and no longer cuts through enemy land (unless the way round is more than two and a half times as long).
- **The enemy is on the map from the first day of a war** and after loading; it took a week before.
- **Peace:** signing a won peace no longer costs support. A long list of provinces is told in one breath, and the peace table has one tick for all we hold.
- **Stocks:** a full store says "full" instead of promising more. The hunger warning comes only when the granaries run down.
- **Talks:** the card says beforehand who would sign and why; a refusal gives its reason.
- **Pick a country:** the dark streaks behind the globe are gone (a country's name was torn over the edge).
- **Letters:** Esc and a quick Enter no longer leave the next letter stuck half open over the table.
- **Checked:** the money the header promises is what comes in, over fifteen weeks.
- **Checks changed in what they measure:** the check on the arrow's outline is gone with the arrow. New ones for the ways, the flights, the side of the border, the first day of a war, and what the India play found. Two scripted plays were put right: the blockade sends twenty ships instead of six (six win once in twelve tries, twenty every time), and the missile play sends all three batteries at both places, not one at the second. Their limits are the same.
- **Checks:** every ordinary check and 97 of 97 speed checks.
- **Not fixed:** the close-up world takes about six seconds to prepare the first time; the friends' package is from 24 December.

## 2026-12-26, later: before the friends' package (version 0.9.1)
The owner asked for four things before friends get it: no freeze on the first close zoom, quicker research, towns that follow the people and wealth of their province, and the package itself. Pictures: `docs/img/towns/`.
- **The first close zoom.** On a computer that never ran the game it stood still for five seconds while the graphics card learnt every material at once. They are now learnt one at a time behind the home screen: the longest stop fell from 4,954 ms to 159 ms on the zoom, 259 ms on the home screen (fresh profile, this machine).
- **Flags and roundels** were never loaded in the game itself, only in the sample: 3D vehicles and bases had none. They do now.
- **Research at home** was about six times slower than designs in a factory (India: 93 weeks for a first discovery, Estonia: over forty years). It is now set on the factory's time: at the normal length USA 10 weeks, India 16, Pakistan 27, Estonia 49 for a first discovery. Universities and data centres count six times as much, so they weigh about what they did. It moves every week, not every month, and other countries follow the same rule.
- **Towns** (no new pieces, only the approved ones):
  - Wealth is the province's own: the country's income a head as it grows, what war has cost us, what is built there, and the size of its town (output goes with people to the power 1.15, the known rule for cities). The country as a whole stays as rich as it was. Between poor, getting by and rich a town has some houses of each.
  - Size goes by the people of today, not of 2026, in quarter steps.
  - 231 great cities stood on too little ground (Paris was a castle and two huts, Kolkata was not drawn at all). They are now laid round their middle over the zones that lie there, highest in the middle, one landmark each, never over a border, and never on ground where something is built.
  - This is only how they look: no figure of the game changed.
- **Large country names** sank into the globe in stripes ("INDIA" on the first screen). They are raised by as much as the globe bulges.
- **Guide** for friends brought up to the new screen, with a new picture. It says that campaigns from 0.9.0 do not open.
- **Checks:** three new ones (towns, great cities, research).
- **A check changed in what it measures:** "military spam starves" asked for two empty depots on the last day. Over three seeds that is luck, with the old speed of research too (the food is always gone, the score is 0 to 39 against 85). It now asks for empty granaries and a score under half of balanced play, not just lower.
- **Found on the way:** loading a game gave a week of research for nothing (which week was last counted is now saved), and the news of a finished discovery listed building codes; it now gives their names. The other countries' research is counted in the middle of the week, away from the busiest day: a heavy game-day takes what it took before (57.5 ms; it was 59 while all of it fell on one day).

## 2026-12-26: landmarks, natural wonders, and captured ground that pays its holder

- **186 landmarks in 175 cities**, each standing out of its town, and **39 natural wonders**, each with a zone to itself where nothing can be built, based or dug. Small bonuses: visitors' money, a better life, trust, calmer people. A blockade, sanctions, a siege or a nuclear strike keeps visitors away.
- **Whoever stands on it earns from it**: deposits, oil and gas works, mines, farms, factories and what they make, arms plants, offshore rigs, uranium, buildings. An occupier gets 40% of it, less where people are angry; the owner gets nothing. The card of the place says who earns.
- **Ministers who run regions are gone**, on the owner's word.
- **Found on the way:** landmarks were counted as new growth that burns more oil and food (they have always stood there); two cities stood on ground too small to draw anything on, so their landmark was missing (Aswan, Hanoi).
- **A check changed in how it asks:** the budget decision is now answered when it comes up; before, it waited 24 weeks and relied on it coming a second time.
- Left as it was: ground in enemy hands counts as wholly off the world market when prices are made, though the occupier sells a part of it.

## 2026-12-26 to 27: the realism spec (branch `realism`, not in main)
### Small countries and honest prices (spec 4.1 to 4.3)
- Any country with a coast can start a navy, any country an air force. A unit costs what the thing itself costs, with a small spread between rich and poor.
- **A check changed in what it measures:** "cut models" compared the keep of a cheap and a dear model by the old rule (keep follows the size of the army). It now compares by the price of the thing, which is what the keep follows.
### Provinces that grow by themselves, and advice (spec 14, 18.1)
- **Every province has its own engines** (work, trade, people, calm, visitors, room). The country as a whole grows as before; the engines decide where. After ten years a built-up province is clearly ahead of its twin. Over thirty years in ten countries the furthest ahead stood at about 1.5 times its first share, the furthest behind at about 0.7.
- **Every province shows its whole books**: people, what it makes, why it grows, what it brings, what it costs. The lines of all provinces add up to the treasury's own figure to the dollar.
- **Advice**: each province names its best next step; Build, Advice lists the whole country's, best first, within a sum we set. Nothing starts without a yes.
- **Found on the way:** a road between two great cities paid for itself in a week, a step of factories in Karachi in half a year. A dollar of works now lifts output by at most $0.80 a year (four to six years to pay back). Our own books counted the people of the first day, every other country's those of today: now all the same.
- **A check changed in what it measures:** the ceiling on an AI's treasury is measured against all it takes in, visitors to its landmarks included, as the rule itself does.
### The country is the difficulty, aims and glory (spec 16, 18.2, 18.3)
- **No levels and no lengths.** One set of rules for all, one length (8 to 12 hours, four rivals). The country's card says how hard the start is and why, and the six suggested go from the easiest to the hardest.
- **It is true in play:** ten countries played twelve weeks the same simple way come out in nearly the order of their cards (agreement at least 0.85 of 1), and each has works it can pay for and money left.
- **Every country has three to five aims of its own**, written for about seventy, made from its situation for the rest. A reached aim is told once and brings a good name and support.
- **Glory** at the end counts aims, richer people, a higher place, life at home and a good name, from where we began: Rwanda risen beats America standing still.
- **Checks changed in what they measure:** the two on Gentle and Grim are now one that says an AI country pays, fights and fears as we do; "no act has been lost" looks for our aims where it looked for the one goal we chose; `start: 4` asks that there is nothing else to choose.
- Games from before do not open (saved rules 32).
### The others play the game, and allies fight as one (spec 15, 18.4, 18.5)
- **Every active country has a plan of its own** (grow richer, arm, win land back, find friends, keep quiet...), changes it as things go, and its army, works and friends follow it. In twenty years nearly all of the 103 active countries changed all three, with 9 to 13 wars.
- **They err, with a reason**: too proud, badly informed, a second war, an empty purse. It is told in the chronicle, and whoever was hurt errs less that way. A parade makes us look stronger than we are.
- **Great moves** (a strike at dawn, a coup, a pact come to light, a debt bought, a landing, a change of sides, an offer of peace): three a year at the very most, each with signs before it, each by the ordinary rules.
- **The world's front page**: a full sheet with a photograph from the map, now and then.
- **Allies fight as one**: ground goes to the country whose war it is, places at each other's bases with leave, one request at a time (attack, hold, cover), who sent what and what it cost him on the war sheet. **Allies' brigades and their ways are now on the map**; before, one saw only one's own and the enemy's.
- **Things that happen in a place**: a flood, a strike in a port, a find in the ground, a city's fair, on the map where they happen, with a button on the card of the place.
- **Found on the way:** a lease that ended in the middle of a turn stopped the game; the money of a peace was never taken from the loser's treasury; quiet countries built works and never bought what those works use, so 59 ran short of metal or power in three years (now they buy it).
- **Checks changed in what they measure:** the list of built-up provinces after three years may hold 800, not 400 (the others build more; the map has 15,334).
- Games from before do not open (saved rules 33).
### Fast, and it always looks finished (spec 17)
- **A turn takes about one second to watch**, in peace and in a shared war (958 to 1,016 ms measured in the window; it was 1,545). A world war of three great wars at once stays under two.
- **The world works in small bites.** Every country's thinking, each war planner, the depots, the market, the works and the figures of the provinces stop between two countries and let the map draw. The longest unbroken run fell from 49 to 13 ms in the window, and from 169 to about 45 ms in the harshest world war of the checks. Two years of India and three of Poland come out the same to the last digit as before.
- **The ground is made where the camera is going**, and in quiet moments round our chosen place, the last fighting and the capital. Until enough of it is there, the paper map of the same place stays, and the close view fades in over it. Flying in: longest stop 42 ms (it was 97), then 14 to 28; least ground in view 73 to 98% (it was down to 17%).
- **The sizes of all 613 models are stored with the game** (`scripts/art/bake-sizes.mjs`) instead of being measured while we wait.
- **A province's paper opens in 16 to 31 ms**, the first of a session in 73 to 97.
- **Found on the way:** choosing a target for a missile quietly put a country's list of provinces in another order, and that list is shared by everybody: who came first for a find in the ground could depend on it, and two games with the same start could differ. The list can no longer be changed by anyone who reads it.
- **Checks changed in what they measure:** "cheap brigades do not flood the map" follows the army each country's plan asks for, not a fixed size; "a way remembered as shut" now sends brigades across a neutral neighbour itself instead of waiting for a war to do it; the share of the week that work may take is a share of 0.9 seconds, not 1.5.
### Letting old units go, and the second-hand market (spec 6)
- **Disband** any unit, one or many together: what the scrap brings, how many soldiers go home and what we save a year is said first. Those soldiers can be called up again.
- **Sell** ships and aircraft: they go on one list the whole world looks at, the poorest first. Ten old American frigates found six buyers in a year; five of the buyers had no navy before. The price falls slowly while nobody comes. The buyer pays and it is gone; it keeps its years, its wounds and the name it had with us.
- **Buy used** from a list: age, state, price, and why somebody would not sell to us.
- **The others sell to each other** by the same rules, about one a turn in the world, and scrap what nobody wants for half a year. A country whose army is not on the map keeps what it bought in its books and has it the day we meet its forces.
- **Never to an enemy**, a rival, somebody who thinks badly of us, or an enemy of a sworn friend.
- **Checks changed in what they measure:** "a used unit is listed" sells a frigate instead of tanks (only ships and aircraft are sold now), and "worn out" offers a sale for a squadron, not for tanks.
- Games from before do not open (saved rules 34).
### Conquered land (spec 7)
- **Soldiers calm a province**, ours or an ally's, on any zone of it, before and after it is made ours and at home: 14 points for the first brigade, 5 for a second, 3 for a third. Ships and aircraft count for nothing. The list of reasons names them. (While only occupied: 50, 58, 62.)
- **Three ways to make it ours**, one per province or one for all of it: Gentle (about 6 years, cheap, calms at once), Settle (4 years, a yearly sum), Hard (2 years, angry people, the world minds). A bar on the province shows how far it is, what speeds it and what turns it back. Until it is done the place gives a third less of its output, goods and soldiers; at the end all of it, and the grudge is gone.
- Played through for ten provinces of Pakistan under India, mean unrest at once, after 1, 3 and 5 years: Gentle 49, 47, 39, 30; Settle 53, 48, 33, 29; Hard 67, 50, 29, 29. (Released as a country: calm the same day.)
- **Released as a country:** pick the provinces, a name and a flag (drawn in the game's own flag maker), or one of 66 countries that once stood there, or a country we swallowed whole. It stands on the map with its own colour, name and flag, pays tribute, starts no wars, joins ours. Set it free or take it back in later. Land that was always ours can go too, for standing.
- The other countries win over their land by the same rules: bold ones the hard way, rich ones by settling, the rest gently.
- Checks: `real: land 1` to `6`.
### Aircraft carriers (spec 3 and 4.4)
- **Four kinds of ship**, each for life: helicopter carrier (1 squadron, $3B), light carrier (2, $5B), fleet carrier (3, $9B), supercarrier (4, $13B). Each has its own model, silhouette, card and photograph (`docs/img/realism/carrier-classes.jpg`).
- **Navies start with what they have in life:** 11 American supercarriers; fleet carriers for China (3), Britain (2), France and Russia; light ones for India, Italy, Japan (2 each) and Spain; helicopter carriers for South Korea, Egypt, Australia, Turkey, Brazil and Thailand. Their decks are full on the first day, as far as half the fighters stay at home: Britain has three squadrons for its two ships.
- **A carrier flies nothing by itself any more:** the squadrons on its deck do, and picking the ship picks them. An empty deck strikes nobody. Before, an empty carrier still sent off aircraft nobody had bought.
- A squadron flies out from within its own range and lands a day later, in port too. It goes home only to a base in reach with a free place, or it stays aboard. A hurt ship sends off those it has no room for; they are lost only where no base is in reach. No bombers, tankers or transports on a deck; helicopter carriers take helicopters and drones.
- **Who may build one:** 2, 4, 6 and 10 warships already in service to crew it; a yard with two lines for the two large ones; new research for the supercarrier (America knows it).
- Checks: `real: carriers 1` to `5`. Moved with the design: `ships: carriers host squadrons` and `air: the computer flies patrols` now empty the deck first and let the flight take its day.
### Rivers, ports, the open sea and ways over land (spec 1, 2 and 5)
- **41 great rivers** (`scripts/etl/great-rivers.json`), each with its mouth and its last port: frigates to Hyderabad, destroyers into the mouth only, nobody to Nowshera. All other rivers take barges only. No river joins two seas. Another country's river needs its leave. Enemy brigades on the bank fire on ships.
- **The coast is the drawn coast**, not "near water": 3,442 provinces lie on the sea. Every navy starts in its real ports (`config/navalCities.ts`); none in Sheffield, Leeds, Florence or Nagano. Seventeen ponds were joined to the sea, so Turkey to Poland finds its way.
- **Canals and straits by leave:** Suez, Panama, Kiel (warships only) and the Turkish Straits open and shut by whoever holds the ground, with a button on the card. New York to Los Angeles: 16 days; the supercarrier does not fit Panama and takes 43. A strait whose every shore is the enemy's stops a ship.
- **Ice:** no route over the pole; the way along Russia opens from July to October. Trade keeps out of the ice too.
- **Weeks at sea:** after 8 weeks far from any friendly port a ship wears by 3% a week (16 weeks with a support ship beside it). At most 24 ships of a country in one stretch of sea.
- **Hired ships** carry brigades between friendly ports, three at once, slower and for a fee ($6M and up). **An enemy beach needs landing ships of our own**, which navies now start with as in life.
- **The Caspian** builds nothing bigger than a frigate.
- **Twelve tunnels, bridges and causeways** carry armies and are drawn on the map; whoever holds an end may blow one up.
- **The Himalayas** are crossed by eleven named roads and passes, vehicles by road only; the Darién Gap by men on foot. The refusal says so.
- **The sea way is offered** beside the march where it is shorter.
- **Found on the way:** distances over the date line were 11,000 km too long away from the equator, so ships went round the world instead of over the North Pacific.
- **Checks moved with the design:** the old river check sails a great river under its owner's flag (it took any river, for anybody); the unit weights in "units add up to power" use each carrier's own weight; oil burnt by a unit measured again (2.127 to 2.033) because fleets changed.
- Checks: `real: ways 1` to `10`. Games from before do not open (saved rules 37).
### Flags, names and the home screen (spec 8 and 9)
- **Every province has a name a person would use:** 2,920 of 15,334 were numbers, codes, cut words or foreign letters. A great city names its province, then a town in it, its region, the nearest town, a lake. `scripts/etl/build-names.mjs`.
- **Our cities take new names** on the province's card: on the map, the province, its river and in the news. A country that takes its own city back drops our name.
- **Our flag:** draw a new one under Cabinet. How much it differs from the old one is measured on the picture, and decides whether people shrug, vote or get angry. Ours can be decreed or forced. **A vassal we made** takes a flag of our choosing.
- **A unit's own flag** flies on a pole over its marker and stands on its card; drawn or given there, for one or many. The flag maker is opened from those places and is gone from the menus.
- **Home screen:** the paper sheet that was approved (`docs/img/realism/home-screen.jpg`).
- Ships in port and naval bases stand at the shore on the far map, not in the middle of their province.
- Checks: `real: names 1` and `2`, `real: flags 1` and `2`. Two old `flags:` checks follow the new plain words.
### Small faults, and "why did that happen?" (spec 10 and 18.8)
- **A letter left unanswered never spends our money.** Seven questions and eight steps of the stories did (a bank rescue took 1.5% of a year's output). Silence now has its own answer, with its own price in anger.
- A ceasefire offer stands two turns, not six, and goes by itself when the war is over. The minister of defence no longer writes as "Foreign Ministry". A trade letter says its sentence once.
- Figures on the resource map keep off city names. A click on several bases together opens "Air base and army base", not "Recruit". The marsh grows reeds, not rows of wheat (`docs/img/realism/marsh.jpg`).
- **Why:** money, support, unrest, prestige, people, soldiers and every stock say in one line what moved them when they moved a lot: on the week's paper and at the top of the figure's own card (`docs/img/realism/why.jpg`). Stock is now booked by cause, like money.
- A generation after a war nothing is left of the anger, also where nobody had won the land over.
- Checks: `real: letters 1` to `3`, `real: why 1`.
### After the sea
- India's navy also sits at Jamnagar; the computer counts ports on a sea without a way out for little, so it closes Hormuz, not the Caspian; its landing ships look for the least guarded coast.
- **Checks moved with the design:** a landing in the war model counts our own landing ships; "a landing" takes 17 days instead of 10 (it sails farther, to a coast nobody guards); four destroyers a stretch of sea instead of three.
- Games from before do not open (saved rules 38).
### Our own wonder (spec 18.7)
- **One great landmark in a city of ours:** a tower, a great hall, a monument or a house of prayer after our faith (mosque, cathedral, temple, stupa, pagoda). We choose the city and the name (Build, Projects).
- Four stages of 30 weeks, half a percent of a year's output each. The next may be begun ten years after the last stone. One of each kind.
- It is seen from the first foundations: a pit and a crane, then scaffolding and two cranes, then the wonder itself. From then on it is a landmark like any other: visitors, business, trust or calm, for whoever holds the city.
- Pictures: `docs/img/realism/own-wonders.jpg`, `own-wonder-rising.jpg`, `own-wonder-stands.jpg`. Checks: `real: wonder 1` and `2`.
### The film of the map, and a picture to send (spec 18.6)
- **Looking back:** the map from the first day to today, every border in the week it moved, our land in ochre, with the news of those weeks. Any week can be looked at by hand. At the end of a campaign, and at any time from the Chronicle.
- **A picture for friends:** the world, our flag, glory, land, output and growth. Copied to paste into a message, or saved in the Pictures folder.
- Pictures: `docs/img/realism/film.jpg`, `picture-to-send.jpg`. Check: `real: film 1`.
- **Found on the way:** "Then and now" at the end gave wrong owners for hundreds of provinces, since disputed patches have numbers for names. Fixed.
### Old checks brought up to date
- The three new carriers have their drawings in the art folder too.
- Places kept empty for countries founded later are not asked for a name, a government or a colour. Tunnels and bridges over the sea do not make two countries touch on the map, so their colours need not differ as much.
- The world's books of the first day are compared without soldiers, because soldiers calm the place they stand in since step 5. The limits did not move.
### A quicker day, and version 0.10.0
- The computer's weekly work is spread over the week: moods on one day, allied help on another; traders count after the market. Lists that every country copied for itself are now shared for the day. A late game day of Nigeria went from 123 to about 91 thousandths of a second (measured, not yet the whole suite).
- Other countries sign trade treaties half as readily: after 8 years the world held 482, over the limit of 480; now about 435.
- Somaliland and Northern Cyprus have their flags; their place was empty.
- Manual, guide, handover, spec status and the table of checks describe 0.10.
### Played by real clicks (small country, great power)
- **Sri Lanka, 35 turns:** no crash, a turn takes about a second. **United States, with Britain in a war against Iran.** Found and fixed:
  - After opening a saved game, what our buildings bring counted as nothing until the next turn (income 32.9M shown as 27.2M). Check: `hud: 9b`.
  - A friend called into a war over the sea took the money and sent nothing. The three strongest fleets of a side now sail, and squadrons and landings follow. Check: `real: allies 7`.
  - "Call on a friend" was hidden under the peace table. It now stands in the open, those who would come first (`docs/img/realism/call-on-friends.jpg`).
  - A general was offered a front where our land does not touch theirs. The card now says what is needed first.
  - "Third Alliance of Azerbaijan and Turkey" counted their other treaties too; "The Turkey Election of 2026" is now "The Election of 2026 in Turkey"; "lasts 99 turns" is "more than two years"; "Forces and works use" also held growth, and says so.
- **Check moved:** `start: 4` looks for the heading of the home screen as it reads since step 8.
- **From the whole suite and the long games:**
  - A country whose own war was over, and who still helped in another war against the same enemy, kept the land it held. It now goes to whoever's war goes on. Check: `real: allies 8`.
  - **A small war stays small.** Countries tip into war at the same point, so 45 could join against Iran in two days. Without a treaty only the four nearest join each side; the rest answer with words, trade and sanctions.
  - Troops of a friend no longer read red on the table.
- **A world war was too slow: 2.0 to 2.3 seconds a turn, measured in the window.** Now 1.0 to 1.6 (test build; the first week of four new wars 2.2). What it was:
  - Helpers looked for air bases and routes that do not exist again every week; now they look again after three.
  - Ships searched the whole ocean for ports on closed seas; brigades in a pocket had their supply traced to the end of the world; brigades of one kind each searched the same road.
  - The figures bar and the warnings counted everything again every day of the week. They now stand still while the week goes by and change when it is over.
  - A week that is late does up to 10 ms of work for each picture instead of 7, as long as the pictures come on time.
  - The check `performance: a turn takes a second in peace and two in a world war` now counts the pictures as they come (16.7 ms at least, 6.7 ms of it drawing) instead of using a fixed sum; the limits are the same. New: `scripts/play/war.mjs` measures the same in the window.
### The built game, measured (version 0.10.0, 2026-12-27)
Opened with an empty profile, driven by real clicks (`scripts/play/measure.mjs`), Pakistan, 33 turns, 12 of them at war with Afghanistan:

| | Measured | Limit |
|---|---|---|
| Home screen ready | 1.0 s | |
| Playable after Start | 0.65 s | 10 s |
| A turn in peace | 0.95 s, longest 1.05 | 1 s in the middle |
| A turn at war | 0.96 s, longest 0.99 | 2 s |
| Longest stop in a turn | **71 ms, once**, the first time End turn was clicked; none over 50 ms in the other 31 turns | 50 ms (first guess) |
| Moving the map | 141 to 144 pictures a second | 60 |

- "Save a picture" writes its file in the built game.
- A game of a world war (four new wars at once) was only measured in the slower test build: 1.0 to 1.6 s, the first week 2.2.
- **Seen on screen and right:** the group's card, the flag maker, a released country after loading, the Øresund bridge with "Blow it up", the supercarrier, Suez, the taken-land sheet.
- **Found and fixed while looking:** who only helped in a war was told "At peace" on the Fronts sheet (`real: allies 9`); the chronicle wrote "0k civilians dead"; two letters sent the player to a "drawer" that is gone (`real: letters 3`).
- **Rwanda's first steps said "Click the lit place", and nothing was lit:** the rule that keeps figures off city names left no room for any of them in a small crowded country. The lit place and the best few now always show (`real: letters 4`).
- **Check moved:** "marches" reads the marching rule in the code; the rule is the same, it is written in other words since the speed work.
- **The whole suite on the final code (`6837ef80`): 8,039 of 8,039**, speed included: a late game day 57 ms at 95%, limit 61.

### Checked again by the parent session (2026-12-27)
- The whole suite run a second time: all green but `real: ways 8`, which failed only because its worker had played another war before it. **A real fault behind it:** a new game never cleared blown-up bridges and tunnels or shut canals, so they stood over from the last game. Now they are cleared (`resetWays`).
- New check `start: 5`: a war is played, a new game is started, and every book of a campaign (76) must be as on a first day. Only that one was not.
- A late game day in this run: 55 ms at 95%, limit 61.
- After the fix the game was built again (same version, 0.10.0), opened with an empty profile and played by clicks as Turkey: 25 turns, a turn 0.95 s in the middle, longest 1.05; saved, opened again and played on. The whole suite on the final code: **8,041 of 8,041**, a late game day 54 ms at 95%, limit 60.

## 2026-12-27: the owner's long playtest and the way to every weapon (version 0.11.0)
**Asked:** missiles with no count, goods always short, strikes that did nothing, moves that showed nothing, filters on the map, counts of forces; then the way to every aircraft, ship, missile and the nuclear weapon, who sells them, all of it hard but possible. The owner's answers are in `docs/DECISIONS_WHILE_AWAY.md`.

**Built:** `docs/SPEC_WORKFLOWS.md` and the last two tables of `docs/trace/ALL.md` (`play: 1` to `13`, `path: 1` to `10`).

**Measured by a player who only presses the card's buttons** (`path: fair`):
| Country | Wants | Turns |
|---|---|---|
| Pakistan | a fighter squadron | 20 |
| Kenya | the same, from nothing | 34 |
| Bangladesh | a corvette | 25 |
| Indonesia | a submarine | 18 |
| Poland | a cruise missile | 10 |
| Belgium, Vietnam | the nuclear weapon | 181, 283 |
| Estonia, Mongolia | the nuclear weapon | not within 330: too poor |

- **Very long:** the newest things (railgun tank, powered armour) take Pakistan close to 800 turns, longer than a game. They are to be bought or left.

**Found and fixed on the way:** a ring round the capital starved the army of the whole country; aircraft stood at full strength in towns the enemy had taken; a sea battle went on after the last ship of a side was gone; two same buildings in one zone shared a drawing key.

**A check rewritten:** "military spam starves" is now "military spam ruins". Standing orders buy what we use, so a country that only buys arms runs out of money, not of bread. Three seeds: $1B left against about $200B, debts above its revenue, economy shrinking.

**Speed.** The first timing failed. It ran while the laptop was on its battery (every figure two to three times too long), but on mains one check still failed, so there was a real fault:
| A heavy week of a world war | 0.10.0 | Before | Now |
|---|---|---|---|
| Longest stop of the picture | 31 ms | **119 ms** | 29 to 31 ms |
| To watch | 1.9 to 2.0 s | 2.5 s | about 2.0 s (the limit is 2.0) |
- Causes: aircraft leaving a hurt carrier asked every base for room, twice each; a base counted its free places by going through all units of the world; every bomber looked over all the sea by itself; the table of opinions took 60 ms to fade when whole numbers became fractions.
- Now: `soonestBase` and `placesOf` in `store/unitStore.ts`, `afloatNow` in `store/seaStrike.ts`, a plain dictionary in `decayBatch`, and the armies' orders in small bites. The new count of places was compared with the slow one 1,600 times: no difference.
- **A fault in the war itself came out of it:** a brigade that had used up its supplies had its march taken away every day, even the march home, though the game said "It can turn back". The other countries ordered the same brigades forward again every day for weeks: 1,258 orders where 211 were real. Now a march on is refused at once with the reason, and the way home is always open (`tooFarOut` in `store/unitStore.ts`, check `play: 13`).
- A country with empty depots no longer looks for a way before it finds out it cannot pay for the march; distances are read from two plain rows; bases, decks and the units of a country are looked up once. The war's own work fell by 18%.
- **Time only on mains power.** On battery the figures mean nothing.

**One red that was the checks' own fault.** `hud: 9b` failed when it ran after `real: names 2` in the same worker. That one loaded the list of cities and left it standing, so every later check of the same worker had the real capitals (Delhi, not the largest province), and the first building offered there earns nothing. It now puts the list back, and `hud: 9b` picks a building that earns.
- **Worth knowing:** the checks run without the list of cities, so a country's capital there is its most populous province. In the game it is the real one.
- With the real list, an opened save forecasts the use of gas and coal 5 parts in a million differently from the running game, which can turn the last digit shown (−506.9K, −506.8K). Not touched.

**Final run:** the whole suite 8,163 of 8,163, timing 103 of 103 on mains power. The built 0.11.0 was then opened twice: a new game as India, six turns, and a copy of the owner's save (Pakistan, turn 147), four turns on into the war with India; about 1.1 to 1.3 seconds a turn. The missile card and the map filters opened in it.

---

# Clear play (docs/SPEC_CLEAR_PLAY.md), branch `clear-play`, from 2026-12-28

## Slices 1 to 3: paid by the turn, repair, resources

- Whole quick suite after slice 1: 8,211 of 8,212. The one red (`hud: 15`, a sign with no ink on it) is mended and green. Slices 2 and 3 were checked by their own checks and everything near them, not yet by a whole run.
- **Speed: 102 of 103, one red still open.** `campaign: USA, 8 years`: the slow game-days take about 100 ms, the limit is 83. Compared with 0.11.0 on the same machine: the first three years take the same time (31.9 s against 31.5 s). In the fourth year this game's war goes on where the old one ended, and it has 2,200 units at the end against 1,500. So it is the longer war and not a dearer turn, but the limit stays, and slice 8 (zone battles) has to bring it under.
- Made faster on the way: the works on raw ground are counted from the list by kind and not by going through all buildings, and all countries' goods are drawn in one write.

## Slice 4: nothing is bought unless we sign for it

- The world market no longer fills our stores by itself. Every purchase is a deal: once, or so much a turn. A new campaign opens with deals already signed for what the country buys abroad, so nobody runs dry on turn 1.
- The page of a good: what a turn does to ours, the sellers with price and what they can spare, one amount, one button. Selling is the same page turned round.

## Slice 5: the trade table and the meeting with a country

- One view for everything between two countries, opened with **Interact** in the drawer, from a letter (Negotiate, Talk to them), from the market and from the list of deals. The drawer tells and does nothing.
- The table: nine kinds of things on each side, every line typed, with its own term; their answer stands under it at once; *What would you want for this?* and *What would make it work?* rewrite the paper; a bar says what it costs us and what it brings.
- The talks: four groups, at most nine tiles, the rest with a reason. An act lies on the paper with its price and what it changes on both sides, and is answered on the spot.
- **Found on the way:** the table wanted a friend (regard 30) for oil and most goods while the market page sold them to anybody who does not dislike us. Both now follow the market. And asking for a price with too much money already on the paper left the money there: Pakistan could have paid $849M for steel worth $12M. Now the price is named afresh.
- Checks: `table: 1` to `5`, `meeting: 1` to `10`, `pictures: 2`. Pictures: `docs/img/clear-play/05-*.jpg`.

- Whole quick suite after slice 5: all green but two. One was a clock check that did not know the meeting may hold the week (it now does), the other a day that "took 57 minutes" because the computer slept; it is green alone.

## Slice 6: Energy and Power

- **Energy** is the fuel (gas and coal), stored and traded. **Power** is made and used in the same turn: the bar says "18.3 of 19.1", with what is spare or short under it.
- The sheet of Power: where it comes from, who needs it, who goes without first, what to build (with a price), and which neighbour can sell. The stations are marked on the map.
- A turn before it runs short a notice says "Next turn we need 19.8 GW and make 19.1", with the choices on it.
- Checks: `power: 1` to `7`. Every country adds up, nobody starts in the dark, each cut hits what was chosen, what was forecast is what comes. After three years of the world 2 of 127 larger countries are short by a tenth, and 66 countries have built 121 stations by themselves.
- **Found on the way:** the old hidden grid had so much to spare that no station ever mattered. And the price named for a year of Power was one they would not sign; it is now worked out the way their answer is.
- Pictures: `docs/img/clear-play/06-*.jpg`.

## Slice 7: everybody's bases on the map

- All 1,374 bases of the world have a tag in their country's colour, also those of countries whose army the game had not called up yet: they are worked out the way they will be raised, so a base does not move when a war begins.
- What stands on a base is told only once seen, as it was then, with its age. A click opens it: what was seen, and **Send a flight to look**, with the chance that it is shot down.
- Checks: `bases: 1` to `5`. 1,374 of 1,374 have their tag; 334 are seen by Pakistan at the start and 1,014 are not, and those say so; of 540 flights 90 were shot down and 103 foretold.
- **Found on the way:** the choice "who goes without Power first" was not in the saved game. It is now.
- Pictures: `docs/img/clear-play/07-*.jpg`.

## Slices 8 and 9: battles by zone, and one way to attack

- **A battle is fought for one zone.** Only who stands on it defends it. The main zone (small star) takes the province; the others only that ground. Up to three units of a country stand on a zone.
- **The odds are the battle:** 1,000 fought battles against what was promised, 0.2 points in 100 apart on average, the worst single match-up 13 (luck alone makes 10).
- **A brigade is worth a brigade:** the widest gap was 42 times, it is 2.3 (owner's word: "42 times seems weird and off").
- **The enemy can be hit wherever he stands,** on our own ground too. Lost provinces are striped in his colour, have his border, and say "Ours, held by India".
- **Damage shows during or after the picture of the fight, never before.**
- **One attack for all arms:** pick a target, Attack, choose land, air or naval, see the odds and who goes, put units in or leave them out, confirm. Four clicks. Picking a unit first ends in the same bar.
- Checks: `zonewar: 1` to `6`, `attack: 1` to `3`, and the older war checks brought to the new rules.
- **Found on the way**
  - A peace of our own war could be signed over our heads, because all the others had agreed.
  - An enemy far ahead never named a price for peace; now he asks for what he holds.
  - On the first day of a war brigades that already had the enemy in their province were lifted to the frontier, and left their town to him.
  - Of a group of the others' brigades only the first went to attack; now they go together.
- **Speed.** A heavy week of a world war: about 2.1 s to watch and 1.3 s of work (0.11.0: 2.0 and 1.1). The armies at the start are larger, which is most of the difference.
- Pictures: `docs/img/clear-play/08-*.jpg`, `09-*.jpg`.

## Slice 10: the factory's board, and recruiting

- **Each factory opens one wide board** (the family tree the owner picked): Build and Research, a photo of every design, lines from what leads to what, and the picked one large with its turns, money and goods.
- **A bar fills by whole units.** Whatever is taken off keeps its bar and goes on where it stopped. "Then" says what comes next: rest, so many more, or without end.
- **What is finished waits under Ready,** at the edge of the table. Recruit, then click one of the lit places, then Confirm: three clicks. If there is no base for it, the button says what to build.
- **An empty launcher has two buttons:** load it, or make missiles for it.
- **Research is done in the factory** and shown on the same board; three factories on one subject are faster, by the owner's own table.
- Checks: `factory: 1` and on, and the older arms and plant checks brought to the new rules. Whole suite: 8,784 checks, 2 red, both of them checks that still asked for the old rules; both put right.
- **Found on the way:** a unit bought abroad arrived without a word; orders promised a delivery reckoned by the piece; a factory that was being set up with no order had an empty line on the list.
- Pictures: `docs/img/clear-play/10-*.jpg`.

## Slice 11: orders, the arms market, names

- **An order from another country is given to a factory.** The letter says what they pay, at signing and by the turn, what it costs us and what is left over. Accept opens our factories: each says what it does now and how long that would wait. When the order is filled, our own work goes on where it stopped.
- **The arms market is one page:** For sale, What we sell, Order new, On order. Land units and missiles are on it now, beside ships and aircraft. We name our own price and see who looked.
- **Sell stands beside Recruit** on whatever is finished. A unit on the market stays ours and fights until it is sold.
- **Every unit in the world has a name:** PNS Tariq, 1st Infantry Brigade Sword of Honour. 33 countries have lists of their own, the others the style of their language. A new unit's name can be shuffled or typed, when it is placed and later on its card.
- Checks: `market: 1` to `9`; the older arms checks brought to the new rules.
- **Found by playing:** a buyer's letter came but lay last in a closed pile, so nobody would have seen it; the market was empty on the first day; calling off a cheap order paid back more than we had been given.
- Pictures: `docs/img/clear-play/11-*.jpg`.

## Slice 12: the map shows the work, and the marches

- **Every job has a paper tag on the map:** icon, name, bar, turns left. Paused is grey with the reason in red. Farther out one tag a province with the count; from far only what waits or is done next turn. A click opens it. One switch hides them.
- **One icon for each thing,** 164 of them, the same on the map, in lists, on cards, in the search and in notices. The sheet for the owner: `docs/img/clear-play/12-icons.jpg`.
- **Marches** are strong lines with a dark edge, an arrowhead and the turns: amber to march, red to attack, dark for an enemy. Tags keep off them.
- Checks: `map work: 1` to `8` and `2b`; `hud: 15` and `16` brought up to date (sixteen of the new icons had twins among the old ones: nine mean the same thing and stay, the others were redrawn; the way to set a factory to something new is now the board's own button).
- Pictures: `docs/img/clear-play/12-*.jpg`.

## Slice 13: Influence

- **Acts towards others are paid in Influence,** which comes in every turn; Standing (Prestige until now) is moved by deeds alone, and only a war is paid with it. No friendly or ordinary act takes from it any more, and "small" money is half of one per cent of a turn's income.
- **On the bar** beside Standing: what we hold and what the next turn brings. The card shows where it comes from line by line, up to three things that would bring more today (each a button into the meeting), and what we spent lately.
- **In the meeting** every tile has its price in the corner; what we cannot pay is under "not now" with what is missing and in how many turns. A treaty at the trade table is paid by whoever proposes it. For crisis aid we name the sum.
- **The other countries earn and spend by the same table.** First measured: twelve countries sat at the most 97% of the year, for want of anything to do with it. They now court whom they want on their side (`store/courting.ts`): 1%. Nobody is ever without the smallest act for more than four turns.
- Also put right: the faces in the meeting were cut off at the eyes on a screen of our size.
- Checks: `influence: 1` to `6`; six older ones held the old rule and were brought up to date.
- Pictures: `docs/img/clear-play/13-*.jpg`.

## Slice 14: quarrels and peace

- **No war falls out of the sky.** A quarrel climbs through calm, strained, sanctions, crisis, war; each step is a letter, takes at least four turns, and can be calmed. The page shows what drives it and what would calm it.
- **An old hatred has a way out** in five steps (talks, a promise, open border, dispute settled, friendship), and trade warms both sides, between the other countries too.
- **An embargo ends every deal between the two,** and lists them before it is sent.
- **Wars counted over ten whole campaigns of 15 years:** 12 to 32 before (16 on average, Iran attacked 20 times); 3 to 6 now (4.2 on average). India still comes for Pakistan: at turns 389 and 647, not without end.
- Found by the trace: a government lost its aim at the first turn of doubt, and hatred alone was never reason enough. Both put right.
- Checks: `quarrel: 1` and on. Pictures: `docs/img/clear-play/14-*.jpg`.

## Slice 15: agents

- **Agents by country, five levels, paid by the turn.** Each level says what it tells, and shows it: size and army, shortages, deals and factories, bases and brigades, plans. Old news says how old it is.
- **Caught abroad:** 12 of regard, 3 of standing, two levels gone, and an open quarrel climbs. **Caught here:** a letter with four choices (make it public, hold him, trade him, expel him).
- **Guard** (the former Intelligence budget) says what it costs a turn; the Security page lists who watches us, how deep, and who is in our prison.
- **The others do the same by the same rules,** and are caught by ours.
- Found on the way: a second, older spy engine (gone), the letter showed one of its four choices, a country that hated us would not buy its own man back.
- Checks: `agents: 1` to `9`; twelve older ones held the old rule and were brought up to date. Pictures: `docs/img/clear-play/15-*.jpg`.

## Slice 16: the rest, the guide and the first campaign

- **Every "no" has its button.** One place (`store/cure.ts`) answers each refusal: get money, find sellers, put it in the best place, show who can go. Greyed tiles answer a click with the reason and the button.
- **The strikes of a turn are one line:** "They struck us 10 times: 9 hit, 6 aircraft lost". Ships too.
- **Five first steps** instead of three, and two short lessons that come once: the first finished unit, the first war. "How to play", the manual and the guide speak of the new ways.
- **What moves our growth** is a list with figures. The owner's swing from +18.6% to −9.2% was traced in the save: no fault. Factories, exports and farm credit had lifted it together, then the war took about 14 points at once.
- **A player that only clicks** (`scripts/play/campaign.mjs`) played Pakistan. It has no code of its own to act with, only the mouse. What it found, all put right:
  - The row of an enemy base had no Attack button.
  - The lesson's buttons were cut off when a card was open at the right, and the lesson lay over waiting letters. It leaves by itself after a turn now.
  - Money below zero had no way out on its own card: "Get money" stands there now.
  - In the letters the unchosen answers took so much room that the text was cut.
  - Escape opened the menu while what is Ready lay on the table; it puts that away first now.
  - Ruined and 28.6 billion below zero, the country was above zero again 30 turns later, by clicks.
- Whole suite: 9,372 checks, 13 red; all were older checks that still held an older rule or measured time while four runs shared the machine, two sentences too long, and one document. All put right and run again.
- **A whole game by clicks, to its end:** Pakistan, played by random clicks, was beaten by India on turn 240 (46 provinces and Islamabad lost in 25 turns). The ending was right, its words were not: it said "0 lost", and gave the years of the last government as if they were the whole game. Both fixed. The warning six turns before was a riddle ("closes on a decision"); it now says that we are close to losing, that our time in office is at stake, and that a treaty we sign ourselves lets us go on.
- **A second whole game by clicks:** Brazil. On turn 469 the United States won by knowledge, the ending came up as it should, and "Play on" led on into the same world, to turn 668, where the owner called it enough. A turn that late takes 1.1 s, no more than an early one, and no error came up. The computer fell asleep once in between; the campaign went on from its newest save.
  - The player often failed to place finished units: it aimed while the map was still gliding. By hand every place in Pakistan and Brazil answered.
- **Wars, counted again after the last rules:** six campaigns of 15 years, 3 to 6 wars each. India attacks Pakistan on turns 389 and 683.
- **Whole suite on the finished code: 9,375 of 9,375 pass,** and all 103 speed checks.
- **Version 0.12.0 is built** (`release/0.12.0`, the zip to share, and `Daisy Doctrine.exe` in the main folder). It opens. Saves of 0.11.0 do not open in it, as agreed; 0.11.0 stays in `release/`, and the owner's saves are copied to `release/owner-save-2026-12-28`.
- **The film at the start** sat in a corner on some starts of the finished program: its frame kept the size of the first small window. It takes the window's own measure now; right on eight starts of eight.
- **Alliances had become cheap:** trade and courting make friends now, and 149 pairs were allied after eight years (29 in 0.11.0). Each alliance a country has makes its next one harder to give (`QUARREL.ally`): 36, and the pairs make sense (Argentina and Brazil, Russia and Syria).
- **Speed.** Measured alone, the new weekly work had made the world 1.75 times as dear as 0.11.0. The dearest part, who courts whom and who likes whom, asks its cheap questions first now, and the others court every other turn. A quiet turn takes 0.98 s to watch (0.93 before), a turn in a world war 2.2 s (2.0 before). The rest is the price of deals, agents, Power and the used market. The limits for a single day were rewritten: the week's reckoning falls on one day, cut up among the pictures.
- Checks: `cure: 1` and `2`, `rest: 1` to `4`, `start: 2b`. Pictures: `docs/img/clear-play/16-*.jpg`.

# Domination (2026-12-29 and 30)

Prompt: the owner's messages, gathered in `docs/SPEC_DOMINATION.md`. Built in the slices of its section 18, one commit each, on the branch `domination`. What each slice holds is in its commit; what proves it is in `docs/trace/ALL.md`.

## Whole games by clicks
A program plays the running app with the mouse only (`scripts/play/campaign.mjs`): it takes the advice, builds, studies, buys, meets countries, answers letters, attacks when at war, and writes down every button that leads nowhere.

| Country | Turns | What it showed, and what was done |
|---|---|---|
| Kenya (weak) | 60 | No dead end. Oil prices went up and down every turn: they now go half of the way. Every region's paper told the same stories: each now has its own. |
| Pakistan (middle) | 90 | No dead end. "Confirm" for a loan opened behind the full page: a question now always lies in front. A good nobody sells to us showed an empty list: it now says who refuses and why. |
| India (strong), at war with Pakistan from turn 6 | 110 | War, peace signed on the map, an epidemic, a vote ahead; no dead end and no error of the page. The papers told one text three times and put Morocco in Europe: mended. Sixty epidemics ran in the world at once, out of camps the others ran badly: they now send a clinic, and about seven run. |

## How long a turn takes (2026-12-31)
Measured alone on the owner's computer. "To watch" is what the player waits.

| | First build of 0.13 | Now |
|---|---|---|
| A quiet turn, to watch (the slowest in twenty) | 1.23 s | 1.0 to 1.1 s; the usual one 0.93 s |
| A turn with three great wars at once, to watch | 2.5 s | about 2.2 s |
| The longest single picture | 0.25 s | 0.06 s |
| India after five years, to watch | not measured | the usual turn 1.3 s, the slowest in twenty 2.1 s |

- The 0.25 s picture came every fifth turn in a big country, when a province chose what to ask for: all provinces were looked at in one go. It is done a few at a time now.
- **Two rules ran seven times too fast:** help sent to one side of a war was paid and delivered every day, and friends turned cold to the other side every day. Both are once a turn now. New check: `proxy: 4`.
- A turn grows with the world: after five years there are 3,400 buildings, 1,300 units and over 200 camps. The camps' turn, the one part that had grown out of all measure, is done a few camps at a time now.
- Work nobody waits for on the last day of the turn has a day of its own, and the days begin earlier, so that the last one has room.
- Every step that should change nothing was proven to: 14 weeks of world war, all 100 stores the same to the letter. (The camps' turn goes in another order now; their own checks and a long campaign hold it.)
- **Whole suite before the release:** about 19,000 checks, three red beside the time limits below: two were the checks' own fault (they opened a save, and began a second game, in another way than the game does), one counted a country that broke free as a conqueror. All put right and run again.
- **Version 0.13.0 is built** (`release/0.13.0`, the zip to share, and `Daisy Doctrine.exe` in the main folder). Tried with clicks in the finished program: a new game as Egypt, six turns, closed, continued from the save. Saves of 0.12.0 do not open in it, as agreed; 0.12.0 stays in `release/`.
- Limits set before 0.13 for the work of one game-day, of one week, of a long campaign's days, of the war's day and of a world war's turn (2 s, now 2.3 s) were raised, each with its reason beside it in the check.
