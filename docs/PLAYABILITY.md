# Playability: where Aetherion stands (written from scratch 2026-12-18)

Every number below was measured by a command in section 7. Companion documents: `docs/INTERLOCK_REPORT.md` (the strategy bots and the exploits), `docs/GDD_STATUS.md` (the 29 GDD chapters), `docs/MAP_DIAGNOSIS.md` (map and terrain), `docs/HANDOVER.md` (what to read first).

## 1. Verdict
**Stable, controllable, and now something to win; not yet proven fun.** A peaceful run no longer drains the treasury or loses the first election, the economy gives booms and answers, the player has a goal list, war is run by clicks with the odds shown, and lopsided strategies (military, taxes, debt, treaty spam, loops) lose to balanced play in 56 of 72 bot runs. What has not been done: a human playing a full campaign on the final build, a real-GPU frame measurement, and the desktop build. Those are the next tests, in that order.

| Measure | Play test 1 (16 Dec) | Play test 3 (17 Dec) | Now |
|---|---|---|---|
| Minutes per game year at top speed | 12 | 3.3 | 3.3 (unchanged, not re-measured on screen) |
| Peaceful India, 3 years: treasury | n/a | $165B to $76B, voted out | $152B to $144B, election held |
| A boom decision ever seen | no | no | yes: offered by month 2, and again after it ends |
| A crisis answerable | no | no | yes: budget decision (tax / cut / both / IMF) in month 1 |
| Player can fight, win and settle a war on screen | no | yes, but nothing won | yes: odds before committing, group assault, peace outlook |
| Lopsided bot beats balanced play (legacy) | not measured | not measured | 16 of 72 runs (was 39 of 48 on the old score) |
| Full suite | 1,605 checks | 1,604 of 1,605 | see section 8 |

## 2. What the game offers now, by system (each seen on screen unless noted)
- **Economy.** Buildings pay back inside a year (a $25M market adds $4.7B of revenue a year in the ledger; the "ready" notice says so). Budget decision when debt service passes 15% of revenue. Industrial belt: a new cluster of three developed zones earns +1 point of growth for 3 years. Boosts count in the growth voters see. Nation drawer: one sentence for why growth moved, and a "Holding you back / Carrying you" list (debt service, deficit, army upkeep, workers in uniform, power cuts, war scar, boosts). Spending past an empty treasury is borrowed, not free, and says so.
- **Army needs money and people.** Raised units' upkeep is a ledger line (balance, bond need and rating see it). Raised units take workers out of output: forty brigades cost Switzerland 6.8% of output ($702B to $655B) and the USA under 0.5%.
- **Decisions.** One every fortnight at most, none repeated inside 120 days, questions by kind of state (great, rich, poor, fragile; 11 to 13 kinds in three years for the USA, India), the election-year spend, ambition dividends, a rival who challenges and rallies (ignoring him costs growth). World-desk noise is one line a day with a count.
- **Change of government.** Banner for 60 days and a card (who, what changed, treaties lapsed, the rival, the polls); the head of state is replaced; chronicle dated from the campaign start.
- **Goals.** Three rotating ambitions per kind of state in the Nation drawer, paying growth boosts (double the treasury, three neighbour treaties, take the enemy capital, grow, modernise...).
- **War screens.** Unit card Attack section with odds and a confirm; shift-drag box select and a group card (assault with the verdict first, move together, shell, raid); peace table says what it would give ("We would take 23 districts and receive $18.4bn. Legacy about +2"); wars won and lost move the legacy score.
- **Strikes by click.** Pick a squadron, drone or missile battery (or a missile ship): the map draws its ring; one click on an enemy province inside it orders the strike. It hits whatever stands there, units and developments each on their own (a unit loses strength, a development is damaged; the damage is not split), and each strike reports what it hit and how it went. Gun ships at sea shell the enemy coast that opens onto their cell by one click. Carriers host squadrons (two, three with newer hardware, fewer when hurt); hosted squadrons move with the ship and go down with it. Destroyers, frigates and submarines are missile silos at sea (400 to 1,200 km, drawing on the national cruise stock). Screenshots: `docs/img/map-diagnosis/click-strike-ring.jpg`, `click-strike-ordered.jpg`. No target drop-down is left on the unit card.
- **Weapons screens.** Army drawer: the three missile stocks against what the campaign opened with, a cyber attack that shows its odds, trace chance and wait before it asks, sea mines that say what a field does.
- **Map.** Terrain is stepped cut-paper tiers, one level per zone, adjoining zones at one level continuous, with a small cast shadow; checked by a border-crossing script (`scripts/etl/check-contours.mjs`); Day is the default; labels, counters and drawings were thinned (see MAP_DIAGNOSIS.md).
- **Top bar and dialogs.** Labelled figures, one population figure, treaties count bloc partners, the clock pauses behind any dialog and returns to its speed.
- **People.** A second given name for half the people in given-name-first cultures: repeated names across 241 nations fell from 8,581 to 3,225 (inside one nation 1,832 to 640).

