# SPEC: Map-first interaction (menus, lists, and the map itself)

Status: proposed, ready to start. Owner: next work session. Written after the owner's play-test: *"most of the work should be done on clicks… look at how Hearts of Iron 4 and Civ 6 handle it: smooth and interactive instead of cumbersome… the map is still cumbersome to view and work around… so much verbatim in the menus, minimise that."*

## 0. How to read this spec

Sections 2 and 3 are the **click model** (Hearts of Iron 4 / Civ 6 simplicity), 4 the **map**, 5 the **text diet**, 6 the **delivery plan**, 8 the **decisions made**, 9 **fog of war**, 10 the **keyboard map**, 11 **turn-based play**, 12 **battles** (multi-day, reinforcements, artillery and air support, retreat). Every feature we have discussed is in one of them.

## 0.1 The goal in one paragraph

You play Aetherion **on the map**. You point at a thing, the game shows what you can do with it, you click once to do it, and the map shows the result. Menus are for what the map cannot show (laws, budgets, treaties), and even those are short. A new player should issue a march, a strike, a build, a trade deal and a peace offer within five minutes without reading a paragraph.

## 1. What we have today (audit, so nobody re-invents it)

Already click-first, keep and build on:
- Pick a unit (click counter, click its ground, or click its zone) → next click is the order: march, assault, sail, strike, shell, rebase, land on a carrier (`store/clickStrike.ts` `mapClick`). A box picks a group (`features/units/BoxSelect.tsx`) and one click moves it.
- A tag follows the cursor with what the click will do (`features/map/OrderHint.tsx`, `previewOrder`).
- Range is shown as lit provinces only (`features/map/RangeRings.tsx`).
- Strike / shell reports, battle report to the commander (`landWar.ts`), routed units are shaken.
- Show toggles (`features/map/layers.ts`), terrain-tinted zones, units cover buildings, thin march lines.

Still menu- and list-heavy (the problem):
- **Build**: rail button → category tabs → tile list → zone list. Four steps, long names, costs in text.
- **Recruit / Defend / Connect** buttons on the province card, then more lists.
- **Province / Nation / Army / World / People / History drawers**: accordions with paragraphs (`features/drawers/*`, `features/district/*`). The Nation drawer alone has ~10 sections.
- **Diplomacy**: post/inbox → nation → action list → confirm dialog.
- **Notifications**: toast text only; to act you open something else.
- **Dilemmas / decisions**: modal with paragraphs.
- **Map readability** (see section 4) — the zoomed-in map is flat, cluttered with counters, and slow to read.

## 2. Principles (binding on every slice)

1. **Point, then click.** Anything that has a place on the map is acted on from the map. A panel never asks for a place the player could click.
2. **One click to act, one click to undo.** Orders happen on the click; an "Undo" chip (5 s) sits by the cursor hint. Confirm dialogs only for the irreversible (declare war, nuke, dismiss minister).
3. **Show, don't tell.** A number or a picture beats a sentence. Max **12 words** per hint, **0 paragraphs** in any panel header, tooltips max 2 lines. Long text lives behind an "i" the player chooses to open.
4. **The cursor says the answer.** Hover = result preview (cost, days, odds) before the click. (Civ 6 move/attack preview, HOI4 arrow with odds.)
5. **No list longer than 7 items without a picker on the map.** Longer lists become: a map pick, a search box, or icon grids.
6. **Same gesture, same meaning everywhere.** Left click = pick / default order. Right click = alternative order (see 3.2). Shift = add / queue. Esc = cancel. Space = pause. Double click = centre and zoom.
7. **Every panel can be closed with one click and never blocks the map** (docked, resizable, max 25% width).
8. **Nothing animates forever.** One-shot feedback only. No pulses, no marching ants on idle things.

## 3. The interaction model

