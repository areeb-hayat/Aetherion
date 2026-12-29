/** Deposits that came while the game goes on, for whoever counts what lies in the ground: where, what, how rich. Some are found (store/placeEvents); some are made: fish in the lake behind a dam, fields a plant waters (store/damState). */
export interface Find { pid: number; zone: number; res: string; points: number }
let found: readonly Find[] = [], made: readonly Find[] = [], at = new Map<number, Find[]>();
const index = () => { at = new Map(); for (const f of [...found, ...made]) { const l = at.get(f.pid); if (l) l.push(f); else at.set(f.pid, [f]); } };
export function publishFinds(finds: readonly Find[]): void { if (finds === found) return; found = finds; index(); }
export function publishReservoirs(list: readonly Find[]): void { if (!list.length && !made.length) return; made = list; index(); }
export const findsIn = (pid: number): readonly Find[] | undefined => at.get(pid);
/** One lake is one shoal, however many zones it covers: the richest counts. */
export const foundPoints = (pid: number, res: string): number => { let n = 0; for (const f of at.size ? at.get(pid) ?? [] : []) if (f.res === res) n = Math.max(n, f.points); return n; };
