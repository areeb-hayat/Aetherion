# Arms dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/armsDictionary.ts`)

Every number of the arms track (D3): the made goods, the plants, what each design costs. Time is turns (a week); distance is provinces. The checks `arms: 0` onward hold the game to it.

## Made goods

| Goods | Made at | A turn | Out of |
|---|---|---|---|
| Steel | Steelworks | 10 | 1.6 materials, 0.8 energy |
| Aluminium | Recycling plant | 4 | 0.2 energy |
| Electronics | Electronics plant | 4 | 4 rare materials, 0.2 energy |
| Explosives | Explosives works | 10 | 0.1 oil, 0.05 energy |

A country opens with one works of each kind when its output passes $0.25 trillion, and one more at $2 trillion, and one more at $8 trillion. Every depot opens with 20 more of each. The price is what goes in, times 1.6.

## What takes steel to build

| Building | Steel |
|---|---|
| Missile silo | 6 |
| Ammunition factory | 3 |
| Large shield site | 5 |
| Bunkers | 2 |
| Deep bunkers | 6 |
| Recycling plant | 4 |
| Electronics plant | 3 |
| Explosives works | 4 |
| Missile factory | 6 |
| Aircraft factory | 8 |
| Naval shipyard | 15 |
| Tank and gun factory | 8 |
| Nuclear power station | 20 |
| Dam | 12 |
| Army base | 2 |
| Air base | 5 |
| Naval base | 10 |

## Plants

| Plant | Makes | Setting up another design | One more line | Most lines |
|---|---|---|---|---|
| Missile factory | missiles | 3 turns, $60M | 60% of the plant's price, 6 turns | 3 |
| Aircraft factory | aircraft | 4 turns, $200M | 60% of the plant's price, 8 turns | 3 |
| Naval shipyard | warships | 4 turns, $200M | 60% of the plant's price, 10 turns | 3 |
| Tank and gun factory | tanks, guns and carriers | 3 turns, $100M | 60% of the plant's price, 6 turns | 3 |
| Ammunition factory | weapons for the infantry, and ammunition as before | 2 turns, $30M | 50% of the plant's price, 4 turns | 2 |

## Designs

