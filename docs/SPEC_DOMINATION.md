# Spec: domination

Written 2026-12-29, on the owner's long message of that day, a second one the same day (use of goods, fuels, dams, requests, producers), and the answers to the questions asked after each.

**Status: built, slices 0 to 19 (2026-12-30); slice 20, whole games by clicks, is written down in `docs/RUN_LOG.md`.** Approved by the owner on 2026-12-29 with the second message's additions, which are in. A third message the same day (4.1 health of every building, 8.5 dams that break in two steps, lakes that lie in the land) added to it and said: **carry on and build all of it, checked and working.** The drawings (`docs/mockups/domination/index.html`) are therefore the guide and no longer wait for a yes. Before the building began only the missile battery fix is in the code (section 2, first row), without a new exe, on the owner's word.

How to read it: section 1 is what the owner chose. Section 2 is what was wrong and why. Sections 3 to 16 are the game as it will be. Section 17 is how it is kept free of faults. Section 18 is the order of building. **Section 19 lists every choice I made myself: strike what you do not want.** Section 20 shows that no wish was lost.

Three rules run through all of it:

1. **The zone is the unit of everything.** Fighting, holding, striking, building, showing. A province is what its zones add up to.
2. **One question, one answer.** Who holds a zone, may this be shot at, where may this unit stand, what does this cost: each is asked in one place, and the screen, the player and the AI all ask there.
3. **The table is for acting on the map. Everything to read or decide opens as a full page** in the style of the diplomacy contract.

---

## 1. What the owner chose

| Question | Answer |
|---|---|
| The old campaign? | **Purged.** New campaigns only. |
| Provinces? | **Redrawn by nature** inside the real country borders. |
| Zones? | **Even, compact, sharp-cornered**, no long strips. |
| How is the game won? | **Only by domination: hold half the world**, vassals counted. No other win, no end year. |
| When is it lost? | **When the last province falls.** A lost capital moves to the next largest town. Being a vassal is not the end. |
| What keeps taken land? | **The town.** Once it has fallen, the province stays occupied until the town is retaken. A single zone without the town is held only while a unit stands on it. |
| Air defence? | **The site, and the same thing on wheels.** The mobile battery does what the site does. No point (short-range) units. |
| Supplies in enemy land? | **Through a line home, and 4 turns carried.** |
| Wars between AIs? | **1 or 2 new ones a year, never alike:** stalemates, exchanged land, revenge. |
| Research? | **Projects with demands**, in one big tree. No ages. |
| New units? | **All four families:** armour, infantry by an academy, air, sea. |
| Buildings to remove? | Parliament, palace, stadium, place of worship, prison, arcology, maglev, vertical farm, hydrogen plant, carbon capture. **Replaced by ones that make sense, some opened by research.** |
| New town buildings? | Safety, growth, influence, town defence, work and money, health, secrets, war effort, **and own monuments with effects**. |
| New zone buildings? | Industry, war, power and water, science. |
| Copper? | **Its land becomes iron or bauxite.** The smelter goes. |
| Crises? | **Hard, and out of real events.** |
| Great works? | **Kept, each with a strong lasting bonus.** Races and records go. |
| My war ideas? | **All four:** army groups and fronts, rebels in occupied land, war goals and score, proxy wars. |
| My comfort ideas? | **Turn report page, difficulty levels, more map filters.** (Build queues and templates: not chosen, not in.) |
| Arms trade? | **Everybody knows who can make what, both ways.** |
| What does a country use? | **What stands and lives there**: the sum of its homes, works, bases and units. Not its economy. |
| A country that lacks a good at the start? | **Real import deals are already signed.** |
| Oil for a march? | **Each turn's stretch, at once**, when it is ordered. |
| Ammunition for an attack? | **At once.** |
| Explosives? | **They stay, in the same recipes.** What they are for is shown plainly. (First they were to go; taken back.) |
| Fuels? | **Coal and gas are one Energy**, burnt in different amounts. **A new oil station burns Oil.** |
| Dams? | Only where a river has **a real basin** behind it. Its zones become **a lake: water works, no warships.** |
| What may be flooded? | **Never the main town.** Anything else, after the full list of what is lost. |
| The people of the basin? | **The player chooses where they go.** The lake fills when all have moved. |
| A dam in war? | **It can be broken, and the flood comes.** |
| Real dams? | **The great ones stand from the first turn**, about 60, with their lakes. |
| Who asks for things? | **Places, for what they lack. Groups stand behind them.** At most 3 at a time. |
| A promise kept? | **A strong effect there, a small one in the whole country.** |
| Much of one resource? | **A bonus in steps**, at 3, 6 and 10 works. |
| Top producers? | **First, second and third in the world: better prices and Influence.** The first can squeeze the market. |

---

## 2. What was wrong, and why

Read in the code (0.12.0) and in a copy of the owner's Pakistan save, turn 516.

| What the owner saw | The cause |
|---|---|
| Missile batteries cannot be recruited though hundreds of missiles were made | The base asked for 18 **launchers**, a separate thing to make in the factory, and wrote "0 of 18 made", which reads like missiles. **Fixed:** missiles in stock are enough; the launchers are paid for when the battery is recruited. |
| Provinces and zones look random | Provinces are real districts with straightened edges. Zones are cut around scattered points: in 31% of provinces the largest is over 3 times the smallest, and 29% of zones are over twice as long as wide. |
| Aluminium is not in the bar; aircraft without smelters | Aluminium is in the bar's list, under "Made". The save holds five smelters: one given at the start, four begun during play. So it was made without the owner noticing. **That is the fault: nothing said what an aircraft needs, or where it came from.** |
| Nobody ordered stealth aircraft | Six silent conditions: the buyer must be short of that very kind or have a worn-out one, be unable to make its like, find the price under 40% of its money, like us and be close enough to us for so advanced a design, and get it within 60 turns. And nobody is told that we can make it. |
| Electronics never above zero | The store was full (1,568), so the plants rested. The bar showed a rest as nothing. |
| Never enough Materials | Real: 266 mined a turn, 394 used. Use grows with the economy, mines do not. |
| Use follows the economy, not what stands there | True. `STOCK_USE` in `config/stockpiles.ts` splits the world's use over the countries by people and GDP: 80% of oil, 60% of energy and 90% of materials go by GDP. Buildings only add a little on top. |
| Power stations do not use what they claim | A new station burns only as far as its power is needed, and the old ones are hidden inside the country's general use. So the card says 40 and the bar moves by something else. |
| Moving takes no oil at once | A march pays each stretch **when it has been made**, during the turn. |
| Nobody knows what explosives are for | They are in nearly every recipe, and no screen says so. |
| Requests are random | 20 fixed wishes ("two new farms", "three new schools") drawn by lot for one of six groups. None names a place or looks at what is missing there. |
| Phosphate never shown | It gives no good at all today, only a small bonus to farms. The same holds for cotton, gold and gems. |
| A click on a resource moves the map | One effect in `SubjectMap.tsx` brings the places under the eye. |
| The map cannot be pushed at the edge | It exists (`edgePan`) and is **switched off**. |
| Beaten by missiles, units run away | `fallBack` in `store/zoneStrike.ts`: a brigade under half strength retreats after a strike too. |
| Only one war | Six in ten years in the whole world, only one near the owner. |
| The peace talks are a wall of boxes | `PeaceTable.tsx` prints one box for each province and demand. |
| The tax slider sticks | It locks after each change for 60 days. |
| Crises repeat | About 20 short ones. In the save's list of cases the border incident stands 18 times. |
| AIs do not grow | In ten years they built about 26 things each, mostly markets, schools, gas power stations and hospitals, and two tank factories in the whole world. 58 countries know only five techs. |

---

## 3. The land

### 3.1 Provinces
- Country borders, coasts, people and deposits stay as they are in the real world.
- Inside a country the land is grown from its real towns outwards. **A step over a great river, a ridge or a steep change of ground costs much, so borders come to lie there.**
- Edges are then cut into **few straight pieces with clear corners**. Two neighbours share the very same line: no gaps, no overlaps.
- Each is named after its main town. About as many as today (some 15,000).
- Bent borders are kept along nature only; a province is never a strip: at most 2.2 times as long as wide, except on islands, narrow coasts and in narrow valleys.

### 3.2 Zones
- 2 to 9 in a province, as now. **The largest is at most 1.5 times the smallest; none is more than 1.8 times as long as wide.** Exceptions as above, and they are counted and listed.
- One is the **urban zone**: it holds the main town and lies on it, not in a corner.
- Every deposit lies in a zone of its own, as now.
- Corners are cut (chamfered), so a zone looks solid and drawn on purpose.

### 3.3 Rivers
- **River zones go.** A river is a border with a rule.
- Crossing one without a bridge **takes a whole turn** and the attacker fights at a disadvantage that turn. With a bridge: no wait.
- Bridges belong to roads, can be struck, and are repaired. Engineers lay a crossing in one turn; light tanks and marines cross without waiting.
- Ships stay on the sea and in harbours. River ports and river ships go.

### 3.4 The camera
- Pushing the cursor to the edge moves the map. On from the start, can be turned off.
- **Nothing on the screen moves the camera unless its button says "Show on the map".**

---

## 4. Holding land

| State of a zone | How it comes about | How it looks |
|---|---|---|
| **Ours** | Ours by right | Our colour |
| **Occupied** | A unit of ours stands on it, or the province's town has fallen to us | The owner's colour with stripes of the holder's, and the holder's edge line |
| **Fought over** | Units of both sides on it | A battle sign |
| **Taken in** | Peace, or years of good rule | Our colour |

- **A unit enters a zone: it is occupied.** It leaves: the zone goes back at once, unless the town is ours.
- **The town has health.** It falls when its health is gone and no defender stands in it. Units, artillery, missiles and aircraft all wear it down. It heals a little each turn that nobody attacks it; a City garrison and bunkers give it more.
- **When the town falls, every zone of the province without an enemy unit is occupied in the same moment.** Zones with enemy units must be fought for one by one.
- Retaken the same way: whoever takes the town back gets the rest.
- **The same rules on our land.** An enemy on our ground can be shelled, struck and attacked like anywhere else.
- **The war map is simplified:** one front line between the two sides, stripes for occupied land, a ring of health at each town, one sign for each battle. Everything else hides until pointed at.

### 4.1 Everything built has health
- **Every works, factory, base, site, power station and town building has health.** It is on its card and, when it is not full, as a small bar on the map. Soft things (a farm, a school) have little; bunkers, silos and dams have much. Each level adds to it.
- Units, guns, missiles, aircraft and saboteurs wear it down. **Under half it stands still** (makes nothing, burns nothing). **At nothing it is a ruin**, which must be rebuilt.
- **A zone with something built on it is occupied only when no defender stands there and the health of what is built is gone.** Until then a unit on it is fighting for it. Bare ground is occupied at once.
- The holder repairs it for money and materials, over turns. It mends by itself only slowly, and not while it is under attack.
- **When the town falls, the sites of the province come over as they stand**, damaged or whole, all but those an enemy unit still defends. So taking the town spares the works; taking zone by zone costs them.
- The buildings inside the town share the town's fate: when its health falls, some of them are damaged, one after the other.

