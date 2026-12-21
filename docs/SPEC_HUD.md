# SPEC: the new HUD and controls (everything except the map and notifications)

Owner's brief (2026-12-21): redesign the entire HUD and user controls (not the map). Keep notifications. Too many drawers: most things should happen **on click, via clicks**, not by scrolling drawers. Design for a player who **knows nothing**: on first sight, with no tutorial, they should know how to play. Everything self-explanatory; the player always knows where everything is.

This is **slice S13** of `docs/SPEC_WAR_AND_DIPLOMACY.md`, built last, on top of the mechanics. A clickable mock-up is at `docs/mockups/hud.html`.

## 1. Principles
1. **Click the thing, get its verbs.** Every object on the map (zone, unit, battle, port, strait, nation, base) opens one **card** that names it and lists only the actions possible *right now*, each with price, time and odds, and a plain reason when greyed. No hunting through menus.
2. **Four things are always on screen**: the **top strip**, the **advisor line**, the **context card** (for the selection), the **notification stack**. Nothing else is permanent.
3. **Lenses, not drawers.** Big areas are reached by switching a **lens** on the map: it recolours the map, shows that area's key numbers, and makes that area's things clickable. Lenses replace the six left-rail drawers.
4. **Every number explains itself.** Hover or tap any number or label: where it comes from, in plain words (registry labels; never ids or warehouse names).
5. **Say what happens before it happens.** Price, time, odds and side effects before any click that spends or fights. After: a plain result.
6. **Labels in words, not icons alone.** No hidden meaning; no jargon ("lit zone" becomes "pick a place to build").
7. **One way in, many ways out.** Everything reachable by mouse alone; shortcuts only as speed-ups; comfortable targets (about 40 px); readable text (nothing under 12 px; contrast tested).

## 2. Screen layout
```
┌───────────────────────────────────────────────────────────────────────────────┐
│ TOP STRIP:  Date · Turn 12   Money +$2.1B/turn   Food  Oil  Ammo     [End turn]│
├──────────┬────────────────────────────────────────────────────┬───────────────┤
│ LENSES   │                                                    │ NOTIFICATIONS │
│ Overview │                                                    │ (clubbed,     │
│ Economy  │                    THE MAP                         │  own country  │
│ Military │                                                    │  only)        │
│ Diplomacy│                                                    │               │
├──────────┴───────────────────┬────────────────────────────────┴───────────────┤
│ ADVISOR: "Pakistan massed 3 brigades near Lahore. Raise a brigade?  [Do it]"  │
│ CONTEXT CARD (follows the selection; sits bottom-left over the map)           │
└───────────────────────────────────────────────────────────────────────────────┘
```
- **Top strip (always)**: date and turn, money with the real change next turn (ship report decision 5), the **three vital stocks** (the ones that are lowest against need; red with a verb when short), and **End turn** (turn is the only big button; it shows what will happen: "3 orders will finish, 1 battle continues"). Each item is clickable and explains itself and offers a fix.
- **Lenses (left, four buttons with words)**: **Overview** (default), **Economy and Build**, **Military**, **Diplomacy and Trade**. Research, ministers and government sit under **Economy** and **Overview** respectively (see 4). Number keys 1–4 switch lens.
- **Advisor line**: one suggested next action, with the reason and a one-click button; the player can dismiss, ask "why", or "another". It reads the turn account and warnings (stocks, unrest, threats, idle queues, expiring deals).
- **Context card**: one card at a time; it follows the selection and replaces drawers, popups and panels. It has **header** (what it is, owner, health), **status** (key numbers with why-hover), **verbs** (buttons), **details** (collapsed, optional).
- **Notifications**: kept as now (own country only, clubbed into reports, battle reports with the story). Stack right; collapse to a count; "Needs you" ones on top.

