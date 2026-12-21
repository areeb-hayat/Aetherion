# Prompt for claude-darth: the development and economy dictionary

Paste this whole file into the claude-darth session. (You own `src/sim`, `src/store`, `src/config`, ETL and `scripts/check`; the UI session owns `src/ui`, `src/features`, `src/map`. Ask the UI session for screens through a pin in `docs/pinboard/BOARD.md`.)

---

## Before you start

`git fetch` and `git merge --ff-only origin/main`, confirm the dev server on 1420 runs from your checkout, hard-reload the tab. Read `docs/UNIT_SPECS.md` and `codebase/src/config/unitSpecs.ts`: it is the model for what we want here, done for units. Read `docs/DECISIONS_WHILE_AWAY.md` too. Record every decision you take there; do not invent one silently.

## The job

Make **one dictionary of every development**, the way units now have one: a single table, one row per development, every number a modelling choice with realistic order of magnitude, held to rules by a check so no row can quietly break the economy.

"Development" means everything a player or a nation can put in a province or a zone:
- every building in `config/buildings.ts` (transport, power, society, settlement, state, public life, resources, future);
- the six development slots in `config/infrastructure.ts` (infrastructure, industry, fortification, port, airfield, special) with their tiers;
- **the military bases**: army base (academy), air base, naval yard (`config/installations.ts`), plus overseas bases (`config/overseas.ts`) and fortifications;
- the air-defence development that is being built right now in another session (leave a row slot for it; do not touch its files).

## What each row must say

1. **Time to build** in turns (weeks), per tier where it has tiers; what slows it (terrain, price level, research perk). Realistic: a school about a year, a solar farm about a year, a dam 4 to 6 years, a nuclear unit 5 to 7. The owner already found building slow, so the pace factor (`BUILD_PACE`) stays; say what it does to each row.
2. **Cost and upkeep**: money to build, yearly upkeep as a share of cost, and **stock to build and to run** (materials, oil, rare materials, power drawn) where it makes sense.
3. **What it does, several things at once.** A development improves more than one thing. For every row give a number for each of these, zero where it does nothing:
   - province output (GDP) and province trade;
   - **growth rate**: population and economic growth of the province;
   - **employment**: jobs it creates (people, from its size), and what share of the province's workforce that is;
   - **unrest**: points off (or on) the province's unrest, fading how, and what happens when it is damaged or closed;
   - standard of living, legitimacy, security, pollution, power generated or drawn, research points, defence, resource output (the `WORKS_BONUS` kind), and food/oil/metal/rare/ammunition it makes or burns.
   - **Most non-military developments help growth rate, employment and unrest in their province and add to its economy.** Military ones are different: see below.
4. **Where and how many**: terrain bans or requirements, water, minimum population, how many per province or zone (`max`), what it needs (research, another building, power).
5. **Scale**: effects are per province and scale with the people the building serves (`covers`) over the province's people, not flat national points. A hospital for two million people moves a small province a lot and a big one little. State the rule once and keep every row to it.

### Military bases and fortifications (the exception)
These cost money and give jobs and local trade (soldiers spend money, contractors work) but **drain** growth or add unrest in some cases, and their main product is capacity and strength:
- army base: brigades trained at once, recovery speed (units heal three times as fast on a base of their own kind, `config/combat` RECOVERY), housing, local jobs, upkeep, pollution;
- air base: squadron berths, sortie range, runway repair, noise and land taken;
- naval yard: hull berths, repair speed, shipbuilding jobs, harbour effect;
- fortification: defender strength, supply cost, upkeep;
- overseas bases: cost, upkeep, host consent, unrest in the host.
Give each a time to build per level, what level two and above adds, and what it does to the province's economy and mood. A base should be worth having for its economy as well as its guns, and a bad neighbour for unrest when it is overbuilt.

## Rules (these are what "do not break the game" means)

- **The economy must stay calibrated.** Today's world output, tax, growth and unrest figures at year zero must not move by more than a few percent because of the table; the starting developments are already inside them. New effects apply to what is built from now on. Measure the world's totals before and after and put both in your report.
- **No row may be a free lunch.** Over the realistic life of a building, the output it adds must come out in a believable payback (a road or factory pays back in years, a hospital or school in many more, a park or monument never in money but in unrest and legitimacy). Add a check that computes payback per row and bounds it.
- **No row may run away when stacked.** `max` and diminishing returns hold; a check stacks the maximum in one province and proves growth, jobs and unrest stay inside sane bounds (jobs never exceed the province's workforce, unrest never below zero, growth within the historical band).
- **Unrest and employment must be real mechanics,** not labels: the province's unrest, its employment and its growth rate must move when the building finishes, fade as stated, and reverse when it is pillaged, bombed or closed. Show the check that proves each moves.
- Keep the **plain words** rule: every effect the player sees is in plain business language, never a column name.
- Keep game-day cost bounded: the performance checks already fail on the day's p95; do not add to them. A province-level pass must not scan every province every day.
- Existing checks stay green except the known performance ones. Add checks for each rule above in `scripts/check/run.ts`.

## What to deliver

1. `config/developments.ts` (or the existing building config extended): the dictionary, one row per development, readable, with a short header explaining every column the way `config/unitSpecs.ts` does. Retire nothing without the owner's say-so.
2. The sim and store changes that make growth rate, employment and unrest respond to it, wired once, from the table.
3. `docs/DEVELOPMENT_SPECS.md`: the same table as readable markdown, generated from the config, plus the rules.
4. Checks as above, and the before/after world totals.
5. A pin for the UI session listing what screens need (the build menu line for each development, the province card's growth, jobs and unrest lines, the base cards) in plain words, no code.
6. A short report in `docs/PLAYTEST_LOG.md`: what you changed, the numbers, anything you had to decide, anything the owner should rule on. Brief, in bullets.

Commit as the owner, no co-author trailer. Fetch, merge `origin/main`, then `git push origin HEAD:main`. Never force. Never push `*.log`, `graphify-out/` or `codebase/vite.local.config.ts`.
