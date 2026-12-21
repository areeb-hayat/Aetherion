# Final unit art: 41 fighting units

All files: original vector art (Class B), true side profile, facing right, still pose, paper-cut style. No sourced or AI-generated art is shipped. Regenerate with `node tools/build.mjs`.

| Unit type | Model | File |
|---|---|---|
| ARMOURED | Main battle tank | `assets/paper/land/main_battle_tank.svg` |
| ARMOURED | Cast-turret tank | `assets/paper/land/cast_turret_tank.svg` |
| ARMOURED | Unmanned-turret tank (FUTURE) | `assets/paper/land/unmanned_turret_tank.svg` |
| ARMOURED | Railgun tank (FUTURE) | `assets/paper/land/railgun_tank.svg` |
| MECHANISED | Infantry fighting vehicle | `assets/paper/land/infantry_fighting_vehicle.svg` |
| MECHANISED | Wheeled carrier | `assets/paper/land/wheeled_carrier.svg` |
| MECHANISED | Mine-protected truck | `assets/paper/land/mine_protected_truck.svg` |
| MECHANISED | Robot combat vehicle (FUTURE) | `assets/paper/land/robot_combat_vehicle.svg` |
| FIGHTER | Multirole fighter | `assets/paper/air/multirole_fighter.svg` |
| FIGHTER | Stealth fighter | `assets/paper/air/stealth_fighter.svg` |
| FIGHTER | Sixth-generation fighter (FUTURE) | `assets/paper/air/sixth_generation_fighter.svg` |
| FIGHTER | Loyal wingman (FUTURE) | `assets/paper/air/loyal_wingman.svg` |
| HELICOPTER | Attack helicopter | `assets/paper/air/attack_helicopter.svg` |
| DESTROYER | Missile destroyer | `assets/paper/naval/missile_destroyer.svg` |
| DESTROYER | Gun destroyer | `assets/paper/naval/gun_destroyer.svg` |
| SUBMARINE | Attack submarine | `assets/paper/naval/attack_submarine.svg` |
| SUBMARINE | Ballistic missile submarine | `assets/paper/naval/ballistic_missile_submarine.svg` |
| SUBMARINE | Unmanned submarine (FUTURE) | `assets/paper/naval/unmanned_submarine.svg` |
| INFANTRY | Rifle brigade | `assets/paper/infantry/rifleman.svg` |
| INFANTRY | Militia | `assets/paper/infantry/militia.svg` |
| SPECIAL_FORCES | Special forces | `assets/paper/infantry/special_forces.svg` |
| SPECIAL_FORCES | Powered-armour squad (FUTURE) | `assets/paper/infantry/powered_armour_squad.svg` |
| AIRBORNE | Paratroopers | `assets/paper/infantry/paratroopers.svg` |
| ARTILLERY | Towed howitzer | `assets/paper/land/towed_howitzer.svg` |
| ARTILLERY | Self-propelled gun | `assets/paper/land/self_propelled_gun.svg` |
| ARTILLERY | Rocket artillery | `assets/paper/land/rocket_artillery.svg` |
| ARTILLERY | Mortar brigade | `assets/paper/land/mortar_brigade.svg` |
| STRIKE | Ground attack jet | `assets/paper/air/ground_attack_jet.svg` |
| BOMBER | Jet strategic bomber | `assets/paper/air/jet_strategic_bomber.svg` |
| BOMBER | Stealth flying wing | `assets/paper/air/stealth_flying_wing.svg` |
| DRONE_STRIKE | One-way attack drone | `assets/paper/air/one_way_attack_drone.svg` |
| DRONE_STRIKE | Drone swarm (FUTURE) | `assets/paper/air/drone_swarm.svg` |
| CARRIER | Aircraft carrier | `assets/paper/naval/aircraft_carrier.svg` |
| FRIGATE | Corvette | `assets/paper/naval/corvette.svg` |
| FRIGATE | Frigate | `assets/paper/naval/frigate.svg` |
| FRIGATE | Drone warship (FUTURE) | `assets/paper/naval/drone_warship.svg` |
| AMPHIBIOUS | Amphibious assault ship | `assets/paper/naval/amphibious_assault_ship.svg` |
| SAM_SHORT | Anti-aircraft gun | `assets/paper/land/anti_aircraft_gun.svg` |
| SAM_SHORT | Laser air defence (FUTURE) | `assets/paper/land/laser_air_defence.svg` |
| SAM_LONG | Long-range air defence launcher (also coastal anti-ship) | `assets/paper/land/long_range_air_defence.svg` |
| BALLISTIC | Missile launcher (cruise and ballistic) | `assets/paper/land/ballistic_missile_launcher.svg` |

## Wiring (not done, game code untouched)
- Map each `unitType` + model to its SVG; `manifests/final-roster.json` is the lookup.
- Side colour is NOT baked in: draw the game's own side strip; the red roundel/marker in the art is decoration only.
- The art has a built-in paper grain filter (feTurbulence); measure its cost when many are on screen, or bake to PNG.
- Types in the brief with no art after the owner's cuts: support units, satellites, radar/AEW, cruise/coastal launchers as separate units (merged), buildings (not drawn).

## Removed by owner decision
Fuel truck, engineer dozer, cargo truck, bridge layer, EW vehicle, command post, radar vehicle, riot police, light utility vehicle, reconnaissance team, swept-wing fighter, propeller/swing-wing bombers, tactical and strategic transports, utility/heavy helicopters, tanker, AEW, SIGINT, quadcopter, armed surveillance drone, tiltrotor, oiler, landing craft, block destroyer, coastal and cruise launchers (merged), all satellites, future bomber.
