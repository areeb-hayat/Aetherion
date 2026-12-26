/** Deposits found while the game goes on (store/placeEvents), for whoever counts what lies in the ground: where, what, how rich. */
export interface Find { pid: number; zone: number; res: string; points: number }
let list: readonly Find[] = [], at = new Map<number, Find>();
export function publishFinds(finds: readonly Find[]): void { if (finds === list) return; list = finds; at = new Map(finds.map((f) => [f.pid, f])); }
/** One find a province at most. */
export const findIn = (pid: number): Find | undefined => at.get(pid);
export const foundPoints = (pid: number, res: string): number => { const f = at.size ? at.get(pid) : undefined; return f?.res === res ? f.points : 0; };
