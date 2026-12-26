# Spec: things that must make sense

Written 2026-12-26 for the owner. **Built 2026-12-26 to 27 on the branch `realism`** (version 0.10.0): what was built for each section and the check that proves it stand in `docs/trace/ALL.md`, the choices made on the way in `docs/DECISIONS_WHILE_AWAY.md`, the reports in `docs/RUN_LOG.md`. What follows is the spec as it was written: "today" means before. Every "today" line was seen by running the real rules, unless it says *(read)*: then it comes from reading the rules and must be proven before it is fixed.

Marks: **A** ruins the game, **B** a player will notice, **C** small. **Decided** = the owner chose it on 2026-12-26; section 12 has the list. Numbers called *first guess* are to be measured before they are fixed.

---

## 1. Rivers and ships

### 1.1 Small warships reach the mountains, great rivers are shut (A)
**Today**
- Frigates and support ships can enter rivers. Carriers, destroyers, submarines and landing ships cannot, so a carrier in the mountains does not happen.
- Those two sail to Yellowstone (8 days from California), the Himalayan foothills (42 days), Bhutan, Zimbabwe past the Victoria Falls, and Uganda.
- **Other countries do it by themselves.** In a simulated war Iranian frigates went up the Volga, and Venezuelan ones to Lago Argentino, a glacier lake in Patagonia.
- River zones a ship can reach include 48 in highlands, 38 in hills, 22 in mountains, 3 on alpine ground and 103 in desert.
- Of 2,877 river zones only 1,277 join the sea, through 34 mouths. **Cut off from the sea:** the Amazon (Brazil, 260 zones), the Yangtze (China, 208), Iraq (67), the Danube (Romania, 60), the Rhine and Elbe (Germany, 52), the Indus (Pakistan, 47) and more.

**Should be**
1. Every great river joins its own sea at its real mouth.
2. A river is open to ships only up to its real last port. Falls, rapids, dams and high ground stop it.
3. **Decided:** frigates and smaller go up to the last port. Three sizes of water, shown on the zone's card:

| Water | Who may enter |
|---|---|
| Mouth (the first stretch from the sea) | everything except submarines and the two larger carriers |
| Great river (lower Amazon, Yangtze, Mississippi, Danube, Rhine, Nile delta, Indus delta) | frigates, support ships, landing ships |
| Lesser river | barges and trade only, no warships |

4. The order is refused with the reason: "The Indus is too shallow above Hyderabad".
5. A ship in a river can be hit by guns and brigades on both banks.

**Check:** a list of 30 real rivers, each with its mouth, its last port and one place a ship must never reach.
**Cost:** the map data is rebuilt and old saves are purged.

### 1.2 A river shortcut through a continent (A)
**Today** a frigate sails from the Black Sea to the Baltic through the inside of Eastern Europe, 36 river steps.
**Should be** no river joins two seas for a warship. Real canals are named one by one (section 2).

### 1.3 Foreign rivers need no leave (B)
**Today** at peace, ships go up any country's river, unasked.
**Should be** only our own, an ally's, or an enemy's in war. Anyone else is asked first, or it is an incident.

### 1.4 Naval bases inland (B)
**Today** naval bases stand at Sheffield, Leeds, Florence, Nagano, Santiago, Qazvin and Ottawa's side of Quebec; Russian frigates call Norilsk and inner Siberia home.
**Should be** a naval base only in a province with a real coast, or on a great river below its last port. Starting bases move to the real naval cities.

---

## 2. The open sea