| Design | Money each | Goods each | Made a turn, one line | To a unit | Research, first year | Forces that start with it |
|---|---|---|---|---|---|---|
| Short-range ballistic missile | $3M | 0.4 steel, 0.3 aluminium, 0.15 electronics, 0.5 explosives | 6 | any | Short-range ballistic missiles, 2026 | generation 2 and newer |
| Cruise missile | $2M | 0.2 steel, 0.4 aluminium, 0.2 electronics, 0.3 explosives | 6 | any | Cruise missiles, 2026 | generation 2 and newer |
| Anti-ship missile | $2M | 0.2 steel, 0.4 aluminium, 0.3 electronics, 0.3 explosives | 6 | any | Anti-ship missiles, 2026 | generation 3.5 and newer |
| Medium-range ballistic missile | $8M | 0.6 steel, 0.6 aluminium, 0.3 electronics, 1 explosives | 4 | any | Medium-range ballistic missiles, 2028 | none |
| Supersonic cruise missile | $5M | 0.3 steel, 0.7 aluminium, 0.5 electronics, 0.5 explosives | 4 | any | Supersonic cruise missiles, 2029 | none |
| Intermediate-range ballistic missile | $20M | 1 steel, 1.2 aluminium, 0.6 electronics, 2 explosives | 2 | any | Intermediate-range ballistic missiles, 2032 | none |
| Hypersonic glider | $15M | 0.5 steel, 1.5 aluminium, 1 electronics, 1 explosives, 0.5 rare materials | 2 | any | Hypersonic gliders, 2034 | none |
| Interceptor missile | $1.5M | 0.1 steel, 0.2 aluminium, 0.25 electronics, 0.1 explosives | 12 | any | Air defence missiles, 2026 | generation 2 and newer |
| Multirole fighter | $80M | 0.5 steel, 2 aluminium, 1 electronics, 0.2 explosives, 0.3 rare materials | 1 | 18 | Multirole fighters, 2026 | generation 3 and newer |
| Stealth fighter | $110M | 0.5 steel, 2.5 aluminium, 1.6 electronics, 0.2 explosives, 0.6 rare materials | 1 | 18 | Stealth fighters, 2026 | generation 4 and newer |
| Ground attack jet | $45M | 1 steel, 1.5 aluminium, 0.5 electronics, 0.3 explosives, 0.1 rare materials | 1 | 18 | Ground attack jets, 2026 | generation 2 and newer |
| Interceptor | $60M | 0.6 steel, 1.8 aluminium, 0.8 electronics, 0.2 explosives, 0.2 rare materials | 1.2 | 18 | Interceptors, 2026 | generation 3 and newer |
| Stealth strike jet | $130M | 0.6 steel, 2.6 aluminium, 1.5 electronics, 0.3 explosives, 0.6 rare materials | 0.9 | 18 | Stealth strike jets, 2026 | generation 4.6 and newer |
| Gunship | $90M | 2 steel, 3 aluminium, 0.8 electronics, 0.8 explosives, 0.1 rare materials | 0.6 | 9 | Gunships, 2026 | generation 4 and newer |
| Attack drone | $12M | 0.1 steel, 0.5 aluminium, 0.5 electronics, 0.1 explosives, 0.1 rare materials | 3 | 18 | Attack drones, 2026 | generation 3 and newer |
| Drone swarm | $6M | 0.2 steel, 0.3 aluminium, 0.6 electronics, 0.4 explosives, 0.05 rare materials | 4 | 18 | Drone swarms, 2027 | none |
| Attack helicopter | $35M | 0.5 steel, 0.8 aluminium, 0.5 electronics, 0.2 explosives, 0.1 rare materials | 1.5 | 18 | Attack helicopters, 2026 | generation 3 and newer |
| Jet strategic bomber | $350M | 3 steel, 7 aluminium, 2.5 electronics, 1 explosives, 0.5 rare materials | 0.4 | 18 | Strategic bombers, 2026 | generation 4 and newer |
| Loyal wingman | $25M | 0.2 steel, 0.9 aluminium, 0.9 electronics, 0.1 explosives, 0.2 rare materials | 2 | 18 | Loyal wingmen, 2029 | none |
| Stealth flying wing | $700M | 2 steel, 8 aluminium, 5 electronics, 1 explosives, 1.5 rare materials | 0.4 | 18 | Stealth bombers, 2028 | generation 4.8 and newer |
| Sixth-generation fighter | $250M | 0.5 steel, 3 aluminium, 3 electronics, 0.2 explosives, 1 rare materials | 0.6 | 18 | Sixth-generation fighters, 2032 | none |
| Corvette | $350M | 12 steel, 2 aluminium, 2 electronics, 1 explosives | one in 4 turns | 1 | Corvettes, 2026 | generation 2 and newer |
| Frigate | $800M | 30 steel, 4 aluminium, 5 electronics, 2 explosives, 1 rare materials | one in 6 turns | 1 | Frigates, 2026 | generation 2.5 and newer |
| Missile boat | $120M | 4 steel, 2 aluminium, 2 electronics, 1 explosives | 0.5 | 1 | Missile boats, 2026 | generation 2.5 and newer |
| Cruiser | $3B | 90 steel, 12 aluminium, 18 electronics, 8 explosives, 5 rare materials | one in 14 turns | 1 | Cruisers, 2026 | none |
| Landing ship | $400M | 30 steel, 2 aluminium, 1 electronics, 0.5 explosives | one in 5 turns | 1 | Landing ships, 2026 | generation 2.5 and newer |
| Missile destroyer | $1.8B | 60 steel, 8 aluminium, 12 electronics, 5 explosives, 3 rare materials | one in 10 turns | 1 | Missile destroyers, 2026 | generation 3 and newer |
| Amphibious assault ship | $1.5B | 90 steel, 6 aluminium, 5 electronics, 1 explosives | one in 14 turns | 1 | Amphibious ships, 2026 | generation 3 and newer |
| Helicopter carrier | $3B | 150 steel, 10 aluminium, 12 electronics, 2 explosives, 2 rare materials | one in 22 turns | 1 | Amphibious ships, 2026 | generation 3 and newer |
| Light carrier | $5B | 220 steel, 18 aluminium, 24 electronics, 5 explosives, 5 rare materials | one in 30 turns | 1 | Aircraft carriers, 2026 | none |
| Fleet carrier | $9B | 350 steel, 30 aluminium, 40 electronics, 10 explosives, 8 rare materials, 40 uranium | one in 40 turns | 1 | Aircraft carriers, 2026 | none |
| Supercarrier | $13B | 480 steel, 45 aluminium, 60 electronics, 14 explosives, 12 rare materials, 60 uranium | one in 52 turns | 1 | Supercarriers, 2026 | none |
| Attack submarine | $2B | 50 steel, 4 aluminium, 10 electronics, 3 explosives, 4 rare materials | one in 12 turns | 1 | Attack submarines, 2026 | generation 2.5 and newer |
| Ballistic missile submarine | $5B | 110 steel, 8 aluminium, 16 electronics, 8 explosives, 6 rare materials, 15 uranium | one in 20 turns | 1 | Ballistic missile submarines, 2026 | none |
| Drone ship | $400M | 18 steel, 4 aluminium, 9 electronics, 1 explosives, 2 rare materials | one in 5 turns | 1 | Autonomous drones, 2026 | none |
| Unmanned submarine | $250M | 14 steel, 2 aluminium, 9 electronics, 1 explosives, 2 rare materials | one in 6 turns | 1 | Autonomous drones, 2026 | none |
| Cast-turret tank | $3M | 0.8 steel, 0.02 electronics, 0.05 explosives | 6 | 90 | Tanks, 2026 | generation 2 and newer |
| Main battle tank | $8M | 1.2 steel, 0.1 aluminium, 0.15 electronics, 0.1 explosives, 0.02 rare materials | 4 | 90 | Main battle tanks, 2026 | generation 2.5 and newer |
| Unmanned-turret tank | $14M | 1.2 steel, 0.2 aluminium, 0.35 electronics, 0.1 explosives, 0.05 rare materials | 4 | 90 | Unmanned-turret tanks, 2028 | none |
| Light tank | $4.5M | 0.6 steel, 0.2 aluminium, 0.1 electronics, 0.05 explosives, 0.01 rare materials | 6 | 90 | Light tanks, 2026 | generation 2.5 and newer |
| Heavy tank | $13M | 2 steel, 0.2 aluminium, 0.15 electronics, 0.15 explosives, 0.03 rare materials | 2 | 90 | Heavy tanks, 2026 | generation 4 and newer |
| Tank destroyer | $5M | 0.6 steel, 0.1 aluminium, 0.2 electronics, 0.15 explosives, 0.02 rare materials | 5 | 90 | Tank destroyers, 2026 | generation 3 and newer |
| Infantry fighting vehicle | $5.5M | 0.7 steel, 0.15 aluminium, 0.1 electronics, 0.05 explosives | 5 | 90 | Infantry fighting vehicles, 2026 | generation 3 and newer |
| Army lorry | $0.25M | 0.05 steel | 40 | 360 | Motorised infantry, 2026 | generation 2.5 and newer |
| Bridge layer | $4M | 0.8 steel, 0.2 aluminium, 0.03 electronics, 0.05 explosives | 6 | 54 | Field engineers, 2026 | generation 2.5 and newer |
| Railgun tank | $30M | 1.4 steel, 0.4 aluminium, 0.9 electronics, 0.3 rare materials | 3 | 90 | Directed energy and railguns, 2032 | none |
| Wheeled carrier | $3.5M | 0.4 steel, 0.15 aluminium, 0.05 electronics, 0.02 explosives | 7 | 90 | open to all | all |
| Robot combat vehicle | $8M | 0.4 steel, 0.2 aluminium, 0.4 electronics, 0.05 explosives, 0.1 rare materials | 6 | 90 | Autonomous drones, 2026 | none |
| Towed howitzer | $2.5M | 0.4 steel, 0.01 electronics, 0.1 explosives | 8 | 54 | open to all | all |
| Self-propelled gun | $8M | 0.8 steel, 0.1 aluminium, 0.1 electronics, 0.2 explosives | 5 | 54 | Self-propelled guns, 2026 | generation 2.5 and newer |
| Rocket artillery | $9M | 0.5 steel, 0.2 aluminium, 0.2 electronics, 0.4 explosives | 5 | 54 | Rocket artillery, 2026 | generation 2.5 and newer |
| Missile launcher | $6M | 0.4 steel, 0.2 aluminium, 0.4 electronics | 3 | 18 | Cruise missiles, 2026 | generation 2 and newer |
| Ballistic missile launcher | $8M | 0.6 steel, 0.2 aluminium, 0.3 electronics | 3 | 18 | Heavy missile launchers, 2026 | generation 2.5 and newer |
| Coastal anti-ship battery | $6M | 0.4 steel, 0.2 aluminium, 0.5 electronics | 3 | 18 | Heavy missile launchers, 2026 | generation 2.5 and newer |
| Medium-range air defence | $7M | 0.4 steel, 0.2 aluminium, 0.5 electronics | 3 | 18 | Air defence missiles, 2026 | generation 2 and newer |
| Long-range air defence | $20M | 0.6 steel, 0.3 aluminium, 1 electronics | 2 | 18 | Long-range air defence, 2026 | generation 3.5 and newer |
| Modern rifles | $0.4M | 0.1 steel, 0.05 aluminium | 10 | 40 | Modern rifles, 2026 | generation 3 and newer |
| Smart-sight rifles | $1.5M | 0.1 steel, 0.05 aluminium, 0.2 electronics | 8 | 40 | Smart-sight rifles, 2030 | none |
| Anti-tank weapons | $3M | 0.05 steel, 0.1 aluminium, 0.15 electronics, 0.3 explosives | 8 | 40 | open to all | all |
| Body armour | $0.5M | 0.05 steel, 0.15 aluminium | 10 | 40 | Body armour, 2026 | generation 3.5 and newer |
| Squad drones | $2M | 0.05 aluminium, 0.25 electronics, 0.1 explosives, 0.05 rare materials | 8 | 40 | Squad drones, 2027 | none |
| Heavy mortar | $0.2M | 0.1 steel, 0.05 explosives | 12 | 72 | open to all | all |
| Parachute kit | $1M | 0.1 aluminium, 0.05 electronics, 0.05 explosives | 8 | 40 | Paratroopers, 2026 | generation 3 and newer |
| Mountain kit | $0.7M | 0.12 aluminium, 0.03 electronics, 0.05 explosives | 8 | 40 | Mountain troops, 2026 | generation 3 and newer |
| Marine kit | $2M | 0.2 steel, 0.15 aluminium, 0.08 electronics, 0.08 explosives | 6 | 40 | Marines, 2026 | generation 3.5 and newer |
| Special forces kit | $5M | 0.1 aluminium, 0.3 electronics, 0.05 explosives, 0.1 rare materials | 4 | 20 | Special forces, 2026 | generation 3 and newer |
| Powered armour | $25M | 0.2 steel, 0.6 aluminium, 1.2 electronics, 0.4 rare materials | 2 | 40 | Directed energy and railguns, 2032 | none |

