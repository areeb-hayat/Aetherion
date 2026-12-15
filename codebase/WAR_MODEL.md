# The war model — units on the map (GDD Ch.16, Ch.18, Ch.19, Ch.20)

Owner's decisions, 2026-10-01:
- **Granularity**: brigade (land) · squadron (air) · ship, or flotilla for small craft (naval) · battery (missiles) · squadron or detachment (drones) · asset (recon).
- **Scope**: the player's wars are fought with units. AI-vs-AI wars kept the abstract front until the AI could command units; since slice 8b (2026-10-02) every war between two principals is fought on the map.
- **Forces**: derived from the existing force model (budget, generation, manpower, imports), with generic names. Real orders of battle for major powers can replace them later.
- **No animation or decorative graphics**: icons plus names on the map, and lists in panels.
- **Units are the player's**: they can be renamed, they age, and they keep a service record (formed, engagements, kills, interceptions, honours) that shows wherever the unit does.
- **War is planned, not pointed**: strikes pick a *target* inside a province, air battles are fought as interception sequences, and ambushes are real.

## The principles it keeps
- **Deterministic.** No dice. Every engagement is computed from what both sides bring, so the panel can *forecast* it ("this package loses ~3 aircraft to the SAM belt"). A risk you can read is a decision.
- **Continuous with the force model.** A nation's units add up to `forcesOf`: the arms market, parts embargoes, generation and manpower all still bite, now per unit.
- **Measured, not invented.** Unit sizes and costs are calibrated so that the derived US and Russian orders of battle land on the reference's real counts (Military Assets Reference §2.2).

## The map it runs on
- **Province graph.** Built by `scripts/etl/build-adjacency.mjs` from shared border vertices in the shipped fill geometry: 136,931 pairs over 48,886 land provinces, median degree 6. The 511 isolated provinces are islands; they join by sea.
- **Terrain** (16 types already on every province) sets movement cost, combat width and the attacker/defender modifiers of GDD 18.1. Since slice 9 it is a full profile, and the borders between provinces carry terrain of their own (below).
- **Development slots** already exist and become targets and capacities: infrastructure (roads and rail: movement and supply), industry, fortification (entrenchment), port (naval basing), airfield (air basing).

## Domains and unit types
| Domain | Unit | Types |
|---|---|---|
| Land | brigade | infantry, mechanised, armoured, artillery, airborne/air-assault, special forces |
| Air | squadron | fighter, strike, bomber, airborne early warning, tanker, transport |
| Naval | ship / flotilla | carrier, destroyer/cruiser, frigate, corvette flotilla, attack submarine, amphibious |
| Missile | battery | long-range SAM, short-range SAM, ballistic, cruise |
| Drone | squadron / detachment | ISR, strike, loitering munition |
| Recon | asset | reconnaissance satellite, SIGINT aircraft, special-reconnaissance team |

## Every type has a job, strengths and vulnerabilities (owner's request)
Combat (slices 3, 5 and 7) is a matrix, not a sum. Command means putting the right unit against the right threat on the right ground:

| Unit | Job | Strong | Vulnerable |
|---|---|---|---|
| Infantry | holds ground | defending cities, forest, mountains, jungle; anti-tank weapons hurt armour that pushes into close terrain | armour in the open; artillery |
| Mechanised | the all-rounder | balanced attack and defence, keeps pace with armour | outclassed by armour in the open, by infantry in cities |
| Armour | breakthrough, exploitation | attacking on open ground (GDD 18.1: speed ×2), encirclement | cities and jungle (−30% armour), mountains, strike aircraft and attack helicopters, being caught without infantry |
| Artillery | fire support at range | adds firepower to an adjacent engagement without entering it | cannot hold ground; counter-battery fire, air attack, being overrun |
| Airborne | rapid insertion | can drop behind a front | light: no armour, weak once found |
| Special forces | reconnaissance, raids | sees what others cannot, so ambushes and targeting depend on it | negligible in a stand-up fight |
| Fighter | air superiority, combat air patrol, escort | kills aircraft | poor against ground targets |
| Strike | ground attack, interdiction | destroys units, supply and infrastructure | fighters and SAMs, especially without escort |
| Bomber | deep, heavy strikes | largest payload, longest reach | defenceless without escort; SAM belts |
| AEW | sees the air | detection multiplier for every fighter and SAM nearby | high-value target for long-range missiles |
| Carrier | air power at sea | projects squadrons far from any base | submarines and anti-ship missiles; needs escorts |
| Destroyer | fleet air and missile defence | intercepts missiles and aircraft over the fleet | submarines |
| Frigate | anti-submarine warfare, escort | hunts submarines | air and missile saturation |
| Submarine | kills ships, denies the sea | stealth: hard to find, deadly when it fires | frigates and maritime patrol once found |
| Long-range SAM | area air defence | denies airspace to strike aircraft and bombers | strike aircraft hunting air defence, saturation |
| Short-range SAM | point defence | protects bases and brigades | short reach |

