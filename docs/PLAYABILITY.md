# Making Aetherion more playable

Written 2026-12-17 by claude-darth after three play tests on screen (reports in `docs/reports/`) and long headless runs (`LONGRUN=IND,USA YEARS=12 node --expose-gc scripts/check.mjs --only longrun`). Every number below was measured; the source is named.

## 1. Where the game stands

| Measure | Report 1 (16 Dec) | Now |
|---|---|---|
| Minutes per game year at top speed | 12 | 3.3 (USA, 5.2 years in 17 min) |
| Player can start, fight and end a war on screen | no | yes (build a reason, declare, order, sue for peace, table) |
| Longest campaign played on screen | 0.8 year | 5.2 years |
| Exceptions / broken invariants in long runs | not run | none in 14 nations x 12 years so far (see section 6) |
| Console errors in ~3 hours of play | 0 | 0 |
| A boom ever seen | no | no |
| A crisis survived | no | no |

Verdict: stable and controllable; **not yet fun**, because the middle of every run is waiting, the economy gives the player nothing to win, and the world's failure modes (collapse, revolt) arrive without an answer.

## 2. The levers, in the order I would pull them

### A. Give the economy a story the player can win (highest value)
Evidence: India peaceful, 2.9 years: treasury $165B to $76B, balance -$10B a month, growth -0.6%, prosperity 23, voted out. India at war: coup at 1.7 years. USA: five quiet years, GDP +24%, nothing to decide. The boom decision (`export-boom`) never came up for India in 2.9 years.
- Make the first two years rewarding: halve build and research times before year 2 (solar farm 284 days, refinery 948 days now), and make the first three buildings visibly pay back within a year (the player needs a "that worked" moment inside ten minutes).
- Fix the structural deficit: India opens at -3.9% of GDP after the tax change; a government should be able to reach balance with two dial moves. Add a "balance the budget" decision when debt service passes 15% of revenue (IMF programme, tax rise, cut) instead of letting the treasury drain 3% a month for five years.
- Make booms the default reward for good play: when a player builds three economic zones in a cluster (`economicZones`), grant an automatic boost (`store/boosts.ts`) and a notice "an industrial belt is forming".
- Show what moves GDP and the balance (one sentence in the Nation drawer: "growth -0.6%: war scar, 55 revolts, high debt service").

### B. Make the war a loop, not an event
Done this session (`b987bc2`): a combined assault (`store/assault.ts`: every brigade timed to arrive on one day), an occupation already under way goes on through the fighting when the attackers are three to one (`COMBAT.overwhelm`), `attackOptions(unitId)` for any unit card. Measured: 8 brigades take a district in 5 to 12 days (they took nothing in 60 before).
Still to do:
- Cost of war must end with the war: India at war paid $23B a month; the peace table sat in RATIFICATION from March to August while the bill ran. Stop war spending at the ceasefire; ratification should take weeks.
- The screens must show the odds before the player commits (`assaultPlan`), a box-select for brigades, and clickable squadrons and fleets (P-067).
- AI wars between nations with no common border (Saudi Arabia against Iran) still have no events for months; give them a missile and air phase with named strikes.
- Make victory matter: ceded districts, reparations, a victory notice that changes the map and the legacy score.

### C. A decision every few weeks that is yours
Evidence: 18 decisions in a year for India, but they repeat (summit and "aid with strings" return every month) and the USA got almost none in five years.
- Per-nation decision pools: rich democracies (budget, Fed, protests, a summit that changes a treaty), poor states (food, debt, a foreign plant), fragile states (coup rumour, a militia), great powers (an ally asks for troops).
- Never offer the same template twice in 120 days; cap at one decision per fortnight so the Inbox never reads like a to-do list.
- Fold world noise: "X moves against Iran - Impose Sanctions" and "X entrenches its autonomy" should be one line per day with a count.

### D. A change of government is a new game phase, not an ending
Done this session (`2ad6991`): coups and lost elections no longer end the game; only conquest does (`store/reign.ts`: `useReign.past`, new baseline, treaties lapse, ministers replaced). The USA played on after losing in 2028.
Still to do: a banner and a "new government" card (who, what changed, which treaties lapsed), a rival to run against, and a fix for the chronicle name ("Revolution of 1952" for a 2028 election).

### E. The world must not rot
Found by the long runs: in a 12-year idle run a coup in Iran made all 217 of its provinces secede for good, and by year twelve about 1,400 provinces (a tenth of the world) were in permanent revolt because only the player could end an insurgency. Fixed (`recoverBreakaways`, monthly, AI governments end a revolt once the unrest has eased; check "world stability"). Still to do: failed states should be able to be rescued (aid, intervention), and a conquered player nation should continue as an exile or a rebel (today the game ends).