18 aircraft of a kind are recruited as one squadron, with one button; it stands 1 turns later. It costs nothing more: each was paid for as it was made. The plants a country opens with rest until they are asked for something; any other rests with one squadron in store unless told otherwise. A finished hull is one ship. What one costs is paid as it is made, so a big ship is paid for turn by turn. A brigade of tanks or guns also needs its soldiers, trucks and shells: they cost what an infantry brigade costs. A country with works opens with one aircraft factory at 100 combat aircraft, one more at 700 and one more at 2000.

Naval shipyards at the start: one for 8, another at 45, another at 130 warships and submarines. A new one stands only where we have a naval base. Tank and gun factories: one for 12, another at 60, another at 160 brigades. An ammunition factory grows into a weapons factory with its first line of weapons; its ammunition goes on. Only militia and rifle brigades are raised for money alone: every other unit is made or bought.

## Working something new out
A new design is worked out in a factory of its kind, which makes nothing meanwhile. What one finds out, all our factories know; two at the same work are twice as fast. It takes at least 6 turns, money every turn and the goods of the prototypes. What was done so far is kept when it is stopped.

Finished units need a home: brigades an army base, aircraft an air base, ships a naval base. With no room anywhere they wait at the factory, which can make no more, but can still work on something new.

A nuclear weapon begins with research: enrichment (a university and a nuclear power station), then a weapon. An enrichment plant turns 3 t of uranium into 5 kg of weapon fuel a turn; a warhead plant builds to order: tactical weapon 10 kg and 4 turns, atomic bomb 25 kg and 8 turns, hydrogen bomb 60 kg and 16 turns. A warhead is used from a missile silo, a missile submarine or a bomber, and only when loaded.