## Units have histories
- **Names.** Every unit has a generated name ("12th Armoured Brigade", "No. 7 Squadron") and an optional custom one the player gives it. The custom name is what the map label, the lists and every dispatch show.
- **Service record.** The date it was formed (so its age), engagements fought, enemy units destroyed, aircraft shot down, missiles intercepted, provinces taken and provinces held. Written by the simulation as things happen, never by hand.
- **Experience is earned, not granted.** A unit's combat experience is computed from its record: deeds in battle, with diminishing returns, capped. A veteran brigade fights better than a green one because of what it has *done*.
- **Awards are recognition with criteria.** Each award (for example "Distinguished Unit Citation: 3 engagements won", "Air Superiority: 10 aircraft downed", "Liberation: 5 provinces retaken") can be conferred by the player **only when the unit's record meets its criteria**, and only once per unit. Conferring one gives a bounded morale bonus. An award cannot be given to a unit that has not earned it, so awarding cannot make a unit overpowered.
- **Exercises and drills** are an order a unit can be given in peacetime or at the rear. They cost money and take the unit out of the line while they run. They raise experience and morale and go on the record. **Joint exercises** with a partner's units teach more than training alone, and build the relationship: interoperability, and opinion with that partner. Training experience has its **own ceiling, below combat's**: drills make a unit sharp, but only battle makes it a veteran.
- **Losses are part of the record.** A unit rebuilt after heavy losses keeps its name and honours, but replacements dilute its experience.