| | Today | Should be |
|---|---|---|
| 2.1 Canals (A) | No warship passes Suez or Panama; cargo does. New York to Pakistan is 22,558 km and 38 days round Africa | Suez, Panama, Kiel and the Turkish straits, **decided:** open to friends and neutrals by leave of whoever holds them, shut to enemies; the holder can close them. The largest carriers do not fit through Panama |
| 2.2 The North Pole (A) | New York to Los Angeles goes over the pole; Norway to Japan too | Ice shuts the Arctic, with a narrow summer way along Russia |
| 2.3 No limit at sea (B) | A frigate lay two years off New Zealand and was still at full strength | **Decided:** after about 8 weeks away from a friendly port a ship slowly loses strength; a support ship alongside doubles that |
| 2.4 Any number on one spot (B) | All 186 American ships were accepted on one sea cell | A limit per cell; more must spread out |
| 2.5 Troops cross with no transport (B) *(partly read)* | Three brigades at once can be shipped to an ally or our own islands with no ship of ours. A landing on an enemy beach does need our warships there, which is right | **Decided:** between friendly ports, hired merchant ships carry a few brigades, slowly, for a fee, and enemy ships can sink them. An enemy beach needs our own landing ships |
| 2.6 Enemy waters and straits (B) *(read)* | A course does not look at who holds a strait | An enemy-held strait stops a ship, or it is fought for |
| 2.7 The Caspian (A) | Kazakhstan's order for an aircraft carrier on the Caspian was accepted | A closed sea takes nothing bigger than a frigate |
| 2.8 Ponds (C) | Some ports (Szczecin, parts of eastern Germany and Canada) lie on a pond cut off from the sea; Turkey to Poland finds no way | They join the sea beside them |

---

## 3. Aircraft carriers

**Works today:** a squadron can be put on a carrier, and the ship's card shows places used.

| | Today | Should be |
|---|---|---|
| 3.1 Classes (A) | One kind of carrier, 2 to 3 squadrons, no levels | **Decided:** separate classes, see 3.8 |
| 3.2 Jumps (A) | A squadron lands on a carrier 12,948 to 17,190 km away, at once | Only from within its own range, and it takes the flight; further goes by hops between bases |
| 3.3 Wrong aircraft (A) | A heavy strategic bomber lands on deck | Carrier fighters, strike jets, helicopters, drones and the early-warning plane only |
| 3.4 Coming home (B) | It jumps up to 8,586 km to the nearest base, which then holds 6 where 3 fit | Only to a base in range with a free place; otherwise it stays aboard and says why |
| 3.5 Empty decks (B) | American carriers start with 0 of 3 squadrons | They start with their squadrons |
| 3.6 In port (C) | Nothing can go aboard in port | It can |
| 3.7 A hurt ship (B) | Squadrons over the limit are lost | They fly to a base in range; lost only if there is none |

### 3.8 The classes (decided: separate ships, not one that grows)

| Class | Squadrons | Price, *first guess* | Needs |
|---|---|---|---|
| Helicopter carrier | 1, helicopters and drones only | $3B | naval shipyard |
| Light carrier | 2 | $5B | naval shipyard |
| Fleet carrier | 3 | $9B | large shipyard |
| Supercarrier | 4 | $13B | large shipyard and research |

A ship keeps its class for life. Each class needs its own model, **shown to the owner first**. Starting navies get the class they have in life.

---

## 4. Small countries

### 4.1 They can never have a navy or an air force (A)
**Today** 55 of 142 coastal countries can never own a warship and 90 of 180 countries can never own a fighter squadron. Proof: Iceland with a naval base and 40 frigates already in store is told "We have no naval arm to add to". Estonia is told the same about fighters.
**Should be** a base plus the first bought or built ship starts the navy, and the same for the air force. **This makes a third to a half of all countries dull to play, so it comes first.**

### 4.2 Armies in countries that have none (B)
**Today** Iceland, Costa Rica, Monaco, Nauru and the Vatican each start with a full infantry brigade.
**Decided:** leave it. Every country starts with something to play with.

### 4.3 What a brigade costs (A)
**Today** one plain infantry brigade costs $42.7B in America, $41.2B in Denmark, $29.2B in Ireland, $17B in Switzerland, $1.4B in Egypt and $0.17B in Northern Cyprus. An aircraft carrier costs Egypt $6.8B and India $38B.
**Should be** the price comes from what the unit is, then moves a little with local wages: **decided:** a brigade about $1B to $3B and a supercarrier about $13B everywhere, with rich countries paying at most about 3 times what poor ones pay. Soldiers and upkeep become the limit, so both must be checked for rich countries: they must not flood the map.

