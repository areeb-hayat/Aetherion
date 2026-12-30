// Live model code (config/unitSpecs SPECS) -> drawing in aetherion-assets. `ink`: assets/ink[-silhouette]/<id>.svg (the owner's
// trimmed ink set). `paper`: assets/paper/<path>, for the seven models the ink trim removed (no ink drawing exists for them).
// Three missile models share the one launcher drawing, as the owner decided.
// The units of 2026-12-30 have photographs and a silhouette of their own (features/living); this older drawing, seen only where the living map cannot run, is that of the nearest kind.
export const MODEL_FILES = {
  'ARM-04': { ink: 'cast_turret_tank' }, 'ARM-05': { ink: 'unmanned_turret_tank' }, 'ARM-06': { ink: 'self_propelled_gun' }, 'VEH-01': { ink: 'robot_combat_vehicle' }, 'INF-07': { ink: 'wheeled_carrier' }, 'INF-08': { ink: 'rifle_brigade' }, 'INF-09': { ink: 'rifle_brigade' }, 'INF-10': { ink: 'wheeled_carrier' },
  'AIR-04': { ink: 'multirole_fighter' }, 'ATK-03': { ink: 'stealth_fighter' }, 'ATK-04': { ink: 'strategic_bomber' }, 'DRN-01': { ink: 'loyal_wingman' }, 'DRN-03': { ink: 'loyal_wingman' }, 'NAV-12': { ink: 'corvette' }, 'NAV-13': { ink: 'missile_destroyer' }, 'NAV-07': { ink: 'amphibious_assault_ship' },
  'INF-01': { ink: 'rifle_brigade' }, 'INF-05': { ink: 'militia' }, 'INF-03': { ink: 'paratroopers' }, 'INF-02': { ink: 'special_forces' },
  'INF-04': { ink: 'mortar_brigade' }, 'FUT-04': { ink: 'powered_armour' },
  'ARM-01': { ink: 'cast_turret_tank' }, 'ARM-02': { ink: 'main_battle_tank' }, 'ARM-03': { ink: 'unmanned_turret_tank' }, 'FUT-01': { ink: 'railgun_tank' },
  'VEH-02': { ink: 'wheeled_carrier' }, 'FUT-03': { ink: 'robot_combat_vehicle' },
  'FIR-01': { ink: 'towed_howitzer' }, 'FIR-02': { ink: 'self_propelled_gun' }, 'ADA-01': { ink: 'rocket_artillery' },

  'ADA-02': { ink: 'missile_launcher' }, 'ADA-03': { ink: 'missile_launcher' }, 'ADA-04': { ink: 'missile_launcher' }, 'FIR-03': { ink: 'missile_launcher' }, 'ADA-05': { ink: 'missile_launcher' },
  'AIR-02': { ink: 'multirole_fighter' }, 'AIR-03': { ink: 'stealth_fighter' }, 'ATK-02': { ink: 'sixth_gen_fighter' }, 'DRN-02': { ink: 'loyal_wingman' },
  'ATK-01': { ink: 'ground_attack_jet' }, 'BMB-02': { ink: 'strategic_bomber' }, 'BMB-04': { ink: 'stealth_flying_wing' }, 'HEL-01': { ink: 'attack_helicopter' },
  
  'NAV-02': { ink: 'missile_destroyer' }, 'NAV-03': { ink: 'aircraft_carrier' }, 'NAV-09': { ink: 'helicopter_carrier' }, 'NAV-10': { ink: 'light_carrier' }, 'NAV-11': { ink: 'supercarrier' }, 'NAV-04': { ink: 'corvette' }, 'NAV-05': { ink: 'frigate' },
  'FUT-05': { ink: 'drone_warship' }, 'NAV-06': { ink: 'amphibious_assault_ship' }, 'SUB-01': { ink: 'attack_submarine' }, 'SUB-02': { ink: 'ballistic_missile_submarine' }, 'FUT-06': { ink: 'unmanned_submarine' },
};