## Installations
- **Academies** raise brigades, one at a time per level. They are founded in any of our provinces, priced and timed as military construction (the fortification slot's first tier).
- **Air bases** station squadrons, a wing of three per level. Every squadron is always based at one, and **rebases** only to a base with room. Air-defence batteries guard the bases.
- **Naval yards** build and station ships, a group of ten hulls per level.
- **Capacity grows** with the airfield and port development slots the economy already sells: one wing or group per tier.
- **Every nation starts** with the installations its forces already occupy.
- **Raising a unit** costs exactly what the arms market charges for that much power (`$ × genQuality / 1e9`, with the domestic price edge), takes the middle of GDD 9.1's delivery range for what it is built from (brigade 12 months, squadron 24, ship 42, air-defence battery 15), counts for nothing while it forms, and then **adds** its power to the nation's forces.

## How war is fought
1. **Detection first.** Recon (satellites, AEW, SIGINT, drones, recon teams) plus the existing intelligence coverage decides what each side *sees*. Unseen units cannot be targeted, and units in concealing terrain that are unseen can ambush.
2. **Land.** Brigades move along the graph. When hostile units meet in a province they engage, with combat width and modifiers by terrain (18.1) and entrenchment from fortification. Control of provinces *is* the front.
3. **Supply (18.2).** Traced over the graph through friendly-controlled provinces to a home hub, at road/rail capacity. Partial supply means attrition; supply cut means organisation collapses over 7–14 days; encircled with zero supply means surrender within 21 days.
4. **Air.** Squadrons fly missions from airfields within range: combat air patrol, strike, escort, reconnaissance, interdiction. A strike runs a sequence: detected, then intercepted by combat air patrol, then the SAM belt, then whatever is left hits the target. Losses and kills go on the service records.
5. **Strikes.** Air, missiles and drones pick a target in a province: roads/rail, power, food, industry, airfield, port, air defence, or detected units. Damage follows 18.3 (power grid, rail, port, refinery, fab), with repair times.
6. **Naval.** Ships move over sea provinces, with sea control, blockade, amphibious landings and carrier air wings.
7. **Missiles and drones.** Missiles are one-way strikes intercepted by SAM batteries; drones are cheap, attritable ISR or strike assets.

## Slices
1. **The graph, the order of battle and installations.** Adjacency ETL, `sim/graph`, unit types (`config/units`), the derived order of battle (`sim/orbat`), `unitStore` with renaming and service records, and a bare unit list. *(done)*
2. **Land movement.** Orders, paths, terrain speed, and unit icons on the map. *(done)*
3. **Land combat and control.** Engagements, terrain, entrenchment, province control, and the front derived from control for the player's wars. *(done)*
4. **Supply and encirclement.** *(done)*
5. **Air.** Basing, missions, interception sequences, and a strike forecast. *(done)*
6. **Strikes on targets.** Infrastructure damage and repair. *(done: power, rail, ports)*
7. **Naval, missiles, drones, recon.** *(done: missiles, drones, detection and ambush, ships at sea, naval battle, blockade; and carriers flying their air wings, amphibious landings)*
8. **AI commanders**, then AI-vs-AI wars on the map. *(done: the enemy commander (8a); every war on the map, a covering force on hostile borders in peace and war (8b); allies who can reach a war fight it (8c); the AI's navy holds the sea, flies its carriers and lands (8d); allies march through their partners to the front (8e))*

## The ground (slice 9 — owner's request, 2026-12-15)
Every terrain serves somebody and costs somebody else. One file, `config/terrain.ts`, holds the answer; every system reads it.

**A score from −1 to +1 for each terrain on 13 axes** — marching, armour, supply lines, defending, attacking, hiding a force, keeping an army healthy, building, roads and rail, ports, moving goods, farming, mining. The sign is the label (positive / neutral / negative *for* that thing); `1 + score × reach` is the effect, so what the panel says and what the sim does cannot drift. GDD 18.1's rows are the anchors (mountain −60% speed, jungle −50%, plains armour ×2, mountain +80% entrenchment, jungle +20%): the scores reproduce them exactly and `terrainSelfCheck` fails if they stop. Hills, forest, taiga, tundra and the polar cap, which the chapter does not price, are modelling choices — small, and in the same table.

**The ground between provinces.** `pnpm etl:ter` rasterises the province fills onto the elevation model and reads each border of the graph: its length, whether it follows a crest or a valley, and whether a river lies on it (graded by the hydrography's importance; navigable if it is a river on gentle ground). Measured, not assumed — the Pyrenees come out 53% crest, the Rhine 47% a navigable river border, the Danube 64% of Romania–Bulgaria.

| System | What the ground does |
|---|---|
| March (`sim/movement`) | the ground entered (walk, and drive for tracked units) × the border crossed (ford, crest, valley) — a road at both ends bridges it |
| Supply (`sim/supply`) | a kilometre of line costs what the ground makes it (a steppe is cheap, a bog is dear, a navigable river is a road); rivers, crests and chokeholds cost extra until bridged |
| Battle (`sim/combat`) | the type's own defence (hills, forest, a river through the province), the river the attacker must cross, the height he must climb, his room to manoeuvre, and the **frontage**: only as many brigades as the borders they cross can pass fight at once |
| Ambush | any ground that conceals (≥0.5) as well as the GDD's close terrain |
| Attrition | a foreign army loses a fraction of a percent a day to cold, heat, fever and bog, less what its supply line brings; none at home |
| Development | roads, ports, factories, fortifications cost and take more or less by the ground (`groundCost`); a hill is cheaper to dig in |
| Trade (`sim/trade`) | the gravity model's pull between two nations is scaled by how open their shared frontier is (a mountain wall closes it, a navigable river opens it) and by how freely each moves goods inside itself (plains, coast, barge rivers) |

**Chokeholds.** A border is a chokehold when it is a neck (short beside the provinces it joins — the bottom ~7% of the 120,786 measured borders) *and* too narrow to deploy more than eight brigades abreast. The pass, the bridgehead, the isthmus. They cap an attack's frontage and congest supply.

**Not yet:** the sea's own chokepoints (straits) and the AI choosing its offensives by crossing cost; `crossingsBetween`/`isChokehold` are there for both.