### 4.4 Anyone may order anything (B)
**Today** Costa Rica "may build" an aircraft carrier.
**Should be** a carrier needs a large shipyard, trained crews and years, or a friendly seller.

---

## 5. Land

| | Today | Should be |
|---|---|---|
| 5.1 Links missing (A) | Tanks have no way from France to Britain, Sweden to Denmark, or Bahrain to Saudi Arabia | The real tunnel, bridge and causeway, each of which can be blown up |
| 5.2 Ferries (B) | Rabat to Madrid takes 85 weeks by land round the Mediterranean, Tunis to Rome 67 | The march planner offers the sea way when it is shorter |
| 5.3 The Himalayas (B) | Tanks march Beijing to Delhi in 26 weeks; mountains only double the time | Alpine ground is crossed only by road or pass; tanks never without one |
| 5.4 The Darién Gap (C) | Panama to Colombia by land in 10 weeks, where there is no road | No way for vehicles until a road is built |

---

## 6. Letting old units go, and the second-hand market (B)
**Today**
- A unit's card already has **Retire** (scrap money) and **Offer for sale**. Both are easy to miss, and work on one unit at a time.
- **Buyers do not come.** America listed 15 ships and squadrons for two years: 48 offers arrived about other things, none for those. Only the 14 countries with an army on the map ever look, and the poorest are refused because of 4.1.
- We can buy used from others, but only frigates, from about 13 countries.

**Decided**
1. **Disband** for every unit, one or many at once, with what it returns shown first. Soldiers go back to the pool.
2. **Sell** ships and aircraft. Every country looks at the list, the poorer ones first, since a used ship is their way to a first navy.
3. **Buy** others' old ships and aircraft from a list of what is for sale now, with age, state and price.
4. AI countries sell to each other too, and scrap what nobody wants.
5. Never to an enemy. A sold ship may turn up against us years later: that is part of the game.

**Check:** list ten old frigates for a year; at least a few sell, and some to countries that had no navy.

---

## 7. Conquered land (A)
**Today**
- While land is only **occupied**, soldiers standing in it calm it by 50 points. Once it is **annexed** they count for nothing: a province with a brigade in it was at 53, and at 53 without.
- Annexed land stays angry for up to 25 years: from 25 before the war to 53, still 47 after five years and 38 after ten.
- There is no way to make it truly ours.

### 7.1 Soldiers calm a province (decided)
A unit of ours or an ally's on **any zone** of a province lowers its unrest, before and after annexing, at home too. A brigade calms most, a second one adds less, ships and aircraft do not count. The unrest list on the province names it: "Our soldiers stand there".

### 7.2 Assimilation (decided: one policy per province)

| Policy | What it is | Truly ours in, *first guess* | Price |
|---|---|---|---|
| Gentle | their own language, schools and councils | about 6 years | little money; calm soon |
| Settle | money, work and new homes | about 4 years | a yearly sum |
| Hard | our language, our officials, no parties | about 2 years | more anger first, the world objects, rebels |

- A bar on the province shows how far it is and what speeds it: soldiers, schools, work, roads, a people like ours.
- At full, the grudge is gone and the province counts as home land: full output, soldiers and taxes.
- War nearby, hunger or cruelty turn it back.
- Many provinces at once: choose the policy for all newly won land, then change single ones.
- AI countries do the same by their temper.

### 7.3 Releasing a country (decided)
**Today** a vassal only comes out of a peace treaty.
**Should be** pick conquered provinces that hang together, press **Release as a country**: give it a name and a flag, or bring back a country that once stood there. It starts as our vassal: pays tribute, starts no wars, joins ours. Its unrest falls at once. We may later set it free or take it back in. Our own core land can be released too, at a cost in standing.

**Check:** play a won war through each way (soldiers, each policy, release) and compare unrest after 1, 3 and 5 years.

