# SPEC: arms research, factories, stockpiles and the arms trade (answered; being built in run 6)

Owner's brief (2026-12-21): research programs for missiles, aircraft, ships, tanks and infantry weapons; you cannot raise a newer design without the research; to get units you either find a foreign seller or run a factory (which burns money and materials every turn, and can fill orders from other countries for revenue); missiles live in a stockpile by type and a silo fires the type you pick; ships need yards; older squadrons can be sold if a buyer is found; more strategic resources (steel and so on) so construction and production feel real. This builds on the ammunition spec (`config/stockpiles` AMMO_RULES, `store/arsenals`) and the unit spec (`docs/UNIT_SPECS.md`).

**Status: the owner answered all seven questions (section 10). `docs/DARTH_PROMPT_6.md` puts it in the build order; what is built is in `docs/BUILD_PLAN.md` (A1 to A6).**

**Measures (owner's rule): distance in this game is PROVINCES, time is TURNS.** Every range, radius and delivery time below is in those. (Real km figures are kept only as the source of the class.)

---

## 1. The five parts

| Part | What it is | Exists today |
|---|---|---|
| **Designs** | A model (`config/models`) a nation has researched and may make or buy. | `gen` + `tech` fields on models, a 19-tech tree, no weapons branch. |
| **Factories** | A development in a zone that makes one design at a time, burns money and materials each turn. | Ammunition factory only (`store/arsenals`). |
| **Stockpile** | What has been made or bought and not yet used: missiles by type, finished units waiting to be delivered. | Ammunition and 6 resource stocks. |
| **Arms market** | Orders from other nations to us, and our purchases from sellers abroad; used units sold. | Commodity market and trade deals (`docs/SPEC_MARKET.md`), no arms. |
| **Strategic materials** | New stocks that factories and big builds need. | 7 stocks: oil, power, food, materials, rare, uranium, ammo. |

## 2. Strategic materials (proposal)

Add four stocks next to the existing seven. Raw ones come from deposits; the made ones come from industry developments, so having the ore is not enough.

| Stock | Comes from | Used for |
|---|---|---|
| **Steel** | made at a steelworks from materials (iron) + power | hulls, armour, tanks, guns, silos, big buildings |
| **Aluminium and alloys** | made at a smelter from bauxite + power (a lot of it) | aircraft, missiles, light vehicles |
| **Electronics** | made at a fab from rare materials + power | every guided weapon, radar, fighters, satellites |
| **Energetics** | made at a chemical works from oil + gas | propellant and explosives: missiles, shells, ammunition |

Existing materials, rare, oil, uranium stay as raw inputs. A design says what it needs per unit made (see 5). Construction of big developments (silos, yards, factories, bases) also needs steel.

## 3. Research programs

New branch **Arms** in the tech tree, five tracks. A design is a tech; research points are the existing mechanism (`research` effect of buildings, labs). Rows below are the proposal; ranges are the real-world class, rounded.

**Missiles** (each type has its own range; each needs a **missile plant** to make):
| Type | Range (radius, provinces) | Class it comes from | Year | Needs |
|---|---|---|---|---|
| Short-range ballistic | 2 | ~300 km | open | |
| Cruise, subsonic | 5 | ~1,000 km | open | |
| Medium-range ballistic | 7 | ~1,500 km | 2028 | short-range ballistic |
| Cruise, supersonic | 4 (hard to intercept) | ~800 km | 2029 | subsonic cruise |
| Anti-ship cruise | 2 | ~300 km | open | subsonic cruise |
| Intermediate-range ballistic | 15 | ~3,000 km | 2032 | medium-range ballistic |
| Hypersonic glider | 10 | ~2,000 km | 2034 | medium-range ballistic + supersonic cruise |

The province counts are measured from the real spacing of province centres (about 200 km a hop on average) and tuned in play; they are the first numbers to adjust.

**Aircraft** (needs an **aircraft plant**): generations tie to the existing `gen`: 4th (multirole), 4.5, 5th (stealth), 6th, loyal wingman; strike, bomber lines. **Naval** (needs a **shipyard**): corvette, frigate, destroyer, attack sub, amphibious ship, carrier, ballistic-missile sub; carriers and subs also need nuclear research. **Land** (needs a **vehicle plant**): main battle tank generations, wheeled carrier, self-propelled gun, rocket artillery, robot vehicle, railgun tank. **Infantry weapons** (needs an **arms plant**, the ammunition factory grows into it): rifle generations, anti-armour weapons, body armour, drones for squads.

Rule: a nation can raise, make or buy only designs it has researched, **except** that buying from a foreign seller needs only that the seller has it (you may fly what you cannot make). Starting nations begin with the designs their real military generation implies (`forcesOf(nation).generation`), so the world does not start empty.

## 4. Factories (developments in a zone)

One plant per line: **aircraft plant, shipyard (grows from the naval yard), vehicle plant, missile plant, arms plant (small arms and ammunition)**, plus the **steelworks, smelter, fab and chemical works** of section 2.
- **Levels**: a level is one production line; more levels, more units a turn.
- **Tooling up**: switching a plant to a new design takes turns and money before the first unit.
- **Each turn it runs**: money (wages and overheads), the materials the design needs per unit, power, and it makes `rate` units a turn. If a stock is short it slows in proportion (the shortage rules already exist) and says so in plain words.
- It employs people and adds to the province's economy like any development (see `docs/DARTH_PROMPT_5.md`), and is a target.
- Realistic output (our picks, per level): fighters 1 a turn, bombers 0.4, tanks 4, guns 5, missiles 6, a frigate every 6 turns, a destroyer every 10, a carrier every 40, a submarine every 12. A squadron is 18 aircraft, a brigade about 90 tanks; so a **unit's raise time falls out of plant output** and stops being a table.

## 5. What a design costs to make (example rows, to be finalised)

| Design | Money each | Steel | Alum. | Electr. | Energ. | Rare | Oil to run plant/turn |
|---|---|---|---|---|---|---|---|
| 4.5-gen multirole fighter | $80M | 4 | 10 | 8 | 1 | 2 | per plant |
| Main battle tank | $10M | 40 | 3 | 2 | 1 | 0.2 | |
| Subsonic cruise missile | $2M | 0.3 | 0.6 | 0.8 | 0.5 | 0.05 | |
| Destroyer | $1.8bn | 8,000 | 400 | 200 | 20 | 10 | |
(Numbers are ratios to be set in a dictionary like `config/unitSpecs.ts`, calibrated so the world's starting forces still balance.)

## 6. Orders and the arms market

- **Orders to us**: nations that want a design we have **researched and have a plant for** post an order (type, quantity, price, delivery turns). We accept or ignore. Delivered units are paid on delivery; late delivery or a recall costs standing. Who orders follows need, money, relations, sanctions and blocs (existing systems).
- **Purchases**: pick a seller that has the design, see price (their cost plus margin, plus a premium for modern designs and for being at war), delivery time, and conditions (relation floor, end-use, sanctions). Units arrive at a base of the right kind. Some designs the seller will not sell.
- **Selling used units**: choose older squadrons, ships or brigades, list them; a buyer must be found (like a trade deal), at a depreciated price (age, strength, generation gap). They leave our order of battle on delivery.
- **Recruiting your own** now has three roads: **make it** (plant time, money, materials), **buy it** (money, delivery time), **take it from the stockpile** (finished units waiting at a base). The old flat price table goes away for designs; basic infantry and militia stay cheap and local.

## 7. Missile stockpile

- Missiles are counted by **type**; the stock screen shows each.
- A **silo** (or a ship launcher, or a ground launcher) is loaded from the stockpile. **When firing, you pick the type** from those in stock that have the range to the target. A missile spent is gone; one cost is its production cost.
- Missile plants fill the stockpile per turn; or buy them in.
- The existing ammunition stock stays for guns and bombs; missiles are separate.

## 8. What changes elsewhere

- Recruiting (`store/recruit`, `RAISE_TURNS`) reads the pipeline for designs (make, buy, stockpile).
- Stock flows (`sim/stockpiles`) gain four stocks (every array index grows from 7 to 11; save format migrates).
- AI nations research, build plants, post and accept orders at a bounded pace (performance rule: no per-province daily scans).
- The unit spec (`config/unitSpecs`) gains per-model production cost, and the research tree gains the Arms branch.
- UI (UI session): research screen branch, factory card (design, tooling, rate, materials), stockpile screen with missile types, silo fire picker, arms market screen, order inbox. All in plain words.
- Realism checks added: a world-balance check (the starting world's materials in = out), a no-free-units check, a payback check per plant, a no-runaway check (stack plants), and every shortage speaks plainly.

## 9. Build order I would use (so each step is testable on its own)
1. Strategic materials and the four industry buildings.
2. Missile research, plant, typed stockpile, silo fire picker.
3. Aircraft research, plant, tooling, production into stockpile.
4. Arms market: orders to us, purchases, selling used units.
5. Naval (yards, carriers, subs), then land (vehicles), then infantry weapons.
6. AI behaviour and balance pass over the whole.

## 10. Decisions (owner, 2026-12-21)
1. **Scale: items, then assemble.** A plant makes single aircraft, tanks, missiles, ships. **Each plant is unique and makes only its own kind of thing.** When something is made, a **notification with a single button recruits it** as normal; **buying works the same way** (delivery notification, one button).
2. **New stocks: yes, all four** (steel, aluminium, electronics, energetics).
3. **Start: by real generation.** Each nation starts with the designs its military generation implies and the plants its starting forces imply.
4. **Orders: both.** Posted orders we accept or decline, and negotiated deals like trade deals (we can offer a design to a named buyer, they can counter).
5. **Old way: the cheap tier only** (militia and basic infantry at army bases). Everything else comes from make, buy or stockpile. **Plus: unit age and wear.** Every unit has an age and gets less effective as it ages, in its own way per unit type (a rifle lasts decades, a fighter's airframe fewer, a ship long, a missile's shelf life short). **Health also affects wear**: a damaged unit wears faster. Units last a long time before they must be retired or **upgraded to the latest generation, through a decision** (costs money and time, resets age to the new design's). Wear rates per type go in the unit spec dictionary.
6. **Missile types: as listed, but ranges are provinces** (see Measures).
7. **Phasing: in order**, each part pushed and playable, with checks, before the next starts.

## 11. Additions that follow from the answers
- **Unit age** is a field on every unit; a unit's effectiveness multiplier is a function of age, type and health (starting forces get ages from their real generation: a nation on gen 3 fields mostly mid-life units). Retirement and upgrade are decisions in the decisions inbox; upgrading consumes a plant's output or a purchase of the new design.
- **Plant types** are therefore fixed kinds with fixed products: aircraft plant (aircraft), shipyard (ships), vehicle plant (tanks and armoured vehicles), missile plant (missiles), arms plant (small arms and ammunition), steelworks, smelter, fab, chemical works (the made stocks). A plant cannot make another plant's kind of thing.
- **Notifications**: "<design> built: Recruit" (one button, to a base of the right kind with room) and the same for bought units on delivery; if there is no room the button says where to build one.
