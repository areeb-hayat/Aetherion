# SPEC: Map-first interaction (menus, lists, and the map itself)

Status: proposed, ready to start. Owner: next work session. Written after the owner's play-test: *"most of the work should be done on clicks… look at how Hearts of Iron 4 and Civ 6 handle it: smooth and interactive instead of cumbersome… the map is still cumbersome to view and work around… so much verbatim in the menus, minimise that."*

## 0. The goal in one paragraph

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
- Hard rule candidate (decide in review): **max 4 land units per zone**; the rest overflow to the neighbouring zone automatically (a clear rule beats a scroll list). Navies stack per sea province but display as one fleet icon with a count.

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

## 7. Measures of success (put numbers in PLAYABILITY.md)

- Clicks to: march a unit (≤ 2), strike (≤ 2), build an earner (≤ 3), recruit (≤ 3), connect two provinces (≤ 3), propose a trade (≤ 3), declare war (≤ 3 with the confirm), handle a decision (1).
- Words on screen at first view of each drawer ≤ 40.
- A first-time tester completes "build, recruit, march, strike" in under 5 minutes without help (owner test).
- Zoomed-in map at 1080p: no overlapping counters/labels, roads readable at Mid, 60 fps on the owner's machine.

## 8. Open decisions for the owner

1. **Stacking**: hard cap per zone (rule 3.3) or free stacking with the fan? Recommendation: cap 4 land units per zone, fleets free.
2. **Right-click**: is a context mini-menu acceptable, or should every alternative order be a ring icon only? Recommendation: both; right-click for power users.
3. **Command ring vs docked strip**: ring around the pick (recommended, Civ 6 feel) or a fixed bottom command bar (HOI4 feel)? A bottom bar is simpler to build; ring is more direct.
4. **Fog of war** on by default? It changes how the AI/intel features read; recommend on for war, off for peace overlays.
5. **Keyboard map**: accept the section 2.6 defaults?

## 9. Files most likely touched

`store/clickStrike.ts` (orders, previews), `features/map/*` (OrderHint, RangeRings, UnitMarkers, layers, ViewToggles, WarTheatres), `features/units3d/*` (WorksLayer, Travellers, Network), `features/units/*` (UnitCard, Attack/Carrier/Mines sections → ring), `features/district/*` (BuildingsSection → build mode, DistrictDetailPanel → popover), `features/drawers/*` (Nation/Army/World/People/History), `features/notifications/*`, `features/hud/*` (TopBar chips, Rail), `config/mapArt.ts` + `config/tokens.ts` (tiers, z-order), new `features/ring/*`, `features/minimap/*`.
