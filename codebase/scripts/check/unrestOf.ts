import { purgeUnrestOf } from '@/sim/regime';
/** Unrest points now laid on a country from outside its own affairs. */
export const unrestImpulseOf = (n: string): number => purgeUnrestOf(n);