### 3.1 Selection and the command ring (HOI4 + Civ 6)
- Picking a unit/stack/province opens a **command ring** around the pick: 4–6 big icon buttons (no text; hover = 2-word label). Units: Move, Attack/Strike, Fortify, Rest/Refit, Split/Merge, Disband. Province (own): Build, Recruit, Defend, Connect, Tax/Focus. Province (foreign): Embassy, Trade, Threaten, Declare war.
- Ring replaces the right-hand card as the primary surface. The card becomes a **slim strip** (name, strength bar, supply, morale, one status icon row).
- Keyboard: 1–6 trigger ring buttons; Tab cycles idle units (Civ 6 "next unit"); `.` centres on the next unit needing orders.

### 3.2 Orders on the map
- **Left click** on target: default order (march/assault/strike/sail/rebase/embark).
- **Right click** on target: *alternative* order — opens a 2–4 icon mini-menu at the cursor (e.g. on enemy ground: Assault / Probe / Bombard / Blockade; on own ground: March / Garrison / Station here). Replaces most of the Attack section.
- **Drag a path** (hold Shift while clicking waypoints) to queue stops; path is drawn with ETA at each stop.
- **Drag from a unit to a target** draws an arrow with preview (days, odds) — HOI4 arrow orders. Release = order.
- **Box select** stays; add **Ctrl+click** to add/remove from the selection and **double-click a unit** to select all of that type in view.
- **Group moves keep formation** (spread across zones, never one pile).

### 3.3 Stacks (many units in one place)
- Stack counter shows the **count and the strongest type icon**. Click = open a small fan of unit chips right on the map (already the `stack-strip`); click a chip = pick it; click the counter again = pick all.
- **Decided: max 4 land units per province** (built). Over-cap orders spill to the nearest friendly neighbour; reinforcements wait for room. Fleets stack freely, shown as one icon with a count.

### 3.4 Building on the ground (replaces the Build drawer)
- A **build mode** on the bottom bar: a strip of **icon-only** building buttons grouped Economy / Military / Civic (7 or fewer visible, scroll for more, hover = name + cost + `+$/yr` + days).
- Pick a building → **every legal zone lights green, illegal zones red with the reason on hover** → click a zone = it is queued. Shift-click keeps the tool for the next zone. Right-click = cancel tool.
- A progress bar shows over the zone while building; click it to speed up (spend) or cancel (refund 50 %).
- Economy tab lists earners first with payback time (already in place: `+$/yr`).

### 3.5 Recruit, connect, defend
- **Recruit**: ring on an own province → Recruit → a one-row **icon bar of unit types** (helmet, tank, gun, plane, ship…) with the price on each. Click one = it begins forming there; click the province again = another. Quantity is shift-click ×5.
- **Connect** (road/rail/canal): pick Connect, click province A then B; the route is drawn with cost and days as a ghost line; click B again to confirm.
- **Defend**: posture icons (Hold, Elastic, Dig in) on the unit ring.

### 3.6 Province and nation info
- **Hover card** (always on): name, owner flag, population, 3 icons (happy, supplied, threatened). Nothing else.
- **Click a province** = a **popover anchored to it** (not a side drawer) with 4 icon tabs: People, Economy, Military, Politics; each is a grid of **numbers with sparklines**, no sentences. A "Why?" button on any number opens a 2-line cause (the `growthWhy` / `holdingBack` data we already have).
- The Nation drawer is split: **top bar chips** (treasury, people, troops, stability, legacy) are clickable and open a **single focused panel** (e.g. Treasury → income/expense bars, tax slider, debt) instead of one long accordion.

### 3.7 Diplomacy by clicking nations
- Click any nation on the map → ring: Talk, Trade, Ally, Threaten, War. Each opens **one row** of choices with the AI's likely answer shown as a colour (green/amber/red). Confirm = the click. The big diplomacy post stays for history/treaties only.
- Sovereignty/overlay selector shows a **legend you can click** to filter (click "Allied" → only allies light up).

