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
