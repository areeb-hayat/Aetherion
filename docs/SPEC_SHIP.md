# Daisy Doctrine (first called Aetherion): the shipping spec

Written 2026-12-23 from the owner's request and 16 answers. **State: approved 2026-12-23 ("start building", owner afk): slices 1 to 16 are being built in one go.**
Picture of the target: `docs/mockups/ship.jpg` (page: `docs/mockups/ship.html`). It is the real map, recoloured; the numbers are examples.

This replaces, where they differ: `SPEC_HUD.md` (words instead of icons, the right dock, the advisor bar, the four lens buttons), `DESIGN.md`, and `HANDOVER.md` section 3 (flat pastels, square corners).
Kept: plain words, the war, arms, diplomacy and development rules, seeded luck, all checks.

**Shipped means:** the owner sends a friend a link, the friend installs it, picks a country, and plays to an ending without help, without a freeze, and wants a second game.

---

## 0. The owner's word of 2026-12-24 (wins over the rest of this paper)
1. **The look:** paper texture and neo-brutalism back, serious signs, light and dark for the whole screen. Replaces "look 3", the dark bars and the coloured painted icons.
2. **The map:** solid zone colours by ground on our own stepped terrain. No natural terrain picture.
3. **The screen:** all buttons, the small map and End turn on the left. What a click opens is on the right.
4. **Goods:** ammunition, explosives, steel, aluminium and electronics are made, not natural. A click on any good lights the provinces that make it; for a natural one, those that could are dimmer; the rest is grey.
5. **The market:** we post goods at a price. Next turn buyers come, or nobody does. We choose whom to sell to. Nothing of ours is sold by itself any more.
6. **Three units to a zone, always,** for every kind that stands on land, the starting armies too. No exception in a battle (this replaces 6 in the open and 8 in a city).
7. **Lakes are zones:** units go round them. Only an oil or gas rig, a fishing harbour or a wind farm can be built there.
8. **Every unit card says what the unit can do.**
9. **The name is Daisy Doctrine**, for now, with the daisy as its logo. The game opens with the daisy film.

## 1. What the owner decided

