# Unit specs — the dictionary

Source of truth: `codebase/src/config/unitSpecs.ts` (this table is generated from it). 43 models in the game; 27 cut with the silhouette library (below).

**Health** one rifle brigade = 1,000. **Reach** km its weapons carry. **Damage** hp it takes off an equal target a combat day, by what it shoots at (soft = troops and soft vehicles; – = cannot). **Turns** weeks to raise (at the type's base: army base, air base or naval yard). **Money** yearly upkeep as a share of its price, paid weekly. **Burn** stock a turn just for standing: oil, ammunition, food, materials, rare parts. **Moves** how it moves; **Height** how well it uses high ground (0–1).

| Model | Type | Health | Reach | Soft | Armour | Air | Ship | Sub | Struct | Missile | Turns | Money/yr | Oil | Ammo | Food | Metal | Rare | Moves | Height |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rifle brigade | INFANTRY | 1000 | 0.5 | 20 | 4 | – | – | – | – | – | 2 | 6% | – | 0.06 | 0.35 | 0.3 | – | foot | 1 |
| Militia | INFANTRY | 600 | 0.4 | 11 | 2 | – | – | – | – | – | 1 | 3% | – | 0.02 | 0.3 | 0.15 | – | foot | 1 |
| Paratroopers | AIRBORNE | 800 | 0.5 | 18 | – | – | – | – | – | – | 3 | 8% | 0.02 | 0.05 | 0.3 | 0.3 | 0.02 | foot | 0.9 |
| Special forces | SPECIAL_FORCES | 400 | 0.8 | 10 | – | – | – | – | 4 | – | 4 | 12% | 0.02 | 0.05 | 0.25 | 0.2 | 0.05 | foot | 1 |
| Mortar brigade | ARTILLERY | 700 | 8 | 18 | 4 | – | – | – | 4 | – | 2 | 5% | 0.02 | 0.11 | 0.3 | 0.35 | – | foot | 0.7 |
| Powered-armour squad | SPECIAL_FORCES | 900 | 1 | 30 | – | – | – | – | 8 | – | 6 | 16% | – | 0.06 | 0.2 | 0.5 | 0.4 | foot | 1 |
| Cast-turret tank | ARMOURED | 1200 | 2 | 18 | 25 | – | – | – | – | – | 3 | 8% | 0.32 | 0.11 | 0.28 | 0.5 | 0.02 | tracked | 0.45 |
| Main battle tank | ARMOURED | 1500 | 3 | 28 | 42 | – | – | – | – | – | 4 | 9% | 0.35 | 0.14 | 0.28 | 0.55 | 0.04 | tracked | 0.45 |
| Unmanned-turret tank | ARMOURED | 1600 | 4 | 34 | 54 | – | – | – | – | – | 5 | 10% | 0.35 | 0.15 | 0.15 | 0.6 | 0.2 | tracked | 0.45 |
| Railgun tank | ARMOURED | 1800 | 60 | 40 | 80 | – | – | – | – | – | 8 | 14% | 0.2 | 0.24 | 0.15 | 0.6 | 0.5 | tracked | 0.45 |
| Infantry fighting vehicle | MECHANISED | 1100 | 3 | 25 | 18 | – | – | – | – | – | 3 | 8% | 0.3 | 0.1 | 0.3 | 0.45 | 0.03 | tracked | 0.5 |
| Wheeled carrier | MECHANISED | 900 | 2 | 20 | 12 | – | – | – | – | – | 3 | 7% | 0.25 | 0.07 | 0.3 | 0.4 | 0.02 | wheeled | 0.5 |
| Mine-protected truck | MECHANISED | 800 | 1 | 14 | 6 | – | – | – | – | – | 3 | 6% | 0.2 | 0.05 | 0.3 | 0.35 | – | wheeled | 0.5 |
| Robot combat vehicle | MECHANISED | 1000 | 3 | 28 | 26 | – | – | – | – | – | 5 | 10% | 0.25 | 0.11 | – | 0.45 | 0.3 | tracked | 0.5 |
| Towed howitzer | ARTILLERY | 700 | 30 | 30 | 12 | – | – | – | 18 | – | 2 | 5% | 0.12 | 0.19 | 0.25 | 0.45 | 0.02 | wheeled | 0.6 |
| Self-propelled gun | ARTILLERY | 900 | 40 | 34 | 16 | – | – | – | 22 | – | 3 | 7% | 0.3 | 0.24 | 0.25 | 0.5 | 0.04 | tracked | 0.6 |
| Rocket artillery | ARTILLERY | 700 | 80 | 40 | 18 | – | – | – | 26 | – | 3 | 8% | 0.25 | 0.29 | 0.25 | 0.5 | 0.12 | wheeled | 0.5 |
| Anti-aircraft gun | SAM_SHORT | 400 | 4 | – | – | 12 | – | – | – | 8 | 3 | 7% | 0.1 | 0.1 | 0.25 | 0.3 | 0.08 | wheeled | 0.4 |
| Laser air defence | SAM_SHORT | 300 | 10 | – | – | 18 | – | – | – | 20 | 6 | 12% | – | – | 0.2 | 0.3 | 0.3 | wheeled | 0.4 |
| Long-range air defence | SAM_LONG | 500 | 150 | – | – | 40 | – | – | – | 30 | 5 | 9% | 0.12 | 0.14 | 0.2 | 0.4 | 0.2 | wheeled | 0.3 |
| Ballistic missile launcher | BALLISTIC | 400 | 500 | 60 | – | – | – | – | 80 | – | 6 | 8% | 0.1 | 0.3 | 0.15 | 0.4 | 0.3 | wheeled | 0.2 |
| Missile launcher | CRUISE | 400 | 1000 | 40 | – | – | – | – | 70 | – | 4 | 8% | 0.1 | 0.24 | 0.15 | 0.4 | 0.3 | wheeled | 0.2 |
| Coastal anti-ship battery | COASTAL | 450 | 300 | – | – | – | 60 | – | – | – | 4 | 7% | 0.1 | 0.18 | 0.15 | 0.4 | 0.2 | wheeled | 0.3 |
| Multirole fighter | FIGHTER | 700 | 100 | 14 | – | 40 | – | – | – | – | 6 | 12% | 0.25 | 0.1 | 0.15 | 0.6 | 0.15 | air | 0 |
| Stealth fighter | FIGHTER | 800 | 120 | 18 | – | 55 | – | – | – | – | 8 | 16% | 0.27 | 0.11 | 0.15 | 0.6 | 0.35 | air | 0 |
| Sixth-generation fighter | FIGHTER | 900 | 200 | 24 | – | 70 | – | – | – | – | 10 | 20% | 0.3 | 0.12 | 0.15 | 0.6 | 0.5 | air | 0 |
| Loyal wingman | FIGHTER | 350 | 100 | 8 | – | 28 | – | – | – | – | 5 | 10% | 0.12 | 0.07 | 0.05 | 0.3 | 0.2 | drone | 0 |
| Ground attack jet | STRIKE | 800 | 30 | 36 | 34 | – | 20 | – | 22 | – | 6 | 11% | 0.22 | 0.17 | 0.15 | 0.6 | 0.15 | air | 0 |
| Jet strategic bomber | BOMBER | 1000 | 1000 | 50 | – | – | – | – | 90 | – | 8 | 14% | 0.5 | 0.26 | 0.2 | 0.7 | 0.2 | air | 0 |
| Stealth flying wing | BOMBER | 900 | 1000 | 60 | – | – | – | – | 110 | – | 12 | 20% | 0.45 | 0.29 | 0.2 | 0.7 | 0.6 | air | 0 |
| Attack helicopter | HELICOPTER | 500 | 8 | 22 | 38 | – | – | – | – | – | 4 | 10% | 0.18 | 0.1 | 0.15 | 0.4 | 0.1 | rotor | 0 |
| One-way attack drone | DRONE_STRIKE | 250 | 1500 | 24 | 14 | – | – | – | – | – | 1 | 5% | 0.05 | 0.04 | – | 0.2 | 0.1 | drone | 0 |
| Drone swarm | DRONE_STRIKE | 300 | 200 | 40 | 26 | – | – | – | – | – | 4 | 9% | 0.08 | 0.07 | – | 0.3 | 0.3 | drone | 0 |
| Missile destroyer | DESTROYER | 6000 | 150 | – | – | 35 | 55 | 12 | – | 35 | 10 | 7% | 0.45 | 0.19 | 0.3 | 0.5 | 0.15 | ship | 0 |
| Gun destroyer | DESTROYER | 4500 | 25 | – | – | 10 | 28 | 16 | – | – | 8 | 6% | 0.4 | 0.14 | 0.3 | 0.45 | 0.04 | ship | 0 |
| Aircraft carrier | CARRIER | 9000 | 700 | 30 | – | 40 | 40 | – | 40 | – | 20 | 6% | 1.4 | 0.36 | 0.8 | 1 | 0.5 | ship | 0 |
| Corvette | FRIGATE | 1800 | 100 | – | – | – | 20 | 8 | – | – | 6 | 6% | 0.22 | 0.08 | 0.2 | 0.3 | 0.05 | ship | 0 |
| Frigate | FRIGATE | 3000 | 130 | – | – | – | 30 | 24 | – | – | 8 | 6% | 0.3 | 0.12 | 0.25 | 0.4 | 0.1 | ship | 0 |
| Drone warship | FRIGATE | 2800 | 130 | – | – | – | 28 | 12 | – | – | 8 | 7% | 0.28 | 0.12 | – | 0.4 | 0.3 | ship | 0 |
| Amphibious assault ship | AMPHIBIOUS | 5000 | 20 | – | – | – | – | – | – | – | 10 | 6% | 0.5 | 0.04 | 1 | 0.4 | 0.05 | ship | 0 |
| Attack submarine | SUBMARINE | 3500 | 50 | – | – | – | 50 | 45 | – | – | 12 | 8% | 0.12 | 0.1 | 0.3 | 0.5 | 0.2 | sub | 0 |
| Ballistic missile submarine | SUBMARINE | 5000 | 50 | – | – | – | 30 | 30 | – | – | 16 | 10% | – | 0.07 | 0.3 | 0.5 | 0.3 | sub | 0 |
| Unmanned submarine | SUBMARINE | 1200 | 50 | – | – | – | 24 | 20 | – | – | 8 | 7% | 0.05 | 0.05 | – | 0.3 | 0.3 | sub | 0 |

## Rules this table obeys (held by `scripts/check`: "units: every model…")
- A unit hurts only what its type may (config/models ENGAGES); anything that shoots burns ammunition standing, but the laser.
- Weapon reach never exceeds how far the unit can operate (model range).
- Weeks to raise stay within 0.25×–2.5× of its type's base (config/installations RAISE_TURNS).
- **Orders cost nothing extra.** A march, a sailing and a patrol burn only what the unit burns standing. Firing spends ammunition; strikes and missile salvos also spend rare parts.
- **Height.** A unit standing above the force that attacks it takes up to 30% less damage (infantry full, guns 60%, armour 45%, aircraft none); attackers coming down on a position get the same. Added on top of the defender's existing fire bonus from a climb.
- **Ground.** Armour in a city keeps its GDD −30% (not charged twice). Wheeled and tracked carriers fight at 0.85–0.9 in towns, jungle and hills; guns at 0.9 in mountains and jungle; helicopters 0.85–0.9 in mountains and desert. No ground makes a unit worth less than 0.75. Marching speed on each ground stays with the terrain axes (`walk` for foot, `drive` for wheels and tracks).

## Cut (cannot be raised; units a nation already fields keep working)
Light utility vehicle (VEH-04), Cargo truck (VEH-05), Fuel truck (VEH-06), Engineer dozer (VEH-07), Bridge layer (VEH-08), Command post (VEH-09), Radar vehicle (ADA-06), Electronic warfare vehicle (ADA-07), Riot police (INF-06), Swept-wing fighter (AIR-01), Propeller heavy bomber (BMB-01), Swing-wing bomber (BMB-03), Future stealth bomber (BMB-05), Tactical transport (SUP-01), Strategic airlifter (SUP-02), Refuelling tanker (SUP-03), Airborne early warning (SUP-04), Utility helicopter (HEL-02), Heavy tandem helicopter (HEL-03), Tiltrotor (HEL-04), Armed surveillance drone (DRN-01), Quadcopter (DRN-04), Landing craft (NAV-07), Fleet oiler (NAV-08), Reconnaissance satellite (SPC-01), Communications satellite (SPC-02), Anti-satellite platform (SPC-03).