## 3. The strategy bots (how we know the pieces pull on each other)
13 bots play the player's nation against the AI world through the same store functions a human's buttons call (`scripts/check/bots.ts`); the harness is proved reproducible (same bot, nation and seed twice give byte-identical output). On the honest legacy score (growth, sound money, lost governments, angry classes):
- **Military, capture and cycling bots lose everywhere**, and on Russia (113% debt service) and China (40%) they lose the war they pick: Russia ends conquered at legacy 15 to 16 against balanced 55; China 18 against 80.
- **Treaty spam punishes itself** (standing 0 from broken pledges); **sign-and-sever loops** cost growth; **save and reload** is faithful (a one-unit rounding in the balance).
- **Open anomalies:** on Russia the tax-max bot scores 69 against balanced 55 (it wins on security and stability, cause not yet found); on the USA and Russia the build-cancel-rebuild loop edges balanced play (+2, +4). Full tables and the ranked list: INTERLOCK_REPORT.md.

## 4. Play-test report status (reports 1, 2 and 3)
| Issue | Status |
|---|---|
| Cannot start or end a war on screen | Fixed (build a reason, declare with a confirm, orders by click, sue for peace, table) |
| 12 minutes a game year | Fixed (3.3) |
| Peaceful run drains the treasury and loses the vote | Fixed (budget decision, boosts count with voters, election-year spend) |
| No boom, no crisis | Fixed (boom and bubble and crash decisions; budget decision) |
| War cost outlives the peace; ratification hangs | Fixed (war drag ends at the ceasefire, ratification 14 days) |
| Decisions repeat; USA gets none | Fixed (no repeats in 120 days, pools by kind) |
| World-desk noise | Fixed (one line a day) |
| New government invisible; chronicle "Revolution of 1952" | Fixed (banner, card; dated from the campaign start) |
| Top-bar figures unlabelled; two populations; treaties 0; clock runs behind a dialog | Fixed |
| Build times long from day 1 | Fixed (half time, rising to full by year three) |
| Brigades sent one by one are thrown back; nine months, nothing taken | Fixed (group assault, 3:1 occupation, odds shown) |
| Esc then click reaches the map; toasts over dialogs; autosave ring; Day main menu | Fixed |
| Minnesota stray polygon | Not a bug (Mississippi headwaters on zone borders) |
| Night ground flat brown at province zoom | Improved by the terrain tiers and shadow; palette is the owner's call |
| Toast overlaps the tutorial card by about 15 px | Open (small) |

## 5. What is not done, ranked
1. **A human play-through of the final build** (a full campaign on screen; every number above is a headless measurement or a short screen check). Highest value, nothing else substitutes.
2. **Russia: why tax-max beats balanced** (INTERLOCK_REPORT.md section 6), and the build-cancel loop edge.
3. **Game-day speed:** p95 is 24 ms against a limit of 22 ms when the machine is shared and passes when it is quiet; the profile is flat (no single hot spot; the obvious caches already exist). Not loosened.
4. **Real-GPU frame time:** the terrain now draws about 336k step triangles twice a frame when zoomed in; measured only on an integrated GPU and an unfocused pane. If panning suffers, draw coarser levels at far zoom.
5. **Desktop build** (`pnpm desktop`) not built or launched this session.
6. **GDD gaps** (GDD_STATUS.md): the full diplomatic action menu, 5 of 8 dialogue types, 3 of 7 covert operations, grey-zone rungs 4, 6 and 7, per-province POPs.
7. **Fuel and munitions** as a production chain tied to industry and imports (stocks, tankers and supply fields exist; no wartime multiplier on the ledger, and no measured number to base one on).
8. **Carriers and ships on screen:** the carrier wing, missile-ship rings and gun-ship shelling are verified headless (`ships:` check); the carrier and shelling buttons were not clicked on screen this session.
9. **Road and rail junction and traffic art along zone borders**, and a full 1920x1080 tour (this display capped the window at 1722x927; the tour was done at 1707x769).

