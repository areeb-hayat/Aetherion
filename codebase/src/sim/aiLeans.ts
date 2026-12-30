/** Where store/aiNeeds plugs in: what a country lacks, for its builders, and how its plan bends its research. A leaf, so that both may ask without a circle. */
import type { Tech } from '@/config/research';

/** Works that would make what a country lacks, the best first. */
export const needsOf: { cures: (n: string) => { code: string; pid: number }[] } = { cures: () => [] };
/** How its plan bends what it studies: a factor on the use of a technology. */
export const leansTo: { of: (n: string, x: Tech) => number } = { of: () => 1 };