---

## 8. Flags and names (B)
**Today**
- The flag maker stands on the home screen, where there is nothing to put a flag on.
- A unit can be given an insignia on its card, but **the map never shows it**. The choice is also kept outside the save, so it can leak into another game.
- Units and regions can be renamed; cities cannot.

**Decided**
1. Off the home screen. It opens in the game: from a unit, a ship, a vassal or our own country.
2. A unit or ship with its own flag or insignia flies it **beside the country's flag**, on the map and on its card. The look on the 3D units is **shown to the owner first**.
3. Rename any unit or ship of ours, and any city on our land. The new name shows on the map, in news and in letters. A city that changes hands keeps its name until the new owner changes it.

---

## 9. The home screen (B)
**Today** white words on a photo in an older lettering, while the game is paper, brass, felt and wood.
**Decided:** one sheet of the game's paper with a brass Continue, the game's own lettering, no flag maker. Picture: [home-A](screenshots/realism/home-A.jpg), today: [home-now](screenshots/realism/home-now.jpg). New game, Load and Settings follow it.

---

## 10. Smaller faults already known (C)
- Pressing Start stops for 0.8 seconds.
- Letters: a trade letter says its sentence twice; a letter left unanswered can cost about $2.9B; the flood letter is headed by the wrong ministry; a ceasefire offer stays open weeks later.
- "+10" labels lie over city names on the resource map.
- Clicking an air base opens a sheet called "Recruit".
- Brown stick-like plants in the wetland near Kolkata.

## 11. Looked at and found sound
- **Wars:** one world run for eight years gave seven wars, all believable (Ethiopia and Eritrea, Colombia and Venezuela, Israel and Syria, Iran and Iraq). Each ended within a year and moved a few provinces.
- **Capitals** are right for every real country.
- **Landings** on an enemy beach need our warships off it.
- **Strikes** respect neutral airspace.

## 12. The owner's choices (2026-12-26)
| Question | Choice |
|---|---|
| Carriers | separate classes; old units can be disbanded, ships and aircraft sold and bought used |
| Rivers | frigates and smaller, up to the last real port |
| Canals | by leave of whoever holds them |
| Time at sea | ships tire after about 8 weeks |
| Prices | real price, small spread |
| Tiny states | keep their brigade |
| Troops over sea | hired ships, slow and unsafe |
| Assimilation | a policy per province: Gentle, Settle or Hard |
| Release | vassal countries, and ships (disband or sell) |
| Home screen | A, the paper sheet |
| Order | all in one go; old saves are purged |

## 13. Order of work
One long run, each step with its own check on the real rules so the same nonsense cannot come back:
1. Small countries and prices (4), then the second-hand market (6), which needs them.
2. Conquered land (7).
3. Carriers (3).
4. The map rebuild in one piece: rivers, naval bases, ponds, bridges and mountains (1, 2.8, 5).
5. The open sea (2).
6. Flags, names and the home screen (8, 9).
7. Small faults (10).
8. Old saves purged, the full checks, a game played by clicks, one new package for friends.

**Stops for the owner's eye:** the carrier models, and flags on 3D units.

---

# Part two: a living country and a living world

> **The owner's choices for this part (2026-12-26):** one length, 8 to 12 hours, and play on after winning · other countries believable, with surprises · nobody builds for us, the game only advises · a story per country, front page and events, the film of the game, and our own wonder all go in.

Added 2026-12-26, later the same day, on the owner's word. **Built** (see the top). The "today" lines were measured on the real rules (ten years played as Pakistan, ten as Rwanda).

## 14. A province is a place of its own

### 14.1 Clicking a province shows the whole of it (A, asked for)
**Today** the table shows two figures: people, and output a year. What it earns us, what it costs, and why it grows or not is nowhere in one place. Single buildings show their earnings after two clicks.

**Should be** beside the build row, one paper with everything about the whole province:

