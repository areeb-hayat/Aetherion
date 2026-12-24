# Daisy Doctrine: the living map (spec, draft)

Written 2026-12-24 from the owner's request and the Pakistan playtest (52 turns, `docs/reports/qa-pakistan/LOG.md`).
**State: section 9 is decided, except the look. Everything that needs no new art is being built.**

**The aim in one line:** you look at the map and see your country working and fighting; you act on a zone and see what it did, at once.

| Word used here | Meaning |
|---|---|
| Zone | The smallest piece of land: one building place, up to three units |
| Strike | Shelling, an air strike, a missile, a drone strike, a ship's guns |

---

## 1. Fewer, bigger zones

**Today:** 15,334 land provinces hold **108,949 zones** (every island its own). The smallest province still has three; the middle one (4,700 km²) has six.

![Today, and by the size of the province](img/living/zones-now-and-new.jpg)
*The real map around Lahore: 305 zones today, 96 with the new rule. Province and country borders do not change. The lines between zones will be made straighter than in this quick drawing.*

**The rule (the owner's choice, 2026-12-24, after seeing the picture): about 55,000 zones, 2 to 7 in every province.**

![The same land today, at 39,000 and at 55,000](img/living/zones-three-ways.png)

1. By size: 2 zones, and one more from 1,500, 6,000, 20,000, 60,000 and 200,000 km².
2. One more from 1 million people, another from 5 million.
3. Never fewer than one zone for each kind of deposit, plus one to spare.

| | Today | New |
|---|---|---|
| **The world** | **108,949** | **about 54,700** |
| A typical province | 7 | 3 to 4 |
| Pakistan | 1,702 | 781 |
| Lahore, Karachi, Quetta, East Gwadar | 5, 7, 7, 7 | 5, 5, 4, 3 |

Everything that stands at the start of a campaign fits, and 84% of the provinces keep two or more free zones. (39,000 was dropped: half the provinces would have had one or two.)

What follows from it:
- A 3D piece gets about twice the room, so it can be seen and clicked.
- A province holds fewer buildings and units. Each building must therefore give more, so that a country earns the same as today. Checked by the same bots before and after.
- Old saves do not fit the new zones. They would no longer open (question 5).

## 2. Rivers on the edges, in straight pieces

- Rivers already follow zone edges, but in pieces of about 14 km with many small turns, drawn as a soft band. From afar that reads as a smooth, wandering line.
- **New:** a river runs only from corner to corner of the big zones, in long straight pieces with sharp corners, like a strip of cut paper with a darker bank. Where no edge is near, the edge moves to the river, or the river is left out.
- What a river does stays: it slows an attack, and a bridge or ford lets an army over.

## 3. Roads, railways and bridges

- **You draw them:** pick Road or Railway, click the first zone, drag to the last. The price, the turns and the days saved are shown before you agree.
- **They join by themselves:** two roads that touch make a junction; three make a fork; a road meeting a river asks for a bridge and shows its price; a road over a railway makes a crossing.
- **They take no building place.** They lie on the zone, belong to it, and change hands with it. A strike on the zone can cut them. A cut road is drawn broken and costs a little to mend.
- **What they give (today's figures, kept):**

| | Army speed | Supply | Output of both ends |
|---|---|---|---|
| Road | +35% | 25% cheaper | +1.2% |
| Highway | +90% | 45% cheaper | +3% |
| Railway | three times as fast | 65% cheaper | +4.5% |

- **Oil:** see question 3.
- The country starts with its real main railways and highways where we have the data; the rest is ours to build.

## 4. Strikes: hit a zone, see it now

**What was wrong (playtest and code):** you aim at a province; the result comes days later; a battery takes at most 5% a day off a unit, and only one we have found; an air strike often reports nothing.

**New rules**
1. **You strike a zone.** Everything on that zone is hit: its units, its building, its road.
2. **It happens when you order it.** The shells fly, the zone burns, the numbers drop, the card says what was lost. The turn does not have to end.
3. **Each battery, air group, ship or missile strikes once a turn.** Moving and striking in one turn: guns no, aircraft yes.
4. **It hurts.** First figures, to be tuned with the bots:

| Strike | Off a unit in the open | Dug in or in a city | On a building |
|---|---|---|---|
| Artillery brigade | 15 to 20% | 7 to 10% | damaged |
| Strike aircraft | 20 to 30% | 10 to 15% | out of work for some turns |
| Bombers | 25 to 35%, all units there | 15% | destroyed at good odds |
| Cruise or ballistic missile | 35 to 50% of one unit | 25% | destroyed |
| Drones | 10 to 15%, never miss | 5% | damaged |

5. **Strikes soften, soldiers take.** A unit cannot be wiped out from the air alone: below 20% it breaks and falls back a zone.
6. **The price:** ammunition or explosives, shown first. Air defence and fighters can stop aircraft; their guns answer ours if they have seen them. The odds are shown before you agree.
7. **Final:** a strike cannot be undone, and loading a save gives the same result.
8. **They play by the same rules.** Their strikes come in the living week, one after another, and the camera can follow each.
9. **Nuclear weapons stay as they are:** a decision on its own, never one click.

## 5. The living map: what you see

**Rule: every 3D piece is something true in the game.** No smoke from a works that stands still; no lorries on a road without trade. That makes the map readable instead of pretty only.

| On the zone | Piece | It moves when |
|---|---|---|
| Oil | Black pools soaked into the paper, a rig with a nodding pump, tanks | it pumps; stands still when closed or bombed |
| Gas, coal, metals, rare materials, uranium | Flare stack; open pit with a digger; drill tower; fenced pit with drums | the output of the turn |
| Farm land | Strips of field, a tractor, silos | green, gold and bare with the seasons |
| Water power, wind, sun | Dam with falling water; turning blades; tilted panels | the power made |
| Works (steel, electronics, arms) | Halls with chimneys or clean roofs; a yard where the goods pile up | the line runs; the goods lie there until sold |
| Towns and cities | Paper houses that grow in number with the people; lights at night | people move in, or leave |
| Ports and airfields | Cranes and ships; a runway with aircraft of ours on it | a deal is carried out, a wing flies |
| Roads and rail | Lorries, trains with the goods they carry | trade and armies on that road |
| Buildings going up | Scaffold and crane that rise by the turn | the works go on |

**Fighting:** tanks drive and fire, guns recoil, aircraft fly in from their own base, smoke stands over a hit zone for the turn, a wreck and a scorched mark stay for some turns, a front line of trenches grows where armies stand long.

**Unrest and disaster:** a crowd with banners, tents of refugees along the road, flood water over the fields, a burned forest.

**What it replaces:** the flat signs for resources and buildings when close. From afar the signs stay, since a rig cannot be read from 2,000 km.

**Keeping it fast:** the same rules as now: 60 pictures a second on the RTX 5050, playable on an RTX 3060; no freeze above 50 ms. Only what is on screen moves; three levels of detail; one switch in Settings for "still map".

## 6. Paper people and paper world

The balance of paper and realism is chosen from the sample (question 1). In all three:
- **Ground and people are paper; machines and buildings are real materials standing on paper.** That is one clear rule, and why the two do not clash.
- People get visible paper grain, a cut edge with a white core, two or three layers with real shadows, and joints at neck, shoulder and hand.
- **They act:** breathe, blink, turn the head, lay a paper on the desk, sign it, slam it, look away when they lie badly. A minister who is loyal stands closer than one who is not.
- The leader's room changes with the state of the country: a portrait falls when a war is lost, a window shows the crowd when unrest is high.
- Letters unfold, a treaty is signed on the page, a torn treaty tears.

**Every new piece is shown to the owner first, as pictures, in sheets of about ten.** Nothing goes into the game before the yes.

## 7. What the playtest asks for

Fixed already (see the run log): about the figures, wars that ended themselves, ceasefires, undo, lies, the generals. Still to build:

| Wish | What to do |
|---|---|
| Building is hard to find | A Build panel: pick the building, the good zones light up with what each would give, click one |
| Revolts one at a time | One button "Calm all", with one price and what each region wants |
| "Why are they angry?" | Every province and the Unrest card list the causes with their points: war +22, prices +8 |
| Marches of 10 turns | Send by rail, by air or by ship, with turns and price side by side |
| Allies who sit still | On the war question: who will come, who might, and a button to call them |
| War without knowing the odds | On the war question: their army against ours, their nuclear weapons, how long and how dear |
| Offers dearer than the market | An offer says "8% above the market"; the default button is never the bad one, and never an enemy without a word |
| Choices without a price | Every letter shows for each answer what it costs and brings (done for the chips, the pictures to follow) |
| Great friends in one turn | Regard rises with time: each kind of kindness works fully once in ten turns |
| Same three wishes of the people | Wishes drawn from what is really short in their province |

## 8. More that would make it better

1. **The week as a small film.** After End turn the camera visits the three things that matter most: the battle, the finished dam, the ally who left. Skippable. Shareable as a clip.
2. **A plan on the map.** Draw arrows for a whole attack; units carry it out over several turns, and it says at once what will not work.
3. **Unit stories.** A brigade keeps its name, its fights and its commander. You will mind losing it.
4. **Weather and seasons that count.** Mud stops tanks, snow closes passes, a monsoon floods the plain. Seen on the ground and told two turns ahead.
5. **Trade you can watch and raid.** Goods travel on real roads and sea ways; a blockade is ships standing across them.
6. **A rival with a face.** One leader takes against you, remembers what you did and answers in kind.
7. **A museum of your game.** At the end: the map turn by turn, the great battles, who stood by you.

Recommended first: 1 and 2. They give the most for the living map we are making anyway.

## 9. What the owner decided (2026-12-24)

1. **The look:** still open, comes with the sample. Nothing in 3D is built before that.
2. **Zones: about 55,000**, 2 to 7 in every province by size, people and deposits (section 1). First 39,000; changed the same day, because half the provinces would have had only one or two.
3. **Marches cost oil,** less on roads, least by rail. The way is found by the game: the quickest and cheapest. No paths set by hand.
   **All amounts must be realistic together:** what a well gives, what a store holds, what a tank brigade burns. "It shouldn't be such that a well only gives me 3 oil per turn but moving a tank costs 5."
4. **Strikes: once a turn,** missiles too.
5. **Old saves are purged** after every drastic change like this. The game is not live, so no save needs keeping.
6. **Every import is paid for** as it comes. The AI countries' economies, trade and budgets must be sound and realistic too.
7. **The unrest engine is too harsh:** improve it.

**Winning a war lifts the country.** Battles won and cities taken make people proud: less unrest, more support, and hardship weighs less. Joy fades turn by turn, faster in a long war, and the dead take from it. Losing does the opposite.

### Factories that research, and units that need a home (owner, 2026-12-24)

- The tank factory, the aircraft factory and the naval shipyard can only build what we know how to build: researched, bought, or got in some other way.
- A better design (a fifth-generation jet) is worked out **in the factory**: it costs money, goods and turns.
- What one factory works out, all our factories know. One can research while another goes on making the older kind.
- What is made needs a **home**: land units a military base, aircraft an airfield, ships a naval base.
- No room there: the unit waits at the factory and cannot be used. That factory makes nothing more until it is housed, but it can go on researching.
- More rules of this kind across all parts of the game, so that everything works as in life.

### Bunkers and air defence (owner, 2026-12-24)

- They do **not** cost a zone: they stand on a zone beside whatever else is there. A base or a fort takes the whole zone.
- One bunker and one air defence, each with **levels**: it starts small and is upgraded. The kinds of today become those levels.
- Each level must be felt: bunkers strengthen the defence of their zone and cut the losses from shelling and raids; air defence stops more aircraft and missiles.

### Kinds of factory, and the way to a nuclear weapon (owner, 2026-12-24)

- Separate factories for **ammunition, explosives, tanks, aircraft, ships and missiles**.
- A country without nuclear weapons researches them at its **nuclear plant**. Once that is done the missile plant knows it too, and only then can a nuclear weapon be built.
- Every unit has **one purpose**, and it is told in plain words when recruiting it and when researching it.

### Air bases have health; what a nuclear weapon leaves (owner, 2026-12-24)

- An air base has **health**. Attacks lower it. Below a set level the aircraft there cannot be used until the base is repaired.
- A nuclear weapon hits **several zones at once, across province borders**. What stood there is beyond saving and has to be built anew.

### Striking from a base (owner, 2026-12-24)

- Click an air base: go through **every unit stationed there**, each with its range and what it is best at.
- Pick a unit: the zones in range **light up**. Click an unfriendly zone, **confirm**, and it strikes.
- The same for missile silos, for artillery when shelling, and for missile units on land.

## 10. The order of work

Each slice ends in a game that works, with its checks, and pictures for the owner.

1. **Strikes on zones, at once** (no new art needed; fixes the largest complaint)
2. **Zones by size, straight rivers**, and the balance of buildings and units after it
3. **Roads, railways, bridges** drawn by hand, with junctions
4. **The first ten 3D pieces** after the yes: oil, coal, metals, farm, city, steel works, power, port, airfield, building site
5. **Units and fights** in 3D with their animations
6. **Paper people**: new material, joints, gestures, the room
7. **The playtest wishes** of section 7
8. **The week as a film, and plans on the map**
9. Tuning with the bots, speed, a new playtest by clicks, release

## Where the build stands (2026-12-24, evening)

**Done and committed (not pushed):** mood engine, real amounts, factories and homes, the way to the bomb, marches that burn oil by road or rail.

**Strikes: the engine is written, nothing uses it yet.** `src/store/zoneStrike.ts` (`zoneReach`, `planStrike`, `strikeZone`, `bestZone`), figures in `src/config/strikes.ts`, base health in `src/store/baseHealth.ts`. It compiles; it has no checks of its own and has never been run. Still to do:
1. Player: `clickStrike` / `askOrder` / `OrderHint` aim at the zone clicked, say `planStrike`, confirm, then `strikeZone`; clear the undo list afterwards (a strike is final). Light the zones in range in `WorksLayer`. Drop the old "Aim" button.
2. Base card: go through the units there (range, `purposeOf`, struck or ready), health and a repair button; silos and batteries the same.
3. The others: `enemyStrikes` (airWar) and the shelling in `aiDoctrine` call `strikeZone` through `bestZone`, once a turn each, spread over the week. Strikes on ships at sea keep the old mission.
4. Guns that fired may not march that turn. Effects on the map land on `targetZone`.
5. Checks for all of it; old checks that expect days of missions move openly.

**Known slow spot:** the Saudi 8-year check fails its speed limit (about 105 to 119 ms for the slowest days). The commit before the marches fails it too, so it came earlier. Measure again once the others strike once a turn.