### F. Say what things are
From the newcomer passes: label the top-bar figures (the heart and the scales); one population figure everywhere; Treaties must count bloc partners (`treatyCountOf`); the clock must pause behind a dialog; keep the speed buttons where they are when the nation name is long. All pinned (P-062, P-066).

### G. Goals
The first-hour checklist works; after it there is no "what now". Add three rotating objectives per nation type visible in the Nation drawer (`store/objectives.ts` exists): "double the treasury in two years", "take the capital zone of X", "get a treaty with three neighbours", each paying a boost or a decision.

## 3. Attacking, concretely
- Land: select brigades (box or shift), click an enemy-held district, read "8 brigades: fair, expect losses", confirm; they march timed to arrive together. Artillery shells the district first.
- Air: squadrons sit on the map at their bases; click one, `attackOptions` lists strikes with the forecast (percent destroyed, aircraft lost, defences).
- Sea: fleets sit on their sea cells; click one, "Engage fleet" for each seen enemy group with the odds, then Move.
- Everything needs one reference screen for "what can I attack and how will it go": that is `attackOptions` (rules side done, P-067 asks for the screen).

## 4. What is measured and how to repeat it
- `node --expose-gc scripts/check.mjs` (1,640+ checks; the full run is about 17 minutes on a quiet machine).
- `LONGRUN=IND,USA,... YEARS=12 node --expose-gc scripts/check.mjs --only longrun` plays each nation for years on autopilot (default decisions, alternate first and last option) and fails on any exception, non-finite figure, out-of-range unit, bad province or nation. It prints years, frame cost, GDP, treasury, wars, units, decisions and past reigns.
- `PROBE=1 ... --only "probe:"` sections print what a question needs (fiscal position, why economies shrink, breakaways by nation).
- On screen: `docs/reports/playtest*.pdf`; builders `docs/reports/playtest*-build.mjs`.

## 5. Next five steps (my recommendation)
1. Early-game pay-back: shorter first builds, an automatic first boom, balance-the-budget decision (A).
2. War cost ends with the war; ratification in weeks (B).
3. Decision pools per nation type and no repeats (C).
4. The screens for attacking (P-067) and for the new government (P-065).
5. Play three more long campaigns on screen after 1 to 4 and compare.

## 6. Long-run results
See the table appended by the last run (section below, kept current).

### Long-run table (33 nations x 12 years each, autopilot: the player takes the first or last option of every decision)
Nations: USA CHN RUS IND BRA DEU JPN GBR FRA TUR IRN SAU ISR PAK NGA(not run) EGY(not run) ETH MEX IDN KOR UKR POL ARG ZAF SYR PRK VEN AFG EST CHE SGP CUB MMR COD HTI.
- **Exceptions: 0. Broken invariants (non-finite money, unit strength outside 0..1, units in provinces that do not exist, wars with nations that do not exist, duplicate unit ids, scar out of range): 0.**
- Frame cost per game-day (headless, one thread, loaded machine): mean 6 to 9 ms, p95 11 to 23 ms, worst 103 to 179 ms (Iran, 2,559 units: mean 16.6 ms).
- Government changes: 0 to 3 per nation in 12 years (a lost election or a coup every four years on autopilot); none ended a game any more.
- Conquest of the player's nation in 12 years on autopilot: IRN, PAK, SYR, VEN, AFG (weak or isolated states), none of the great powers.
- Every run ends with one war still going (Saudi Arabia against Iran): an AI war that never ends and has no events: item B above.
- GDP after 12 years, selected: USA +35%, JPN, DEU, KOR, IDN growing; CHN -20% and RUS -22% on autopilot because an "answer in kind" at the frontier led to a war and sanctions (scar 0.55); an idle China grows to $26T. It is a consequence of play, not a fault, but it shows a war can cost half a nation's output, and that nothing offers the player a way back.

