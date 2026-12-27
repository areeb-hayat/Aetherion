/** Small photographs of the living map's own models: a building, a base, a unit, as it stands on the ground in the game. */
import { BUILDING_BY_CODE } from '@/config/buildings';
import type { InstallationKind } from '@/config/installations';
import type { UnitType } from '@/config/units';
import { pieceOf } from './shown';
import { NAMED } from './siteNames';

const files = import.meta.glob('./pictures/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
export const shot = (id: string): string => files[`./pictures/${id}.webp`] ?? '';
const BASE: Record<InstallationKind, string> = { ACADEMY: 'militaryBase', AIR_BASE: 'airBase', NAVAL_YARD: 'navalYard' };
/** Works on what the ground gives look like that mine or field; a unit of men is a squad of them. */
const RAW: Record<string, string> = { 'RES-01': 'oil', 'RES-02': 'gas', 'RES-03': 'coal', 'RES-04': 'wheat', 'RES-05': 'rice', 'RES-06': 'livestock', 'RES-07': 'fish', 'RES-08': 'coffee', 'RES-09': 'timber', 'RES-10': 'iron', 'RES-11': 'rare_earths', 'RES-12': 'uranium', 'SEA-03': 'fish', 'SOC-04': 'southCity' };
const MEN: Record<string, string> = { soldier: 'rifles', canopy: 'paras' };
export const shotOfBase = (kind: InstallationKind) => shot(BASE[kind]);
export const shotOfUnit = (u: { type: UnitType; model?: string }) => shot(MEN[pieceOf(u)] ?? pieceOf(u));
export const shotOfBuilding = (code: string): string => { const d = BUILDING_BY_CODE.get(code); return d ? shot(RAW[code] ?? NAMED[d.name] ?? '') : ''; };
export const shotOfNamed = (name: string): string => shot(NAMED[name] ?? '');

export function Shot({ src, className = '', style }: { src: string; className?: string; style?: React.CSSProperties }) {
  return src ? <img src={src} alt="" draggable={false} className={`shot ${className}`} style={style} /> : <span aria-hidden className={`shot shot-none ${className}`} style={style} />;
}