| Block | What it says |
|---|---|
| People | how many, how many more or fewer than last year, jobs, how content they are |
| Economy | output a year, income a head, growth a year, and **the three things that push it most, up or down** |
| Earns us | tax, resources (oil, food, metal and so on), trade and port, landmarks and wonders; each a line, with a total a turn |
| Costs us | upkeep of works, garrison, unrest |
| Gives us | soldiers, research, power, calm |

1. Every figure is the same number the treasury books. The lines of all provinces add up to the national total, and a check proves it.
2. A line opens what it speaks of.
3. Another country's province shows what we can know of it, and what it **would** earn us if we took it.
4. Occupied land shows our share, and why it is not more.

### 14.2 Landmarks and wonders stand among the built things (A, asked for)
A province with a landmark or a natural wonder shows it **first in the built row**, with its photograph. A click shows what it gives, who gets it now, and what would stop it. *(Half built on the branch `landmarks`: the place card has it, the built row does not yet.)*

### 14.3 Every province grows by itself (A, asked for)
**Today every province of a country grows by the same number.** After ten years as Pakistan, Karachi, Faisalabad, central Chagai and Qilla Saifullah had each grown 1.28 times in income and 1.17 times in people. Buildings add something on top; the ground, the port, the road, the war and the unrest hardly do.

**Should be** a province's growth is its own, from things we can see and change:

| Engine | Lifts it | Holds it back |
|---|---|---|
| Work | factories, mines and farms that have power and materials | no power, no materials, no workers |
| Trade | road, rail, port, a rich neighbour | cut off, blockaded, a closed border |
| People | schools, hospitals, homes, people moving in | hunger, war, people leaving |
| Calm | content people, soldiers after a war | unrest, occupation, fighting |
| Visitors | landmarks and wonders | war close by |
| Room | free zones to build on | a full province: growth spills to the neighbours |

1. The country's total on the first day stays as real as it is now; only **where** it grows changes.
2. People move from poor provinces to those with work. A city we feed gets bigger on the map, one we starve empties (the towns already change their look with people and wealth).
3. No runaway: growth slows as a place gets rich and full. Every engine has a ceiling, measured over 30 years before it is fixed.

**Check:** two equal provinces, one with road, school and factory, one without: the first is clearly ahead after ten years, and the reason is on its card. Ten countries over 30 years: none explodes, none dies without a cause.

## 15. The other countries play the game (A, asked for)

**Today**
- They start wars (nine in ten years), make deals, hold grudges and have a leader's temper.
- **They hardly run their countries.** Of 103 active countries, 89 had exactly as many units after ten years as on the first day.
- They build only in their five largest provinces, from the same list of 12 buildings, whoever they are.
- 29 of 15,334 provinces changed hands in ten years. The world stands still unless we move it.
- Before a battle they work out the odds; nothing makes them misjudge on purpose.

**Should be**

### 15.1 Each has a plan
A country picks an aim for some years from what it is and who leads it: get rich, arm against a neighbour, win back lost land, lead its region, get the bomb, stay out of trouble. It builds, buys, allies and fights **for that aim**, in the provinces where it makes sense. We can find the aim out by spies, or guess it from what it does.

### 15.2 It makes mistakes, for a reason
Never dice alone. A mistake comes from the leader and from what he does not know, and the news tells it so that we understand:
- a proud leader attacks a stronger army; a frightened one gives in too early;
- bad spying: it thinks we are weak because we hid it, or strong because we paraded;
- it goes too far from its supplies, opens a second front, trusts a false friend;
- it borrows too much and goes broke; it builds a grand project and forgets bread.

Better generals and honest ministers make fewer. A country **learns**: the same mistake is rarer after it hurt.

### 15.3 It makes great moves (decided: believable, with surprises)
Rare, prepared for months, and possible to see coming: a surprise strike on our airfields, a landing behind the front, a secret pact of two of our neighbours, a rival changing sides, buying a third country's debt, an offer of peace just when we are stretched, a coup we did not expect. At most a few a year in the whole world, so that each one is remembered.