### Bugs found by the long runs, and what happened
1. **Permanent mass revolt** (found, fixed): a coup in Iran made all 217 provinces secede for good; by year twelve about 1,400 provinces were in revolt because only the player could end an insurgency. Fix: `recoverBreakaways` (monthly, AI governments end a revolt once the unrest has eased). Check "world stability".
2. **Boost stacking** (found, fixed): the "foreign plant" decision could stack six +0.6% growth boosts. It now offers at most two at once.
3. **Occupation clock stalled by a trickle of defenders** (found in play test 3, fixed): 8 to 23 brigades stood in a district with one defender while the clock stopped every day a reinforcement arrived. Fix: `COMBAT.overwhelm`.
4. **Piecemeal attacks** (found in play test 3, fixed): brigades ordered one by one walk in alone, lose half their strength and fall back. Fix: `launchAssault` (arrive on one day) and `assaultPlan` (odds).
5. **Fixed (1ba0e71):** the war's drag on the economy now stops when a ceasefire holds (ratification takes 14 days, not 30); an AI war whose line has not moved for 18 months ends in talks (stalemate); `store/relief.ts` (`reliefOption`/`sendRelief`) lets the player rescue a state in revolt (1.5% of the treasury ends its weakest revolts and buys goodwill; screens must add the button); chronicle names use the campaign year and say Election/Coup/Revolution correctly.
6. **Open, not fixed:** a conquered player still ends the game; no boom path for developing nations; research times not shortened; repeated decisions for some nations.

## 7. Progress: item 1, an economy you can win (2026-12-18)
Checks: `economy you can win:` in `scripts/check/run.ts` (5 checks, 20 assertions). Measured, India, peaceful, 3 years, same seed:

| | Before | After |
|---|---|---|
| Treasury after 3 years | $165B to $76B in 2.9 years (play test; balance -3.9% of GDP) | $152B to $144B (balance +1.0% to +1.8%) |
| Budget decision | none | "The treasury is bleeding" (`balance-budget`) in the first month: debt service over 15% of revenue and a deficit; options tax / cut welfare / both / IMF. Two dial moves take India from -3.9% to +0.8% of GDP |
| Boom decision | never seen in 2.9 years | `export-boom` offered by month 2 and again after it ends (a running foreign plant no longer blocks it) |
| Boom visible to voters | no: boosts moved output but not the growth the regime reads | yes (`boostRate`): a +2.5 boom is +10 legitimacy |
| Election in July 2028 | lost (legitimacy 38 against a bar of 46) | held |
| First buildings | revenue gain unseen | market $25M, skyline $563M, airport $422M each pay back in under 0.1 year of revenue; the "ready" notice says "adds at least $X to the treasury a year" |
| Industrial belt | none | each new cluster of three developed zones earns +1 point of growth for 3 years and the notice "An industrial belt is forming" |
| Nation drawer | growth figure only | one sentence: "Growth +2.3%: high debt service. Budget in deficit by 3.9% of output." (`store/growthWhy.ts`) |

Also: an "The vote is coming" decision (spend on the voters / giveaway budget / stand) in the last 240 days before polling; nothing is offered twice inside 120 days; the player's decision history is kept apart from the AI's (it was pushed out within months); `bubble` fires once per boom (it repeated every 120 days).
Honest note: the three-year check plays the economy decisions sensibly (`both`, `drive`, `spend`). Taking every default still loses the 2028 election: voters' anger (clout militancy about 27) costs about 10 points, and the tax and welfare moves do not lower it.

## 8. Progress: item 2, a decision that is yours (2026-12-18)
Check: `decisions that are yours:` (13 assertions). Measured over three years of fortnightly ticks:

| | Before | After |
|---|---|---|
| Repeats | the same template every ~6 fortnights (India: summit, aid-strings, border-incident in a loop) | shortest gap between two of the same template: 126 days (rule: 120); history kept apart from the AI's |
| Per fortnight | at most one | at most one (checked) |
| Pools (`kindsOf`: great, rich, poor, fragile) | one pool for all | USA great+rich: 11 kinds of question, 47 decisions (pension reform, ally asks, summit); India great+poor: 13 kinds, 57 (farm credit, ally asks, budget); Syria poor: 7 kinds, 31; Switzerland rich: 8 kinds, 45 |
| Not offered to the wrong state | n/a | USA never gets farm credit or a militia; Switzerland never gets spy offers or an ally's request |
| World noise | one toast per move ("X moves against Iran...") | one line per day: "World desk: 5 moves today" (`WORLD_DESK` in `notificationStore.ts`) |

New templates: `pension-reform` (rich), `harvest-fund` (poor, fragile), `militia-offer` (fragile), `ally-asks` (great). Half the time a state's own questions go first. Not done: fragile states have only two or three of their own questions; AI nations still draw from the whole list. Full suite not re-run for this item (targeted: decisions, dilemma, economy checks pass).

