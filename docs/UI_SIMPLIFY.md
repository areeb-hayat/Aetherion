# UI simplification plan (owner request, 2026-12-17)

Owner: "very confusing and overwhelming... I can't figure out how to use any features... everything should be collapsible, use icons and the laws of UI, make it actually playable."
Map rendering is out of scope. Keep the neobrutalist cut-paper look (square, flat, ink outlines, day and night).

## What is wrong (measured at 1280x720, shots in docs/img/ui-before/)
- Forces tab: 78 controls, 1,940 px of content in a 346 px window. Overview: 1,740 px. Province panel: 2,213 px, 40 buttons.
- Budget tab scrolls sideways. Six tabs are cut off at the panel edge.
- 8 text buttons bottom-left, 11 three-letter map modes, a key legend, a checklist and two panels all on screen at once.
- Related things are split: Statecraft, Your state, Command, Governments, Chronicle, Statistics, Post, Briefing, Log.
- Long explanations are printed instead of shown on demand.

## Rules (each maps to a UI law)
1. **One drawer at a time** plus one selection card. Opening one closes the other drawer. (cognitive load)
2. **At most 7 choices per level.** (Hick, Miller)
3. **Progressive disclosure:** summary first, sections collapsed, open state remembered. Every panel, card and overlay collapses; `H` hides all.
4. **One primary (yellow) button per view.** (Von Restorff)
5. **Targets at least 36 px**, frequent actions at screen edges and corners. (Fitts)
6. **Familiar strategy-game layout:** resources top, icon rail left, selection right, alerts bottom. (Jakob)
7. **Group what belongs together** and space groups apart. (proximity, common region)
8. **Feedback within 0.4 s** for every click, with cost and time shown before confirming. (Doherty)
9. **Icon plus label** for navigation; icon plus number for resources; every icon has a tooltip. Words for meaning, never codes (no SOV, DIP, COA).
10. **No paragraphs on screen.** One line; the rest behind an info icon.
11. Nothing overflows, nothing scrolls sideways, nothing overlaps.

## Layout
| Area | Holds |
|---|---|
| Top bar | flag and nation, date and speed, 4 resources (money, people, army, stability), each opens its drawer |
| Left rail, 6 icons | Nation, Army, Build, World, People, History |
| Right card | whatever is selected: province, unit or country |
| Bottom left | one **Inbox** with a count (replaces Post, Briefing, Log, warnings, decisions) |
| Bottom right | Map mode (one button with a pop-up of named icons), zoom |
| Menu (Esc) | save, load, settings, how to play, keys (the key legend moves here), quit |

## Where everything goes
| Drawer | Sections (collapsed by default, the first open) |
|---|---|
| Nation | Summary, Budget and tax, Policy, Living standard |
| Army | War (goals, fronts, losses, what next), My forces (grouped by type, expandable), Recruit, Commanders, Nuclear |
| Build | What I am building, Build in selected province, Research |
| World | Countries (list, click opens the country card with every action including war), Alliances and UN, Trade and abroad |
| People | Government and ministers, Security, Plots |
| History | Timeline, Wars, Statistics |

**Province card:** name, owner, 4 icon numbers, then three buttons: **Build**, **Defend**, **Connect**. Ground, stability, war, resources collapsed below.
**Build picker:** grid of icon tiles (use the unit and building models) in categories; tile shows cost and days; unavailable tiles greyed with a lock and the reason on hover; pick tile, pick zone, confirm.
**Army list:** one row per group with a count, not one row per unit.
**First hour:** one next step at a time with an arrow pointing at the button, dismissible.

## Icons
One family, code-drawn SVG, square caps and mitred joins, 24 px grid, in `src/ui/icons/`. An open-source set (Lucide, ISC licence) may be adapted to square ends.

## Phases (push after each, game stays playable)
1. Kit: `Drawer`, `Section` (collapsible, remembered), `IconButton`, `Tile`, `Tooltip`, icons, and an overflow check.
2. Frame: top bar, left rail, Inbox, map-mode pop-up; remove the old buttons and legend.
3. Drawers: Army first (worst), then Nation, World, People, Build, History. Delete the old panels as each moves; split `StatecraftPanel.tsx` (2,100 lines).
4. Province, unit and country cards; build picker.
5. Guidance: next-step hint, empty states that say what to do, plain-word tooltips on every number.

## Done means
- At 1280x720 and 1920x1080, day and night: no overflow, no sideways scroll, no overlap.
- A closed or collapsed panel leaves at least 60% of the map visible with one drawer and one card open.
- Each of these takes 3 clicks or fewer from the map: build something, recruit a unit, move it, declare war, sign a treaty, set tax, start research, save.
- No feature lost: every row of `docs/SCREENS.md` is still reachable; update that file.
- Before and after screenshots in `docs/img/`.

## Found on the way (rules, for claude-darth)
- Forces tab says Italy is **landlocked** (naval forces 0). Check coast detection for all nations.