---

## 5. Fighting

- **Zone against zone.** The attacker picks one zone. The odds shown are for that zone and nothing else, and are the numbers the battle uses.
- **A beaten unit goes back one zone only if something is left of it.** Destroyed is destroyed. With no free zone behind it, it surrenders.
- **Nobody runs from aircraft, missiles or shells.** They lose strength where they stand.
- **Moving:** pick a unit and point at a zone. The way is drawn through each zone it crosses, with a number at every zone where a turn ends, what slows it, the turns in all and the oil it takes. A click gives the order.
- **Oil is paid at once, a turn's stretch at a time.** On the order the oil for this turn's stretch leaves the store and the bar shows it. Each next turn takes its own stretch at its start. Without oil the unit stops where it is and says so. An order taken back in the same turn returns its oil.
- **Ammunition is paid at once** when an attack, a shelling or a strike is ordered, and again at the start of each turn a battle goes on. Without it there is no attack; a defender without it fights much worse.
- Railways carry units farther, inside our own land.
- **Selecting:** a click on the **unit** picks the unit. A click on the **zone** opens the zone. Zoomed out, a click picks the province; zoomed in, the zone. Never both.

### 5.1 Supplies
- On our own ground a unit costs what it costs now. **In enemy land it takes food and oil every turn, more the farther it is from home.**
- The line runs through zones we or an ally hold, back to our own land. While it holds, the stores at home pay. Cut, the unit lives on 4 turns it carries.
- **No oil: no moving, no flying, no launching.** It can still defend.
- **No food:** morale falls from the first turn, strength from the third.
- A unit's card shows the turns left; a map filter shows the lines and where they are cut. A logistics hub makes them longer.

### 5.2 Army groups and fronts
- Several units form a group with a name. The group gets a front (a line drawn over zones) and one order: **hold, advance, or fall back.**
- Each turn it spreads its units along the line and attacks only where the odds are above a mark the player sets. It obeys the same rules and pays the same prices as single orders.
- A unit taken by hand leaves the group's order until given back.

### 5.3 Pillage
- A unit on an occupied zone with a building or a resource works may pillage it: **money and goods now, once.** The site stands still until repaired, civilians die, our good name falls and resistance rises.
- The window says all of this before the yes.

### 5.4 Resistance
- Each occupied province has a resistance from 0 to 100. Pillage, civilian deaths, hunger and hard rule raise it. Garrisons, food, rebuilding and time lower it.
- From 40: sabotage (a railway, a depot, a site). From 70: **armed rebels appear on a zone** and fight for the town.

---

## 6. The sky, strikes and missiles

- **Patrol is gone.** Fighters engage every enemy aircraft in their range by themselves, from their base or carrier, as long as they have oil. Ground attack aircraft, bombers and drones do not.
- **Radar** makes them meet the enemy earlier: more fighters rise in time and hit more. Without radar, some come too late. The card shows both numbers.
- Before a strike the player sees what is known to rise against it.
- **Air defence sites:** while one is being placed, the zones it would cover light up under the cursor, **counted in zones, not a circle, on the map and on the small map.** Zones already covered are shown fainter.
- **Air defence batteries** are the site on wheels: same cover, same interceptors. Researched in the missile factory, recruited at an air base, driven with the army. They cover nothing while they move.
- **The strike screen is drawn anew.** No red paint over the land. In reach: a thin line around the area. Targets: a small sign on each, bright if it can be hit, grey with its reason if not. A pick shows the way, what may shoot back, the losses expected on both sides, and the civilians at risk.
- **The missile silo** gets a page: a drawing of the silo with its missiles standing in it, by picture and number; load and unload by click; the reach on a map beside it; **Pick a target** as the one large button; how ready it is and why not.

---

## 6A. Nuclear weapons

### 6A.1 The way there
1. **Research** in the tree: enrichment, then the tactical weapon, the atomic bomb, the hydrogen bomb; each needs the one before. Nuclear countries of today have theirs from the start.
2. **Uranium** from our own ground, or bought from a close friend.
3. **Enrichment plant** (a zone of its own): uranium becomes **weapon fuel**, a stock one can see.
4. **Warhead plant** (a zone of its own): fuel, electronics and explosives become warheads, by order and in a line like any factory.
5. **Something to carry them:** a silo, a nuclear submarine, or a base with bombers. **Loaded by hand; never by ordinary missile units or jets.**
6. **A test**, if we want: it frightens all, and all know. Without it only those whose agents find out know, and fear it less.

A page shows the six steps with what is done, what is missing and the button for the next. **Each plant can be spied on, struck and captured.**

**Other ways:** agents steal a part of the research; a close ally shares the work or the fuel for a price and a promise; an ally's bombs stand on our base and only the ally can release them; a captured base, silo or warhead plant gives some of what lay there.

**When a country finishes nuclear research the game tells it, and asks:** go on openly, go on in secret, stop and trade that for help and guarantees, or offer to share with an ally. The player gets the same letter, and a letter when another country is found out, with what can be done about it.

### 6A.2 The weapons

| Kind | Falls on | Costs |
|---|---|---|
| **Tactical** | One zone: the units there | Little fuel |
| **Atomic** | A zone and those round it: a town | Medium |
| **Hydrogen** | A province and beyond | Much |

- **The header has a counter beside the armies:** warheads in all, and how many are loaded. A click opens the arsenal: each kind, where each one is, what could carry it.
- **Launched only from missile silos and nuclear submarines, or dropped by bombers** (bomber, stealth bomber; no jets, no batteries).
- **A nuclear missile is never intercepted.** A bomber is an aircraft and can be shot down on its way; a stealth bomber gets through far more often.
- Stock at the start, scaled down: Russia and the USA 60, China 20, France 12, United Kingdom 9, India and Pakistan 7, Israel 5, North Korea 3.

### 6A.3 Fear
- **Everybody shuns war with a nuclear country, those with bombs too.** Of all that speaks against a war this weighs most. Between two nuclear countries war stays rare and small.
- **That is why others want one:** a country threatened by a nuclear neighbour, without a nuclear friend, may start its own work. Found out, it brings warnings, embargoes, an ultimatum, a strike on its plants, or war.
- Computer countries use one very seldom: when the last of their land is about to fall, or in answer.

### 6A.4 Use, and what follows
- The window before it shows the zones, the dead, who will answer, what the world will do. It asks twice.
- **Before it lands the victim may answer**, if early warning or satellites see it come. A **standing order** ("if we are hit, launch everything") lets submarines and silos answer though the capital is gone. The computer's countries have both.
- **What the world does depends on whom, how and who we are:** a town is judged far harder than an army; the first use harder than an answer; defending the last provinces less than attacking. **At once embargoes from many.** Then the countries take sides: allies and enemies of both form two camps, and **it can become a world war.** A powerful country on good terms with nearly all may get off with small embargoes that fade.
- **Fallout** poisons the zones and those downwind for years. **Nuclear winter in steps**, at about 10, 25 and 50 weapons used in the world: harvests fall everywhere, for years, for everybody.

---

## 7. Units

### 7.1 Where they may be

| Kind | Recruited at | May stand on |
|---|---|---|
| Army | Army base | Any land we may enter |
| Air | Air base | Air base, civil airport (**1 squadron**), carrier |
| Missile and air defence batteries | Air base | Any land we may enter |
| Navy | Naval base | Naval base, sea province |

**A new unit appears on the base that recruited it. A full base recruits nobody**, and says so with two buttons: move a unit away, or enlarge the base.

### 7.2 The list
Every unit has one job nobody else does as well. Those marked * need a new picture and model, shown to the owner first.

| Family | Units |
|---|---|
| **Armour** | Light tank* (fast, sees far, crosses rivers) · Battle tank · Heavy tank* (breaks towns; slow, thirsty) · Tank destroyer* (kills armour, weak to infantry) · Infantry fighting vehicle* · Wheeled carrier |
| **Infantry** | Militia · Rifle · Motorised* · Mountain* · Marines* (land from the sea without loss) · Paratroopers (drop up to a range) · Engineers* (bridges, mines, forts, repair) · Special forces (unseen, sabotage) |
| **Guns** | Towed howitzer · Self-propelled gun · Rocket artillery · Mortars |
| **Missile** | Cruise, ballistic and coastal batteries · Medium and long-range air defence batteries |
| **Air** | Interceptor* (best against aircraft) · Multirole fighter · Stealth fighter · Sixth generation · Ground attack jet · Stealth strike jet* · Bomber · Stealth bomber · Attack helicopter · Gunship* · Attack drone* · Drone swarm* · Loyal wingman |
| **Sea** | Missile boat* · Corvette · Frigate · Destroyer · Cruiser* · Landing ship* · Helicopter, light, fleet and super carriers · Attack and missile submarines · Drone ship* |

- **Gone:** airborne early warning, short-range air defence, the gun destroyer, and every left-over of units retired before. No country begins with one.
- Interceptor, carrier, launcher and shell: whatever a unit needs besides itself is on its card, with what we hold.

### 7.3 The military academy
- A building with a zone of its own. **Infantry is researched there and recruited at army bases.** Without it: militia and rifles only.
- It also trains officers: units start with some experience, more with each level.

### 7.4 Carriers, and letting a unit go
- **A carrier opens as a picture of its deck.** Each place shows the aircraft standing there. Beside it stand the squadrons that could come, as pictures with name, number, strength and where they are. Click or drag to put them aboard.
- **No bare lists of units anywhere.** Whenever units are to be chosen, each is a card with its picture, name, what it flies or drives, strength and place.
- **Retiring a unit** opens a window with its picture and three choices side by side: **sell** (price, and who is known to want it), **scrap** (the money, steel and aluminium that come back) and **keep in reserve** (little upkeep, 4 turns to return). It says what upkeep is saved and who goes home.

---

## 8. Resources and works

### 8.1 What the ground gives
**One works, several goods.** The first is the main one. What a works gives stands on its card in tonnes a turn before it is built.

| Deposit | Gives |
|---|---|
| Iron | Materials, much; a little Rare |
| Bauxite | **Aluminium, directly**; some Materials |
| Nickel, zinc, tin, titanium | Materials; some Rare |
| Rare earths, lithium, cobalt | Rare; some Materials |
| Phosphate | Food for all farms (fertiliser); some Materials and Explosives |
| Uranium | Uranium; a little Rare |
| Coal | Energy; some Materials |
| Oil, gas | Energy; gas also gives some Explosives |
| Gold, gems | Money; a little Rare |
| Timber, rubber | Materials; timber some Energy |
| Cotton | Materials a little; infantry gets cheaper |
| Farms, fish | Food; sugar also Energy; tea, coffee and cocoa money |

- **Copper goes.** Each copper place becomes iron or bauxite, by the ground around it. **The smelter goes.** Aluminium comes from bauxite mines, from recycling, or from trade.
- **Computing is new.** Data centres make it. It is used each turn, not stored, like Power. Advanced research, cyber attacks and satellites need it.
- **Every made thing says what it needs:** "18 fighters: 40 t of aluminium. We make 8 a turn, 32 come from the store." If a good is missing, the factory waits and says for what. Nothing is ever made without its goods.

