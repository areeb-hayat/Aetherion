# Paper-cut direction (owner request, after stage 3)
Replaces the flat black prototypes (kept in assets/original/ for reference). Built like the theatre characters:
- Flat polygons only; each piece = hard offset shadow + base + one shaded lower-right side + lit top edge. No outlines, no gradients.
- Hand-cut edge: seeded wobble on every edge (same idea as `cutPath` in PaperMaterialSystem.tsx). Grain: one feTurbulence speckle filter over the whole unit.
- Dice-roll variety: each unit type is a seeded pick from pools (turret, gun muzzle, skirts, stowage, camo, palette, hull, mast, tail, gear...). Same seed = same unit.
- Colour: olive/sand/grey/dark for land, slate/grey/green for air, haze/steel for navy, black/navy for submarines; side colour is NOT baked in (the game draws the side strip).
- Source: tools/paper.mjs (renderer), tools/units.mjs (pools + roster), `node tools/build.mjs` -> assets/paper/**.svg + manifests/paper-roster.json.
- Tight viewBox per asset (not 512x256), so the game can fit each to its icon box like `k` in unit-art.mjs.
Known weak spots: helicopter fuselage is a blob; the three destroyers share one hull; the grain filter costs render time and may be dropped for 48 px map use (a flag would be easy).

## Round 2 (owner: "most are same but recoloured, proportions weird, add infantry")
- Each model is now its own drawing (own hull, turret, wing, mast, sail), not a recolour. Roster: 3 tanks (Leopard-style MBT, T-72-style cast turret, future unmanned turret), tracked IFV, 8x8 carrier, MRAP, 3 fighters (canard-delta, 1950s swept-wing, stealth), 2 attack helicopters, 3 destroyers (tower mast, Cold-War gun, sloped block), 3 submarines, 3 infantry (rifleman, special forces, riot police).
- Proportions re-based on real length:height ratios (tank ~3:1, destroyer hull freeboard low, sub ~8:1).
- Infantry skin tone is a seeded pick from 6 tones.
- Weak spots: fighters still similar at 40-48 px (wings are edge-on in a true side view; fin, nose and stores are the only cues); infantry torso/limbs are stiff; MBT road wheels small; the two helicopters share a rotor.

## Round 3 (final pass: planes, helicopters, MRAP, proportions)
- New `spline()` outlines (smooth fuselages) and `camoClip` (camo clipped to any outline) in tools/paper.mjs. Redrawn in tools/units2.mjs: 3 fighters, 2 attack helicopters, MRAP. Tank road wheels enlarged.
- MRAP rebuilt on MaxxPro/Cougar proportions (tall slab cab, short hood, tyres ~1/6 of length, V-hull sill, gunner shield).
- Helicopters: Apache layout (long boom, tall fin, stepped tandem cockpit, nacelles, chin sensor, tail wheel) and Mi-24 layout (deep body, double bubble canopy, humped engines, wing pods).
- Still weak: fighters remain close at 40 px (true side view hides the wings); infantry and the two older destroyers/subs/tanks were not touched this round.

## Stage 4a: land + infantry roster (18 new, 38 total)
tools/land3.mjs: light utility vehicle, militia, paratroopers, powered-armour squad, robot vehicle, railgun tank, towed howitzer, self-propelled gun, rocket artillery, mortar brigade, cargo/fuel truck, engineer dozer, bridge layer, command post, radar vehicle, EW vehicle, recon team.
Not yet done: remaining air (transport, bomber, AWACS, drones, missiles) and naval (carrier, cruiser, frigate, etc.). Rocket-artillery pod and bridge arm geometry are the roughest.

## Owner cut (2026-12-21)
Removed fuel truck and engineer dozer (logistics micro-mechanics). 36 units remain. Further cuts pending owner answer.
Also cut: cargo truck, bridge layer, EW vehicle (owner approved). 33 units remain.

## Stage 4b/4c: everything else drawn (69 units total)
tools/air3.mjs (20: attack jet, 6th-gen, wingman, 5 bombers, 3 transports + 3 helicopters, tanker, AEW, SIGINT, 4 drones) and tools/sea3.mjs (16: carrier, corvette, frigate, drone warship, amphibious ship, landing craft, oiler, 6 air-defence/missile launchers, 3 satellites). Buildings not drawn (brief: only if a pack has them).
Rough: transport/tanker/AEW/SIGINT share one airliner body (distinct by add-ons only); tiltrotor reads like a helicopter; flying wings are near-identical from the side.

## Owner cut round 3 (12): oiler, tanker, landing craft, tandem heli, tiltrotor, block destroyer, heavy attack heli, riot police, light utility vehicle, SIGINT aircraft, future bomber, quadcopter. 57 units remain.

## Air redraw ("raised side view", 2026-12-21)
tools/air4.mjs redraws 15 air units: fuselage and fin stay true side profile; wings and tailplanes are foreshortened planforms (near wing drops toward the viewer, far wing rises behind) so wing shape reads at small sizes. Departs from a strict orthographic side view: owner to confirm. Helicopters, the quadcopter-style swarm and the two older helis are unchanged.

## Still poses (owner rule: nothing in action)
Removed swept-wing fighter (56 units). Infantry now stand at order arms (rifle grounded); paratroopers have a folded-chute pack and red beret, no canopy; powered armour holds its gun grounded; mortar crew standing; SPG, howitzer, AA gun, laser emitter level; rocket pods, SAM/cruise/coastal canisters and the ballistic missile lie flat in travel position.
Still has deployed kit (radar panel, antenna masts, recon tripod): static, not action.

## Owner review round (2026-12-21): fighting units only, true side profiles
Removed: command post, radar vehicle, propeller bomber, swing-wing bomber, tactical transport, utility helicopter, AEW, armed surveillance drone, coastal battery, cruise launcher, 3 satellites. Merged: cruise + ballistic launchers into one "Missile launcher". 43 units, see paper-roster.json.
Redrawn: multirole fighter, ground attack jet, jet bomber, flying wing, airlifter, one-way drone (all true side view, wings edge-on), towed howitzer, wheeled SPG (Caesar layout), rocket truck, mortar soldier, tracked SAM launcher, TEL, carrier.
Open question: recon team kept (not a pure fighting unit).

## Small-size check (40/48/60/96/128), 43 units
Fine at 40-48 px: tanks, IFV/8x8/MRAP, SPG, howitzer, rocket truck, launchers, destroyers, carrier, submarines, attack helicopter, bomber, drones.
Fixed after check: militia wide hat, special-forces tall ruck, SAM cab joined, howitzer shield enlarged.
Still weak: fighters (multirole/stealth/6th-gen/wingman) near-identical in strict side view; corvette vs frigate vs amphibious ship small; mortar small; rifleman vs paratrooper differ mainly by colour.