### 3.8 Notifications become map pings
- Each notification has a **location and an icon**; it appears on the map as a ping that **clicking centres on** and, where an order is useful, offers the ring (e.g. "Enemy at the border" → ring on that province).
- The toast text is **one line** (icon + 6 words). Detail only for the battle report and decisions.
- Inbox keeps the log; every row has a locate button.

### 3.9 Decisions (dilemmas)
- Card with **title (≤ 6 words), 2 big buttons with icon + effect chips** (e.g. `+$2B  −stability`). Cause line optional behind "Why?". No paragraphs.

## 4. Map improvements (readability and working around)

Target: "most play happens zoomed in"; the zoomed-in map must read at a glance.

1. **Zoom tiers (LOD)** with fixed contents — define in `config/mapArt.ts`:
   - Far (world): nation colours, capitals, war lines. No unit counters unless toggled.
   - Mid (region): province borders, city names, **unit counters merged per province**, roads as thin lines.
   - Near (province): zones with terrain wash, buildings, individual units, road/rail with junctions, zone numbers on build mode only.
   Counters and labels fade between tiers (no pop).
2. **Counters**: one size per tier (never scale with zoom beyond a clamp), **flag-colour border, type icon, strength bar**, number only when > 1. Moving units are always a small counter on a thin line (done); selected = gold outline.
3. **Declutter**: label collision avoidance (priority: capital > city > unit > resource), hide labels under HUD, never overlap the picked unit.
4. **Terrain**: keep tint + shadows; add a **supply/control overlay mode** (HOI4-style: striped front line, supply flow arrows) switchable from Show; add **fog of war** dimming for unseen provinces.
5. **Roads/rail/canals**: visible from Mid tier, **width by tier**, junction dots; being-built links are dashed (done) with a progress fill; **a click on a link** opens a 3-icon menu (Upgrade, Repair, Cut).
6. **Fronts**: one split line per war (done): attacker colour to the front, defender beyond. Add **arrow heads for active offensives** only while an assault order exists.
7. **Navigation**: edge pan with mouse at screen edge (toggle), WASD/arrows, **minimap** (bottom-left, click to jump, shows fronts and idle units), **bookmarks** (Ctrl+1..9 save, 1..9 jump), **focus cycling** (`.` next idle unit, `,` next alert), double-click a province = fit to it.
8. **Hover**: highlight province outline, show a 1-line tooltip with the result of the current tool (see 3.2). The hover state never moves the camera.
9. **Performance**: counters/labels positioned from the map frame (done), no React re-render per frame; budget: 60 fps with 300 counters on screen at 1080p; document measured numbers in PLAYABILITY.md.
10. **Selector/HUD layout**: Show / Sovereignty / zoom controls sit in one bottom-right cluster above toast z-order (done); drawers dock left; nothing covers the picked unit.

## 5. The text diet (applies to every screen)

- Panel title ≤ 3 words. Row label ≤ 4 words. Hint ≤ 12 words. Toast ≤ 8 words. Tooltip ≤ 2 lines.
- Replace sentences with **icon + number + tone colour**. A sentence needs a reason to exist (a "Why?" affordance is the reason).
- Delete the tutorial paragraphs (FirstHour → 6 icon steps with a highlighted target on the map).
- Add a **lint check** (`scripts/check/run.ts`): scan `features/**/*.tsx` string literals > 120 chars in JSX text and fail the check unless allow-listed (battle report, decisions "Why?", legal pages).

## 6. Delivery plan (slices; each ends green, committed, pushed)