## 9. Progress: item 3, a change of government is a new phase (2026-12-18)
Check: `new government:` (7 assertions). Screenshot (Switzerland, coup injected on day 0): yellow banner "NEW GOVERNMENT · Konrad Becker · day 0" under the top bar for 60 days, and once a card: who leads, what changed (dial moves, replaced ministers), treaties that lapsed (first 6, then "and N more"), the rival ("Margit Wolf, leader of the opposition") and the date of the next vote. The clock pauses behind the card; "Take office" closes it (`features/state/NewGovernment.tsx`, `store/newGovernment.ts`; the card id is the transition id plus its date, so an old campaign never hides a new one).
Chronicle: already dated from the campaign start; the check now enforces "Election of 2028" for an election at 22,000 hours and no 195x name.
Gaps closed (same day): the banner and card show the polls ("polls 75% to Wolf's 25%"); a `rival-challenge` decision (debate / dig up their past / rise above it, a growth boost the voters see) comes up within months of a change while a vote is ahead; a coup or lost election now replaces the head of state (it used to keep the same person). Screenshot of the election card taken. Poll is the incumbent's weighted vote share from `forecast`, so a calm state reads very high (Switzerland 75%).

## 10. Progress: item 4, goals after the checklist (2026-12-18)
Check: `objectives: three rotating ambitions...` (14 assertions). Screenshot (Switzerland, after a month on the live clock): Nation drawer, "Objectives": three goals with a progress bar, years left and what each pays.
- The player always holds three (`auto`, dropped for free): drawn monthly from a pool per kind of state (`FOR` in `store/objectives.ts`: rich, poor, fragile, great), never one already met, none repeated inside two years; a lapsed or failed goal rotates out.
- New goals: double the treasury in two years (`treasury2x`), treaties with three neighbours (`neighbours`, counts land-border states), take the enemy capital (`capital`, only offered at war). Finishing them (and grow, modern, food) also pays a growth boost the voters see (`BOOST`).
- Measured: USA gets treasury / power abroad / grow; India power abroad / web of friends / modernise; Syria treasury / peace / grow; Switzerland web of friends / neighbours / respect. Doubling the treasury completes it and adds +0.8 points of growth for 2 years; three neighbour treaties take progress 0 to 1; holding Pakistan's capital completes "take the enemy capital".
- Not done: "take the capital zone of X" is at province level, not zone level; no decision reward (boosts only); the Decisions tab still lists the manual offers.

## 11. Progress: item 5, war screens (2026-12-18)
Check: `war screens:` (11 assertions). No live screenshot: the map session's uncommitted world data is a version ahead of the game ("World data is version 4, the game expects 5"), so the game would not load in the browser this session. The logic is tested headless; the screens need a look once the map data is back.
- **Odds before committing (P-067).** The unit card has an "Attack" section for every unit (`features/units/AttackSection.tsx`): one button per `attackOptions` entry, coloured by odds (good / even / poor / hopeless), a click shows the forecast and Confirm / Cancel; Confirm runs `launchOption` (assault, strike with its target kind, shell, raid, engage fleet). Squadrons and fleets already had markers, so they are clickable and now have strikes and "engage" on their card.
- **Box-select.** Hold Shift and drag a box on the map (`features/units/BoxSelect.tsx`, `store/boxSelect.ts`): our brigades whose markers fall inside become a group; the right card is `GroupCard`: "Assault an enemy district...", click the district, read the verdict and numbers ("fair, 8 brigades (12.4) against 9.1"), Confirm sends them to arrive on one day. Check: a box dragged from lower right to upper left picks two of three brigades, not the one outside or the enemy's.
- **Peace table.** `store/peaceOutlook.ts`, shown in the Army drawer through ceasefire, framework and ratification: "We would take 23 districts (Southeast Tharparkar, ...) and receive $18.4bn. Legacy about +2." or "We would give up 69 districts ... and pay $167.9bn. Legacy about -5." Wars won now add to the legacy score (standing +5 each, capped 15) and lost ones subtract (-8 each, capped 20).
- Not done: the group card cannot yet order a plain move for the whole group; no strike/shell for a group; box-select is not shown on a touch screen; no screenshot (above).