### 15.4 The same rules for all
They pay, wait and lose like we do. No hidden money, no seeing through the fog. The strength of a great power comes from the country, not from a gift.

**Checks:** over 20 years most active countries change their army, their works and their friends; at least some wars are lost by whoever began them; no country does the same thing three times running; the same start with another chance gives another history; a turn stays as quick as it is now.

### 15.5 Allies fight as one (A, asked for 2026-12-26)
"Allies" here means countries on the same side of the same war.

**Today** *(read in the rules, not played)*

| | Today |
|---|---|
| Crossing each other's land | Works already, for allies who can reach the war by land or sea |
| Standing in the same zone | Works already: each country has its own places in a zone |
| Food, oil and shells | Works already: an ally's supply reaches our troops |
| Fighting side by side | Allies in the same province already join the same battle |
| **Air bases** | **No.** Our squadrons use only bases on our own ground, or bases we rent |
| **Who gets a taken province** | **By accident:** when brigades of several allies stand in it, it goes to the one whose unit comes first in the list |
| **A shared plan** | **No.** Each country picks its own targets and never asks where the others attack |

**Should be**
1. **One road, one front.** Allies march through each other's land and stand in the same zone, without asking each time. The card of a zone shows every flag in it. This must hold in play, not only in the rules: moving, retreating, resting and healing on an ally's ground work as at home.
2. **Squadrons at an ally's base, with permission (asked for).** In a shared war we ask an ally for places at an air base, and he may ask us. He says yes or no with a reason: free places, trust, how near the enemy is. The squadrons fly, repair and are supplied from there, and can be hit there. The permission ends with the war, or when he takes it back; the squadrons then get time to fly home. The same for warships in an ally's port *(proposed)*.
3. **The province goes to whoever's war it is (asked for).** Ground taken in a war goes to the country that declared it, or the one it was declared on, whichever side took it. **An ally who helps never keeps the land.** Two cases beside it:
   - Ground that belonged to a friend goes back to that friend, as today.
   - What a brigade earns by standing on an enemy oil field follows the same rule *(proposed)*: it goes to the country whose war it is, so the province and its oil never have two masters.
4. **What the ally gets instead** *(proposed)*: thanks and trust, by how much he fought; a share of the money or goods won at the peace table; and he may ask for one thing before he joins. Whoever gives him nothing will fight alone next time.
5. **A shared plan.** Allies the computer plays look at where we attack and come to that front, hold the flank, send aircraft over it, or ship supplies. We can ask one ally for one thing at a time: *attack here*, *hold here*, *cover us from the air*. He answers, and does what he said.
6. **Seen as one.** On the war sheet: who is with us, what each has sent, what each is doing this week, and what it has cost him. An ally who is worn out says so before he leaves.

**Checks:** with two allies in one province, it always falls to the country whose war it is, whatever the order of the units; a squadron lands at an ally's base only with leave and leaves when it ends; two allies stand and fight in one zone; an ally who promised to attack does attack within a few turns, or says why not; an ally with no way to the war sends no brigades; ten years of wars without one province in an ally's hands that was not his.

