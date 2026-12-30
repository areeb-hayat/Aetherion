/** What the page needs to know of the living map, without loading it: whether it is on the screen, and which forces it draws where. */
import { create } from 'zustand';
import { specOf } from '@/config/unitSpecs';
import type { UnitType } from '@/config/units';
import type { PieceId } from './pieces';

/** One group of forces standing or marching: its machines are drawn on the ground, its health and count by the page. */
export interface Post { key: string; ids: string[]; side: 'own' | 'ally' | 'enemy'; nation: string; pid: number; zone?: number; at: [number, number]; /** Dots from its feet to the top of its machines. */ up: number; strength: number; label: string }
/** `on`: the living map covers the globe. `near`: so close that forces stand there as themselves, without a marker. */
export const useShown = create<{ on: boolean; near: boolean; posts: Post[] }>(() => ({ on: false, near: false, posts: [] }));
/** The zone each unit last stood on: an order to march clears it in the campaign, yet the march begins there. */
export const stood = new Map<string, number>();
const less = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** The player asked their computer for less motion: the living map stands still. */
export const calm = () => !!less?.matches;
/** From this height of the camera (globe radii) down, forces are machines on the ground. */
export const NEAR = 0.027;

const MODELS: Record<string, PieceId> = {
  'INF-01': 'soldier', 'INF-02': 'special', 'INF-03': 'canopy', 'INF-04': 'mortar', 'INF-05': 'militia', 'INF-06': 'riot', 'INF-07': 'motorised', 'INF-08': 'mountain', 'INF-09': 'marine', 'INF-10': 'bridgeLayer', 'FUT-04': 'powered', 'ARM-01': 'castTank', 'ARM-02': 'tank', 'ARM-03': 'unmannedTank', 'ARM-04': 'lightTank', 'ARM-05': 'heavyTank', 'ARM-06': 'tankKiller', 'FUT-01': 'railTank', 'VEH-01': 'ifv', 'VEH-02': 'wheeled', 'VEH-03': 'mineTruck', 'FUT-03': 'robot', 'FIR-01': 'towedGun', 'FIR-02': 'howitzer', 'ADA-01': 'rocketLorry',
  'ADA-02': 'flak', 'FUT-02': 'laser', 'ADA-03': 'longAir', 'ADA-04': 'ballistic', 'FIR-03': 'cruise', 'ADA-05': 'coastal', 'AIR-01': 'swept', 'AIR-02': 'multirole', 'AIR-04': 'interceptor', 'ATK-03': 'stealthStrike', 'ATK-04': 'gunship', 'DRN-01': 'watcher', 'DRN-03': 'swarm', 'AIR-03': 'stealth', 'ATK-02': 'sixth', 'DRN-02': 'wingman', 'ATK-01': 'attacker', 'BMB-01': 'propBomber', 'BMB-02': 'jetBomber', 'BMB-03': 'swingBomber', 'BMB-04': 'flyingWing', 'BMB-05': 'newWing', 'HEL-01': 'heli', 'HEL-02': 'utility', 'HEL-03': 'tandem', 'HEL-04': 'tiltrotor',
  'NAV-01': 'gunDestroyer', 'NAV-02': 'missileDestroyer', 'NAV-03': 'carrier', 'NAV-09': 'heliCarrier', 'NAV-10': 'lightCarrier', 'NAV-11': 'superCarrier', 'NAV-04': 'corvette', 'NAV-05': 'frigate', 'FUT-05': 'droneShip', 'NAV-06': 'assault', 'NAV-07': 'landing', 'NAV-12': 'missileBoat', 'NAV-13': 'cruiser', 'NAV-08': 'oiler', 'SUB-01': 'attackSub', 'SUB-02': 'missileSub', 'FUT-06': 'robotSub',
};
const TYPES: Record<UnitType, PieceId> = {
  INFANTRY: 'soldier', MECHANISED: 'wheeled', ARMOURED: 'tank', ARTILLERY: 'howitzer', AIRBORNE: 'canopy', SPECIAL_FORCES: 'special', FIGHTER: 'multirole', STRIKE: 'attacker', BOMBER: 'jetBomber', HELICOPTER: 'heli', CARRIER: 'carrier', DESTROYER: 'missileDestroyer', FRIGATE: 'frigate', SUBMARINE: 'attackSub', AMPHIBIOUS: 'assault', 
  SAM_LONG: 'longAir', SAM_MEDIUM: 'flak', BALLISTIC: 'ballistic', CRUISE: 'cruise', COASTAL: 'coastal', DRONE_STRIKE: 'watcher', 
};
/** The approved model, and silhouette, of a unit. */
export const pieceOf = (u: { type: UnitType; model?: string }): PieceId => MODELS[u.model ?? ''] ?? MODELS[specOf(u)?.code ?? ''] ?? TYPES[u.type];
