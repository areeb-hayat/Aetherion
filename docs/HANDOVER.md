# Daisy Doctrine: handover (start here)

Any Claude can take over from this file. Last updated 2026-12-31.

**The name is Daisy Doctrine** (owner, 2026-12-24, "for now"). It was called Aetherion. The old name lives on only where a change would cost players their saves (`com.aetherion.game`, the save folder, the storage keys) and in the repository's name. One place holds the shown name: `config/meta.ts`.

## Domination: where it stands (2026-12-31, version 0.13.0)

`docs/SPEC_DOMINATION.md` is built and in `main` (exe 0.13.0 of 2026-12-31), slices 0 to 20, each with its checks (`docs/trace/ALL.md`, last tables). Choices I made without the owner: section 19 there. It wins over every older paper where they differ. New campaigns only.

Where things live:
- **Land:** provinces shaped by rivers and heights, zones of even size (`sim/zones.ts`). A province is taken with its town; health of everything built `config/health.ts`, `hitBuilding` in `store/buildings.ts`.
- **Peoples and faiths:** shares per province `sim/peoples.ts` (leaf, hooks for the layers below), acts, wishes and laws `store/peoples.ts`, figures `config/peoples.ts`. Wanting to leave, votes and vassals: `store/peoplesTurn.ts`, `store/release.ts`, `store/statecraft.ts`.
- **People on the land:** who lives where and who dies `store/census.ts` (`die` is the only way to die), growth and moving `store/provinceLife.ts`, camps `store/camps.ts` (`homeless.lost` in `sim/homeless.ts` tells it who lost a home), requests `store/placeNeeds.ts`.
- **Dams** `store/dams.ts`, **seasons and disasters** `store/disasters.ts`, **nuclear** `store/warheads.ts` and `store/nuclearPath.ts`, **outrage and sanctions** `store/outrage.ts`, **war goals and peace** `store/peaceDesk.ts`, **winning** `store/victories.ts`, **the report after a turn** `store/turnReport.ts`.
- **Research, then design, factory, unit:** `config/research.ts`, `store/research.ts`; the way to one weapon `store/weaponPath.ts`.
- **Screens:** full pages `features/pages/` (opened by `openPage`, `store/pages.ts`), topics `features/hud/Topics.tsx` (opened by `openTopic`), views of the map `config/overlays.ts` with `features/map/ViewLayer.tsx`, the header `features/hud/TopBar.tsx` (three lines, grouped by what a figure is about).

Traps: hooks go into leaf files; every saved store stands in `CAMPAIGN` (`campaignStores.ts`) and in `unitStore.reset()`; no `Math.random()` in the simulation; a memo's key names everything it depends on; the long checks (`real: others 1`, `ai economy`, `soak`) take up to an hour, run them apart.

## 1. What it is, and where it stands
A **turn-based** game of leading one real country on a map of the whole world, one week a turn. Vite, React, TypeScript, Three.js, Zustand, Tailwind, in a Tauri 2 Windows app. Code in `codebase/`, branch `main`.

