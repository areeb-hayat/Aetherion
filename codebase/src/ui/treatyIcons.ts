/** The picture of each kind of treaty, the same wherever one is shown. */
import type { TreatyType } from '@/config/diplomacy';
import type { PaintedName } from './icons/Painted';

export const TREATY_ICON: Record<TreatyType, PaintedName> = { NAP: 'pledge', TRADE: 'trade', ALLIANCE: 'ally', DEFENCE: 'pact', TRANSIT: 'passage', VASSAL: 'council' };
