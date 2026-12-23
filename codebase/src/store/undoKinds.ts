/** Which way a unit goes: by land, by air or by sea. */
import type { OrderKind } from '@/config/sound';
import { domainOfType } from '@/sim/units';

export const UNIT_DOMAIN_OF = (type: string): OrderKind => { const d = domainOfType(type as Parameters<typeof domainOfType>[0]); return d === 'naval' ? 'sea' : d === 'land' || d === 'recon' ? 'move' : 'air'; };