**Explosives stay in their recipes.** Their card says "Fills missiles, bombs and warheads; a little in every weapon", names everything of ours that is using them now and how much, and how many missiles the store is enough for. A weapon's card shows its amount beside what we hold.

### 8.2 What is used, and by whom
**A country uses the sum of what stands and lives in it. Nothing is worked out from the size of its economy.**

| Who | Uses each turn |
|---|---|
| People | Food by the head; Power, Oil (cars, heating) and Materials by the head **and by how well they live** |
| Works, mines, factories | What their card says, as far as they are really working. Resting or cut off: nothing |
| Building sites | Materials and Steel, spread over the time of building |
| Buildings, roads, bases | A little for upkeep |
| Power stations | Their fuel (8.4) |
| Units | Food, Oil and Ammunition by kind: least in reserve, more on duty, most in war |

- **A click on any good opens where it goes:** a list by kind that adds up exactly to the figure in the bar. Each line leads to its places.
- The card of a thing and the bill of the turn read the same figure. What a card claims is what is taken.
- Real countries are the measure: the sum for Japan, Pakistan, Germany, Nigeria and Brazil on the first day lies within a quarter of what they really use.
- **Who lacks a good starts with import deals already signed**, with real sellers and an end date. When one ends, is blocked or embargoed, the lack is felt.

### 8.3 Balance
- **Measure:** a country that has works on half of its deposits covers its everyday needs in Materials. Pakistan, Egypt, Poland, Brazil and Japan are played for 20 years as proof; Japan may need trade, and must be able to get it.
- The bar tells three things apart: **we lack it, it is even, the store is full.** A full store offers: sell, or build storage.
- Building takes real time and real goods, spread over the turns. Large sites take 20 to 60 turns.

### 8.4 Power
| Station | Burns for a gigawatt a turn | Good at | Bad at |
|---|---|---|---|
| Coal | 40 thousand t of Energy | Cheap to build | Burns and pollutes the most |
| Gas | 28 thousand t of Energy | Quick, cleaner | Dearer |
| **Oil (new)** | Oil, about 270 thousand barrels | Quickest to build, stands anywhere | Dearest to run; takes oil from the army |
| Nuclear | Uranium, very little | Much power, no smoke | Very dear, slow, needs research |
| Dam | Nothing | Much power for ever | Land and homes are lost (8.5) |
| Sun, wind | Nothing | Cheap | Weak and uneven without a battery store |

- **A station burns what its card says for the power it gives.** At half work it burns half, and the card shows both: "40 at full work, 22 now".
- **The old stations of a country are real too:** they are shown as one line for each fuel, with what they burn, and can be replaced one by one.
- The grid page shows: made, needed, by which stations, what each burns, what a gigawatt costs. The player sets which stations run first.
- Short of fuel: those stations stop, the lack is shared out as the player chose, and the message names the fuel.

### 8.5 Dams and lakes
- **Where:** a river, high ground on both sides, and low ground above it that would fill. **The places are fixed beforehand**: worked out once from the real heights and rivers, stored with the map, the same in every campaign. A dam can be built nowhere else. Each has a wall zone and a basin of **1 to 6 zones**, and its own power: high fall and much water give more. A filter shows all of them.
- **Never offered:** a basin that would drown a province's main town, or cross a border into another country.
- **The window before building** shows the lake on the map and the full list: power gained, floods prevented, fields watered below; people to be moved, buildings, roads and deposits lost, the materials that come back. Units and bases must leave first.
- **Moving the people:** the player picks zones for new villages, settlements or suburbs until everybody has a place. Good homes cost more and calm them; poor ones are cheap and leave anger there for years.
- **Then it is built and fills**, over several turns, zone by zone from the wall upwards. It cannot begin to fill while anybody is left.
- **The lake lies in the land.** The map keeps its raised, slanted look: the water is one level sheet at the height of the wall's top, the ground of the basin stays below it, and hills that are higher stand out of it as shores and islands. The wall is a real piece on the map that closes the valley from slope to slope, turned to the river. No flat blue tile, no water running up a hill.
- **The lake is water like a sea province:** armies cannot cross it, no zone of it can be held by a brigade. **A fishery can stand on it, and an offshore rig over oil or gas.** All other deposits under it are lost. No warships and no naval base.
- **A dam has health and breaks in two steps.** It is one of the strongest things in the game.
  1. **Knocked out** (health under half): no power. The wall still holds, the lake stays. It can be repaired.
  2. **Destroyed** (health gone): the wall lets go.
- **When it is destroyed**, by missiles, bombers, guns or saboteurs: a flood runs down the river over several zones, people die, buildings and roads are damaged, units there lose strength, the power is gone. The world condemns it, and it is a reason for war. **The lake drains away zone by zone** and the basin becomes muddy ground: slow, farmed again after two years, its deposits free again.
- **About 60 of the greatest real dams** stand from the first turn, with their lakes. Smaller ones are part of a country's old stations.
- The other countries build and strike dams by the same rules.

### 8.6 Much of one thing
- **Every works does something for its province**, beside its goods: work for people, and one effect of its own kind (tea calms, nickel hastens the tank factory, cattle feed the towns better).
- **Steps for the whole country**, for each resource, at **3, 6 and 10 works of the same kind**: Producer, Major producer, Power ("Cotton power"). Each step has a name, a sign and a clear gain, and the next one is always shown.

| Resource | What grows with the steps |
|---|---|
| Iron, nickel | Steel needs less; tanks are finished sooner |
| Bauxite, titanium, cobalt | Aircraft and submarines cost less, are finished sooner |
| Rare earths, tin | Missiles and electronics need less |
| Lithium | Sun, wind and battery stores give more |
| Oil, gas, coal | Fuel for units, or for stations, goes further |
| Uranium | Nuclear stations and research go faster |
| Phosphate, wheat, rice, maize, cattle, fish | More food; stores hold more; people multiply |
| Cotton, rubber | Infantry costs less; vehicles need less oil |
| Timber, zinc | Building and upkeep cost less |
| Coffee, tea, cocoa, sugar | Export money, calm, friends |
| Gold, gems | Cheaper loans, money |

- **The world ranking:** a page shows for each resource the ten who make the most, what they make, and how far we are behind. It is counted each turn, by amount, on ground really held.
- **First, second and third** sell at a better price (15, 8 and 4% more) and gain Influence each turn.
- **The first may squeeze the market:** hold back part of its sales. The price rises for everybody. Buyers get angry, look for others, build their own, and may come with ships.
- Strategic goods (oil, uranium, rare materials) count double in Influence.
- Whoever loses the place loses the gain, and is told by whom.

### 8.7 Asking the map
- A click on a good colours the **zones**: strong for those that give it, light for those that could if built, with the kind of deposit written on them. **All sources, by-products too.** The camera stays where it is.
- The same button shows and hides it. Other filters: supply lines, air defence cover, radar, threat, unrest, wealth.

---

## 9. Buildings

**Every building does something one can feel, and says what in numbers before it is built.** One that gives nothing measurable fails a check.

### 9.1 In the town (no zone of their own)
They stand inside the urban zone, scaled to it, and **appear there when finished.** A town has 4 places, more as it grows, up to 14.

| Building | What it does | Research |
|---|---|---|
| School | More skilled people; opens the technical college | |
| Hospital | Fewer deaths in epidemics; wounded return sooner | |
| Market | More money from trade in the province | |
| Police station | Less crime and sabotage; **holds caught agents** | |
| Central bank (one) | Cheaper loans, steadier prices | |
| City skyline | More output of the town | |
| Fire and rescue | Strikes and disasters do less damage | |
| Civil shelters | **Half the civilian deaths** | |
| Courthouse | Less corruption; resistance falls faster | |
| Waterworks | Healthier, faster growing town | |
| Metro | More output, less Energy used | yes |
| Housing blocks | Room for more people | |
| Broadcast centre | Support at home; foreign agents find it harder | |
| Foreign institute | More Influence, better relations | |
| City garrison | More town health; police fight back | |
| Command bunker | Units in the province fight better; survives strikes | yes |
| Technical college | Factories in the province work faster | |
| Stock exchange (one) | More tax and foreign investment | yes |
| Customs house | More from trade; stops smuggling | |
| Medicine laboratory | Shorter epidemics; wounded return sooner | yes |
| Sports park | Healthier, calmer town | |
| Intelligence office | More and better agents; catches theirs | |
| Cyber centre | Attacks grids and factories, guards ours | yes |
| Recruiting office | More soldiers; units refill faster | |
| Arms design bureau | Research in this province's factories is faster | yes |
| Memorial | Less weariness after losses | |
| **Own monument** | Shape and name by the player; its effect is chosen from support, Influence, morale or visitors' money, and grows with age | |

### 9.2 On a zone of their own
- **Kept:** university, civil airport, refugee camp, village, suburb, informal settlement; all works, power stations, factories, bases, silos, radars, bunkers, depots; bridges and tunnels on roads.
- **New:** military academy · recycling plant (Materials and aluminium out of the towns) · fertiliser plant (phosphate into more food) · robot factory* (neighbouring factories work faster) · grain and fuel reserves · logistics hub · training ground · laser defence site* · battery store* (sun and wind count in full) · desalination plant* (farms in the desert).
- **Kept from the future, with a real use:** fusion station*, data centre* (Computing), research campus* (joint projects with allies), spaceport* (satellites that show bases and marches), drone port* (its own drones scout and strike), ground station*.
- \* opened by research.

### 9.3 Gone
Parliament, presidential palace, stadium, place of worship, prison, smelter, copper mine, arcology, maglev line, vertical farm, hydrogen plant, carbon capture. No country has one, no text names one.

### 9.4 Building one
A click on a building opens a window: picture, **everything it gives** each turn, what it costs and takes, how long, what it needs to run, what is lost (a resource under it), what the province looks like before and after. **It is built only on Confirm.**

### 9.5 The road crew
- Pick road, highway or railway, press on a zone and **drag to another**. The way is drawn with its length, bridges, cost and turns. Confirm.
- The crew builds from zone to zone by itself and takes the next order from its list, like a factory. It stops at the front and says so.

---

## 10. Research

- **Ages are gone.** One tree on a full page, with branches: land, infantry, air, sea, missiles, industry, power, science, state.
- **A step is a project with demands.** Examples:

| Project | Demands |
|---|---|
| Heavy tank | Battle tank known · tank factory at level 2 · 200 t steel a turn · 5 battles fought with tanks |
| Stealth fighter | Multirole fighter known · 2 universities · aircraft factory at level 3 · aluminium, Rare and Electronics each turn · 30 sorties flown |
| Long-range air defence | Radar station · missile factory at level 2 · Electronics each turn |
| Fusion | 3 universities · research campus · much Computing for 40 turns |

- 10 to 40 turns each. Several at once: see 10.1.
- What it brings is shown before starting: the unit's picture, the building, the figure that changes. **Every step opens a unit, a building or a clearly felt bonus**; none that gives "2% more".
- Weapon projects are worked on in their factory, infantry in the academy, the rest in universities. All are started and seen on the one page.
- **Stealing:** agents take progress from whoever is ahead. The victim may find out. Ours can be stolen too, and the page shows when.
- **Sharing:** allies may work on one together, or sell the finished step.
- **Captured weapons** of a kind we do not know give a part of its project.
- When goods run short, the project waits and loses nothing.

