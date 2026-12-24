/** The painted picture of a kind of unit, for buttons and lists where the figure itself would be too large. */
import { UNIT_TYPES, type Domain, type UnitType } from '@/config/units';
import type { PaintedName } from './icons/Painted';

const LAND: Record<string, PaintedName> = { INFANTRY: 'infantry', MECHANISED: 'apc', ARMOURED: 'armour', ARTILLERY: 'gun', AIRBORNE: 'drop', SPECIAL_FORCES: 'infantry', SUPPORT: 'supply' };
const DOMAIN: Record<Domain, PaintedName> = { land: 'infantry', air: 'jet', naval: 'ship', missile: 'missile', drone: 'drone', recon: 'camera' };

export const unitPicture = (type: string): PaintedName => LAND[type] ?? DOMAIN[UNIT_TYPES[type as UnitType]?.domain ?? 'land'];
