/**
 * The way cargo takes across the sea (slice S8; war spec 7; pure). The narrow waters and the canals are GATES; everything else is open water. For each
 * country we know how far it is to every gate and to every other country without passing one. A voyage is then a short walk over gates, so the way round a
 * closed one is found at once, and only what is asked for is worked out.
 */
import { Heap } from '@/sim/movement';

export interface Gate { name: string; /** The stretch of sea it is, or the two ends of a canal. */ cells: readonly [number] | readonly [number, number] }
export interface Sea { size: number; next: (cell: number) => Iterable<number>; km: (a: number, b: number) => number }
/** How a voyage goes: its length, and the gates it passes. */
export interface Voyage { length: number; gates: readonly number[] }

/** The sea as flat arrays: the search runs often over twelve thousand stretches. Lengths are whole numbers, so a way is exactly as long there as back. */
function flat(sea: Sea) {
  const start = new Uint32Array(sea.size + 1), to: number[] = [], w: number[] = [];
  for (let c = 0; c < sea.size; c++) { start[c] = to.length; for (const n of sea.next(c)) { to.push(n); w.push(Math.max(1, Math.round(sea.km(c, n)))); } }
  start[sea.size] = to.length;
  return { start, to: Uint32Array.from(to), w: Float32Array.from(w) };
}

export function lanesOf(sea: Sea, gates: readonly Gate[], portsOf: (nation: string) => readonly number[]) {
  const g = flat(sea);
  // a strait is one point; a canal is its two ends, joined
  const points = gates.flatMap((x, i) => x.cells.map((cell) => ({ cell, gate: i, canal: x.cells.length === 2 }))), P = points.length;
  const shut = new Uint8Array(sea.size);
  for (const p of points) if (!p.canal) shut[p.cell] = 1;
  const search = (from: readonly number[]): Float32Array => {
    const d = new Float32Array(sea.size).fill(Infinity), q = new Heap(), first = new Set(from);
    for (const c of from) { d[c] = 0; q.push(0, c); }
    while (q.size) {
      const c = q.pop(), at = d[c];
      if (shut[c] && !first.has(c)) continue; // a strait is reached, not passed: passing it is a choice made below
      for (let k = g.start[c]; k < g.start[c + 1]; k++) { const n = g.to[k], v = at + g.w[k]; if (v < d[n]) { d[n] = v; q.push(v, n); } }
    }
    return d;
  };
  let web: { sea: Float32Array[]; gates: Float32Array[] } | null = null;
  const between = () => { if (!web) { const sea = points.map((p) => search([p.cell])); web = { sea, gates: sea.map((d) => Float32Array.from(points, (q) => d[q.cell])) }; } return web; };
  const least = (d: Float32Array, cells: readonly number[]) => { let v = Infinity; for (const c of cells) if (d[c] < v) v = d[c]; return v; };
  /** From a country's ports to every gate. */
  const toGates = new Map<string, Float32Array>();
  const of = (n: string) => { let r = toGates.get(n); if (!r) toGates.set(n, (r = Float32Array.from(between().sea, (d) => least(d, portsOf(n))))); return r; };
  const fields = new Map<string, Float32Array>();
  const field = (n: string) => { let r = fields.get(n); if (!r) fields.set(n, (r = search(portsOf(n)))); return r; };
  const straight = new Map<string, Map<string, number>>();
  const note = (a: string, b: string, v: number) => { let m = straight.get(a); if (!m) straight.set(a, (m = new Map())); m.set(b, v); };
  /** From one coast to the other without passing a gate. */
  const direct = (a: string, b: string): number => {
    let v = straight.get(a)?.get(b);
    if (v === undefined) { const [x, y] = fields.has(b) && !fields.has(a) ? [b, a] : [a, b]; v = least(field(x), portsOf(y)); note(a, b, v); note(b, a, v); }
    return v;
  };
  /** The shortest voyage that passes no gate `closed` says is closed, or null. */
  function voyage(a: string, b: string, closed: (gate: number) => boolean): Voyage | null {
    if (b < a) [a, b] = [b, a]; // the same way there and back
    const from = of(a), to = of(b), w = between().gates, best = Float32Array.from(from), prev = new Int16Array(P).fill(-1), done = new Uint8Array(P);
    let length = direct(a, b), last = -1;
    for (;;) {
      let i = -1;
      for (let k = 0; k < P; k++) if (!done[k] && !closed(points[k].gate) && best[k] < Infinity && (i < 0 || best[k] < best[i])) i = k;
      if (i < 0 || best[i] >= length) break;
      done[i] = 1;
      if (best[i] + to[i] < length) { length = best[i] + to[i]; last = i; }
      for (let k = 0; k < P; k++) {
        const v = best[i] + (points[k].gate === points[i].gate ? 0 : w[i][k]);
        if (v < best[k]) { best[k] = v; prev[k] = i; }
      }
    }
    if (length === Infinity) return null;
    const path: number[] = [];
    // (the ends of a canal are open water: one end alone on the way is not a passage)
    for (let i = last; i >= 0; i = prev[i]) { const x = points[i]; if (!x.canal || (prev[i] >= 0 && points[prev[i]].gate === x.gate)) path.unshift(x.gate); }
    return { length, gates: path };
  }
  /** Its coast has changed: only what was worked out for this country goes, the sea stays as it is. */
  const forget = (n: string): void => { toGates.delete(n); fields.delete(n); straight.delete(n); for (const m of straight.values()) m.delete(n); };
  /** Work out a country's distances over the sea ahead of time. False if they are known. */
  const chart = (n: string): boolean => { if (fields.has(n)) return false; field(n); return true; };
  return { voyage, forget, chart };
}
export type Lanes = ReturnType<typeof lanesOf>;