### 10.1 From an idea to a unit (owner, 2026-12-30)
**First the technology, then the design, then the factory builds it, then it is recruited.** Nobody makes a plane who does not know jet engines.

- **Base technologies** come first and open nothing by themselves but the way on: metallurgy, engines, jet engines, turbofans, rocket engines, guidance, radar, electronics, computing, composites, stealth shaping, shipbuilding, naval turbines, sonar, explosives and more.
- **Every unit needs several of them.** Examples:

| Design | Needs |
|---|---|
| Jet fighter | jet engines · airframes · radar |
| Stealth fighter | multirole fighter · turbofans · stealth materials · advanced radar · computing |
| Long-range air defence | radar · guidance · rocket engines |
| Battle tank | heavy engines · composite armour · fire control |
| Submarine | shipbuilding · sonar · naval reactors |

- **Air defence too** needs its technologies, or it is bought.
- **Who knows what at the start is as in the real world**: few make jet engines, more make rifles and trucks, some make ships.
- **Who does not know how** keeps what it has, **buys** abroad, or pays for a **licence** to build that one design. Its own designs need the technology.
- **Buildings:** farms, mines, homes, schools, clinics, roads, barracks and coal power are always open. Factories for electronics, alloys, aircraft, ships and missiles, refineries, nuclear power, data centres and the like need their technology. Rich countries know most of it at the start.
- **What it costs:** money, goods and Computing every turn, and **prestige to begin**, by its size. Whoever finishes a great one among the first in the world gets more prestige back.
- **As many at once as you like**, each paid for by itself. Beyond what our universities and laboratories can carry, all of them go slower.
- **From nothing to a jet fighter of our own takes a middling country about 100 turns** (two years).

### 10.2 One arms market
Everything military is bought and sold in one place: units, single weapons, missiles, air defence, licences, technology (15 builds on it). Whoever has something to sell is seen there with price, time and conditions; whoever wants something of ours asks.

---

## 11. Screens

### 11.1 The table at the bottom: only for acting
| Click on | It shows |
|---|---|
| A unit | The unit and its actions |
| A zone | What stands there, what can be done there, what can be built |
| A base | Its places, who stands in them, recruit |
| A province (zoomed out) | Name, state, a few figures, and "Open" |

### 11.2 Full pages in the contract style
Two or three wide columns on paper, pictures first, one main button, closed by one key; the map stays as it was behind it.

- **Province:** tabs Overview, People, Economy, Buildings, Units. A click on a unit there picks it on the map.
- **Government:** taxes, spending, laws, ministers, decisions, each a panel with room.
- **Taxes and all sliders:** move freely as often as wanted; the effects on money, support and growth change while sliding; nothing happens until **Apply**, once for all changes. No lock. The effect comes over a few turns, so sliding to and fro gains nothing.
- **Research, Market, Military, Talks, War, Silo, Carrier, Intelligence, Great works.**

The old drawers at the right are removed when their page stands, not kept beside it.

### 11.3 The turn report
After End turn one page: battles, losses, land won and lost, finished works and research, shortages, what others did, **and what needs an answer, with its button.** It replaces the pile of small notices. Quiet turns show one line only.

---

## 12. War and peace between countries

### 12.1 Goals and score
- A war is declared **with a goal**: a province, a town, revenge, freeing somebody, making a vassal, regime change.
- A score runs from −100 to 100: goals reached, land held, battles, losses, blockade.
- The score is what can be asked for in peace. Asking for more than one has won makes them fight on.

### 12.2 The peace talks: on the map
- **Left, the map** with all occupied land. Click a province: keep it, give it back, or hand it to an ally. Colours show what is asked and whether they would agree.
- **Right, the contract:** money, vassalage, change of government, disarmament, prisoners, recognition, bases, a time without war. Added as rows, as on the trade table.
- Under it, their answer as it stands and **what tips it**: "the port is too much; without it they sign".
- They make offers the same way, and the player changes them on the same page.

### 12.3 What the war cost
A click on a war in Talks opens a tab **Losses**: both sides facing each other. Soldiers killed, wounded, taken prisoner; **tanks, guns, aircraft, ships, missiles, each with picture and number**; civilians; towns lost; money. A line over time, and the worst battles by name. Of the enemy it shows what is known, marked as an estimate.

### 12.4 Wars between AIs
- **1 or 2 new wars a year; usually 2 to 4 at once.** Each grows out of a quarrel one can see coming. The odds, the seasons and luck differ from game to game.
- They end in many ways: a quick victory, a frozen front, a truce that breaks, exchanged land, a white peace, a collapse at home, a vassal.
- **What a war leaves behind is remembered:** lost land and dead feed a wish for revenge that can start the next one, years later.
- Friends are called in and may refuse. Great powers send arms.
- They tire: weariness, money and supplies bring both to the table.

### 12.4b Friends in a war
- **Our close friends turn cold towards whoever we are at war with**: relations fall, trade shrinks or stops, arms are refused, bases and passage are closed to them. The closer the friend and the more the enemy is to blame, the more they do. The enemy's friends do the same to us.
- The declaration window shows beforehand who would do what. Good friends are worth having before a war.

### 12.5 Proxy wars
Arms, money or advisers for rebels or for one side of a war. Costs little, and helps really. Each shipment may be found out: relations fall, Standing falls, and it is a reason for war.

### 12.6 Arms trade
- **A finished weapon project is known to the world**, unless kept secret by choice.
- The Market has two pages facing each other: **who can make what** (every design on offer, from whom, price, turns, and what stands in the way with the button that solves it) and **what others look for** (their wishes, their purse, their threats).
- Countries plan their forces by what they lack against their likely enemies, and look for the best they can pay and are trusted with. **A new and better design makes them ask within a few turns**; tension makes them hurry.
- One can offer: pick a design and a country, see the chance, send it.
- Prices follow need and supply, and the page shows why. A country's own order pauses nothing without a question.
- The same page trades goods: who has too much, who needs it, standing orders, and a price curve.

---

## 13. The other countries

- **They play by our rules**: the same prices, goods, bases, demands, supplies, odds. No free goods.
- Each has a plan for some years (grow, arm, dominate the region, defend, catch up) and changes it when the world changes.
- Each turn they ask in this order: am I in danger? what do I lack? what does my plan need next? Then they build works for the good they lack, factories for the units they need, bases to hold them, and **research toward their plan**.
- In war they form fronts, mass where the odds are good, guard towns and supply lines, strike air defence before targets, pull back what is cut off, and ask for peace when it is lost.
- They too can win by holding half the world, and the others see it coming.
- **Difficulty:** easy, normal, hard. Hard thinks about more choices, more often, and works together better. **It never gets free goods.**

---

## 14. Crises and decisions

- **Over 50 stories, each out of something that happened:** a town bombed, a shortage, a lost battle, an occupied province, a caught agent, a company that grew too large, an ally betrayed.
- 2 to 4 steps over several turns. What was said before counts later. People, countries and provinces remember by name.
- **No answer is free, and none is plainly the best.** Each shows what is sure and what is only likely.
- About one every 5 turns. The same story never within 3 years.
- Doing nothing is an answer too, and has a price.

### 14.1 What places ask for
- **A named place asks for what it really lacks.** "Multan asks for a hospital. 1.9 million people live here, the nearest one is three provinces away." Under it stands which group is behind it (workers, farmers, business), and how angry they are.
- What is looked at in every province: hospital, school, university in reach, water, power cuts, food, homes, work, road and railway to the next town, police, floods without a dam, bunkers and shelters near an enemy, damage not repaired, bad air.
- **The worst lack asks first**, weighed by people. Never for something that is there, and never for what cannot be built there.
- **At most 3 open at a time**, a new one about every 4 turns. Two can be promised at once. The filter "What places lack" shows all the rest, whether they ask or not.
- Three answers: **promise** (a date, and a button that begins the building there), **offer something else** that also helps, **say no** with a reason.
- **Kept:** the province becomes loyal and grows faster for years, on top of what the building does; the country thinks a little better of us. **Broken:** the province turns against us, its neighbours remember, and it costs a little support everywhere.
- National wishes (lower taxes, peace, fewer called up) stay with the groups, and only come when there is a reason one can read.
- **What is asked for makes the country stronger.** A check plays ten years doing nothing but keeping promises, and the country must stand clearly better than one that ignored them.

---

## 14A. Peoples and faiths