| # | Slice | Done when |
|---|---|---|
| 0 | **Done already:** cap 4 (province), End turn (turn mode default), artillery click-shell, air strike aim (T), battle report, shaken/caught on retreat | built, checks in `scripts/check/run.ts` ("stacks and turns", "battles:") |
| 0b | **Battles B1 to B6** (section 12) | 4-slot battle panel on the map, reinforcement ETA, support icons, Fall back, checks listed in section 12 |
| 0c | **Turn follow-ups** (section 11) | Orders show as ghost arrows with ETA before End turn, right-click to cancel, one turn summary, next-idle-unit |
| 1 | **Command ring + slim unit strip** (3.1) | Pick a unit: ring shows; every old Attack/Carrier/Mines card button reachable from the ring; keyboard 1–6; check "ring offers N orders for type X". |
| 2 | **Right-click mini-menu + arrow orders + queued waypoints** (3.2) | Right click opens ≤ 4 icons; Shift-queue draws ETA; checks for each order type. |
| 3 | **Build mode on the ground** (3.4) | Build from icon strip, zones light green/red with reason, shift-repeat; Build drawer deleted. |
| 4 | **Recruit/Connect/Defend by click** (3.5) | Icon bar + two-click connect with ghost; old lists removed. |
| 5 | **Province popover + nation chips** (3.6) | Province card is an anchored popover with 4 icon tabs; each top chip opens one panel; accordion Nation drawer removed. |
| 6 | **Map LOD tiers + counters + declutter** (4.1–4.3) | Tiers defined in config; screenshots of each tier in `docs/img/`; label collision check. |
| 7 | **Navigation: minimap, bookmarks, idle-unit cycling, edge pan** (4.7) | Keys work; minimap click jumps; check for idle cycling order. |
| 8 | **Overlays: supply/control, fog of war, clickable legend** (4.4, 3.7) | Overlay switch; legend filter; check on supply data. |
| 9 | **Notifications as pings + decision cards** (3.8, 3.9) | Every notification has a location or none; toast ≤ 8 words check. |
| 10 | **Diplomacy ring + text diet lint** (3.7, 5) | Click nation → ring; string-length check green. |

