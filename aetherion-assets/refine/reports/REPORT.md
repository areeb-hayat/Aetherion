# Unit art refinement report

Scope: 41 units. Branch `claude/unit-art-2c804c`. Game code, stats and identifiers untouched.

## Discovery
- The art is **original generated SVG** (Node generator `tools/*.mjs` -> `assets/paper/*.svg`), not a PDF-only source. `previews/aetherion-units.pdf` is a render of those SVGs, so no vector extraction was needed.
- Originals backed up in `refine/original/` (41 SVGs + old PDF + roster). Improved set: `refine/final/` (same paths, same file names, so references do not change). `refine/working/` is empty: edits were made in the generator source and rebuilt.
- Not wired into the game (by earlier instruction), so there are no application references to check.
- Game data (`codebase/src/config/models.ts`) has **CRUISE and BALLISTIC as separate unit types** (FIR-03 and ADA-04). The catalogue keeps ONE launcher illustration because the owner earlier ordered them merged. Unresolved: decide the game-data side, or ask for a second launcher drawing.

## Changed in this pass
- Infantry (5): vest pouches, helmet rim and strap, belt and holster, knee pads, bedroll and canteen (rifle); rounded ruck, roll-mat, helmet rail (special forces); rounded canopy pack, harness, reserve chute (paratroopers); joint actuators and pistons (powered armour). Militia kept its hat and bandolier.
- Aircraft: fuselage depth 1.2-1.4x for multirole, stealth, sixth-gen, wingman, ground attack, bomber, with fins rescaled.

## Not changed in this pass (reviewed only)
Tanks, IFV, 8x8, MRAP, artillery, air defence, launchers, helicopter, drones, all naval units. They were redrawn in earlier rounds; the 41 items in the brief were NOT each re-worked individually. Per-unit gates below.

## Gate status (honest)
- Side profile, facing right, transparent background: pass (all generated that way).
- Distinct from related units at 48 px: pass for most; **weak:** fighters vs each other (fin and canopy only), corvette/frigate/amphibious ship, rifleman vs paratrooper.
- Visible 48 px check of this pass's changes: infantry and air viewed at large size and in the gallery; the 40/48 px re-check of the new infantry was not re-run.
- Cast-turret roundness, railgun distinctness, SPG, towed howitzer breech/recoil, drone-swarm construction: not individually reworked this pass.
- Outline weight is the generator's offset-shadow style, not dark outlines; not changed.

## Files
Gallery: `refine/previews/gallery.html` (category filters, original/improved toggle, 40-128 px, compare presets). Large-view helper: `refine/previews/cat.html?only=infantry|air|land|naval`. PDF: `previews/aetherion-units.pdf`.

## Execution round 2 (actual SVG changes)
Changed vs the backup (byte-different SVGs): 41 of 41. Rendered in Chrome via the gallery: 41/41. XML well-formed, no <image>, no external refs or fonts: 41/41 (scripted check).
Changed files:
- air/attack_helicopter.svg
- air/drone_swarm.svg
- air/ground_attack_jet.svg
- air/jet_strategic_bomber.svg
- air/loyal_wingman.svg
- air/multirole_fighter.svg
- air/one_way_attack_drone.svg
- air/sixth_generation_fighter.svg
- air/stealth_fighter.svg
- air/stealth_flying_wing.svg
- infantry/militia.svg
- infantry/paratroopers.svg
- infantry/powered_armour_squad.svg
- infantry/rifleman.svg
- infantry/special_forces.svg
- land/anti_aircraft_gun.svg
- land/ballistic_missile_launcher.svg
- land/cast_turret_tank.svg
- land/infantry_fighting_vehicle.svg
- land/laser_air_defence.svg
- land/long_range_air_defence.svg
- land/main_battle_tank.svg
- land/mine_protected_truck.svg
- land/mortar_brigade.svg
- land/railgun_tank.svg
- land/robot_combat_vehicle.svg
- land/rocket_artillery.svg
- land/self_propelled_gun.svg
- land/towed_howitzer.svg
- land/unmanned_turret_tank.svg
- land/wheeled_carrier.svg
- naval/aircraft_carrier.svg
- naval/amphibious_assault_ship.svg
- naval/attack_submarine.svg
- naval/ballistic_missile_submarine.svg
- naval/corvette.svg
- naval/drone_warship.svg
- naval/frigate.svg
- naval/gun_destroyer.svg
- naval/missile_destroyer.svg
- naval/unmanned_submarine.svg

Rebuilt (new silhouette): rifleman, special forces, militia, paratroopers, powered armour; IFV, MRAP, robot vehicle, railgun tank; SPG (now tracked), rocket artillery, mortar crew (3 soldiers), AA gun, laser AD, long-range AD launcher (3 canisters), missile launcher (erected missile). Tweaked: gun destroyer turrets, stealth fighter tail, wingman (cockpit hump removed), ground attack jet (engine fairing), one-way drone wing, fuselage depth on 7 aircraft.
NOT reworked (kept from earlier rounds, still weak vs the spec): main battle tank mantlet/turret, cast-turret roundness, unmanned-turret tank, wheeled carrier cabin/troop split, towed howitzer breech/recoil, helicopter rotor/tail detail, drone swarm (already side-view), both submarines, carrier, corvette/frigate length contrast, drone warship, amphibious ship island/aft. Unit-by-unit these are listed as "Kept" in the gallery.
Not met: named layer groups per SVG (only one `<g id="artwork">` wrapper); viewBox is tight per unit, not one shared size. "Game can still load the assets" not verified: assets are not wired into the game (earlier instruction).
