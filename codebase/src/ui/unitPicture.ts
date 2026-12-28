/** The sign of a kind of unit, for buttons and lists where the figure itself would be too large (config/signs). */
import { signOfUnit } from '@/config/signs';
import type { PaintedName } from './icons/Painted';

export const unitPicture = (type: string): PaintedName => signOfUnit(type) ?? 'infantry';