### 14A.1 What a province is
- **Every province has a real mix of peoples and faiths** (owner, 2026-12-30), the same in all its zones: the greater part gives it its colour on the map, and its page shows the shares. A country can have as many as its provinces hold.
- **People take their people and their faith with them.** Whoever moves for work changes the mix of the place they come to; whoever flees or is driven out leaves it changed. A province, and in time a country, can get another majority.
- **Decisions are made for each people and each faith on its own**, in the whole country, with exceptions for single provinces.
- **Religions are real denominations**, in families. Christianity: Catholic, Eastern Catholic, Eastern Orthodox, Oriental Orthodox, Lutheran, Reformed, Anglican, Evangelical and Pentecostal, Latter-day Saints. Islam: Sunni (Hanafi, Shafi'i, Maliki, Hanbali), Twelver Shia, Zaidi, Ismaili, Alawite, Ibadi. Druze. Judaism. Hinduism: Vaishnava, Shaiva, Shakta, Balinese. Buddhism: Theravada, Mahayana, Vajrayana. Sikhism. Jainism. Shinto. Chinese folk religion and Taoism. Korean and Vietnamese folk religion. Tengrist and shamanist. African traditional. Native American. Non-religious.
- **Cultures are real peoples**, in families (Punjabi, Pashtun, Baloch and Sindhi are different, but the first three nearer to each other than to Han). Two provinces can be the same, related, or foreign to each other.

### 14A.2 Between countries
- A country's own faith and culture are those of most of its people, or its state religion.
- **Same faith, same culture: warmer relations, easier alliances, better terms.** A foreign faith alone makes nobody an enemy.
- **An attack by a country of another faith: the countries of the same faith and culture weigh whether to help**, with money, arms, or by entering the war together. Strong push, never certain: fear, trade and old quarrels hold them back.
- Harming a people harms relations with every country that shares its faith or culture.

### 14A.3 Minorities
- **A province foreign to the country in culture or faith wants something**: at first rights, then self-rule, then a country of its own. The wish (0 to 100) is on its page with its causes.
- Real restless regions begin with some of it. Conquered land has much more.
- **Every province has two numbers of its own: how content its people are, and how far they stand behind the government**, each with its causes. Both count in the country's support and unrest.
- **Who wants to leave: mostly minorities** (owner). A province of our own people does so only in a collapse: long war, hunger, no work.
- **It asks first** (owner): a border or coastal province that has been unhappy for long demands a vote. We choose: let it vote, give it self-rule, spend on it, let it go as our vassal, or refuse. Refused and still unhappy, it rises; and if the rising wins it is gone.
- **Letting go as a vassal is done on the map** (owner): click as many provinces as you like, they go together as one country.
- **Risen and won, it becomes a new country** (with its real would-be name where there is one), or joins a neighbour of its own culture that wants it.
- A quiet minority with rights is a gain: trade with its kin, good soldiers, a warmer world.

### 14A.4 What you may do, province by province or for a whole people

| | Acts | Effect |
|---|---|---|
| **Rights** | Own language and schools, holy days, seats in government, self-rule | The wish falls, cost and slower assimilation; self-rule gives less tax |
| **Peaceful change** | Missions, state schools, mixed settlement, money for those who come over | Slow and calm: **5 to 15 years** for culture and faith, by how far apart they are |
| **Pressure** | Ban on worship or language, special tax, taking away posts, forced conversion | 1 to 4 years, with much resistance, people fleeing, anger abroad |
| **Expulsion** | A people is driven out | Most of the people are gone, to countries of their kin as refugees; works stand still |
| **Massacre** | Civilians of a people are killed | Resistance is broken for a while; the dead, their work and their trust do not come back |

- **They are shown as what they are:** a sober window with the numbers and the consequences, no pictures, a second question before it is done, and a place in the history of the country and in the losses of the war. No goal, praise or reward ever asks for them.
- **How hard the world punishes them depends on power** (owner). The weak: sanctions from nearly all, broken alliances, a reason for war for all kin. The strong, with a bomb, many buyers or a veto, get away with more: words and few sanctions. **Never without a price:** resistance for a generation, refugees, workers and taxes lost, support at home, and trials if the war is lost.
- **Cruelty can win support at home** (owner): under a harsh government (army rule, one party, religious law) the majority stands closer behind it for a time when a minority is pressed. The same rule for all, us too. The gain is short, the price is long: resistance, people who flee, lost work and taxes, sanctions, kin countries that turn away.
- **The computer's countries** do it only under brutal governments, and seldom. Army governments press their minorities to hold on to power. You can condemn it, take in the refugees, send help, or go to war for it.

### 14A.5 The place of religion in the state
A law with five steps: **no religion allowed, secular, favoured religion, state religion, religious law.** Each changes support by faith, relations, research, unrest, and which acts are open. Changing it takes time and angers those who lose by it.

### 14A.6 Where it is shown
- **In the header:** a sign for faith and culture with the share of the greatest religion, and a warning colour when a people wants to leave. A click opens the page.
- **Two map filters:** religion and culture, each family a colour, each denomination a shade; a third for the wish to leave.
- **The country's page:** a part "Peoples and faiths" with shares, laws and acts. Other countries' pages show theirs.
- **The province's page:** its people, faith, how far assimilated, what they want.
- **Diplomacy:** the reasons for warmth or coldness name faith and culture.

### 14A.6a Views of the map (owner, 2026-12-30)
- **One button, every view.** Countries, peoples, faiths, wish to leave, content, support, people, growth, output, what a place is worth, what it leaves us, jobs, food and each good, terrain, season and weather, roads, health of works, units, who holds the ground.
- **From afar each province has its colour and figure; close up each zone has its own.** Every view has its key with the numbers, and says whose it is.

### 14A.7 With everything else
- **Resistance and rebels (5.4)** rise with difference, fall with rights. **War goals (12.1):** free or protect our kin. **Peace (12.2):** rights for a minority, handing back a kindred province. **Crises (14):** a banned feast, a burnt holy place, a language law, pilgrims. **Requests (14.1)** from minorities ask for schools in their language, or a holy place. **Agents:** stir up or calm a people abroad. **Recruiting:** fewer volunteers from a people that wants to leave, and they fight worse against their kin. **Migration:** people go first to their kin. **Domination (15):** a province that wants to leave counts half, as occupied land does.
- The computer's countries choose rights, peaceful change or pressure by their government.

---

## 14B. People on the land (owner, 2026-12-30)

### 14B.1 Where people live
- **Every zone has its own people and its own output.** Most of a province lives in its town (more than half, always); the rest lives where the real towns and villages are, and on the better ground.
- Each province grows by itself, in people and in output. **The country's number in the header is the sum of its provinces.** Nothing is counted twice and nothing gets lost.
- **A click on people or money in the header** turns the map into a map of it: each province shaded by its number, and close up each zone by its own. The legend says what the shades mean, and the greatest places are named.

### 14B.1a Growth and moving (owner, 2026-12-30)
- **Every province has its own growth rate**, shown with its reasons. Clinics, hospitals, schools and a university raise it clearly; so do homes, power, food and calm.
- **A bigger, richer economy draws people**: they move from poor provinces to the economic centres **of the same country** (never over a border: owner). A poor province can shrink year after year.
- **Nothing stops that by itself** (owner): only work, schools, clinics, homes and roads there hold people. The province's page says who leaves, how many a turn, where to, and what would keep them.

### 14B.2 Names
- **A province bears the name of the largest town in it**, from a list of all the world's towns of 500 people or more. Zones bear the name of their own largest town.

### 14B.3 The dead are counted once, and where they lived
- Bombs, shells, sieges, pillage, floods, nuclear weapons, massacres and attacks kill people **of that zone**, and they are gone from the zone, the province and the country. Fallen soldiers are gone from the provinces they came from.
- With them goes what they made. The losses page, the province and the country always show the same dead.

### 14B.4 Tearing down and razing
- **Any development of ours can be torn down**: some of its goods come back, the jobs are gone, people there are angry for a while.
- **A town can be razed**, ours or one we hold. The window asks what becomes of its people: they move out (inside the country, or over the border), or they are killed. It shows the numbers, what it does to approval, unrest, resistance and our name, and asks twice.
- The town is ruins: its buildings are gone, its zone is empty.
- **At home** it costs approval and brings unrest in the whole country. **On land we hold** it is a crime: the world condemns it, and sanctions and embargoes can follow (14B.6).

### 14B.5 Founding and renaming
- **On an empty zone we can found a village or a suburb** of people from a place of ours that we choose. It has our culture and faith, and it gets a name in our language, which can be changed. Founded on the ruins of the town, it becomes the new town of the province.
- Settling our own people on land we only hold is a violation: condemned, and it can bring sanctions.
- **A town can be renamed**; the game offers names of our culture.

### 14B.6 Sanctions and embargoes
- **One engine for all of it.** A country that is appalled by a deed weighs: how bad it was, how it feels about both sides, what it would lose, how much it fears us, and what its government is like. Then it stays silent, condemns, puts sanctions on some goods, on all, or an embargo.
- **They come in waves**: first words, then those who hate it most, then others who follow them. A vote in the Council can bind many at once; a veto stops it.
- **They bite by what is really traded**: each ends a part of what we sell and buy there, and prices rise. A page shows who holds what against us, why, what it costs each turn, and **what would end it**.
- **They end** when the reason is gone or paid for (land given back, the wronged paid, the ruler changed), or slowly by themselves when nobody cares any more.
- We can do the same to others, alone or with friends, with a demand attached.

### 14B.7 The others do all of this too
- Brutal governments raze, drive out and settle, seldom. Others tear down what they do not need, found towns in empty land, and rename what they have won. They hold sanctions against each other and against us by the same rules.


## 14C. Seasons, weather and disasters (owner, 2026-12-30)

### 14C.1 Seasons
- **Four seasons, by the date and by where a place lies**: turned round south of the equator, wet and dry instead of warm and cold in the tropics. The turn button and the map show which it is.
- **Winter puts snow on the ground**: always on high mountains, in winter on highlands and in cold countries, further down the colder it is. It is drawn on the map and comes and goes softly.
- **Snow makes war hard**: marching in snowy highlands takes far longer, supplies use more, units without them lose health, attacks in the mountains are weaker. Mountain troops hardly mind. Roads and rail are cleared and help more than in summer. Mud in the thaw and the rains slows wheels.
- **The seas**: ice shuts cold harbours, storms hinder ships and aircraft.
- **Food follows the harvest**: farms give most in late summer and autumn and little in winter. A country eats every turn: whoever has no stores buys dear, for the whole half of the earth needs it at the same time. Barns (food stores) hold more.
- **Cold takes Energy**: more is burnt for warmth in winter, more Power in great heat.

### 14C.2 Disasters
- **Real, seasonal and seldom.** Each belongs to its season and its ground: **floods** only in zones on a river (and below a broken dam) in the rains or the thaw; **storms** (typhoons, hurricanes, cyclones) only on warm coasts in their months, moving inland and dying out; **droughts** in dry lands in the hot season, for many turns; **heat and wildfires** in dry forest and savanna in summer; **blizzards** in cold lands in winter; **earthquakes** only on the great faults, any time; **landslides** on steep wet ground; **volcanoes** where they stand; **epidemics** where people live close and hospitals are few.
- **How often**: a large country has one that needs its attention about once in twenty turns or more, and a terrible one once in some years. Small ones pass in the week's report.
- **What they do is what is there**: people die and lose homes in the zones they hit, buildings lose health, crops fail, roads and dams break. Nothing is lost by a dice on the whole country.
- **What we can do**: before: dikes on river zones, storm shelters, fire and rescue, hospitals, stores of food, a weather warning a turn ahead when we know how. After: a window with what is hit, how many, what it costs: send the army, open the stores, ask for help, rebuild. How we act counts in the support of that province; help from others, or to others, warms relations.
- **They are seen**: rain and rising water over the river's zones, a turning storm that moves over the sea, cracked yellow land, smoke and fire, snow, shaking and dust, each with its sign, for as long as it lasts. Calm movement is kept for who wants less of it.

### 14C.3 One world, not parts beside each other
Drought raises the price of food and the anger of the hungry; people leave a flooded poor province for a rich one and bring their faith; a cold winter stops an attack in the mountains; a storm that breaks a harbour stops the trade through it; a badly helped minority wants to leave sooner. Every effect goes through the numbers the rest of the game already uses, and each number names its causes.

---

## 14D. People without a home (owner, 2026-12-30)

### 14D.1 When a camp must be built

- People lose their homes when a dam floods their land, a town is razed, a disaster or a war drives them out, or when they flee here from another country.
- Each such group is a demand with a number, a cause and a deadline of a few turns: place a camp for them. The turn can always be ended.
- A camp stands on a free zone of the same province or of one that touches it; for people from abroad, of a province at that border. The zones that will do light up on the map, and the minimap shows them too.
- After the deadline, whoever has no roof begins to die, more in winter and more where food is short. Disease breaks out among them and spreads to our own people in the province and then to its neighbours. Each turn costs approval, prestige and calm, until there is room for all.
- Hospitals, clean water and food slow the disease; a camp that is too full feeds it.

### 14D.2 The border

- People who flee stand at the border and we are asked. We may refuse them, at a price: some die there, others go to other neighbours, we lose prestige and the goodwill of their kin and of open countries. Those at home who dislike strangers approve.

### 14D.3 What a camp becomes

- A camp, an informal settlement, a village and a suburb make the people of their zone grow fast, and each costs money and food to run. A click on it opens how it is run, from bare to very good, with the price a turn and what it brings.
- Run badly: deaths, disease and anger. Run well: the people there take root in the zone and find work.
- Run very well for long enough, a camp turns into an informal settlement by itself, then into a village or suburb, and at last into a town of its own, so that a province can have a second urban zone.
- It can also be raised by hand for money, or taken down once it is empty; taking it down with people in it drives them out again, and is judged as such.
- When their home is safe again most people go back. The longer they have stayed, the more of them settle for good, and they bring their people and their faith into the province (14A).
- On the map each stage has its own look and fits the land around it: tents, then huts, then houses, then a town.

### 14D.4 The others

- Other countries face the same demands by the same rules: poor and harsh ones often fail them, and their refugees move on to us.

## 14E. Every alert leads to its place (owner, 2026-12-30)

- Nobody can be expected to know where things are, or what a province is called. Everything that happens and matters to us raises an alert, and every alert that has a place carries a button that moves the map there and marks the place until it has been seen.
- This holds for the news, letters and decisions, waiting work, the turn report, pages and lists: wherever a province, zone, unit, building or battle is named, a click shows it on the map.
- Alerts of one kind in one region are put together, so that they inform and do not bury. What cannot wait stands first.
- The place itself carries a sign on the map as long as the matter is open: a demand for a camp, a rising, a disaster, an attack, a vote, a works that stands still.

## 15. Winning and losing

- **Win: we and our vassals hold half of the world's land and half of its people.** The page Domination shows how far every power is.
- Conquest and taking in count when the land is held; occupied land counts half until peace.
- When somebody else wins, the game is lost, with the choice to play on.
- **Lost: the last province falls.** A fallen capital moves to the next largest town; support, money and Influence take a heavy blow.
- A vassal can break free: by war, by an ally's help, or when its lord is weak.
- Economy, diplomacy, progress and prestige victories, the end year, races and records are removed.
- **Great works stay:** large, hard, one at a time, each with a strong lasting bonus: high-speed rail moves units twice as far, an end to cancer grows the people, the Moon base gives Computing.

---

## 16. How it looks

Paper and neo-brutalism, serious, never cartoonish, as in `HANDOVER.md` 1b. **These are drawn first and need the owner's yes before they are built:**

1. The new land: one country with its provinces and zones, before and after
2. Occupied land, front line and town health on the map
3. The peace talks with the map
4. The contract page: province, and government with taxes
5. The research tree
6. The strike screen and the air defence cover
7. The silo and the carrier's deck
8. Losses, and the turn report
9. The town with its new buildings; the new units and sites
10. A dam before and after, the lake, and the window with moving the people
11. A request from a town; where a good goes; the world ranking

---

## 17. How it stays free of faults

### 17.1 One owner for every fact

| Question | The only place that answers |
|---|---|
| Who holds this zone? | One function; map, battle, income, peace, win all ask it |
| May this be attacked or struck, and if not, why? | One function for land, air, sea and missiles, on any ground |
| Where may this unit stand, be recruited, be based? | One table (7.1) and one function |
| What does it cost and need? | One bill, asked by the card, the button, the AI and the payment |
| What does it use each turn? | One table (8.2) that the card, the bar, the grid and the turn read |
| What is lost? | One book: every loss goes in once, with war, side, kind, place and cause. Losses page, score, weariness and resistance read it |
| What does this building give? | One table. The card and the engine read the same row |

### 17.2 One order of the turn
Oil and ammunition for the turn → orders and crossings → sky → strikes → sea → land → **who holds what** → supplies → resistance and pillage → works, goods and money → research → countries' plans → quarrels and peace → crises → win and loss → report.

- A step reads what the steps before it wrote, and writes only its own facts. Nothing is decided twice in a turn.
- **While a turn runs the player's orders wait**; a second End turn does nothing.
- Each order is checked again when it is carried out. If it no longer holds (base lost, unit dead, money gone) it is cancelled with a reason, never half done.
- Same save, same orders, same result.

### 17.3 No circles
Shared facts lie in small leaf files that import no store (as `sim/worksChannel.ts` today). A check walks all imports and fails on a new circle.

### 17.4 No dead ends
Every "no" on the screen has its reason and the button that solves it (`Cure`). For each thing one can get, a check walks from nothing to having it by the buttons alone.

### 17.5 Speed
A quiet turn stays about 1 second, a turn in a world war under 2.5. Work over the whole world is done in small bites.

### 17.6 Saves
New saved rules. **Older campaigns do not open**; 0.12.0 stays in `release/`.

---

## 18. Building it

Each slice ends with a game that can be played, its own checks, all older checks, and pictures from the running game.

| # | Slice | Needs |
|---|---|---|
| 0 | The drawings of section 16, for a yes | |
| 1 | The land: provinces, zones, rivers as borders, copper land, the places for dams | 0 |
| 2 | The great clearing: units, buildings, goods, ages, races, wins and patrol that go | 1 |
| 3 | Holding land, town health, retreat, one answer to "may I attack" | 2 |
| 4 | Clicks, moving with way and turns, edge of the screen, the war map | 3 |
| 5 | The sky by itself, air defence site and battery, strike screen, silo | 3 |
| 5b | Nuclear weapons: plants, kinds, carriers, counter, fear, answer, sides, winter | 5, 6, 11 |
| 6 | Goods: use by what stands there, several from one works, aluminium, Computing, balance, the map's filters | 2 |
| 6b | Power: fuels, the oil station, the grid page | 6 |
| 6c | Steps, the world ranking, squeezing the market | 6 |
| 7 | Bases, recruiting, carriers, letting go | 3 |
| 8 | Town buildings, zone buildings, the building window, the road crew | 6 |
| 8b | Dams, lakes, moving people, floods, the great real dams | 6b, 8 |
| 9 | Supplies, crossings, oil and ammunition at once, army groups and fronts | 4 |
| 10 | Full pages: province, government, taxes; the drawers go | 0 |
| 11 | Research and the academy | 6, 8, 10 |
| 12 | New units, with approved pictures | 7, 11 |
| 13 | Losses, pillage, resistance | 3, 10 |
| 13a | People on the land: names by towns, people and output of each zone, the two maps, the dead taken off where they lived, tearing down | 13 |
| 13b | Peoples and faiths: the data, the map filters, relations, minorities, the acts, the law, new countries | 10, 13a |
| 13c | Razing, driving out, founding and renaming; the engine of sanctions and embargoes | 13b |
| 13d | Growth and moving between provinces | 13a |
| 13e | Technology, design, factory, unit: the base technologies, who knows what, licences, locked buildings, cost and prestige, any number at once | 11, 12 |
| 13f | Seasons, weather and disasters, seen on the map | 13b |
| 13g | Every view of the map, provinces from afar and zones close up; letting land go by clicking it on the map | 13b |
| 13h | People without a home: demands for camps, the border, disease, camps that are run and grow into towns | 13c, 13f |
| 13i | Every alert leads to its place on the map, and the place carries a sign | 13h |
| 14 | War goals, score, peace on the map | 13c |
| 15 | The arms and goods market: one place for everything military, licences and technology | 11, 10, 13e |
| 16 | The other countries: plans, building, research, war; difficulty | 9, 12, 15 |
| 17 | Wars among them, revenge, proxy wars | 14, 16 |
| 18 | Crises, and what places ask for | 8, 13, 17 |
| 19 | Winning, losing, great works, the turn report | 17 |
| 20 | Whole games by clicks, as three countries (strong, middle, weak), and what they show | all |

**It is done when:** all checks pass; three whole games were played by clicks without a dead end; over 20 years without a player there are 20 to 40 wars with at least five kinds of endings; no country of middling size stands still; and the owner has played it.

---

## 19. My own choices: strike what you do not want

1. **Aluminium stays as a good**, straight from bauxite mines, with no smelter. (You did not pick one of the answers there, so this follows from your later one, that copper land becomes iron or bauxite.)
2. "Computing" is a new good from data centres, used each turn and not stored.
3. Half the world means half the land **and** half the people.
4. Occupied land counts half toward the win until peace.
5. When an AI wins, you may play on.
6. Two kinds of air defence batteries, medium and long-range. No light one, since you want no point defence.
7. An air base has 3 places for squadrons as now, and 3 more for batteries. Otherwise batteries would push the aircraft out.
8. An army base keeps its 10 places, a naval base its 3.
9. Missile and air defence batteries may drive anywhere on land after they were recruited.
10. Village, suburb and informal settlement stay, as you did not tick them. The city skyline moves into the town.
11. The civil airport keeps its own zone, as a squadron stands there.
12. Bridges and tunnels are part of a road and no longer picked as buildings.
13. The gun destroyer goes; the cruiser takes its place.
14. "Keep in reserve" is a third choice beside selling and scrapping a unit.
15. River ports and river ships go together with the river zones.
16. A zone held without its town goes back at once when the unit leaves.
17. A weapon project can be kept secret by choice.
18. All numbers here (turns, limits, shares) are first values. They are set by playing and may move.

From the second message, also mine:

19. How well people live counts in what they use: a rich town burns more oil and power a head than a poor one. That is not the economy as a whole, but the people of that place.
20. The oil station's 270 thousand barrels for a gigawatt a turn, and the coal and gas figures, which stay as they are today.
21. A basin has at most 6 zones and never crosses a border.
22. The great project "Dam and irrigation" goes, as dams are now real places on the map.
23. An order taken back in the same turn returns its oil and ammunition.
24. The effects in the table of 8.6, and the 15, 8 and 4% for the top three.
25. An old broken basin can be farmed again after two years.

From the third message, also mine:

26. When the town falls, the works of the province come over as they stand, without first being shot to nothing. Your older rule says the whole province falls with its town; this keeps both rules true.
27. "Knocked out" begins at half the health, for a dam and for everything else.
28. The religion and culture of each province are set from what is generally known of the regions of the world (real majorities, no census figures by district). Mistakes in single provinces are possible; one table holds them all.
29. Sizes and prices of the three nuclear weapons, and the three marks of nuclear winter (10, 25, 50).
30. The country founded by a people uses the real name of a known movement where there is one, else the name of the people.
- (Slice 5) An air defence covers its own zone, every zone beside it, and every zone whose middle is inside its reach. A raid on a zone meets exactly the sites the map shows for it.
- (Slice 5) The silo's missiles are real: loading takes them out of the depot, taking them out gives them back. It holds one kind at a time, twelve, and fires them all at one target. By itself it is filled again after firing; that can be switched off.
- (Slice 5) A brigade on the march can be struck and shelled where it stands at the end of the turn, on our ground too.
- (Slice 5) Of a fighter squadron without radar over its base, half is up in time; with radar all of it, and up to two squadrons more.
- (Slices 1 to 6) Old power stations show as one line and rest when new ones stand. A beaten unit without a free zone to go to surrenders. Turn numbers on a way count presses of End turn. Enemy railways count as highways for us. Moving the map by the edge of the screen is on, with a switch in Settings.
- (Slice 7) An army base's own zone holds three units, one more for each level; every level also makes room for ten more in the army as a whole. "Full" means its own zone is full.
- (Slice 7) Batteries drive by road behind our own lines, never onto ground an enemy holds. Aircraft no longer take up places on a zone.
- (Slice 7) A unit in reserve costs a tenth of its upkeep, takes no place on a base and comes back as strong as it went. Scrapping gives back 30% of its steel and aluminium.
- (Slice 8) A town has 4 places, and one more for every doubling of its people, up to 14.
- (Slice 8) The laser defence site is the fourth level of the air defence line. It needs Power, and uses no rockets.
- (Slice 8) Courthouse, customs house and stock exchange give more output and trade; the tax follows from that. A country has one central bank and one stock exchange.
- (Slice 8) A monument gives a third of its gift on the first day and all of it after ten years. Of several with the same gift the greatest counts.
- (Slice 8) A road, highway or railway runs from the middle of one province to the middle of the next; the roads inside a province come with it. The crew lays one stretch at a time, waits at the front, and goes on by itself when the land is safe.
- (Slice 8) Enlarging a base that stands is done at once by a click; every new building opens its window first. The list of best steps still takes one yes for many.
- Dams (8.5): 1,935 fixed places in 118 countries, 66 of them real dams by name; no town, landmark or border is ever drowned. At most six zones to a lake.
- A dam costs by its GW, and new homes by the person: good homes 25,000 dollars each, poor ones 6,000. Poor homes keep people angry for six years. At most four zones take the new homes.
- A lake rises one zone every two turns, once the wall stands and everybody has left. Units or a base standing in the valley hold the water back, and the game says so.
- Real dams that stand today are part of a country's existing clean power, so nobody starts with free extra power.
- Agents who break a dam are not caught in this version, so nobody is blamed for it by name.
- Ground a lake has left is mud for two years: no building, no farming, slow marching.
- Other countries look to their rivers when they run short of Power: always if they lack fuel, else about one time in three, and only for 0.5 GW or more.
- A desalination plant (CIV-09) waters one free desert or steppe zone beside it, and wheat can be grown there.
- (Slice 9) A river costs the whole turn unless a road is laid over it. On our own ground good country roads have their bridges; before the enemy every small bridge is blown. Special forces cross without waiting; marines and light tanks join them in slice 12.
- (Slice 9) Cut off, a brigade carries food and oil for 4 turns and ammunition for 2. Soldiers on foot need no oil to march. Food and oil in enemy land grow with each stage from home, up to three times.
- (Slice 9) An army group replaces the general who ran a whole front: it keeps the general as its leader. A line drawn on our ground is held or pushed forward from; a line drawn on enemy ground is where the group goes, and it holds it once it is ours. Falling back goes one province back and holds there. The order is carried out the moment it is given and again at the start of every turn. Its odds mark is 6 in 10 until the player sets another.
- Slice 10: the twelve panels are one full page with all of them down its left side; battle, works, a unit's full sheet, a base and 'find on the map' stay as a card at the right, because one needs the map beside them.
- Slice 10: our own laws have no lock any more. What is applied is a goal: each law moves a quarter of a step a turn toward it (a whole step takes four turns), and it can be changed again at any time. A new government's own platform still takes effect at once.
- Slice 10: the page of a province closes when a unit on it is clicked; that unit is then picked on the map. Defending and connecting stay a card beside the map, because the neighbour is clicked there.
- Research (slice 11): a project takes 10 to 40 turns by its size in a middling country; a strong science needs 0.74 of that, a weak one 1.4. Places at once: two, a third with 3 universities, a fourth with 6 (a research campus counts as one); studies in factories take a place too, for every country alike. A project laid aside keeps all its work.
- Demands that speak of battles count fights AND exercises of the units still in service, so that a country at peace can meet them by training.
- Agents bring home 40% of a project; a machine of a kind we do not know, taken from a beaten unit, gives 8%, and such pieces never more than half. The page says who went after ours.
- Computing: a data centre makes 2 a turn, a base on the Moon 4; large projects take 1 to 4 while they run, a satellite ground station 1, an attack on a network needs 1 free. Shown beside Power as soon as a country has or wants any.
- Military academy (MIL-17), a zone of its own, one a province: paratroopers and special forces are worked out there; new units start with the experience of two exercises, two more for each further academy, at most six. Countries start with universities by their wealth (up to 4), one academy from ten brigades on, and the two richest groups of modern countries with data centres.
- Nuclear weapons (slice 5b), my numbers: an enrichment plant makes 5 kg of weapon fuel from 3 t of uranium a turn; a tactical weapon takes 10 kg and 4 turns, an atomic bomb 25 kg and 8, a hydrogen bomb 60 kg and 16. Ground is dead for 26, 78 or 130 turns, half as long where only the wind carried it. A silo holds one, a submarine four, a bomber one. World trade falls by 10, 20 or 35 percent, at most 40, and comes back.
- Whoever is hit fires back before the blow lands if it has radar, a ground station or a modern army; else with what is left. A country without its own is answered for by a sworn nuclear friend. We are asked unless we set the standing order; it is off when a game begins. The others have it on.
- The world weighs a blow by its kind, whether a town was hit, whether it was an answer or a last stand, and by each country's regard for us; the window before firing shows exactly that sum, country by country.
- A nuclear country keeps its word: whoever gives the bomb up for a guarantee and begins again loses the guarantor's trust. After a test nobody gives it up.
- Friends in a war (12.4b): a country that likes one side turns cold to the other by up to 12 points of a hundred a turn; at 30 it closes its land and its bases, at 50 it stops trading; regard falls by up to 50, which ends the sale of weapons. After the war it fades by 4 a turn. A friend of both keeps out of it.
- Slice 12: sixteen new units stand beside the old ones; each has one job no other has (config/unitJobs). All their numbers are our picks. The gunship is a big slow aircraft, not a helicopter; the unmanned warship of the future is called drone ship.
- Slice 12: the pictures and models of the new units were not shown first, because the owner was away and asked for everything to be finished.
- Slice 12: countries begin with the new units they know how to make, a set share of each kind; mountain troops only where there are mountains, marines only with a coast. Engineers let everybody with them cross a river without waiting, clear mines four times as fast, lay them in half the time and halve repairs.
- Slice 12: a drone swarm counts as five times the aircraft for the guns that shoot at it, and a third of it is gone after every attack.
- Slice 13: a site gives 8% of its price and a quarter of its goods, a mine or field eight turns of what it gives; a town 8 weeks of the province's output and half the stores that lie there, once in twenty turns. The AI pillages only when it is short of money.
- Resistance: sabotage from 40 (up to 30 in 100 a turn), armed rebels from 70 (6 to 35 in 100), at most two bands in a province; each band takes 18 off it. The rebels are units of the country that lost the land and take its orders; free again, they go home. They no longer take a province back by a roll of the dice, they must take the town.
- Losses of the enemy are guessed within a quarter, always the same guess for the same number; of a war between others both sides are guesses.
- 13a: a country's total number of people stays the real one; its provinces share it by the people of their real towns, and the rest by good ground and number of villages (GeoNames, 31,748 of 56,212 zones have a named town).
- 13a: the maps of people and of money colour our own country only, in five steps with round numbers; close up each zone, with its figure.
- 13a: people who die while a zone is fought over are now really gone (0.08% of the zone a day of fighting, at most 40,000 a battle); before, the battle report named dead who were never taken off.
- 13a: tearing down gives back 40% of the goods, by how whole it is. Unrest in the province at first: 14 for what served people, 7 for other works, 3 for a base. A base with units in it cannot be torn down, nor what is still being built (that is given up instead).
- 13a: a zone without a town is called by its ground and side: 'the hills north of Jaipur'.
- 13d: births are each province's own: its hospitals, schools, university, homes and sport raise them; hunger, dark towns, unrest, war, siege, ash and crowding lower them. The country's people are the sum of its provinces.
- 13d: people move only inside a country, to where a person earns more; young, growing countries move more than old ones. The poorest places stand still or shrink by themselves; only our own orders empty a place faster.
- 13d: the People tab says births, who comes or leaves in a turn, where to, and what would keep them; the people's map has a second view, How they grow (red loses people).
- A camp in very good condition for long becomes a town of its own: I read "giving the province too" as the province getting a second urban zone.
- The deadline for a camp is six turns for people from abroad and for war, four after a disaster; a dam or a razing we order ourselves shows the places for a camp in its own window before we confirm.
- How a camp is run has four steps: bare, enough, good, very good. The first step is what it gets if nothing is chosen.
- Self-rule and other rights that a country already gives on the first day are in its budget already; only changes cost or save money.
- Acts that a country has long practised on the first day still change people, but at an eighth of the pace: most of their work is done.
- A region that rises and holds half of its provinces goes its own way; it joins its kin next door only if that country is at least half its size.
- There is now room for 24 new countries in a campaign instead of 8.
- Unanswered letters now take their default answer in full, also those about nuclear weapons.
- Razing (13c): the window offers three fates (move within the country, drive over the border, kill), shows the numbers and what each government would do, and asks twice. Not possible in our own capital, nor against the greater part of our own people.
- Sanctions (13c): a government speaks from 32 points, puts on sanctions from 46, stops all trade from 66; words after one turn, the first to act after two, those who follow them from five; it fades in 2 to 8 years, faster once the land is given back, those who suffered are paid, or another government rules.
- Founding (13c): 5,000 to 400,000 people from another province of ours, at most a quarter of it; they bring their people and faith along. On taken land it counts as a crime.
- Seasons go by the calendar and by latitude; the warm current keeps western Europe mild. A country has one season on the turn button: that of where most of its people live.
- Farms give a third more in late summer and a third less in spring; stores at the start hold what the first winter takes.
- Disasters: one that needs you about every twenty to forty turns in a large country, one in seven of them terrible. The old small floods among the events of a place are gone; floods are disasters now.
- A brigade that helps after a disaster cannot march for two turns. Doing nothing costs approval, helping brings some.
- New building: the river wall, on a zone at any river; it takes most of a flood away.
- The northern seas freeze in the coldest weeks: ships crawl behind an ice-breaker, no harbour is shut altogether.
- Views of the map count over the whole world, so a poor country looks pale on the map of output. The header's people and money still show our own country in its own steps.
- 'What it is worth' is a year's output, a year of what its ground gives at calm prices, and what its buildings cost.
- A country to be released must hang together, may not take the capital and not most of our people.
- Fewer than 8,000 people without a home find a bed with relations and raise no demand.
- A camp has room for 300,000, an informal settlement for 500,000, a village for 250,000, a suburb for 1.2 million. A camp takes a quarter more than that, and sickness feeds on it.
- Twenty turns run very well make a camp the next thing. A village needs 60,000 people to become a suburb, a suburb 120,000 to become a town, and a province has two towns at most this way.
- A camp under construction holds the deadline: nobody dies while it is being built.
- Where neither the province nor those touching it have free ground, a camp may stand one step further.
- Each turn 8 in 100 guests go home once their home is safe: at once after a disaster we have rebuilt, half a year later where nobody did. From a valley under a lake and from a razed town nobody goes back.
- Whoever waits at the border for six turns without an answer counts as turned away.
- War refugees leave the province that suffers most; their number a month is as it was before.
- A sign of something that happened stands on its place for six turns at most, or until the province is picked or the map has been close to it for a moment. Minor news raises no sign.
- A report that names a country and no place leads to its capital.
- Twenty base technologies stand before the designs. Who knows them at the start is a list by name for the hard ones (jet engines: eight countries; stealth materials: three) and goes by the size of the economy for the plain ones.
- A country whose forces are modern and which cannot make them builds one plain kind of each under licence, if it had the factory. A licence also lets it put up that kind of factory; what is built under licence may not be sold on.
- Universities ask at most 1.5% of what a country takes in for one project, so that a poor country pays less and takes longer. To begin takes 1 to 6 prestige by size; among the first five in the world with something great (size 1,500 or more) twice that comes back.
- Germany, Sweden, South Korea, Japan, Italy, Spain and the Netherlands know how to build submarines without naval reactors of their own, though the table says a submarine needs them: they do so in life.
- Vaccines, metros, stock exchanges, desalination, satellites, cyber warfare, factory robots and great batteries are known at the start where they are in life.
- A war has one of five goals: land, punishment, setting land free, a vassal, a new government. What it was declared for costs 0.7 of its ordinary price at the table, and the world minds freeing and punishing less than taking, and making a vassal more.
- At most eight provinces can be named as a goal; more can still be asked for at the table, at the full price.
- The old three-part haggling (territory, reparations, recognition) is gone from our own wars: only what lies on the map and on the paper counts. The others still use it among themselves until slice 17.
- Land set free at the table becomes one country for every piece that hangs together; it needs as many people as a country let go by ourselves.
- Slice 14: a treaty is voted on at home by both sides (parliament, or the generals). The worse a war goes for a country, the harder a peace it accepts, and each refusal makes the next one easier; the peace desk says beforehand when a vote would fail.
- Slice 15: a country spends at most half a percent of its economy on one order of arms. Prices of arms move with the order books: at most 8 percent down and 30 percent up. News of a new design stays fresh for 8 turns and brings at most four askers. A secret design cannot be sold and is not stolen. A standing order for goods renews itself at the price of the turn.
- Slice 15: the way to a weapon counts research side by side, as far as the laboratories reach, and the button begins everything that can begin. A building that needs research says so on that way and starts it.
- Slice 16: three levels, easy, normal and hard, chosen before the start. They change how often the others act, how many choices they weigh, how well they judge a war, how strictly research follows their plan and how many brigades they bring together. Prices, goods and odds are the same for all at every level.
- Slice 16: a country not in danger first builds what it buys most dearly abroad, then what its plan asks for. A bold country may break its own works in a province it is about to lose.
- Slice 17: help for one side of somebody else's war is a standing order: weapons from our own stores, money, or officers who teach. Each turn it may come out, and then it goes on in the open. Two other countries that make peace write real terms: the one ahead takes what it came for and what it holds; level, they trade land or each keeps its own; about one treaty in six binds nobody.
- Slice 17, border quarrels: war between others now begins with something that happened in one place (six kinds: lost land, kin across the border, ground, shots, fishing, a fugitive), first after 5 to 12 turns and then every 16 to 34; four wars at once at most; one in three is settled by talks. Measured with Kenya over four years: 9 quarrels, 8 wars, 31 provinces changed hands.
- Slice 18, what places ask for: every province is measured for fourteen lacks; the first request after 3 turns, then one every 4, three open at most, two promises at once (together with the wishes of the groups). A kept word counts for four years. Building wishes were taken out of the groups' wishes: only places ask for buildings now.
- Slice 18, stories: 41 new ones (19 of war and other countries, 22 at home), each with a cause that must really be there; two run side by side at most; three of them only come when an earlier answer calls for them, a year or more later; the small questions of ministers rest while a story runs.
- When a good stands under 85% of its opening price, the other countries let up to 8% of their wells and pits rest, as exporters do; ours go on, for that is our choice. Food is left out.
- Below 15 prestige the world slowly forgets: 1.5 comes back a month even in a war. Without it a country with none could never begin a study again.
- While a crisis runs, the ministers keep their small questions to themselves, except those about money.
- Every step of a crisis has an answer that costs no money, and that is what happens when nothing is said.
- A way to a weapon says when a building site stands still and for want of what, with a button to go on.
- **A fallen capital:** the government moves to the largest town it still holds. It costs 15% of the money, half the Influence, 8 support and 8 prestige, and unrest rises; at most once in 26 turns. Coming home gives 4 support.
- **Winning counts what is really held:** a province whose people want to leave counts half, like occupied land.
- **The game is also lost** when every province of ours is held by somebody else, even before a peace.
- **A vassal breaks free** more easily when its lord lost a war, lost its capital, is far weaker, or a friend stands behind it. We can help somebody else's vassal: it costs 15 Influence and its lord hates us for it.
- **Great works:** one at a time. For ever after: high-speed rail doubles the speed of units by rail, an end to cancer lets more people live, fusion saves a third of the fuel of power stations, the Moon base gives Computing.
- **The report of a turn** opens by itself after a battle, a strike, a change of land or grave news. After any other turn the small paper comes, five lines at most, with a link to the report. It can be switched off on the page and in the settings. What only had to be read no longer piles up on the desk; questions stay.
- **Glory and the extra goals stay, but they win nothing.** Glory is how the people look back on us at the end; extra goals are taken on freely, for a reward.
- The header groups by what a figure is about. First line: money and people, then how content they are (support, unrest, faith), then how the world sees us (standing, influence). Second: fuel and power, then food and raw materials, then made goods. Third: soldiers and the three forces, then what they fire.
- Minorities ask for schools in their language or care for their holy places where they are at least 30 in 100; granting it is the act for that people in that province.
- Of a people that wants to leave altogether, 6 in 10 stay away when called. An army with the enemy's own people in it loses up to 4 tenths of its fight, by their share.
- A police station holds two caught agents. One without a cell slips away after six turns.
- A cyber command adds 15 points to the chance of an attack on a grid, opens attacks on factories, and halves the chance of one against us.
- No site takes more than about 60 turns at the start prices of time: the nuclear station, dam, fusion station, spaceport and refinery were shortened.
- Prices go half of the way to what supply and need ask for in a turn, and cheap wells close and open slowly, so that no price jumps up and down every turn.
- Whoever walks out of a besieged city needs a camp in the next province, once they are 8,000.
- The food figure at the top looks at the season the coming turn runs in.
- Other countries send wells and a clinic to a camp once sickness rises there (the harsh do not), and sickness gets out of one camp in a country at most every twenty turns. Before this some sixty epidemics ran in the world at once; now about seven.
- The same news from several countries is one line in the report after a turn.
- - A land governed from elsewhere (American Samoa, Greenland) is not led by itself: a click on it at the start picks the country that governs it. It would have paid that country's bills out of its own small purse.
- - Help for one side of a war, and friends turning cold to the other, were reckoned every day instead of every turn: seven times too dear and too fast. Put right on 2026-12-31.

---

## 20. Every wish, and where it is

| Wish | Section |
|---|---|
| Missile batteries can be recruited; the missile factory researches missile and air defence batteries | 2, 6, 7.1 |
| Provinces by nature, even zones, sharp and compact | 3.1, 3.2 |
| Zone battles, the town takes the province, town health, the same on our land | 4 |
| Occupied land shown properly, a simpler war map | 4 |
| Peace talks on the map, with other demands | 12.2 |
| No retreat from strikes, none when destroyed | 5 |
| Shelling and striking enemies on our land | 4, 17.1 |
| Fighters defend by themselves, radar helps, no patrol | 6 |
| Odds only for the zone attacked | 5 |
| Ships only in naval bases or at sea; aircraft only at air bases, airports and carriers | 7.1 |
| Recruiting only at bases, shown there, full means no | 7.1 |
| Carrier page with pictures; no lists | 7.4 |
| Scrap or sell window | 7.4 |
| More and realistic AI wars | 12.4 |
| Only domination | 15 |
| Contract pages instead of drawers; the table for acting; province tabs | 11 |
| Unit, zone and province clicks | 5, 11.1 |
| Research tree page, hard research, espionage, no ages | 10 |
| Silo | 6 |
| Crises | 14 |
| Window with all gains before building | 9.4 |
| Resource click: zones, all sources, camera still | 8.7 |
| Copper and smelter go; aluminium makes sense | 8.1 |
| Electronics, Computing, Materials | 2, 8 |
| Several goods from one works | 8.1 |
| Better markets; everybody knows what can be bought, both ways | 12.6 |
| Food and oil in enemy land | 5.1 |
| Realistic building and use | 8.2 |
| Losses of both sides, soldiers and civilians | 12.3 |
| Pillage | 5.3 |
| Rivers as defence, bridges, no river zones | 3.3 |
| Turns and way of a march | 5 |
| A crew that builds roads by itself | 9.5 |
| Map moves at the edge of the screen | 3.4 |
| Taxes and state on a full page, sliders that slide | 11.2 |
| Smart AI that builds, researches and fights | 13 |
| Units out and in, armour, infantry, academy | 7.2, 7.3 |
| Useful buildings only, town buildings in the town, university with its own zone, future ones by research, monuments | 9 |
| Air defence cover shown while placing, also on the small map; a better strike screen | 6 |
| No races, circles or dead ends | 17 |
| Use by buildings and people, not by the economy | 8.2 |
| Oil at once for moving, ammunition at once for attacks | 5 |
| Explosives with an obvious purpose | 8.1 |
| Stations burn what they claim; coal and gas differ; an oil station | 8.4 |
| Dams with real basins, lakes, relocation, rigs on a lake | 8.5 |
| Dam places fixed beforehand; the lake lies in the raised land; knocked out first, then destroyed with a flood and a drained lake | 8.5 |
| Health for everything built; occupied only when it is gone | 4.1 |
| Nuclear weapons: counter, a real way there, in the tree, never intercepted, only silos, submarines and bombers; fear, embargoes, sides, world war | 6A |
| Friends turn against our enemy in a war | 12.4b |
| Religions with denominations and cultures for each province; kin as allies; joint enemies; conversion, expulsion, massacres, rights, assimilation, independence; header, map filter, country page | 14A |
| Forced to house refugees and the displaced; camps that are run, sicken or grow into towns | 14D |
| Alerts for everything, each leading to its place on the map | 14E |
| Requests from real places for what they lack | 14.1 |
| Extra for much of one resource; an effect of each on its province; the top producers | 8.6 |
| Groups, rebels, war goals, proxy wars, turn report, difficulty, filters | 5.2, 5.4, 12.1, 12.5, 11.3, 13, 8.7 |
| People and output by zone, most in the towns; the dead taken off where they lived; both as a view of the map | 14B |
| Razing towns, founding and renaming, tearing down our own; condemned, with sanctions and embargoes | 14B |
| Province names from the towns there | 14B |
| Growth by province from health care, schools and work; people move to where they earn more and bring their faith and culture | 14B, 14A |
| Technology first, then the design, the factory, the unit; cost in money, goods, turns and prestige; any number at once | 10 |
| An arms market for everything military | 12.6 |
| Content and support by province; border land that wants out asks first; land let go by choosing it on the map | 14A |
| Harsh regimes are cruel to minorities, by the same rules for all | 14A |
| Seasons, snow, harvests; droughts, storms and floods where they belong | 14C |
| Views of the map for everything, by province from afar and by zone close up | 11.3 |
| The header grouped by what belongs together | 11 |