## What the infantry carries

| Weapon | All it does | Against tanks | Losses |
|---|---|---|---|
| Modern rifles | 6% more | the same | the same |
| Smart-sight rifles | 14% more | the same | the same |
| Anti-tank weapons | the same | 40% more | the same |
| Body armour | the same | the same | 10% fewer |
| Squad drones | 10% more | 15% more | the same |

Made by the company set. 40 sets go to one infantry, airborne or special forces brigade, with one button. The smart-sight rifle takes the place of the modern one.

## Missiles

| Type | Reach, provinces | Meets the defences as | Against land | Against ships | Chance to be stopped, less by | Forces that start with it |
|---|---|---|---|---|---|---|
| Short-range ballistic missile | 2 | ballistic | 1 | cannot | 0% | generation 2 and newer |
| Cruise missile | 5 | cruise | 1 | 1 | 0% | generation 2 and newer |
| Anti-ship missile | 2 | cruise | cannot | 1.6 | 10% | generation 3.5 and newer |
| Medium-range ballistic missile | 7 | ballistic | 1.2 | cannot | 10% | none |
| Supersonic cruise missile | 4 | cruise | 1.1 | 1.3 | 45% | none |
| Intermediate-range ballistic missile | 15 | ballistic | 1.4 | cannot | 20% | none |
| Hypersonic glider | 10 | ballistic | 1.4 | 1.3 | 60% | none |