Each slice: update `docs/PLAYABILITY.md` (clicks-to-do table: how many clicks and how many words to do X before/after), add checks to `scripts/check/run.ts`, take real screenshots (Chrome, 1722×927 cap; real 1920×1080 pass on the owner's machine), small commits, `git pull --rebase origin main` then `git push origin HEAD:main`.

**Progress:** keyboard map started: Tab / Shift+Tab / `.` cycle idle units and centre the map (`store/idle.ts`, check "idle units"). Not yet built: slices 1 to 10, B1 to B6, `,` alerts (notifications have no location yet), bookmarks, minimap, fog.

## 7. Measures of success (put numbers in PLAYABILITY.md)

- Clicks to: march a unit (≤ 2), strike (≤ 2), build an earner (≤ 3), recruit (≤ 3), connect two provinces (≤ 3), propose a trade (≤ 3), declare war (≤ 3 with the confirm), handle a decision (1).
- Words on screen at first view of each drawer ≤ 40.
- A first-time tester completes "build, recruit, march, strike" in under 5 minutes without help (owner test).
- Zoomed-in map at 1080p: no overlapping counters/labels, roads readable at Mid, 60 fps on the owner's machine.

## 8. Decisions (owner, settled)

1. **Stacking: cap of 4 land units per province.** Built (`LAND_STACK_CAP`, `stackFull` in `store/unitStore.ts`): a march or assault into a province that already holds or is receiving four of your units is refused ("Full: 4 units already there"). Starting armies above four are grandfathered; fleets and air are free. Recruiting into a full province is next (slice 4).
2. **Right-click mini-menus: yes** (section 3.2).
3. **Command ring: yes** (section 3.1).
4. **Fog of war: on by default** (section 4.4 below says what it does).
5. **Keyboard map: in this spec** (section 10).
6. **Turn-based: yes, default.** Section 11.
7. **Battles: multi-day, with reinforcements, artillery support and air strikes on their guns and armour.** Section 12.

## 9. Fog of war: what it does

Fog is *not seeing what the enemy has*. With it on (default):
- **Your own ground and units are always visible.** Provinces within a unit's sight range (about one province, more for recon, aircraft, satellites, radar and AEW) are *seen now*.
- **Enemy units are drawn only while seen.** Out of sight they vanish; the map keeps a **ghost** (faded counter with "last seen day N") so you can plan, but you cannot strike or assault a ghost with a promise of odds: a strike on ground you cannot see hits only what is seen (the sim already says "nothing seen is nothing hit": `airWar.ts` `view`).
- **Unscouted provinces are dimmed** (their garrison, fortification and buildings are hidden; only borders and owner show).
- **Recon matters**: recon teams, SIGINT aircraft, drones (ISR), satellites and an AEW plane reveal more; a battle's first day against unseen defenders can be an **ambush** (already in `landWar.ts`).
- **Intel is shared with allies.** Peace overlays (economy, sovereignty) ignore fog; only military layers use it.
- A **"Reveal all" toggle** in Show for learning and screenshots (off by default).

## 10. Keyboard map

| Key | Action |
|---|---|
| Space / Enter | End turn (real time: pause / resume) |
| 1 to 6 | Command-ring buttons for the picked unit or province |
| Tab / Shift+Tab | Next / previous idle unit |
| . | Centre on the next unit needing orders |
| , | Centre on the next alert |
| T | Strike aim: all / artillery / armour (built) |
| Esc | Cancel the tool, then deselect, then close panel |
| Right click | Alternative orders mini-menu |
| Shift+click | Queue a waypoint / keep the build tool |
| Ctrl+click | Add or remove from selection |
| Double click | Centre and zoom; on a unit: select all of that type in view |
| B | Build mode |
| R | Recruit bar (picked own province) |
| C | Connect (road / rail / canal) |
| M | Toggle minimap |
| F | Toggle fog "reveal all" |
| Ctrl+1..9 / 1..9 (no selection) | Save / jump to a camera bookmark |
| H, L, P, F5, F10 | Existing: hide UI, log, post, quick save, menu |
| W A S D / arrows | Pan |

Bindings live in `config/keybindings.ts` and can be rebound in Settings.

## 11. Turn-based play

**Why:** with this many units, wars and economies, real time forces the player to watch everything at once. Turns let them think, give many orders, then see what happens.

**Model (built):** the sim still advances day by day, but time moves **only when you press End turn** (Space or Enter). A turn is 1, 3 or 7 days (button next to End turn). The turn **stops early** on a battle report or a critical notice, so a turn never runs past something you must answer. "Real time" remains one click away (button in the top bar). Code: `store/turns.ts`, top bar controls in `features/hud/TopBar.tsx`.

**Rules of a turn:**
1. **Orders phase** (clock stopped): move, assault, strike, shell, build, recruit, trade, talk. Orders are placed and shown as arrows and ghosts with ETA; they cost nothing until the turn runs.
2. **Resolution** (days run): marches advance, battles are fought day by day, the AI acts, income and upkeep post, decisions can interrupt.
3. **Report**: the day-by-day log collapses into one **turn summary** (what moved, what fought, what was built, income) shown as map pings, not a text wall.
4. **Undo**: until you press End turn, every order can be cancelled (right-click the arrow).
5. The AI moves in the resolution phase. Multiplayer-style simultaneous orders is not planned.

**Follow-ups:** a turn counter and date in the top bar (done: "End turn N"), "Next idle unit" to find units without orders, auto-skip when nothing needs orders, and a **battle-turn view** that shows each battle's state at the turn's end.

## 12. Battles that last days, with reinforcements and support

**Already in the sim:** a battle runs day by day (`landWar.ts`), neighbouring friendly artillery adds its fire, units fall back when broken (now **shaken** for 4 days and **caught on the road** if the enemy holds the way back), and the commander gets a report when it ends.

**To build (slice B1 to B4):**
- **B1 All four fight together.** Every unit in the province (up to the cap of 4) is engaged from day one; combat width per side is the stack, not a hidden limit. The battle panel on the map shows **both stacks as four slots** with strength bars and a **progress line** (done: the war line is just progress).
- **B2 Reinforcements.** A unit marching in joins on arrival (it is stopped at the enemy province already: `contact`); show **"+N arrive in 2 days"** on the battle. A reinforced side gets its strength back into the fight; a unit that dies or routs frees a slot for the next. A battle ends only when one side has no unit left in the province (rout, death or surrender).
- **B3 Artillery support by click.** Pick artillery (in range = the same or a neighbouring province) and click the battle: it **shells** (built: click enemy ground beside it) and the battle line shows a **support bonus icon**; shelling hits the enemy units there each on their own, and suppresses their fire for that day. Counter-battery: enemy artillery can be shelled the same way.
- **B4 Air strikes aimed at artillery or armour.** An air strike click can aim at *everything*, *their artillery* or *their armour* (built: key T cycles the aim; the ring will show three icons). Killing their artillery removes the support bonus; killing their armour removes their breakthrough edge. **Air defence and fog limit it**: you cannot aim at what you have not seen.
- **B5 Retreat choices.** Before a battle turns, the unit offers **"Fall back"** as a right-click option (to a friendly neighbouring province); an AI unit flees at about 35 % strength; fleeing into an enemy-held province starts the next battle with the **shaken** malus (60 % power for 4 days).
- **B6 Battle report** (built): units, losses both sides, civilians, place, winner, 20 s on screen.

**Checks to add:** a 4v4 battle lasts at least 3 days; a reinforcement arriving on day 2 changes the odds; shelling with adjacent artillery reduces enemy strength by a measured amount; killing artillery by air removes the support bonus; fleeing into a held province forces a second battle; all deterministic.

## 13. Files most likely touched

`store/clickStrike.ts` (orders, previews), `features/map/*` (OrderHint, RangeRings, UnitMarkers, layers, ViewToggles, WarTheatres), `features/units3d/*` (WorksLayer, Travellers, Network), `features/units/*` (UnitCard, Attack/Carrier/Mines sections → ring), `features/district/*` (BuildingsSection → build mode, DistrictDetailPanel → popover), `features/drawers/*` (Nation/Army/World/People/History), `features/notifications/*`, `features/hud/*` (TopBar chips, Rail), `config/mapArt.ts` + `config/tokens.ts` (tiers, z-order), new `features/ring/*`, `features/minimap/*`.

## 14. Prestige (built) and the economy fix

**The bug:** the median state's budget was calibrated to exactly zero (half the world in deficit), and the security services were a hidden monthly charge outside the ledger, so treasuries drained even on a "surplus". Fix: tax base 0.15 to 0.17 (median balance +2% of GDP; 30% of states still in deficit), and the security cost is now a line in the ledger (`securityCostPerYear`), so the top-bar figure is what really happens.

**Prestige** (`store/prestige.ts`, top-bar chip "Prestige", tooltip shows the last three changes):
- **Spend:** declaring a war 10 (a war without grounds or an attack without declaration 25, plus 10 lost for the injustice), lobbying a vote 2, building a pretext 2 to 8. Wars and votes no longer cost money. A state below 15 prestige is not trusted to start a war.
- **Earn:** win a battle +1, take a city +1, win a war +12, sign a treaty +2, an alliance +4, carry a vote +2, a year of 3% growth +2, each month of peace +0.4 and of solvency +0.2.
- **Lose:** lose a battle -1, lose a city -3, lose a war -15, repudiate a loan -12, a coup -8, lose a vote -1, each month insolvent -0.6; a great name above 80 fades by 0.5 a month.
- **Effect:** above 70 prestige an embassy lobbying a vote is heard 25% louder.
- **To add later:** other nations' prestige (rival ranking), a prestige-based opinion bonus in treaty talks, prestige from wonders and summits, losses for broken pledges and for civilian casualties, and a prestige panel (log with reasons).