## 6. How the game is meant to hold together (the interlock, in one line each)
Money feeds the army (upkeep in the ledger, borrowing past a dry treasury raises debt service); people man the army (workers in uniform cost output); war has a bill (reparations, scars, coalitions, legacy); politics moves output (boosts voters see, elections, new governments); diplomacy needs credibility (treaty spam lowers standing).

## 7. Commands (cwd `codebase/`)
```
node --expose-gc scripts/check.mjs                         # whole suite
node --expose-gc scripts/check.mjs --only "<text>"
BOTS=all NATIONS=USA,CHE,ETH,HTI,RUS,CHN SEEDS=1 YEARS=6 node --expose-gc scripts/check.mjs --only "bots: degenerate"
node scripts/etl/check-contours.mjs                         # terrain steps against zone borders
node node_modules/typescript/bin/tsc --noEmit -p .
```

## 8. Last full run
See the end of this file; written after the run finished.


## 13. Map-first interaction (2026-12-18, `docs/SPEC_INTERACTION.md`)

Built from the spec in one pass; every item has a headless check in `scripts/check/run.ts`. Clicks to do X (before: menu route; after):

| To do | Before | After |
|---|---|---|
| March a unit | pick unit, Move button, click ground (3) | pick unit, click ground (2); or drag from its counter (1 after picking) |
| Alternative order | Attack section list, Confirm (3+) | right-click ground, pick icon (2) |
| Queue stops | not possible | Shift+click each stop |
| Cancel an order | Halt button (2) | right-click its arrow, Cancel (2) |
| Build | rail Build, tab, tile, zone list (4) | B, icon, lit zone (3); Shift keeps the tool |
| Recruit | province card Recruit, base list, tile (3+) | R, icon (2); Shift = five |
| Connect | card Connect, pick neighbour, quote, confirm (4) | C, A, B, B again (4, with a ghost line showing cost and days) |
| Diplomacy | post, nation, action, confirm dialog (4) | click nation, icon (2); War asks twice |
| Decision | open Inbox, read, pick (3) | one click on a choice (effect chips shown) |
| Next idle unit | none | Tab, or `.` |

What is where: command ring `features/ring/CommandRing.tsx` and `store/ring.ts` (keys 1-6); right-click `AltMenu`, drag arrow `DragOrder`, queue `store/queue.ts`; build mode `features/build/BuildBar.tsx` and `store/buildTool.ts`; recruit/connect `features/ring/Bars.tsx` and `store/bars.ts`; province popover and top-bar chip panels `features/popover/Popovers.tsx`; zoom tiers `config/mapArt.ts` LOD and `store/lod.ts`; minimap, bookmarks, pan, alerts `features/map/Minimap.tsx`, `NavKeys.tsx`, `store/nav.ts`; fog, supply view, relation legend `store/fog.ts` and `features/map/FogLayer.tsx`; pings `features/map/PingLayer.tsx` and `store/pings.ts`; diplomacy ring `features/ring/DipRing.tsx`; battle panel `features/map/BattlePanel.tsx` and `store/battles.ts`; turn summary `store/turnSummary.ts`.

Seen on screen (Chrome, 800x600 pane only): province popover, chip panel, build bar, unit ring. Not seen on screen: the right-click menu, drag arrow, ghost line, fog hatching, pings, battle panel, diplomacy ring (headless only). The 1080p pass and the 60 fps / 300 counter measurement are still to do on the owner's machine.

### Not built, or built in a simpler form than the spec
- Old cards (done 2026-12-19): the unit card lost its order buttons, attack list, mines and carrier sections (all on the ring now; `CarrierSection` deleted) and is a slim strip with Also here / Combat / Commander. The province card no longer opens on a click: the popover has a More button that opens it (buildings, ground, stability, resources, defend). The Build drawer still lists works and research.
- Build mode: click-to-speed-up and cancel-with-refund on the progress bar over a zone.
- Fog: unscouted ground is a hatched pad on enemy-held provinces, not a shader dim; no ally intel sharing beyond what `seenBy` already does; recon types are as in the sim.
- Legend filter and supply view are drawn as marks on provinces, not as recolouring of the terrain; no supply-flow arrows.
- Ring "Split / Merge / Disband / Rest": no such orders exist in the sim, so the ring has none.
- Road/rail click menu (Upgrade, Repair, Cut), arrow heads on offensives, FirstHour as six icon steps, rebinding the new keys in Settings (they are in `config/keybindings.ts` and show in the Keys tab), Ctrl+click and double-click-select-by-type.
- Text diet: new long paragraphs are blocked by a ratchet (`scripts/check/text-diet.json`); the 11 existing ones were not rewritten.
- Briefing moved from `B` to `I` because `B` is build mode.