## 3. The context card, by kind
| You click | Card shows | Verbs (only those possible now) |
|---|---|---|
| A land zone (own) | what stands there, output, unrest, units, supply, damage | Build here, Recruit here, Repair, Set rally, Garrison |
| A land zone (enemy or foreign) | owner, defenders seen, supply, terrain, height | Attack, Move through, Recon, Lease (foreign), Siege (urban, surrounded) |
| An urban zone | siege state, food, unrest, developments | as above plus Relief, Assault, Starve, Offer corridor |
| A unit or stack | model, strength, supply, speed, age, skills, orders | Move, Attack, Hold, Withdraw, Deploy to base, Split, Blockade (ships), Strike (air), Exercise |
| A battle cluster | who is winning bar, forces, odds, story, why | Reinforce, Commit reserve, Stance, Withdraw, Request ceasefire |
| A sea zone with ships | blockade state, who is on station | Blockade a country, Blockade strait, Link a coastal wall, Escort, Hunt |
| A port or strait | traffic, blockade %, who relies on it | Blockade, Open, Demand toll |
| A base (own or leased) | berths, units, supply, rent | Rebase here, Recruit, Upgrade, End lease |
| A nation | relations (regard, trust, fear, prestige), treaties, leases | Trade, Treaty, Ultimatum, Lease base, Embargo, Declare war, Offer talks |
| A war | score, exhaustion, aims | Talks, Ceasefire, Mediate, Change aims |
| A region | minister, budget, corruption signs | Set budget, Audit, Oust, Take manual |
| A number in the top strip | where it comes from, what moves it | the fix verb |
Every verb button shows **price, time and odds** on it or on hover; greyed ones say why in one line.

## 4. Lenses
All lenses use the same map, the same card and the same notifications. A lens changes **colours, key numbers (a 4-number strip under the top strip), and what is clickable**.
- **Overview (default)**: borders, unrest, threats, what needs a decision; the key strip: stability, prestige, treasury trend, threat level. Also **Government and ministers** (regions list: budget, minister, corruption signs) and the **goal tracker**.
- **Economy and Build**: output, stocks, shortages, developments, queues, plants, research. Click a zone: Build (a catalogue of what fits, with price, time, payback, jobs, effect); click a stock: buy, sell, trade; click **Research**: the tree as one screen of cards. Standing build rules and auto-build queues live here.
- **Military**: units, bases, supply reach, fronts, battle clusters, air and sea reach, blockade states. Click a unit to order; box-select groups; recruiting is "pick a base, pick a design, make / buy / use stock". Front commanders and auto-recruit rules live here.
- **Diplomacy and Trade**: relations map (regard, trust, fear), treaties, leases, trade routes, blockades, embargoes, talks, the arms market and orders. Click a nation for the nation card.

Anything not reachable from a lens is reachable from **search** (a single box, top-left of the lens column): type a nation, a unit, a building or a verb ("blockade") and jump to it.

