# Arms dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/armsDictionary.ts`)

Every number of the arms track (D3): the made goods, the plants, what each design costs. Time is turns (a week); distance is provinces. The checks `arms: 0` onward hold the game to it.

## Made goods

| Goods | Made at | A turn | Out of |
|---|---|---|---|
| Steel | Steelworks | 10 | 10 materials, 4 gas and coal |
| Aluminium | Smelter | 8 | 8 materials, 6 gas and coal |
| Electronics | Electronics plant | 4 | 4 rare materials, 2 gas and coal |
| Explosives | Chemical works | 10 | 3 oil, 3 gas and coal |

A country opens with one works of each kind when its output passes $0.25 trillion, and one more at $2 trillion, and one more at $8 trillion. Every depot opens with 20 more of each. The price is what goes in, times 1.6.

## What takes steel to build

| Building | Steel |
|---|---|
| Missile silo | 6 |
| Air defence site | 3 |
| Ammunition factory | 3 |
| Large shield site | 5 |
| Smelter | 4 |
| Electronics plant | 3 |
| Chemical works | 4 |
| Missile plant | 6 |
| Aircraft plant | 8 |
| Nuclear power station | 20 |
| Dam | 12 |
| Army base | 2 |
| Air base | 5 |
| Naval yard | 10 |

## Plants

| Plant | Makes | Setting up another design | One more line | Most lines |
|---|---|---|---|---|
| Missile plant | missiles | 3 turns, $60M | 60% of the plant's price, 6 turns | 3 |
| Aircraft plant | aircraft | 4 turns, $200M | 60% of the plant's price, 8 turns | 3 |

## Designs

| Design | Money each | Goods each | Made a turn, one line | Research, first year | Forces that start with it |
|---|---|---|---|---|---|
| Short-range ballistic missile | $3M | 0.4 steel, 0.3 aluminium, 0.15 electronics, 0.5 explosives | 6 | open to all | all |
| Cruise missile | $2M | 0.2 steel, 0.4 aluminium, 0.2 electronics, 0.3 explosives | 6 | open to all | all |
| Anti-ship missile | $2M | 0.2 steel, 0.4 aluminium, 0.3 electronics, 0.3 explosives | 6 | Anti-ship missiles, 2026 | generation 3.5 and newer |
| Medium-range ballistic missile | $8M | 0.6 steel, 0.6 aluminium, 0.3 electronics, 1 explosives | 4 | Medium-range ballistic missiles, 2028 | generation 4.3 and newer |
| Supersonic cruise missile | $5M | 0.3 steel, 0.7 aluminium, 0.5 electronics, 0.5 explosives | 4 | Supersonic cruise missiles, 2029 | generation 4.5 and newer |
| Intermediate-range ballistic missile | $20M | 1 steel, 1.2 aluminium, 0.6 electronics, 2 explosives | 2 | Intermediate-range ballistic missiles, 2032 | generation 4.8 and newer |
| Hypersonic glider | $15M | 0.5 steel, 1.5 aluminium, 1 electronics, 1 explosives, 0.5 rare materials | 2 | Hypersonic gliders, 2034 | none |
| Multirole fighter | $80M | 0.5 steel, 2 aluminium, 1 electronics, 0.2 explosives, 0.3 rare materials | 1 | Multirole fighters, 2026 | generation 3 and newer |
| Stealth fighter | $110M | 0.5 steel, 2.5 aluminium, 1.6 electronics, 0.2 explosives, 0.6 rare materials | 1 | Stealth fighters, 2026 | generation 4 and newer |
| Ground attack jet | $45M | 1 steel, 1.5 aluminium, 0.5 electronics, 0.3 explosives, 0.1 rare materials | 1 | open to all | all |
| Attack helicopter | $35M | 0.5 steel, 0.8 aluminium, 0.5 electronics, 0.2 explosives, 0.1 rare materials | 1.5 | open to all | all |
| Jet strategic bomber | $350M | 3 steel, 7 aluminium, 2.5 electronics, 1 explosives, 0.5 rare materials | 0.4 | Strategic bombers, 2026 | generation 4 and newer |
| Loyal wingman | $25M | 0.2 steel, 0.9 aluminium, 0.9 electronics, 0.1 explosives, 0.2 rare materials | 2 | Loyal wingmen, 2029 | none |
| Stealth flying wing | $700M | 2 steel, 8 aluminium, 5 electronics, 1 explosives, 1.5 rare materials | 0.4 | Stealth bombers, 2028 | generation 4.8 and newer |
| Sixth-generation fighter | $250M | 0.5 steel, 3 aluminium, 3 electronics, 0.2 explosives, 1 rare materials | 0.6 | Sixth-generation fighters, 2032 | none |

18 aircraft of a kind are recruited as one squadron, with one button; it stands 2 turns later. It costs nothing more: each was paid for as it was made. The plants a country opens with rest until they are asked for something; any other rests with one squadron in store unless told otherwise. A country with works opens with one aircraft plant at 100 combat aircraft, one more at 700 and one more at 2000.

## Missiles

| Type | Reach, provinces | Meets the defences as | Against land | Against ships | Chance to be stopped, less by | Forces that start with it |
|---|---|---|---|---|---|---|
| Short-range ballistic missile | 2 | ballistic | 1 | cannot | 0% | all |
| Cruise missile | 5 | cruise | 1 | 1 | 0% | all |
| Anti-ship missile | 2 | cruise | cannot | 1.6 | 10% | generation 3.5 and newer |
| Medium-range ballistic missile | 7 | ballistic | 1.2 | cannot | 10% | generation 4.3 and newer |
| Supersonic cruise missile | 4 | cruise | 1.1 | 1.3 | 45% | generation 4.5 and newer |
| Intermediate-range ballistic missile | 15 | ballistic | 1.4 | cannot | 20% | generation 4.8 and newer |
| Hypersonic glider | 10 | ballistic | 1.4 | 1.3 | 60% | none |

A launcher fires 12 at a time. A silo takes every type, fires one salvo when aimed, and then reloads for 1 turn. A country opens with at most 3 missile plants. A plant rests at the opening stock, or at 60 if that was smaller, unless told otherwise.

## The arms market
Any country may buy a design it cannot make from one that has a plant for it. One costs what it takes to make and a margin: 10%, 20%, 35% for an older, a modern and the newest design, and 15% more for a buyer at war. It is paid for as it is handed over, 18 aircraft or 20 missiles at a time, and never sooner than 2 turns after signing.

Nobody sells abroad: stealth flying wing, sixth-generation fighter, intermediate-range ballistic missile, hypersonic glider. Between other countries the maker must think well enough of the buyer: regard 0, 20, 50 for the same three.

A seller that is late loses 1.5 points of regard and 2 of trust every 4 turns, and after 13 turns the buyer walks away. Walking out of an order costs up to 8 regard, 10 trust and 4 of our name, by the share still owed. Filled on time it earns 2 and 3.

A country looks at the market every 4 turns, spends at most 40% of its treasury on one order and has one running at a time. It buys missiles once it holds less than 50% of its opening stock.

A used unit goes for 65% of its price new, less 3% for each year of service and 12% for each generation it is behind the buyer's army, times its strength.