## 12. Progress: item 6, say what things are, and item 5's gaps closed (2026-12-18)
Checks: `say what things are:` (7) and `war screens:` (17 in all). Seen on screen (India, 1 Jan 2026, from a clean checkout of HEAD because the working tree's map data was mid-rebuild):
- **Top bar:** each figure carries a word: TREASURY ($250.00B, -$9.32B/mo), PEOPLE (1.4B), TROOPS (1.5M), STABILITY (60). The nation name has a fixed width (`w-36`), so the speed buttons do not move for a long or short name.
- **One population figure:** the Nation drawer reads `populationNow` like the top bar; **Treaties** reads `treatyCountOf` (Estonia: bound by treaty or bloc, not the old raw count).
- **The clock waits behind a dialog:** every `Modal` is a dialog; `DialogPause` pauses when one opens and returns to the speed it had when the last closes. On screen: clock on Fast, Chronicle opened, pause lit; closed, Fast lit again.
- **Item 5, seen:** the unit card's Attack section lists options with odds ("Assault Southeast Thatta · poor odds"), a click shows the forecast ("Too few: they will be thrown back...") with Confirm and Cancel. Box-select: the Group card ("3 brigades", Assault, Move together, Shell) and "Hyderabad: good odds. 3 brigades (17.6) against 1.6. 3 brigades should take it in about 10 days." Confirm sends them ("3 brigades assault Hyderabad"). The peace table in the Army drawer: "We would take 23 districts (...) and receive $18.4bn. Legacy about +2."
- **Item 5, closed:** the group card now has Move together and Shell (guns in the group; `store/groupOrders.ts`); a won war adds 5 to standing, two lost wars take 16 (check `LEGACYWAR`).
- Caveats: the automation tool cannot send Shift with a drag, so the box was sent as synthetic Shift pointer events on the same canvas; a real Shift-drag is untested by hand. The peace table was forced to the framework stage with a front of +80 to show the line. Plain-move and shell results from the group card are tested headless, not clicked.

## 13. Gaps closed (2026-12-18)
Check: `gaps:` (6 assertions), plus the earlier checks re-run (decisions, new government, economy, war screens, objectives, dilemma all pass).
- **"Ready" notice told the truth:** it now counts trade as the ledger does (extra output at the tax rate, extra trade in full): "Adds about $1.47B to output and $4.70B to the treasury a year" for a $25M market, within 20% of the measured ledger gain (it said $297M before).
- **Fragile states** have `arms-smuggling` and `mutiny-pay` besides the militia offer and coup rumour: in a three-year run a fragile state is asked at least two of its own. AI nations now draw from their own pool too (first fitting template), not the whole list.
- **The rival keeps campaigning:** `rival-rally` follows the challenge; letting the rally happen, or rising above the challenge, now costs growth the voters feel (`Rival momentum`), so ignoring him is a choice with a price.
- **A decision as a reward:** finishing an ambition brings `ambition-dividend` (invest it / give it back in tax / bank it) within 45 days.
- **Groups can raid:** "Raid..." on the Group card (`raidGroup`); every brigade answers.
- Still open: "take the capital zone" is at province level (zone data not wired into objectives); the Decisions tab still lists manual objective offers; polls read very high for calm states; real Shift-drag by hand, group Move/Shell/Raid clicked on screen, and an all-defaults India run are untested; the full suite has not been run on this final code.

## 14. Part A1 (DARTH_PROMPT_2): the degenerate-strategy bots (2026-12-18)
Instrument: `scripts/check/bots.ts` (13 bots: balanced, military, econ, turtle, taxmax, spendmax, debtmax, treaty, buildloop, tradeloop, savescum, cycling, capture) and `playBot` in `scripts/check/run.ts`. Each plays the player's nation through the same store functions a human's buttons call; the seed is `PEOPLE.seed` (the world hash), there is no other randomness.
Run: `BOTS=all NATIONS=USA,CHE,ETH,HTI SEEDS=1,2 YEARS=10 node --expose-gc scripts/check.mjs --only "bots: degenerate"` (about 40 minutes for two nations; `BOT {json}` per run and a `BOTWINS` line). Per year it records treasury, debt service share, growth, prosperity, unrest (clout militancy), legitimacy, legacy, provinces held, wars started and won, units, reign end.
**Proof of reproducibility** (check `bots: the harness reproduces itself`, runs always, 17 s): military on Switzerland seed 1 twice and balanced on India seed 1 twice give byte-identical output; seed 2 differs from seed 1; a bot that reloads the campaign every 90 days (`savescum`) runs without error.
Also: the full suite on the code before this slice: 1734/1734 (the speed check passed on a quiet machine).
Results follow when the matrix finishes.

## 15. Part A (DARTH_PROMPT_2): interlock report and first closed exploits (2026-12-18)
Full findings, tables and the ranked open list: `docs/INTERLOCK_REPORT.md`. In short: legacy was blind to the economy (balanced beat a lopsided bot in 9 of 48 cells; now 38 of 48); a rich state could run -$2.4T of treasury unpunished (now borrowed, debt service rises, notice shown); raised-unit upkeep was invisible to the ledger (now a ledger line); parliament refuses wars for democracies but a strong autocracy is untested (next); save/reload is faithful. Checks: `bots: the harness reproduces itself`, `interlock:`. The full suite has not been run on this slice (the owner postponed it until after the improvements); targeted checks pass (economy 57, unit 69, legacy 18, interlock 5).