A launcher fires 12 at a time. A silo takes every type, fires one salvo when aimed, and then reloads for 1 turn. A country opens with at most 3 missile plants. A plant rests at the opening stock, or at 60 if that was smaller, unless told otherwise.

## The arms market
Any country may buy a design it cannot make from one that has a plant for it. One costs what it takes to make and a margin: 10%, 20%, 35% for an older, a modern and the newest design, and 15% more for a buyer at war. It is paid for as it is handed over, 18 aircraft or 20 missiles at a time, and never sooner than 2 turns after signing.

Nobody sells abroad: stealth flying wing, sixth-generation fighter, intermediate-range ballistic missile, hypersonic glider, fleet carrier, supercarrier, ballistic missile submarine. Between other countries the maker must think well enough of the buyer: regard 0, 20, 50 for the same three.

A seller that is late loses 1.5 points of regard and 2 of trust every 4 turns, and after 13 turns the buyer walks away. Walking out of an order costs up to 8 regard, 10 trust and 4 of our name, by the share still owed. Filled on time it earns 2 and 3.

A country looks at the market every 4 turns, spends at most 40% of its treasury on one order and has one running at a time. It buys missiles once it holds less than 50% of its opening stock.

A used unit goes for 65% of its price new, less 3% for each year of service and 12% for each generation it is behind the buyer's army, times its strength.