## 16. The country is the difficulty (A, asked for)
**Today** the start has three levels (Gentle, Standard, Grim: prices, interest, neighbours' boldness, luck, help) and three lengths (One evening, Several evenings, Grand campaign: speed, number of rivals, what winning takes). The country's card already works out how hard a start is: America, China and France gentle, India fair, Egypt and Estonia hard, Pakistan and Rwanda very hard.

**Decided:** both choices go. One set of rules, the calibrated one; how hard it is comes only from the country picked.
1. The start screen: globe, country, its card with **how hard this start is and why**, Start. The six suggested countries go from easiest to hardest.
2. It must be true: a check plays each of ten countries with the same simple play and the order must match what the card says.
3. **Decided:** one length for every game, today's middle one (8 to 12 hours, four rivals). After a victory the same world can be played on for as long as we like.
4. A hard start is hard, never hopeless. Every country has a way forward in its first ten turns.

## 17. Fast, and it always looks finished (A, asked for)
**Today** the close-up world is already made only where we look: the ground near the camera, a little in each picture, and up to 110 pieces kept for when we come back. The first close zoom stood still for up to 0.16 seconds at the last measuring. The slowest single game day in the ten-year run took 0.37 seconds on this machine.

**Should be**
1. **Remember the answer, not the work.** Where every town, road, field and landmark stands is worked out once, stored with the game, and only read afterwards. Only what changed is worked out again.
2. **Ahead of the eye.** The game makes the ground where the camera is going, and the places we visit most (capital, front, the last battle), before we arrive.
3. **Never an empty place.** Far away there is always the simple picture of the same place; the full one fades in over it. No popping, no bare ground, no loading sign.
4. **Figures too.** What a province earns is worked out once a turn and stored, so its paper opens at once.
5. **Other countries think in small bites** between pictures, and during our own turn, so End turn does not wait for them.

**Limits, held by checks** (first guess, to be measured on the slowest machine we care for): moving the map at 60 pictures a second, no stop longer than 0.05 seconds, a province's paper within 0.1 seconds, a turn within 1 second in peace and 2 in a world war, start to play within 10 seconds.

## 18. What rounds it off
Suggested, then chosen by the owner. 18.8 was not asked about: it is a known fault and goes in with the small faults (10).

| | What | Why it matters |
|---|---|---|
| 18.1 | **Decided: advice only.** We run every province ourselves; the ministers who could run a region were taken out of the game on 2026-12-26. Every province of ours names its best next step, why, what it costs and what it brings ("a road to Hyderabad: its factories wait for steel"). One press says yes. A list for the whole country puts the best first, and several can be accepted at once within a sum we set. It never builds by itself | America has 651 provinces and China 1,082. We stay the ones who decide, without searching a thousand places by hand |
| 18.2 | **Decided: A story of its own for each start.** Three to five aims that fit the country: Rwanda doubles its income and gets a way to the sea; Ukraine wins its land back; Japan finds its oil | With the levels gone, this makes a small country worth playing. Today every country has the same five victories |
| 18.3 | **Decided: Glory by where we began.** The end counts what we made of the country, not how big it is: Rwanda in the richest forty can beat America staying first | Otherwise only the giants can shine |
| 18.4 | **Decided: The world's front page.** Now and then one full sheet: the great move, the fallen giant, the new pact, with a picture from the map | The great moves of section 15 are worth nothing if we miss them |
| 18.5 | **Decided: Things that happen in a place.** A flood in one valley, a strike in one port, a find of oil, a city's great fair. Seen on the map where they happen | Provinces with a life need events with an address |
| 18.6 | **Decided: Look back.** At the end, a film of the map: how the borders moved, year by year, and a picture to send to friends | A game among friends needs something to show |
| 18.7 | **Decided: Our own wonder.** Build one great landmark in a city of ours, once in a long time, for years and much money | The landmarks are there; making one is the proud moment |
| 18.8 | **Why did that happen?** Any figure that moves a lot says why in one line, and opens the cause | Known fault: some weeks the money jumps by about $1.8B with no reason given |

## 19. New order of work
Sections 14 to 17 change how the whole world grows and thinks, so they come where their numbers still count:
1. Landmarks and wonders, and who earns occupied land *(being built now)*.
2. Small countries and prices (4): every country can play.
3. Provinces that grow by themselves (14), measured over 30 years.
4. The country is the difficulty (16).
5. The other countries (15): plans first, then allies who fight as one (15.5), then mistakes, then great moves.
6. Speed (17) is a check in **every** step, with one step of its own after 15.
7. The rest of part one, in its order (section 13): conquered land, carriers, the map rebuild, the open sea, flags and home screen, small faults.
8. Section 18: advice right after step 3, which it needs; front page and events with step 5; stories per country and glory with step 4; our own wonder and the film last. The look of our own wonder is **shown to the owner first**.
