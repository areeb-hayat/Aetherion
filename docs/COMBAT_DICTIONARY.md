# Combat dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/combatDictionary.ts`)

Every number the war slices read. Distance is zones and provinces, time is turns (a week). The checks `combat dictionary:` hold the table to the rules below and fail if this file has drifted.

## Rules this table obeys

1. **Speed is zones a turn, per model.** Foot 2; mechanised 4 to 5; towed guns 2; self-propelled and rocket guns 3; helicopters 8; surface ships 4 to 8; carriers 4 to 5; submarines 3 to 6. A wheeled carrier is never slower than a tracked tank.
2. **Ground slows a hop**; a road leaves 67% of the cost and a railway 50%; a river with no bridge costs 1 extra hop; below half strength or out of supply a unit is 30% slower.
3. **A zone holds 3 units of a country**, whatever they are (brigades, air defences, missiles, aircraft), in peace and in battle. Ships lie on the water.
4. **Lethality is a realistic grind**: a fair fight costs each side 2% to 6% of its strength a day, a decisive breakthrough 10% or more, and at least 80% of units survive an ordinary battle.
5. **Supply**: ammunition runs out before fuel or food (2 turns); cut off, a brigade lives 4 turns on what it carries; then a push collapses in 3 to 8 turns, never one; mechanised bleeds faster than foot.
6. **Luck is small and bounded** (at most 20% on a day's fire), seeded, and independent; an upset needs lined-up factors and then happens 1% of the time; no single cause is worth more than 25%.
7. **Skill is per skill, 0 to 100**, starts at 40, is taught by battle (0.6 a day) and drill (1.5 a turn, 1.5 times with allies), up to 70 by drill alone, fades 0.4% a turn of what is above 40, and moves fire by up to 25% either way.

## Speed, zones a turn

| Model | Speed |
|---|---|
| Rifle brigade | 2 |
| Militia | 2 |
| Paratroopers | 2 |
| Special forces | 3 |
| Motorised brigade | 4 |
| Mountain brigade | 2 |
| Marines | 2 |
| Engineer brigade | 3 |
| Mortar brigade | 2 |
| Powered-armour squad | 3 |
| Cast-turret tank | 4 |
| Main battle tank | 4 |
| Unmanned-turret tank | 4 |
| Light tank | 6 |
| Heavy tank | 3 |
| Tank destroyer | 4 |
| Infantry fighting vehicle | 4 |
| Railgun tank | 5 |
| Wheeled carrier | 5 |
| Robot combat vehicle | 5 |
| Towed howitzer | 2 |
| Self-propelled gun | 3 |
| Rocket artillery | 3 |
| Ballistic missile launcher | 2 |
| Missile launcher | 2 |
| Coastal anti-ship battery | 2 |
| Medium-range air defence | 3 |
| Long-range air defence | 2 |
| Multirole fighter | 12 |
| Stealth fighter | 14 |
| Interceptor | 14 |
| Stealth strike jet | 12 |
| Gunship | 9 |
| Sixth-generation fighter | 12 |
| Loyal wingman | 8 |
| Attack drone | 8 |
| Drone swarm | 8 |
| Ground attack jet | 10 |
| Jet strategic bomber | 8 |
| Stealth flying wing | 10 |
| Attack helicopter | 8 |
| Missile destroyer | 8 |
| Fleet carrier | 5 |
| Helicopter carrier | 5 |
| Light carrier | 5 |
| Supercarrier | 5 |
| Corvette | 7 |
| Missile boat | 8 |
| Cruiser | 8 |
| Landing ship | 5 |
| Frigate | 7 |
| Drone ship | 7 |
| Amphibious assault ship | 5 |
| Attack submarine | 5 |
| Ballistic missile submarine | 6 |
| Unmanned submarine | 6 |

## Ground

| Ground | Hop cost | Units in a battle |
|---|---|---|
| Grassland | ×1 |
| Steppe | ×1 |
| Savanna | ×1 |
| Hills | ×1.5 |
| Highlands | ×1.5 |
| Forest | ×1.5 |
| Taiga | ×1.5 |
| Desert | ×1.25 |
| Tundra | ×1.4 |
| Polar ice | ×1.4 |
| Mountains | ×2 |
| Alpine peaks | ×2 |
| Rainforest | ×2 |
| Swamp | ×2 |
| Wetland | ×2 |
| Mangrove | ×2 |

Entrenchment: 10% of cover a turn held, capped by ground (open 60%, broken 80%, hard 40%, city 90%), worth 35% more defence at the top, lost on moving.

## Seasons

| Season | Snow | Mud | Desert | Other | Bad-weather days |
|---|---|---|---|---|---|
| winter | ×1.4 | ×1.1 | ×1 | ×1.15 | 35% |
| spring | ×1.1 | ×1.5 | ×1 | ×1.1 | 30% |
| summer | ×1 | ×1 | ×1.2 | ×1 | 15% |
| autumn | ×1.1 | ×1.3 | ×1 | ×1.05 | 30% |

A bad day cuts air sorties to 40%, ship speed to 80%, sight to 50% and fire to 90%.

## Supply

| Moves by | Oil a turn in enemy land, thousand barrels | Strength lost a turn, from the third hungry one |
|---|---|---|
| foot | 2 | 3% |
| wheeled | 6 | 6% |
| tracked | 12 | 7.000000000000001% |
| rotor | 3 | 5% |
| air | 0 | 5% |
| drone | 1 | 4% |
| ship | 0 | 2% |
| sub | 0 | 2% |

Reach in zones from a depot 4, a base 5, a port 6, an airhead 3, a leased base 5. Morale lost a turn out of supply: 12; fire out of supply ×0.6. Morale routs below 25 and surrenders below 10.

## Ground battles

A fight goes approach (the first 1 day), engagement, decision, pursuit, aftermath, and runs until a zone changes hands. Each further direction the attackers come from adds 12% fire, up to 36%. Reserves go in when the line is down to 75% of its start, adding 20% fire. A stalemate is 4 days of level losses. A retreat costs 4% of strength, plus 10% if the winner is all armour, 3% with no road, 2% in rain, 12% cut off. Fights in touching provinces are one cluster of at most 4 provinces (8 for a small nation); a border slower to cross than 0.6 is a boundary.

## Sieges

The rule: a city nobody relieves holds out 3 to 20 turns, never days.

| What | Number |
|---|---|
| Food when the ring closes, in turns | 3, up to 4 more for a big city (all of it at 3 million people), 2 more for a capital, 0.5 for each level of fortress, 12 at most |
| Food in while a road or the port is open | 1 turn's worth a turn, on top of what is eaten |
| Flown in | one transport squadron feeds 300,000 people |
| Civilians dead a turn, of those inside | 0.01% while there is food, 0.1% more for each hungry turn up to 0.5%, 0.03% more under the guns |
| Letting civilians out | 4% of the people leave a turn; deaths fall to 35%, the shame to 30%, the food eaten to 75% |
| Garrison morale lost a turn | 2 while it eats, 12 hungry, 5 more under the guns; 15 once when the ring closes |
| A hungry garrison gives up | at morale 25, or after 3 turns without food |
| Storming | fire in the streets at 75%, 60% with nobody trained for sieges; an AI storms at 4 to 1 |
| Breaking out | even odds against an equal force where the ring is thinnest, 25% better for each doubling, at 25% of strength |
| Unrest in the province | 4, and 4 for each hungry turn, 24 at most |
| Legitimacy both governments lose a turn | 0.15, 0.8 once people starve; 12 at most, half of it gone after 13 turns |
| The city falls | loser 6 legitimacy and 6 prestige, winner gains 3 and 4, times the city's weight |
| The city is relieved | its holder gains 3 legitimacy and 3 prestige, times the city's weight |
| Output lost while surrounded | the city's share of its province, 30% to 90% |

War score (provisional, D2 weighs it): a battle won 2, each brigade destroyed 1, a province 5, a siege won 5, a siege broken 3, a warship sunk 2, a turn of complete blockade 2, an enemy squadron's worth of aircraft shot down 1, an installation knocked out 1.

## The air war

Fighters on patrol over the same sky wear each other down daily; a squadron loses at most 10% a day of it. A side holds a sky with 67% of the fighting strength over it.
A strike nobody watches for arrives unseen 15% of the time (50% with stealth aircraft): only 40% of the fighters that would have gone up do. An early-warning aircraft, a radar vehicle or a large shield site over the target rules it out.
Bad weather leaves 40% of the aircraft flying; the worst runway damage short of closing the base leaves 40%.
A shield site only crossed on the way in fires at 35%. How much of a site's fire finds each aircraft (the rest meet all of it): Stealth fighter 35%, Sixth-generation fighter 25%, Stealth flying wing 30%, BMB-05 25%, Loyal wingman 60%, Ground attack jet 85%, Attack helicopter 80%, Stealth strike jet 35%, Gunship 130%, Attack drone 90%, Drone swarm 80%.

| Defence | Missiles it can shoot at a turn | Stops a cruise missile | Stops a ballistic missile |
|---|---|---|---|
| Shield site, short-range battery | 16 | 60% | 0% |
| Large shield site, long-range battery | 48 | 75% | 50% |
| Warship (shots times its air-defence role) | 24 | 60% | 30% |

Against a stealth missile that chance is 60% of itself, against a hypersonic one 35%. Each site shoots in turn until the missile is stopped or the shots are gone; the rest leak.
A site at 50% effectiveness or better takes 40% of a strike's damage on itself, times its effectiveness; what is left is ignored below 8 points.
An AI keeps 50% of its fighters down to answer strikes.
Rules the checks hold: two generations ahead wins at least 99 of 100; an even day costs each side 1% to 4%; a salvo of 3 times what a site can shoot at leaks at least 60%.

## The war at sea

Warships at sea and not under way stop a share of the shipping of those they are at war with, or of the country they were told to blockade. It takes 2 destroyers to close a bare coast and 1 more for each tier of its harbour. A harbour has one tier for each of these its province reaches: 0.2 million, 1 million, 3 million, 8 million, 15 million people; what is built adds to it.
A port loses as much as the easiest way from it to the open ocean is held: ships off the port, a strait on the only way out, or the weakest link of a line of ships. A gap leaks everything.

| Ship on station | Worth, in destroyers | Eyes |
|---|---|---|
| Carrier | 1.5 | 2 |
| Destroyer | 1 | 1 |
| Frigate | 0.8 | 0.8 |
| Submarine | 0.6 | 1.2 |
| Amphibious ship | 0.2 | 0.2 |

Times its strength, its supply and its skill. Enemy ships there count against it, and each battery on the shore as 0.5 destroyers. An enemy sky takes up to 50% of it, a stormy day leaves 60% (counted by how many the season has). Far from any port of ours a ship does as little as 40%, unless a supply ship is with it.
A besieged port that loses 50% of its shipping no longer feeds its city.
Blockading a country we are not at war with gives it grounds for war and costs 40 of its regard, 6 of everyone's, and 5 prestige.
Each turn the 3 largest neutral trading partners try to run it. Stopped ships are turned back. Only when we are at war with where they are bound, 35% of those stopped are taken, 20% of them sunk. It costs 1, 6 or 20 of their country's regard.
A battle at sea starts with who sees whom first: the side seen first fires at 50% that day. One ship that hunts submarines finds one 35% of days, any number at most 90%, a quiet boat 60% as often. A side 3 times weaker gets away 50% of days, more if it is faster.
3 brigades can be at sea at once, 2 more for each amphibious ship. A destroyer that finds them unescorted takes 25% of a brigade a day, shared among those sailing together; below 30% strength a brigade is lost.
Batteries on the beach leave a landing 85% of its attack, an enemy sky 80%, on top of the crossing itself. Paratroops attack at 70% on the first day and carry supplies for 1 turn; 2 brigades can be in the air at once.
Rules the checks hold: a carrier alone loses at least 2 times what an escorted one does; three submarines beat two ships that cannot hunt them 90 times in 100; two destroyers leave a great harbour at least 60% open.

## Training

An exercise takes 4 turns, costs 8.33% of the unit's yearly running cost, 50% of an attack's ammunition and 2 times the fuel it burns standing, and teaches one skill. With a partner it brings 8 regard, 5 trust and 1 prestige; each rival of either country likes us 2 less and fears us 4 more. 3 of them make a seller of arms count us 8 regard and 6 trust closer and take 50% off its margin; half of that is forgotten in 52 turns.
Other countries keep one unit in 12 on exercise in peace.

| Doctrine | Skills |
|---|---|
| Manoeuvre | armoured manoeuvre +12, supply and logistics +10, night and weather fighting +8, siege warfare -8, defence and fieldworks -7 |
| Defence in depth | defence and fieldworks +14, air defence +10, siege warfare +6, infantry assault -8, armoured manoeuvre -7 |
| Firepower | artillery +14, siege warfare +8, ground attack from the air +8, night and weather fighting -8, amphibious landings -7 |
| Sea control | anti-ship warfare +12, anti-submarine warfare +10, amphibious landings +8, armoured manoeuvre -8, artillery -7 |
| Air superiority | air combat +12, ground attack from the air +12, air defence +6, infantry assault -8, anti-submarine warfare -7 |
| People’s war | night and weather fighting +12, infantry assault +10, defence and fieldworks +8, air combat -8, armoured manoeuvre -7 |

Changing it costs 5% of a year's defence budget, takes 26 turns to learn (fights are less certain meanwhile) and cannot be done again for 52 turns.

| A general known as | Adds to the units under them |
|---|---|
| Tactician | infantry assault +12, defence and fieldworks +12, night and weather fighting +6 |
| Strategist | air combat +8, ground attack from the air +8, anti-ship warfare +8, anti-submarine warfare +8, air defence +8, supply and logistics +8 |
| Armour specialist | armoured manoeuvre +18, supply and logistics +6 |
| Gunnery specialist | artillery +18, siege warfare +12 |
| Logistician | supply and logistics +15 |

Each battle won makes a general 2% more able, 20% at most. A battle won kills one general in 100, a battle lost one in 33. The best spare their units 30% of a day's loss of morale; losing one costs those units 10 morale. There is no headquarters and no command range.

## Skills

| Skill | Used by |
|---|---|
| armoured manoeuvre | mechanised, armoured, helicopter |
| infantry assault | infantry, airborne, special forces, mechanised, armoured |
| defence and fieldworks | infantry |
| artillery | artillery, ballistic, cruise |
| night and weather fighting | infantry, special forces |
| amphibious landings | airborne, amphibious |
| siege warfare | special forces, artillery, bomber |
| air combat | fighter, carrier |
| ground attack from the air | strike, bomber, helicopter |
| anti-ship warfare | strike, destroyer, submarine, coastal |
| anti-submarine warfare | destroyer, frigate, submarine |
| air defence | destroyer, frigate |
| supply and logistics | mechanised, armoured, artillery, carrier, amphibious |

Wear is the share of its life a unit has used up, and 0.4% for each day of battle. It is as good as new up to 60%, fights at 85% when worn out, and is retired at 140%. A missile keeps 15 years.

| Unit | Years of service |
|---|---|
| Cast-turret tank | 40 |
| Main battle tank | 40 |
| Unmanned-turret tank | 35 |
| Light tank | 35 |
| Heavy tank | 40 |
| Tank destroyer | 35 |
| Interceptor | 30 |
| Stealth strike jet | 30 |
| Gunship | 40 |
| Multirole fighter | 30 |
| Stealth fighter | 30 |
| Ground attack jet | 35 |
| Sixth-generation fighter | 30 |
| Jet strategic bomber | 35 |
| Stealth flying wing | 35 |
| Attack drone | 12 |
| Drone swarm | 10 |
| Loyal wingman | 10 |
| Attack helicopter | 30 |
| Infantry fighting vehicle | 35 |
| Wheeled carrier | 35 |
| Towed howitzer | 45 |
| Self-propelled gun | 35 |
| Missile launcher | 25 |
| Rocket artillery | 30 |
| Medium-range air defence | 30 |
| Long-range air defence | 30 |
| Ballistic missile launcher | 25 |
| Coastal anti-ship battery | 25 |
| Rifle brigade | 40 |
| Special forces | 30 |
| Paratroopers | 35 |
| Mortar brigade | 40 |
| Militia | 45 |
| Motorised brigade | 35 |
| Mountain brigade | 40 |
| Marines | 35 |
| Engineer brigade | 35 |
| Missile boat | 25 |
| Cruiser | 40 |
| Landing ship | 35 |
| Missile destroyer | 35 |
| Helicopter carrier | 35 |
| Light carrier | 35 |
| Fleet carrier | 40 |
| Supercarrier | 50 |
| Corvette | 30 |
| Frigate | 35 |
| Amphibious assault ship | 40 |
| Attack submarine | 33 |
| Ballistic missile submarine | 40 |
| Railgun tank | 25 |
| Robot combat vehicle | 20 |
| Powered-armour squad | 20 |
| Drone ship | 15 |
| Unmanned submarine | 10 |