| Topic | Decision |
|---|---|
| Style | Dark war room bars round a bright map; people, treaties and battle reports stay cut-paper cards |
| Map | Crisp country colours far out; **our own stepped land** close up: flat cut pieces that follow the zones, never photographs (the owner's word, 2026-12-24); the country colour glows along its borders |
| Colours | Strong flag-inspired colours for the big powers; about 60 more shades; never close to anyone nearby |
| Icons | Small painted objects in their own colours, one family, known without words |
| Layout | Map first. Slim top bar, round view buttons bottom left, small map and End turn bottom right, notices as icons on the right edge, panels only on click |
| Top bar | Two layers: the state of the country, then all stocks with the important ones first; each with amount and change per turn |
| Fog | None. Enemy land simply looks empty |
| Hidden units | Shown when next to us or spied on; otherwise the odds say "at least 2 brigades" |
| Turn | A living week of about 1.5 s, then one results card. Press again to skip |
| Peace | Rivals who race us, national projects, crises and stories, politics at home |
| Winning | Several victories, each a visible race; an ending screen; may play on |
| Length | Chosen at the start. Default 8 to 12 hours, never stale |
| Audience | The owner and friends: an installer by link, no store |
| PC | Built on an RTX 5050, must run on an RTX 3060 |
| Sound | Music by situation, and effects; free licences, credited |
| Way of work | Stop at three looks with screenshots. **If the owner says "afk": do not stop, finish everything** |

---

## 2. Where it stands (measured 2026-12-23)

| Thing | Before | Now | Target |
|---|---|---|---|
| Length of a turn | 7 to 12 days | 7 days, always | 7 days |
| Real time for a turn | 5 to 7 s | 4.8 to 5 s | 1.5 s |
| Longest freeze, peace | 740 ms (single ones up to 3.9 s) | about 0.1 s | 50 ms |
| Longest freeze, India at war | 2,074 ms | 259 ms | 50 ms |
| Graphics chip used | built-in Intel, low detail | RTX 5050 (seen in the desktop app) | the RTX, high detail |

"Before" and the peace figures: development build on the Intel chip. The war figure "now": eight turns against Pakistan in the new desktop app on the RTX 5050, with the check suite running beside it.

**Already fixed today:** the clock ends itself on the last hour of the week; battles no longer cut a week short; the corner map repaints only what changed; the world recolours at most once a frame; the market table is no longer rebuilt for each question; the long diagonal war line is gone; the grey fog squares are gone.

**About the desktop app.** It is a real Windows program with its own window. It draws with the web engine that is part of Windows. That engine uses the graphics card fully. The freezes came from our own code, not from the engine, so no rewrite in another engine is planned.

---

## 3. What is wrong with the screen today (the unslop audit)

- **312 buttons, 43 checkboxes and drop-downs, 36 topic cards** behind four word buttons.
- The top bar shows five numbers and **no icon**. It shows turns left, not amounts. The money line shows what we borrow, not what we gain or lose.
- Three permanent blocks (left column, gold advice bar, right dock) take about **a third of the map**.
- Spacing uses **more than 20 different steps**, many off the 4 px grid (2, 6, 10 px).
- About 590 of the texts use the two smallest sizes. Everything looks equally important.
- 13 pastels for 276 countries; 10 of the 78 colour pairs are near twins.
- Units, "HELD" labels, battle signs and rebel signs lie on top of each other at the front.
- Peace asks nothing: Estonia with no orders went from stability 71 to 94 and got richer.

**Direction (five lines)**
- **Product:** a turn-based game of running one real country on a map of the whole world.
- **Character:** weighty, bright, readable at a glance.
- **World:** a war room at night: dark steel, a lit map table, paper files and brass.
- **Moments:** the map, and the paper card that lands after each week. Everything else stays quiet.
- **Signature:** the brass End turn plate, and brass rings on the map for "you can act here".

---

## 4. Look and measures

All of it lives in `config/tokens.ts`. A check fails on any value outside it.

| Token | Value |
|---|---|
| Spacing | 4, 8, 12, 16, 24, 32 px only |
| Edge of the screen | 24 px |
| Heights | top layer 56, second layer 40, row 32, button 40, End turn 64 |
| Round buttons / notice icons | 56 / 48 px |
| Panel width | 320 (card), 400 (panel), 720 (table: trade, forces) |
| Corners | bars 0, cards 12, buttons 8 |
| Text sizes | 12, 14, 18, 24, 34. Nothing below 12 |
| Weights | 500 and 600 |
| Type | Inter for figures and labels; Source Serif 4 for country names on the map and card titles |
| Bars | ground `#141d24`, text `#f1ead9`, quiet text `#a9b1b3` |
| Paper | ground `#f6efdc`, text `#2a251b`, quiet text `#6b614c` |
| Brass (one accent) | `#e9b949`: End turn, the picked thing, "you can act here" |
| Meaning | gain `#7fd08a`, loss `#ff8d7a`, enemy red; each also has a sign or shape |
| Motion | 120 ms press, 200 ms panel, 400 ms number roll; one curve; no loops |

Rules: numbers right-aligned in one column; same thing, same size; no box inside a box; contrast at least 4.5 to 1. Interface size 90 to 150% in settings.

---

## 5. The screen

**Top layer:** flag, name, date and turn, then money, people, unrest, support at home, prestige, soldiers.
**Second layer**, in the order the eye should land:
1. oil, food, gas and coal, ammunition
2. steel, materials, rare materials, explosives
3. aluminium, electronics, uranium

That is all 11 stocks; money is the twelfth and stands in the top layer. Each shows icon, amount, small change per turn. Under 4 turns left: the figure turns red and the icon gets a shrinking ring. No names on the bar; the name is in the tooltip.

**Click a stock:**
- the map dims; our sources get green rings, sized by how much they give;
- lines show what we buy, from whom, and which route it takes;
- dashed brass rings mark ground that could give more, each with "+0.4M if opened"; click one to build there;
- a paper card shows made, bought, used by the country, used by the forces as bars, and turns left.
- Money, people, unrest, support and soldiers work the same way: the map shows where, the card shows why.

**Bottom left, four round views:** map, build, war, world. Each changes the map and opens its panel.
**Bottom right:** small map, End turn. End turn says the one thing that matters ("3 battles go on", "Oil runs out in 2 turns").
**Right edge:** at most six notice icons with counts: battles, offers, unrest, finished work, projects, rivals. Click opens the card. Minor news goes to the chronicle only.
**Panels** slide in from the left, one at a time. Esc or a click on the map closes. The gold advice bar goes; its advice becomes a brass ring on the thing itself, with the reason in the tooltip.

**The 36 topics become 12 panels:** Country, People, Money, Build, Stocks, Research, Forces, Recruit, Wars, Countries, Trade, World council. Every action that exists today keeps a place; a check walks the list of today's actions and finds each one.

**Pictures instead of words**

| Today | Then |
|---|---|
| Stability 71 | a dial with four coloured parts, and arrows for what pushes it |
| Budget list | two stacked bars, in and out, drag a tax and see next turn change |
| Relations list | a ring of flags, near is friendly, far is hostile |
| War score text | a tug-of-war bar, tiredness as two draining columns |
| Odds text | a split bar in both flags' colours with the likely losses |
| Growth | one line over time with marks for what caused each bend |
| People | a figure row by class, face shows mood |
| Research | a tree with pictures of what each step gives |

---

## 6. Icons

One set, about 90 icons: 11 stocks, 6 country values, 12 panels, 20 orders, 8 unit kinds (existing drawings), unrest, crises, projects.
- Drawn as vector pictures on a 32 px field: light from top left, two or three tones, a thin light edge so they read on dark and on paper.
- Sizes 20, 24, 32, 48. Sharp on every screen.
- The existing cut-paper stock icons are the base where they are good.
- **Unrest** has four steps, told apart by shape as well as colour: calm (no icon), grumbling (speech mark), protest (raised fist with a sign), riot (fist and flame), revolt (torn flag). They grow with the size of the crowd.
- Test: at 24 px, on dark and on paper, each icon next to every other. The owner judges the sheet at look 2.

---

## 7. The map

**Colours**
- About 40 powers have fixed colours: India orange, Pakistan green, China red, Russia deep blue, USA navy, France blue, Germany slate, Brazil bright green, Japan rose, Iran sea green, and so on.
- The rest take one of about 60 shades from an even spread, given out so that neighbours, neighbours of neighbours and countries across a narrow sea are as far apart as possible.
- The slice first measures what distance is possible, then fixes that number in a check. It must beat today's closest pair (11.6) by far; the aim is 30 for neighbours.
- Neighbours also differ in lightness, so they part without colour. A colour-blind setting uses a second set.
- Colours never change during a campaign. Taken land shows stripes in both colours until it is annexed.

**Zoom**

| Distance | You see |
|---|---|
| World | flat rich colours, big country names bent along the land, dark sea with depth |
| Region | provinces as thin lines, capitals, rivers; hills and mountains rise in flat cut steps, in the country's colour |
| Country | the steps in full; each zone in the flat colour of its kind of land (forest, desert, snow, farmland); the country's colour thins to a glow along the border |
| Province | the same steps up close, city shapes by size, roads, rail, ports, plants, bases, project sites |

- **The land is our own stepped terrain.** Every zone is one flat piece, as high as its ground, with a darker side face, an inked edge and a small hard shadow; every step edge lies on a zone border. The colours of forest, desert, snow and so on are ours, one flat colour a zone. No photographs and no smooth relief: the 32,768 px ground pictures first planned here were built, and dropped again because the owner missed the steps. A check keeps them from vanishing again.
- Full screen resolution, smooth edges, lines the same width at every zoom.
- Zoom goes to the pointer and glides. Names fade, never jump. Names never overlap; the larger country wins.

**War**
- One thick front line on the real contact line, in both colours, moving during the week.
- Far out: one marker for each stretch of front with a strength bar. Closer: brigades. Close: single units. **Nothing may overlap**; markers push apart, with a thin line to their place.
- Orders are arrows. Width is strength, colour is the odds, and a click on the arrow changes it.
- Battles: a round marker split like the odds bar. Click for the paper report.
- Supply shows only when something is wrong: a broken line and a red petrol can.
- "2 HELD", "REBELS" and the like become icons.

**No fog, hidden units**
- Enemy land has its normal colours and looks empty.
- An enemy unit shows if it is next to our land or troops, in range of our radar or ships, or seen by spies or satellites.
- A battle or attack uncertain about the defender says "at least 2 brigades", and the odds become a range.
- The fog toggle, ghosts and grey ground go.

---

## 8. The week

- Press End turn. In about 1.5 s: units slide along their arrows, battles flash, land changes hands, building sites grow, the numbers in the bar roll.
- The camera does not move by itself.
- Press again, or space, to skip to the end.
- Then **one** paper card: the week in at most five lines, each with an icon and a number, worst first. Decisions that need an answer are on it. Nothing new: no card.
- The world is calculated in small slices during the week. If a big war needs longer, the week lasts longer; it never freezes.
- A click answers in under 100 ms even while the week runs.

---

## 9. Peace

**Rivals.** Three to five countries that fit ours get a face, an aim and a plan. They race for the same markets, allies, projects and records. A panel shows each race as lanes. They gloat, offer, cheat and can be hindered or joined.

**National projects.** Two at a time, four to six stages, each stage a choice (fast, cheap or safe). Seen on the map as they grow.
First set of 14: high-speed rail, canal or strait port, new capital, dam and irrigation, desert solar field, nuclear power, chip industry, space programme, world fair or games, wealth fund, universities, health for all, housing drive, land reform. Which are offered depends on land, wealth and people. They change real values that already exist (output, stocks, unrest, prestige).

**Crises and stories.** Chains, not single questions: drought to bread prices to protest to election. Twelve chains in the first set, each three to six steps, set off by the real state of the world, with an outcome that is remembered. The 26 single decisions that exist stay as filler between them.

**Politics at home.** Support is a value that drifts down unless earned. Parties and groups want named things; promises are written down and come due. Elections where the country has them; elsewhere a struggle at the top. Losing does not end the game: we go on under a rival's programme for a term, with fewer choices.

**The test of peace:** a country with no orders at all must lose support and fall behind its rivals. Today it gains.

**Rhythm:** something worth deciding in at least three of four turns; never more than three things at once.

---

## 10. Winning and length

| Victory | Won by |
|---|---|
| Conquest | holding a set share of the world's land and people, quiet |
| Economy | the largest output, held for a time, and no hunger or default |
| Diplomacy | leading a pact that holds most votes on the world council |
| Progress | finishing the last project of three: space, energy, medicine |
| Prestige | the best name in the world at the end year |

- All five are open from the start. A panel shows us and the best three rivals in each. Rivals can win too, and we are warned well before.
- The ending: a story of the campaign in pictures, map then and now, the chronicle, records, a rank. Then "play on".
- Owning all 15,259 provinces is no longer the only ending.

**Chosen at the start**

| Pace | Length | What changes |
|---|---|---|
| One evening | about 2 to 4 hours | building, research, projects and growth much faster; shorter victories; three rivals |
| **Several evenings (default)** | **8 to 12 hours** | the normal rules |
| Grand campaign | 25 hours or more | slower, longer races, more stages and chains |

Movement and battles keep the same speed in all three. The shares and factors are **not guessed here**: the slice plays full campaigns by script, measures how many turns each victory takes, and sets them. Then the owner's own play decides.

Against staleness: every pace has three ages (rise, rivalry, reckoning). Each opens new projects, weapons and crises, and one great world event changes the board.

---

## 11. First ten minutes

1. Title: the menu at the left (Continue, New game, Load, Settings), the name at the right under the daisy. A still picture, no globe (owner, 2026-12-24).
2. Pick a country on the globe. The card shows the flag, five bars, strengths, dangers, and how hard it is. Six are recommended.
3. Pick pace and difficulty. Start.
4. Three things glow in turn: a stock that runs low, a place to build, End turn. No text walls.
5. By turn 5: first building, first deal, first rival met, first story.

From click to playable: under 10 s. "Take every province" as opening advice goes.

---

## 12. Sound

- Music: title, calm by day and by night, tense, war, victory, defeat. It changes on the beat, over 4 s.
- Effects for clicks, orders by kind, building, coins, battles by size, alerts by weight, the end of a week.
- Only CC0 or CC-BY; each file, author and licence in `CREDITS.md` and on a credits screen. Today's generated sounds go.

---

## 13. Saves and trust

- Saves become **files on disk** (in the app's own data folder), not browser storage. Today storage fills by about turn 15 with several saves, and a failed save is silent.
- Save every week, keep the last five, plus named saves with a small picture, date and turn. Delete any of them.
- A save that fails says so, in words, at once.
- A save from other rules says so and is not opened by "Continue".
- A crash costs one week at most; the app offers the last save.

---

## 14. Known faults to fix on the way

| Fault | Slice |
|---|---|
| "Continue" does not check the rules version (`lib/saveSlots.ts`) | 1 |
| Failed saves are silent (`lib/deferredStorage.ts`) | 1 |
| Autosaves cannot be deleted (`SaveLoadModal.tsx`) | 1 |
| Buildings placed by a map click cannot be undone or listed (`Shell.tsx`) | 7 |
| Money line shows borrowing, not the real change | 6 |
| Notices cover half of a card | 7 |
| Battle report contradicts itself (`sim/battleReport.ts`) | 8 |
| Wrong text about peace (`store/peaceOutlook.ts`) | 8 |
| A market says 4 turns, takes 5 | 8 |
| Old weapons list beside the new arms market | 8 |
| An attack on a neighbour takes 5 turns to start | 4 |
| Search box keeps old text after a choice | 7 |

---

## 15. Slices, in order

Each is done when it plays in the desktop app, has checks, passes the full suite and has a screenshot in the run log.

| # | Slice | Done when | State |
|---|---|---|---|
| 1 | **Fast and safe**: the 1.5 s week, skip, saves as files | 1.5 s in peace; 60 turns and 20 saves without a lost one | **done** |
| 2 | **Colours** | distance check passes; world, Europe, Africa and South Asia shown | **done** |
| 3 | **Map in high detail**: our stepped land | four zoom levels sharp at 4K; the steps drawn when near; panning at 60 pictures a second | **done** |
| 4 | **War map**, hidden units | India against Pakistan readable at all zooms; no overlap | **done** |
| | **LOOK 1: map and colours** | the owner judges screenshots | |
| 5 | **Measures and icons** | token check; icon sheet | **done** |
| 6 | **Top bar and stock map** | all 12 with amounts and changes; clicking each shows sources and chances | **done** |
| 7 | **Layout**: views, panels, notices, 36 topics into 12 panels | every old action found; map covers at least 85% with no panel open | **done** |
| 8 | **Cards and charts**: place, unit, country, battle, the week; unslop pass over every text | the nine passes and their checklist | **done** |
| | **LOOK 2: the interface** | the owner judges screenshots | |
| 9 | **Politics at home** | a country without orders loses support | **done** |
| 10 | **Rivals and victories**, endings | each victory reached by a script | **done** |
| 11 | **National projects** | 14, each seen on the map | **done** |
| 12 | **Crises and stories** | 12 chains; no dead end | **done** |
| 13 | **Pace and balance** | full campaigns by script in all three paces; numbers set from them | **done** |
| 14 | **Sound** | all situations; credits | **done** |
| 15 | **First ten minutes** | five countries started by hand, small to large | **done** |
| 16 | **Installer** | clean install, play, update, remove; a one-page guide | **done** |
| | **LOOK 3: the full game** | the owner plays it | |
| 17 | What the owner and friends find | the list is empty | to do |

**After look 1 and 2** work goes on only after the owner's word, unless they said "afk".

---

## 16. How it is proven

- Speed on the RTX 5050, in the desktop app, for Estonia, India and China, in peace and in a big war, at turns 1, 50 and 200: 60 pictures a second while moving the map; longest freeze 50 ms; week 1.5 s (2.5 s in the biggest war); click under 100 ms; start under 10 s; load under 5 s; memory steady over 200 turns.
- **There is no RTX 3060 here to test on.** A friend with one runs a built-in speed test and sends the result. Until then that promise is not proven. Quality steps down by itself if pictures drop under 50 a second.
- Picture checks: overlap, text cut off, spacing, contrast, at 1366 x 768, 1920 x 1080, 2560 x 1440 and 3840 x 2160.
- All present checks stay; none is weakened. If a rule changes on purpose, the check changes in the same slice and the run log says why.

---

## 17. Choices I made, to change if you like

- Source Serif 4 for names and titles; Inter stays for figures.
- The five victories and their names; the 14 projects; 12 crisis chains; three ages.
- Losing an election does not end the game.
- Brass as the one accent. Dark blue sea, so the country colours stand out.
- Gas and coal stay one stock, as in the rules today.
- The installer will not be signed. Windows will warn friends about an "unknown publisher" the first time; a signature costs money every year. Say so if you want one.
- Night mode of the map goes. One look, done well.

## 18. Not in this version

Playing against people online, stores and achievements, Mac and Linux, other languages, a scenario editor.