- **Missile batteries:** a base recruits one from 10 missiles in stock; the launchers are paid for then (`batteryBill` in `store/recruit.ts`).
- **The target is `docs/SPEC_SHIP.md`** (approved by the owner 2026-12-23), **as changed by its section 0** (the owner's word of 2026-12-24 on the look, the market, lakes and units). Together they win over every older paper and the history below.
- **Slices 1 to 16 are built** (version 0.9.0). Reports, speeds and what is not proven: the end of `docs/RUN_LOG.md`. Choices made while the owner was away: `docs/DECISIONS_WHILE_AWAY.md`.
- **The playtest of 2026-12-24** (Pakistan, 52 turns by clicks): `docs/reports/qa-pakistan/LOG.md`. What was fixed: the end of `docs/RUN_LOG.md`; its checks are the ones that begin with "qa:".
- **`docs/SPEC_LIVING_MAP.md` is built** (2026-12-25; its last section says what is left). Real amounts, moods, factories with research and homes, strikes by click, nuclear strikes over several zones, 55,000 zones, defences with levels, buildings that do what their card says.
- **`docs/SPEC_REALISM.md` is built** (2026-12-26 to 27, version 0.10.0, in `main` since 2026-12-27 on the owner's word, new looks approved). What was built and which check proves it: the last table of `docs/trace/ALL.md`. Choices made without the owner: `docs/DECISIONS_WHILE_AWAY.md`. Pictures: `docs/img/realism/`. Old saves do not open (saved rules 38).
  - Where things live: provinces that grow `store/provinceLife.ts`; advice `store/nextSteps.ts`; plans, errors and great moves of the others `store/aiPlans.ts`, `store/greatMoves.ts`; allies `store/allies.ts`; conquered land `store/assimilation.ts`; ways by sea and land `store/ways.ts`; second-hand arms `store/usedMarket.ts`; our own wonder `store/ourWonder.ts`; the film `store/film.ts`.
  - **Speed is a limit in every change.** Work over the whole world is done in small bites (`sim/bits.ts`). A store that is written hundreds of times in one run may add to its own copy (`running` in the same file). Ask `pactsOf` and `laidOn` (`sim/pairIndex.ts`) about one country's pacts and sanctions, never walk the whole table.
- **Version 0.11.0: the owner's long playtest and the way to every weapon** (2026-12-27, in `main` on the owner's word). `docs/SPEC_WORKFLOWS.md`; checks: the last two tables of `docs/trace/ALL.md` (`play: 1` to `13`, `path: 1` to `10`).
  - **War by turns, as in Civilization** (owner): a march walks in at once and a battle sign stands there; it is fought at the end of the turn, on land and at sea. Everything that shoots from afar hits in the same turn, and the next turn brings a report.
  - Where things live: the steps to a weapon `store/weaponPath.ts` and `store/nuclearPath.ts`; who sells and why not `store/weaponSellers.ts` (always the deal desk's own answer); following one `store/pathFollow.ts`; the cards `features/hud/PathCard.tsx`, `PathList.tsx`. A raid and what meets it `sim/airRaid.ts`; strikes on ships `store/seaStrike.ts`; the strike report `store/strikeBook.ts`; ground struck flat `store/groundHurt.ts`; counts of forces `store/forceBook.ts`; the map's filters `store/mapFind.ts`.
  - **Who counts with a secret bomb** is one question, `seenNuclear` in `sim/nuclearChannel.ts`. Never read `programmes` of another country to frighten somebody.
  - **To measure a way as a player would:** `FAIR="KEN:AIR-02,BEL:NUKE::200" node --expose-gc scripts/check.mjs --only "path: fair"` plays a country by the card's buttons alone; `SWEEP=AIR-02,NUKE … "path: sweep"` looks at every country.
  - **Trap:** a module that at load time writes onto something exported by a store in a circle of imports breaks the checks with "reading 'getState'". Put such a hook in a leaf file (`sim/stockChannel.ts`, `sim/nuclearChannel.ts`).
- **Built, in `main` since 2026-12-29 on the owner's word: `docs/SPEC_CLEAR_PLAY.md`** (approved 2026-12-28, version 0.12.0, saved rules 39). **All 16 slices are built** (paid by the turn, repair, resources, buying by order, the trade table and the meeting, Energy and Power, everybody's bases on the map, battles by zone, one attack for all arms, the factory board and recruiting, arms orders, the arms market and names, the work and the marches on the map); then Influence, quarrels and peace, agents, and the guide: section 11 there and the end of `docs/RUN_LOG.md`. **Waits for the owner:** a yes to the icon sheet (`docs/img/clear-play/12-icons.jpg`). Resources, Energy and Power, trade by order only, zone battles, repair, the factory board (`docs/mockups/factory/`), placing units, Influence, the country card, money paid turn by turn with no automatic borrowing, steps before war and the peace path, trade that warms relations, embargoes, work tags and march lines (`docs/mockups/map/`), the trade table (`docs/mockups/trade/`), arms orders and market, unit names, agents. New campaigns only; 0.11.0 is kept for the old saves.
  - **Slice 1, money by the turn:** what waits for money or goods is in `store/works.ts` (rules `config/works.ts`); nothing borrows or starts again by itself. Leaf file: `sim/worksChannel.ts`.
  - **Slice 2, repair:** `store/damage.ts` is the one list of what is broken (buildings, bases, ground); `features/district/Broken.tsx` shows it in all three places.
  - **Slice 3, resources:** `config/ores.ts` is the one table (works, cost, good, money, the one thing only it does); `oreOf(nation, res)` in `sim/oreChannel.ts` is how a rule asks for a bonus. `sureOver` (`store/askOrder.ts`) asks before anything is built over raw ground.
  - **Slices 8 and 9, war by zones:** rules `config/zoneWar.ts`; the fight itself `store/zoneFight.ts` (the odds and the battle ask the same functions, never write a second reckoning); where a brigade stands and what it goes for `store/zonePlace.ts` (`mainZone`, `aimOf`, `standsOn`); a brigade's worth `sim/worth.ts`. The attack being put together: `store/attackFlow.ts` with `features/hud/AttackRow.tsx`. Lost ground: `features/map/HeldZones.tsx`. Damage waits for its picture in `store/hurt.ts`.
  - **Slice 10, factories:** a factory's line is `Line` in `store/plants.ts` (one bar for each design, `order`, `then`); what the board shows `store/factoryBoard.ts`, the board `features/factory/`; where a new unit may stand and the button that places it `store/placing.ts`.
  - **Slice 11, orders and the market:** an order for others `store/armsOrders.ts` (`giveOrder` lends a factory, `plants.ts` `lendTo`/`takeBack` keep its own work aside); its letter `store/orderLetter.ts`; the market `store/usedMarket.ts` with what is saved in `usedState.ts`, the page `features/market/`, opened by `openMarket(tab, pick)` in `store/marketOpen.ts`; names `config/unitNames.ts`.
  - **Slice 12, the map shows the work:** the sign of any thing is asked of `config/signs.ts` (never name an icon for a building, base or unit by hand); the icons are made by `scripts/art/build-icons.mjs`; what is being done `store/workTags.ts`, laid out by `store/warMap.ts` (`layWorks`), drawn by `features/war/WorkTag.tsx`; the march lines `features/war/OrderWays.tsx`.
  - **Slice 13, Influence:** prices and sources in `config/influence.ts`; points in `store/influence.ts` (a leaf), what comes in in `store/influenceIncome.ts`, "How to earn more" in `store/influenceWays.ts`, what others do with theirs in `store/courting.ts`. In the code Standing is still called prestige; no text for the player says that word.
  - **Slice 14, quarrels and peace:** every figure in `config/quarrel.ts`; what is saved in `store/quarrelState.ts` (a leaf). `store/quarrel.ts`: `stir` (a deed), `pressOn` (a government goes a step on), `warOpen` (may it attack), `calm`. No code may start a war for another country without asking `warOpen`. The five steps to friendship `store/peacePath.ts`, warmth from trade `store/tradeBond.ts`, what an embargo ends `store/embargo.ts` (`atStake` is the list shown and the list ended). Screens: `features/meeting/Quarrel.tsx`. To see why nobody fights: `QTRACE=TUR YEARS=6 node --expose-gc scripts/check.mjs --only "quarrel trace"`; to count wars: `WARCOUNT=PAK,IND YEARS=15 ... --only "war count"`.
  - **Slice 15, agents:** figures in `config/agents.ts`; what is saved in `store/agentState.ts` (a leaf), costs in `store/agentCost.ts` (a leaf, the budget asks it), the rest in `store/agents.ts` (`dossier` is what a level tells, `caught`, `aiNets`, `watchers`). `sim/agentChannel.ts` lets the sims ask for a level. Any new act by agents asks `AGENTS.needs`. Screen `features/meeting/Agents.tsx`; Guard and prison in `features/state/SecurityTab.tsx`.
  - **Slice 16, the way out of a no:** any refusal shown to the player goes through `<Cure>` (`ui/Cure.tsx`, answers in `store/cure.ts`); a new reason needs a line there, and `cure: 1` finds the ones without. First steps and lessons: `config/start.ts`, `store/firstSteps.ts`.
  - **A whole campaign by clicks:** `node scripts/play/campaign.mjs Pakistan 781` plays in the open game window (`APP_PORT`, `APP_URL`, `SHOTS` say where); `continue` as third word goes on from the newest save, `again` in the game as it lies open. What led nowhere is in `campaign-bad.json`.
  - **Version 0.12.0 is built** and lies as `Daisy Doctrine.exe` in the main folder. Saves of 0.11.0 do not open in it (the owner's choice: start fresh); `release/0.11.0` still opens them.
  - **The whole suite passes** on it: 9,375 checks. Two whole games were played by clicks to an ending (`docs/RUN_LOG.md`, last chapter).
  - **Speed after it:** a quiet turn 0.98 s to watch, a turn in a world war about 2.2 s, just inside its limit. Measure with nothing else running.
  - **Probing the running game:** after an edit, a plain `import()` gives a second copy of a module; take the copy the page already loaded.
- **Landmarks, wonders and captured ground** (2026-12-26, in `main` on the owner's word): 186 landmarks and 39 natural wonders (`config/landmarks.ts`; gallery at `?landmarks`). Who earns anything on the ground is one question, `earnerOf(pid, zone)` in `store/zoneHold.ts`: new income goes through it.
- **Developments by kind:** ask `sitesCoded(code)` (`store/buildings.ts`), never walk through all of them: there are 17,000. What a building does besides money and mood is in `config/buildingWork.ts`.
- **The living map is in the game** (the owner's word, 2026-12-25; every piece approved on the mock-up page 2026-12-24): zoomed in, the map becomes 3D ground with cities, works, bases, roads, units and strikes. How it hangs together, tools and traps: `docs/LIVING_MAP_WIRING.md`. **When the zones change, run `scripts/art/bake-ground.mjs` in the same change.** A new 3D piece is still shown to the owner first.
- **The header looks one turn ahead**, for money (`store/nextTurn.ts`) and goods (`stockView`). Anything new that moves money or goods must be counted there; "qa: what the header promised is what the turn did" holds it.
- What friends get: `release/` (made by `pnpm release`; never published by us). The one-page guide: `docs/guide.html`.

## 1b. How it looks (the owner's word, latest first)
- **The opening is a film** (`features/menu/opening.ts`, `index.html`, `public/film/`). It goes round without a seam: the daisy alone in the wind, one petal, all the petals, up into the sky with the last one (no cloud or fade over the picture: the owner saw a cut there), the missile, the blast (torn and uneven, **not a mushroom, not a round ball**; near houses are torn away, farther towers are pushed over, the farthest sway and lose their glass), then one flight over the golden dust behind a petal until daisies stand up out of it. **No blank picture may ever hide a change of place.** Any key ends it: the wind dies down, the camera draws back, the menu comes in. **Nothing about it may be sudden.**
- **The home screen:** the menu at the left, the name at the right under one complete daisy. **No animation and no globe** on it, but for its one entrance.
- The film is made by `codebase/scripts/art/film-scenes.cjs` (with `film-blast.js`, the blast and the town, and `film-way.js`, the way back) from the branding film's scenes (branch `claude/branding-13eb5c`, `docs/branding/films`). How is written at its top. It differs from the branding film on purpose.
- **Textured paper and neo-brutalism are the identity of the game** (owner, 2026-12-24): ink outlines, hard shadows, square corners, one ochre accent. **Serious, never cartoonish.** One light for everything on the screen: day or night (the sun and moon button). Never a dark bar over white cards. Colours: `theme` in `config/tokens.ts`.
- **Signs are one ink, one family** (`ui/icons/art.ts`). Units and works on the map are dark cuts with a paper edge; natural goods stand on a small paper plate. No coloured toys, no stickers.
- **The map table** (the owner's pick of four designs, 2026-12-25; in main on the owner's word):
  - Top left: money and the other values, and under them ALL goods, always (`TopBar.tsx`). Top right: End turn, and under it undo, orders, search, light, menu (`TurnCorner.tsx`).
  - Bottom left: a table with the small map and the four views (`Table.tsx`). What is picked, asked or waiting is laid on it as sheets (`rows.tsx`); with nothing on it, it is only as wide as map and views. **Its height never changes** (`size.bar`).
  - **Decisions are not made on the table.** A letter opens over the whole screen (`features/theatre/`), out of the note that was clicked: who says it, the paper with its answers, and photographs of the places it speaks of (`photos.ts` flies the map's own camera there while the paper covers it). Few buttons: only real answers.
  - What a click opens in full is still at the right (`Dock.tsx`). The ministers are the paper figures of `CharacterRenderer`: realistic ones and redrawn ones were both turned down.
- **Towns follow the people and wealth of their province** (owner, 2026-12-26). Wealth and people: `src/store/townLife.ts`. Great cities over several zones: `src/features/living/world/spill.ts`. Only approved pieces, mixed; nothing here changes a figure of the game.
- **Units on the move have a thin line through the zones they cross** (owner, 2026-12-26: the huge white arrows were ugly and did not match). Solid this week, dashed later, a stitch per zone, the weeks to go at the end; the marker walks on it. `store/marchWays.ts` reckons the way, `orderWays` in `store/warMap.ts` gathers the orders, `features/war/OrderWays.tsx` draws them. Of an enemy only the next province is shown.
- **The land keeps the colours of its ground at every height**, cut in steps, one sun and one shadow (`config/mapLook.ts`, `map/land/Steps.ts`); the country's colour runs along its borders. The small map is the same land.
- **Zones are one solid colour by their ground**, on our own stepped terrain. No painted or photographed ground.
- **Buttons side by side share one width, height and gap.** Tabs stand in an even grid.
- A two-row bar at the top. The second row is parted in **Natural** and **Made**. A click on a good asks the map: places that make it are lit, places that could are dimmer, all the rest is grey.
- A picture before a word: a country has its flag, an act its sign, an amount a bar. The checks "pictures: 1" to "6" hold this.
- Inter for all text.

## 1c. How to work on it
- Checks, from `codebase/`: `node_modules/.bin/tsc --noEmit -p .`; one part: `node --expose-gc scripts/check.mjs --only "ship:|start:"` (parts of names, no patterns); everything: `sh scripts/full.sh 6 quick` (10 minutes); speed, alone on a quiet computer: `node --expose-gc scripts/check.mjs --timing` (6 minutes). Do not edit `src` while everything runs: some checks read it.
- The desktop app beside the owner's own, with saves of its own: `sh scripts/play/app.sh [exe]`. Drive it by real clicks: `scripts/play/d.mjs`, `start.mjs` (a first campaign), `measure.mjs` (speed, also in the finished game), `pan.mjs`.
- Files in `public/` that only tools read stay out of the build: `scripts/unshipped.mjs`.
- An update must keep the identifier `com.aetherion.game`: the saves live under it.

## 2. How the owner works
- Answers: brief, ADHD-friendly, lead with the result, plain words.
- Ask when a request can really mean two things. Never invent a decision.
- Show real screenshots from the running game for anything visual. Never claim unverified.
- At most 2 sub-sessions at once. Keep pushing to GitHub.
- Never commit `full*.log`, `graphify-out/`, `codebase/vite.local.config.ts`. No personal details in outside requests.

---

# History

**Written before the ship spec. Where it differs from the above, the above wins** (it calls the game real-time in places, speaks of screens that are gone, and of an older look).

## Run 6 (claude-darth, unattended, 2026-12-21): where the build stands
Read `docs/RUN_LOG.md` first (per-slice reports, numbers, decisions, Unfinished list) and `docs/BUILD_PLAN.md` (status table). Done and pushed with the full suite green: S0 performance (perf harness `node scripts/perf.mjs <label>`, figures in `docs/perf`), E2 (one build pace, slots by price, zone tax), E1 (AI treasuries, `store/aiTreasury`), D1 combat dictionary (`config/combatDictionary.ts`, `docs/COMBAT_DICTIONARY.md`, `node scripts/combat-dict.mjs`), S1 (`sim/luck.ts`, `sim/competence.ts`, `store/warLedger.ts`, unit state), D6 difficulty (`config/difficulty.ts`). S2 is partial: the pure movement and supply rules exist (`sim/zoneMove.ts`) but the engine still moves by province distance. Not started: S3 to S13, D2 to D5, A1 to A6, S7b, S7c. Trace lists per slice are in `docs/trace/`. Saves carry `SAVES.rulesVersion` (now 4); each slice that changes what a save holds bumps it.

**Siege session (2026-12-22): S0 to S10, S7b, S7c, D1 to D6, A1 to A6 and S11 to S13 are done: every slice of the plan.** S1 to S3 were reviewed and corrected, S4 (sieges) built: `docs/RUN_LOG.md`, last two sections. This replaces the paragraph above where they differ. S5 (air) is in `docs/trace/S5.md`. S6 (the sea: blockades by share, straits, convoys, landings, drops) is in `docs/trace/S6.md`. S7 (diplomacy: goodwill and trust, treaty terms, reasons for war, ultimatums, the peace table, hosts, calls on friends, coalitions) is in `docs/trace/S7.md`; its numbers are `docs/DIPLOMACY_DICTIONARY.md`, written by `node scripts/combat-dict.mjs`. S7c (the deal desk: bundles both ways, closeness, counters, loans both ways, orders for units, licences and joint research, promises) is in `docs/trace/S7c.md`; its numbers are `docs/DEALS_DICTIONARY.md`. S7b (leased bases: one zone for a rent and a term, notice to leave, and moving units to any base of ours) is in `docs/trace/S7b.md`; what every layer reads is `sim/leaseChannel.ts`. S8 (trade: routes through straits and canals, blockades that cut trade by their share for every country, sanctions by kind of goods, arms bans, closed borders, smugglers, raiders, dependence) is in `docs/trace/S8.md`; its numbers are `config/tradeRules.ts`. S9 (exercises, joint exercises, six national doctrines, generals who win, die and are sacked) is in `docs/trace/S9.md`; `store/training.ts` keeps it, `sim/commandChannel.ts` is what the fights read. S10 (a report for every battle of ours on land and at sea, one account a turn, one card for each kind of news) is in `docs/trace/S10.md`; a new notice needs a `kind` (`config/notices.ts`) and, if the words do not show it is ours, `about`; money spent needs a cause (`spendTreasury(amount, cause)`). A1 (steel, aluminium, electronics and explosives, and the four works that make them) is in `docs/trace/A1.md`; its numbers are `config/armsDictionary.ts`. A2 (missiles by type, the missile plant, silos that fire) is in `docs/trace/A2.md`; plants are `store/plants.ts`, silos `store/silos.ts`, and the page of numbers is `docs/ARMS_DICTIONARY.md`. A3 (aircraft made one by one in a plant, recruited with one button) is in `docs/trace/A3.md`. A4 (the arms market: weapons bought new and built for others, used units sold) is in `docs/trace/A4.md`; the orders are `store/armsOrders.ts`, the talking is the deal desk. A5 (warships, tanks and guns out of shipyards and vehicle plants, infantry weapons out of an arms plant; only militia and rifle brigades are raised for money alone) is in `docs/trace/A5.md`. A6 (age and wear, the question what to do with old units, the others' plants and research) is in `docs/trace/A6.md`. S11 (how the other countries think: temperament, friendly and hostile acts, three answers for us, campaigns, sieges, blockades, landings and the air) is in `docs/trace/S11.md`; its numbers are `config/aiDictionary.ts`. S12 (regions and ministers, land we took, people for war, war factories, front commanders, standing orders, the goal, the advisor) is in `docs/trace/S12.md`; its numbers are `config/govern.ts`, and `docs/SPEC_WAR_ECONOMY.md` says how war and the economy meet. A new store of the campaign must be added to `store/campaignStores.ts`. S13 (the interface: four lenses, one card, the advisor, one way to give an order, undo, search) is in `docs/trace/S13.md`; its layout is `config/hud.ts`, every order goes through `store/askOrder.ts`, and `scripts/check/hudChecks.ts` draws the real cards and reads them. The old drawers, rail, top bar and ring are deleted. Save rules version 24. Next: the final pass (section 4 of `docs/DARTH_PROMPT_6.md`). The whole suite is `sh scripts/full.sh` (from `codebase/`): sections shared out among workers, then the timing sections alone. `node scripts/totals.mjs [tree]` prints the world's books after a quiet campaign.

**The final pass is done (2026-12-23).** `docs/trace/ALL.md` lists every requirement of the war, arms and HUD specs and of the ship report with its slice and its check; the check "late: 8" keeps that page true. New in it: saboteurs (`store/sabotage.ts`), what a government tells its people (`store/manpower.ts`), asylum and handing back (`store/refugees.ts`), crimes against civilians (`store/warfare.ts`), a deal in the advisor's line (`store/advisor.ts`). Checks: `scripts/check/lateChecks.ts` ("late: 1" to "late: 9") and eleven scripted playtests, `scripts/check/playtests.ts` ("play: ..."); `PLAY_LOGS=1` writes what happened in them to `docs/trace/plays/`. Save rules version 25. Nothing of the plan is left to build; what waits for the owner is at the end of `docs/RUN_LOG.md`.

## 1. What it is
Real-time geopolitical grand strategy on a 3D globe. Vite + React + TS + Three.js + Zustand + Tailwind, Tauri desktop. Code in `codebase/`. Main branch `main`.
Design: `docs/aetherion.md` (game), `codebase/WAR_MODEL.md` (sim), `docs/DESIGN.md` (UI tokens), `docs/PROVINCES_AND_ZONES.md`.

## 3. Art direction (older)
- Neobrutalist cut paper, a bit cartoonish, no exaggeration.
- **Sharp everywhere:** square corners, straight border/coast/river segments, no smoothing, glow, blur or flow animation.
- Map: flat pastel country colours; terrain is **elevation-only** stacked layers in the same colour; no tile art (kept behind `MAP_STYLE` in `config/mapArt.ts`).
- Terrain marks, developments and models show only on zoom-in. Calm, never overwhelming.
- **Map art (2026-12-19, branch `claude/map-art-blend`):** units, developments and towns are 2D icons from game-icons.net (CC BY 3.0, open source), not hand-drawn and not isometric. One view for all: buildings from the front; vehicles, ships and aircraft from the side, facing right. No waves, steam, smoke or other clutter (cut away by the generator). Each is drawn in its own material colour (`config/tokens` `mapArt`: olive land, slate air, haze-grey navy, gold farms, rust mines, teal water...), never the side blue or a country colour; the side shows only as a thin strip under a unit in the legend colour (own green, allied blue, neutral grey, enemy red), gold when picked. Dark outline at one weight, one small hard shadow, no platforms.
  - Generator: `codebase/scripts/art/build-map-icons.mjs` -> `src/features/paper/mapIcons.ts` + `docs/ASSET_MANIFEST.md` (every unit type and place, icon, source, licence). Picks, cuts, turns and the shared warship hull live there. Drawing: `src/features/paper/paper.tsx` (`Icon2D`, `PlaceArt`, `Standee`, `DevGlyph`). Gallery: `?units`.
  - Owner rule (2026-12-19): every UNIT icon is the same side profile facing right, with nothing extra (no waves, bombs, beams). All 32 are our own drawings of real equipment (owner: epic, never toy or cartoon, paper grain like the portraits), in `codebase/scripts/art/unit-art.mjs`; `?units` shows them all.
  - Towns stay population-wise: a city zone is several house icons, more and taller with the province's CITY_TIERS tier, laid out differently per town.
  - Stages: S1 pegged site + crane, S2 lower half + crane, X charred + red cross, R tape + crane, all on the base icon.
  - Pan at close zoom (blocked main-thread time while panning, pane-hidden 30 fps): about 16-18% before, about 6-7% after (overlay is one composited layer, rebuilt at most every 220 ms while moving).
  - Screens: `docs/img/mapart/icons-*.jpg`.
  - Unit counters (2026-12-19): a counter is the standee, its feet on the province's ground point, moved by transform each map frame (no layout). Zoomed out they merge by zoom tier from EVERY stack on our side of the globe and are culled after merging (`UnitMarkers` `seen`); the renderer (`GlobeScene.projectUnits`) no longer trims stacks to the screen. The old wobble had two causes: the merge cells were in degrees while centroids are radians (so everything merged into one counter), and a merged counter's members came and went with the screen edge, so its averaged spot jumped up to 80 px in one frame while panning (now about 1 px). Close in, `WorksLayer` draws one token per zone (strongest kind, with the count). Screens: `docs/img/mapart/markers-*.jpg`.
- Older note: assets were code-drawn isometric SVG (`src/features/units3d`), catalogued with codes in `docs/assets/asset-catalogue.pdf`; the catalogue names are kept, the drawings are replaced by the map art above.
- Night theme: black borders, dark-blue water, black text on yellow.
- Older docs that mention the painted tile pack, hexes or "UI stays bare" are out of date.

## 4. State of main (2026-12-16, evening)
Works: full sim and a screen for every backend view (table: docs/SCREENS.md), zones (every city its own urban zone; rivers only on zone borders), zone picker, units on zones, named alerts with a portrait and an action button, tanker squadrons with reach()/targets(), standard of living and pollution, a first-hour checklist, save/load.

Checks: 2026-12-17 full run 1604/1605. The one failure is game-day speed (p95 about 25-31 ms against a limit of 19-24, depending on machine load); the per-frame speed check passes.

## 4b. Map (screens+map session, 2026-12-16)
- Land geometry: `etl:coast` (`scripts/etl/build-coast.mjs` + `check-coast.mjs`) runs after `etl:build` and before `build-zones.mjs`. One topology-clean coast for fill, borders and zones; the check fails on gaps, overlaps, crossings or a province without land. It reads the fill in place: re-run `etl:build` first.
- Selected province: `features/map/SelectedPiece.tsx` (shadow, ink) and the paper shader in `map/art/ContourLayer.ts` (bright face).
- Links run along zone borders (`features/units3d/zonePaths.ts`); units draw in `WorksLayer` at development size and cover what they stand on.
- Drawn rivers are `rivers_zone.bin` (on zone borders); barges, ports and dams follow them. Seen on screen: river march, river port, dam, combat (with a war injected into the test state; parliament refuses one by the normal button).

## 4c. Backend queue (session from screens+map, P-052, 2026-12-16)
- Unit types: `config/models.ts` (every catalogue code is a model of a unit type, or a MUN munition), `store/recruit.ts` (gating, prices, upkeep, AI recruiting). Raise by code from the "raise…" list at a base. Strike feed carries `model` and `munition` with `fromPid`/`targetPid`.
- War: `config/warfare.ts`, `store/warfare.ts`: missile and interceptor stocks, stand-off, jamming and radar, runways, sortie wear, overflight refusal, sea mines, coastal batteries, satellites, cyber, civilian harm. Mines and cyber have no button yet.
- Promises: `store/pledges.ts`; buttons on the Standing tab.
- City people sit on their city's urban zone (`sim/zones setCities`, map/cities.json).
- `etl:build` runs the coast clean itself; `run-all.mjs` also bakes zones.
- AI soak (`--only "the world moves"`, `SOAK_YEARS=30`, CHE player): 13 wars started, 12 ended, 195 units raised, 69 lost, 361 buildings, 316 trade agreements, 15 alliances. Weak spot: long flat stretches (years 7-12: no new war, no units raised). AI has no treasury.
- End of reign (owner chose open-ended): `store/reign.ts`; ends on coup, lost election, beaten in a war we did not start, or no province left; `features/state/ReignEnd.tsx` shows the legacy score. The old ten-year victory screen is removed.
- Rivers: the navigable river is divided between the provinces it runs through; each has its own river zone on its side of the line (2912). `etl:zones` / `run-all` bake `river_zones.json` (`scripts/etl/build-river-zones.mjs`), `sim/waterZones.ts` adds them as water provinces. Frigates and supply ships sail and fight there. Selected: ink outline and shadow, water stays blue (`features/map/SelectedPiece.tsx`).

- Play-test screen bugs (P-53): fixed 3 stale panels on new game, 5 toasts over dialogs and post, 6 hover ghost, 13 placeholder overlays hidden, 15 Continue shows the game date. Open: 11/12, 14, 16, autosave ring shared across campaigns, day-theme menu map.

## 4d. Playability pass (UI/map session, 2026-12-17, P-063; the drawers it names are gone since S13)
- Right card shows the picked unit or province. Move, Connect, raid and strike are picked on the map (`uiStore.pick`, `PickBanner`).
- Zone borders from close zoom; a zone click opens its card. Units recruit at a base (province card "Recruit"); air and naval units have a `home`.
- "Show" (bottom right) switches each kind of drawing to an icon (`features/map/layers.ts`). Build drawer: Being built, Completed.
- Map drawings are pinned to the ground every frame (`features/map/anchor.ts`, `mapControl.onMapFrame`).
- Land rebaked (dataVersion 5, old saves stop loading): the coast clean-up no longer drops land (Koblenz and 27 other provinces over 400 km2); `check-coast.mjs` fails on thin provinces. Full chain was `etl:build`, adj, sea, ter, res, reaches, contours, zones; 157 land provinces changed terrain class from the new geometry. Contour steps still cross province borders (cut per province is cost L, skipped). Day is the default theme; Night HUD is a grey (`docs/DESIGN.md`).
- Sea rebaked (dataVersion 4): small cells by the shore, big ones far out, borders cut at the drawn coastline. A sea-only rebake leaves land untouched; after `build-sea.mjs` rerun adjacency and reaches (`build-resources.mjs` also rewrites land, so keep the old land records). World is capped at 25k provinces by `pnpm check`. Two sea meshes: `sea_fill` (clipped: adjacency, zones) and `sea_show_*` (drawn: runs on under the land, so the land's own coast cuts it; `R.sea` is below the land).
- Captured ground (`features/war/Territory.tsx`): stripes and HELD / % tags on the map, a banner on the province card, a list under Army.
- Owner rule, captured ground (touches sim/store): nothing can be done on a province we lost; a captured one takes building only. The holder gets `OCCUPIED.yield` (0.4, `config/hardWar.ts`, our pick) of its output, buildings and base capacity; the owner gets none. Captured airbases and naval yards can base squadrons and ships (`usableBases`). Squadrons already standing on a base when it falls are not moved.
- Clicking a unit selects it and asks where to go (`features/units/orderMove.ts`); clicking a zone with a development offers Repair or the next level (`features/map/WorkMenu.tsx`). Only the slot developments have levels.
- Blockade and the day's market are not saved; the first tick after a load republishes them, and the save/load check now does the same (`republishBlockade`).
- Owner chose sea buildings: offshore rig (`SEA-01`, needs oil or gas under the cell) and offshore wind farm (`SEA-02`), one of each per sea province in our waters (`atSea` in `config/buildings.ts`; costs and effects are our pick). Slot developments stay forbidden at sea. The AI does not build them and war does not damage them yet.

## 4e. Stability and playability (2026-12-17/18, `docs/PLAYABILITY.md`)
- Long runs (14 nations x 12 years): no exceptions, no broken invariants. Top speed about 3.3 min per game year (was 12).
- Done: combined assault (`store/assault.ts`), occupation goes on at 3:1 (`COMBAT.overwhelm`), `attackOptions(unitId)`; early builds take half the time, rising to full by year three; coups and lost elections no longer end the game, only conquest (`store/reign.ts`); AI governments end revolts once unrest eases (`recoverBreakaways`); peace ends the war's drag at the ceasefire, ratification 14 days, AI stalemates end in talks, relief for failed states; foreign plant boosts no longer stack past two.
- Verdict: stable and controllable, **not yet fun**: the middle of a run is waiting, the economy gives nothing to win, no boom or crisis-survived moment has been seen.
- Ready-to-paste brief for the playability work: `docs/DARTH_PROMPT.md`.
- Map diagnosis session started 2026-12-18 (why the map still feels off; keeps the drawings and unit diagrams). Its report lands in `docs/MAP_DIAGNOSIS.md`.
- Never commit the loose `*.log` files in the repo root or `graphify-out/`.

## 4f. Screen-side pass (2026-12-18)
See the last section of `docs/MAP_DIAGNOSIS.md`: declare-war confirm, zone list and camera on Build, Esc click guard, per-campaign autosaves, Day menu backdrop, toasts under dialogs, box-select fix, town names clear of unit counters. Left: toast vs tutorial card overlap, Continue date not seen on a resumed save.

## 4g. Development dictionary (darth, 2026-12-21; `docs/DEVELOPMENT_SPECS.md`, report in `docs/PLAYTEST_LOG.md`)
One table, one row per development (buildings, slots per tier, bases per level, overseas posts per tier; the air-defence shield sites have rows): `config/developments.ts` joined by code to buildings/infrastructure/installations/overseas; the sums are `sim/developments evaluate` (jobs, unrest, growth, output, migrants), read per province through `store/buildings developmentIndex` (one lookup a province a day). Rules and numbers: the generated document (`node scripts/dev-specs.mjs`), checks `developments:` in `scripts/check/devChecks.ts`. A building's return follows its cost (`outputScale`); services are staffed and limited by the people they serve; starting developments are never counted (`seed`, `added`, `builtAt`). Open for the owner: `BUILD_PACE` for slots and bases, slots' slow return in poor nations, materials gating for small nations.

## 5. Rules added by the owner
No river goes through a zone. Cities are an urban zone inside their province; nothing else is built there.

## 6. Next steps
Playability, ranked by value (detail in `docs/PLAYABILITY.md`, brief in `docs/DARTH_PROMPT.md`):
1. DONE (2026-12-18, section 7 of PLAYABILITY.md): economy you can win.
2. DONE (2026-12-18, section 8 of PLAYABILITY.md): decisions that are yours.
3. DONE (2026-12-18, section 9 of PLAYABILITY.md): new government as a phase.
4. DONE (2026-12-18, section 10 of PLAYABILITY.md): goals after the checklist.
5. DONE (2026-12-18, sections 11-12 of PLAYABILITY.md): war screens.
6. Label top-bar figures; one population figure; Treaties count bloc partners; pause behind dialogs (P-062, P-066).
7. Map: see the map diagnosis report when it lands.

Next brief (2026-12-18, owner: everything must pull on everything, no exploits, military spam must not win; all open items included): `docs/DARTH_PROMPT_2.md`. Part A degenerate-strategy bots then closing exploits; Part B terrain steps per province, game-day speed, desktop build, unverified screens, mines/cyber/missile UI, junctions, full 1920x1080 tour.

Older queue:
1. **Desktop build** (`pnpm desktop`): NOT done. Owner does not want it built on the UI computer; darth builds and launches it.
2. **Map**: check road/rail junctions and traffic along zone borders; attack effects from the real launcher along the path.
3. Full tour of main menu, new game, flag maker and Chronicle at 1920x1080.
4. UI for mines, cyber attack, missile stocks and model names on units.

## 6b. Part A of brief 2 (2026-12-18)
Instrument: degenerate-strategy bots (`scripts/check/bots.ts`, check `bots:`), proved reproducible. Findings and ranked open list: `docs/INTERLOCK_REPORT.md` (read it first for A2). Done: honest legacy score, upkeep as a ledger line, dry treasury borrowed. Next: autocracy matrix, manpower, fuel and munitions, Nation drawer "holding you back" list. Full suite postponed by the owner until after the improvements.

## 7. Commands (cwd `codebase/`)
```
pnpm dev                      # browser; ?net shows sample links, ?fx=1 effects
node --expose-gc scripts/check.mjs        # all checks, ~7 min ( --only "<text>" )
node node_modules/typescript/bin/tsc --noEmit -p .
pnpm desktop                  # needs %USERPROFILE%\.cargo\bin on PATH
```
Map rebuild, in this order: `etl:build`, `etl:adj`, `etl:sea`, `etl:ter`, `etl:res`, `node scripts/etl/build-reaches.mjs`, then `etl:contours` (and `build-zones.mjs`).
**Run no git command while the ETL runs** (autostash moves the data files and corrupts the build).

## 8. Working together
- Rules and pins: `docs/pinboard/README.md`, `docs/pinboard/BOARD.md`. Roles: UI (`src/ui`, `src/features`), backend (`src/sim`, `src/store`, `src/config`, ETL, checks), map (`src/map`). One Claude may do all if alone.
- Own worktree per session; small commits; `git pull --rebase origin main`, then `git push origin HEAD:main`. Never force main.
- Large map-data pushes can drop: retry, or push the big files in chunks to a temporary branch first.
- History of the old worker plan: `docs/PROGRESS.md`.

## Next: map-first interaction (built 2026-12-18)
Built from `docs/SPEC_INTERACTION.md`: status and leftovers in `docs/PLAYABILITY.md` section 13. Play-test it, then delete the old cards. Spec:  `docs/SPEC_INTERACTION.md` (command ring, right-click orders, build on the ground, map LOD tiers, minimap, text diet; 10 slices). Icons: `docs/CREDITS_ICONS.md`.

## Unit art per model (wired)
- One drawing per live model (`config/unitSpecs` SPECS): `codebase/scripts/art/model-files.mjs` maps code -> file in `aetherion-assets`. Run `node scripts/art/build-model-art.mjs` from `codebase/` (bakes flat standees with headless Chrome, writes `src/features/paper/modelArt.ts` + `unitArt/*.png`; `NO_BAKE=1` rewrites only the table).
- Zoomed out (map counters): baked flat die-cut PNG. Zoomed in (`WorksLayer`, `Travellers`), unit card, recruit tiles: detail art (ink SVG inline, owner colour = side colour; paper-set models as baked PNG).
- Retired models and anything unmapped keep the old per-type glyph. Three missile models share one launcher drawing. Seven live models have no ink drawing (the owner's trim removed them): IFV, MRAP, one-way drone, drone swarm, AA gun, laser AD, long-range AD. They use the older paper art, darkened for the flat view.
- `node --expose-gc scripts/check.mjs --only "model art"` fails if a live model has no drawing.