## 5. Orders and controls
- **Click unit, click destination**: valid destinations light; time, odds, supply and cost shown at the cursor; **one confirm** (Enter or the button). Invalid places refuse with a plain reason.
- **Verbs on the card**: Move, Attack, Hold, Withdraw, Deploy to base, Split, Blockade, Strike, Exercise.
- **Box-select and groups**: drag a box to select; name and keep groups; group card with combined strength and slowest speed.
- **Right-click**: shortcut to the card's most likely verb (attack on enemy, move on friendly).
- **Keyboard (speed-ups, never required)**: **Enter** end turn, **1–4** lenses, **Tab** next thing that needs you, **Esc** close card, **/** search, **Space** advisor "do it".
- **Hover explains everything**; a held key shows labels on the map.
- **Desktop only** (owner, 2026-12-21): mouse and keyboard, minimum window 1024×768, no touch or phone layout; targets stay generous (40 px) for comfort.

## 6. First minute (no tutorial)
1. The map opens on the player's country with a **spotlight** on one thing and one plain sentence ("This is your country. Click any glowing place."), and a goal banner ("Keep your people fed and safe, grow, and take every province. A turn is one week; click End turn when ready.").
2. **Pulses** mark what needs attention (unrest, empty stock, idle units, finished builds); hovering says why.
3. The **advisor line** gives the next step ("Build a farm: food is falling. [Pick a place]"); it keeps doing that all game.
4. **Safe start**: gentle first turns (small threats, no surprise wars, fewer decisions).
5. Everything has words; no screen is needed to learn the controls.

## 7. Replacing the current UI (what goes, what stays)
| Today | Becomes |
|---|---|
| Rail: Nation, Army, Build, World, People, History drawers | Four lenses + the card + search; History becomes **Chronicle** inside Overview and the turn account |
| Nation drawer (summary, budget, debt, policy, government, living, industry) | Overview lens cards: **Treasury**, **People**, **Government**, **Industry**; each a card with verbs |
| Army drawer (forces, war, recruit, strength, commanders, weapons, nuclear) | Military lens; **Nuclear** gets its own card, named plainly and kept apart; commanders on unit cards |
| Build drawer (queue, research) | Economy lens: queue is the Build card; research a card |
| World drawer (countries, relations, UN) | Diplomacy and Trade lens, nation card |
| People drawer (government, ministers, security) | Overview > Government and regions |
| Top bar (many resources) | Top strip (date, money real change, three vital stocks, End turn) |
| Inbox and decisions | Notifications and the advisor line; decisions open as cards with effect chips and default |
| Ring (command ring) | Keep as the right-click verbs, shown as the card's verb row |
| Popovers, tooltips | One hover explainer |
| District detail panels | The zone card |
| Battle panel | The battle card (cluster) |
| Trade panel | Diplomacy and Trade lens |
**Kept**: notifications (clubbed, own country), map, the unit and building art, save and load, settings.

## 8. Dependencies and build order
- Depends on the data from S1–S11 (cards read everything, write only through the existing verbs). It can be built in parallel pieces once each mechanic exposes its **verbs and numbers** (a small interface per system: \`labels\`, \`verbs(selection)\`, \`explain(number)\`).
- **UI slices** (inside S13): U1 shell (top strip, lens column, advisor, card frame, search); U2 zone and building cards (Overview, Economy); U3 unit and order cards (Military); U4 battle, siege, blockade cards; U5 nation, treaty, trade, talks cards; U6 regions, ministers, research; U7 first-minute flow and why-explainers; U8 accessibility, touch and performance pass; U9 delete the drawers.
- Ship report items it carries: 3.1–3.14 and the checklist section 9 of \`docs/SHIP_REPORT.md\` (price before spend; odds and cost on attacks; recruit in 3 clicks; no "real time" text; text sizes and contrast; Tab reaches the interface; live screen during a turn).

## 9. Checks the UI must pass (written with the slice)
- Every verb shows price, time and odds or a plain reason; none uses an id or warehouse name (scan like \`eval/deliberation\`).
- A new player reaches "first build" and "first move" without help in under 3 minutes (scripted run).
- Tab reaches every control; no text under 12 px; contrast ratio at least 4.5:1.
- No frame over 500 ms in a turn; turn runs with a live screen.
- The same card appears from the map, the search and the notification (one source of truth).

## 10. Easier and better: the second pass (2026-12-21)
Found by clicking through the first mock-up, fixed in `docs/mockups/hud.html` (v2):
1. **The card no longer covers the map.** It is **docked on the right**, above the notification tray; the map stays whole. The advisor moved to a **full-width bar under the top strip**, so nothing overlaps.
2. **Every zone has its name on the map**, so nobody has to click to learn what a place is.
3. **The order flow is the same everywhere: pick the thing, pick a verb, pick a gold place, confirm.** Valid places light gold; the **confirm bar** at the bottom says what will happen, with cost, time and odds. Esc cancels at any step.
4. **Undo and "Orders this turn"**: every order given this turn is listed and the last one can be taken back until End turn. Removes the fear of a misclick.
5. **End turn tells you what it will do** ("4 orders will finish · 1 battle continues"), so it is never a leap.
6. **"Needs you" notices sit on top** and open the right card with one click; clubbed reports sit below them.
7. **The advisor has Do it, Why? and Another**: it can be followed, questioned or skipped, and the "Do it" button switches lens and opens the right card.
8. **The top strip is clickable**: Food "8 turns left ⚠" opens the fix; the number is the time left, not a bare stock figure.
9. **Lens buttons carry a one-line meaning** ("Economy: build, stocks, research").
10. **Bigger text** (15 px base, 12.5 px smallest) and 40 px buttons.

Still to decide when building (not blocking): sound cues for "needs you", a colour-blind-safe palette pass, and the compact layout for small screens (the mock-up has one breakpoint).
