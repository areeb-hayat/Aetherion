/**
 * The sign of every thing that stands, is built or is made in the world: a building, the works on a raw resource, a base, a road, a kind of unit, a missile, a great project.
 * One thing has one sign, the same in a tag on the map, a list, a card and a notice, and no two share one (docs/SPEC_CLEAR_PLAY.md 9c; the drawings: scripts/art/build-icons).
 */
import { ART, type PaintedName } from '@/ui/icons/art';
import { DESIGNS } from './armsDictionary';
import { modelByCode } from './models';
import { ORE_OF_CODE } from './ores';
import { PROJECTS, type ProjectId } from './projects';
import { BUILDING_BY_NAME, SLOT_KIND } from './buildings';
import { DEV_SLOT_ORDER, type DevSlotId } from './infrastructure';
import type { InstallationKind } from './installations';

const has = (k: string): PaintedName | undefined => (k in ART ? (k as PaintedName) : undefined);
/** The sign a notice carries: that of the one thing it speaks of, else that of its kind. */
export const signOfNotice = (n: { sign?: string; items?: readonly unknown[] }, kind: PaintedName): PaintedName => ((n.items?.length ?? 1) === 1 && n.sign ? has(n.sign) : undefined) ?? kind;
export const signOfRaw = (res: string): PaintedName | undefined => has(`r_${res}`);
/** The works on a raw resource carry the sign of what they bring up. */
export const signOfBuilding = (code: string): PaintedName | undefined => (ORE_OF_CODE.has(code) ? signOfRaw(ORE_OF_CODE.get(code)!) : has(`b_${code.replace('-', '')}`));
export const signOfBase = (kind: InstallationKind): PaintedName => `b_${kind}` as PaintedName;
export const signOfUnit = (type: string): PaintedName | undefined => has(`u_${type}`);
export const signOfRoad = (tier: number): PaintedName | undefined => has(`l_${tier}`);
export const BRIDGE_SIGN: PaintedName = 'l_way';
export const signOfSlot = (slot: DevSlotId): PaintedName | undefined => has(`s_${slot}`);
/** By the name a development goes by: a building of the list, or one of a province's own six works. */
export const signOfKind = (kind: string, code?: string | null): PaintedName | undefined => {
  const c = code ?? BUILDING_BY_NAME.get(kind)?.code, slot = DEV_SLOT_ORDER.find((s) => SLOT_KIND[s] === kind);
  return c ? signOfBuilding(c) : slot && signOfSlot(slot);
};
export const signOfProject = (id: ProjectId): PaintedName => PROJECTS[id].icon;
/** What a factory makes: a kit or a missile has its own, everything else that of the unit it is for. */
export const signOfDesign = (id: string): PaintedName | undefined => has(`k_${id.replace('-', '')}`) ?? has(`d_${id}`) ?? signOfUnit(modelByCode.get(id)?.type ?? '');
/** Studies that open no building and no unit of their own, by what they are about. */
const STUDY: Readonly<Record<string, string>> = { metallurgy: 'STEEL', engines: 'machines', jetEngines: 'jet', turbofans: 'jet', guidance: 'missile', newRadar: 'MIL-05', fireControl: 'ARMOURED', composites: 'ARMOURED', stealthShaping: 'FIGHTER', turbines: 'FRIGATE', sonar: 'SUBMARINE', shortMissiles: 'SRBM', cruiseMissiles: 'CRUISE',
  enrichment: 'MIL-18', tacticalBomb: 'MIL-19', atomicBomb: 'MIL-19', hydrogenBomb: 'MIL-19',
  procurement: 'pay', prefab: 'build', framework: 'council', modular: 'SOC-04', reserves: 'recruit', massProduction: 'machines', warEconomy: 'war', drones: 'DRONE_STRIKE', directedEnergy: 'FUT-04',
  antiShip: 'ANTI_SHIP', mediumMissiles: 'MRBM', fastCruise: 'FAST_CRUISE', longMissiles: 'IRBM', gliders: 'GLIDER', navalReactors: 'uranium', launchers: 'BALLISTIC',
  modernRifles: 'RIFLES', bodyArmour: 'BODY_ARMOUR', squadDrones: 'SQUAD_DRONES', smartRifles: 'SMART_RIFLES',
};
/** The sign of a study is that of what it opens; whoever draws it puts the flask at its corner. */
export function signOfStudy(id: string, unlocks: readonly string[]): PaintedName {
  for (const c of [STUDY[id], ...unlocks]) if (c) { const s = has(c) ?? signOfRaw(c) ?? signOfUnit(c) ?? (c in DESIGNS ? signOfDesign(c) : undefined) ?? signOfBuilding(c); if (s) return s; }
  return 'research';
}
