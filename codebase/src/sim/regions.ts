/** Cutting a country into regions (S12, war spec 24.6): the defaults from real states and provinces (config/regions.json), and the player's own cuts. Pure. */
import data from '@/config/regions.json';
import { REGIONS } from '@/config/govern';

const { names, of } = data as { names: string[]; of: number[] };
/** The state or province a place lies in. */
export const divisionOf = (pid: number): number => of[pid] ?? -1;
export const divisionName = (pid: number): string => names[of[pid]] ?? 'The interior';

export interface Region { id: string; name: string; pids: number[] }
type Near = (pid: number) => ArrayLike<number> & Iterable<number>;

/** The most provinces one region may hold in a country of `n`. */
export const capFor = (n: number): number => (n >= REGIONS.big ? Math.ceil(n * REGIONS.cap) : n);

/** The parts of a set that hang together over land. */
function parts(pids: readonly number[], near: Near): number[][] {
  const left = new Set(pids), out: number[][] = [];
  for (const start of pids) {
    if (!left.delete(start)) continue;
    const part = [start];
    for (let i = 0; i < part.length; i++) for (const q of near(part[i])) if (left.delete(q)) part.push(q);
    out.push(part.sort((a, b) => a - b));
  }
  return out;
}
export const touching = (a: readonly number[], b: readonly number[], near: Near): boolean => { const B = new Set(b); return a.some((p) => { for (const q of near(p)) if (B.has(q)) return true; return false; }); };

/** Two halves of about the same size, each grown outward from one of the two places farthest apart. */
export function halves(pids: readonly number[], near: Near): [number[], number[]] {
  const reach = (from: number) => { const inside = new Set(pids), order = [from]; inside.delete(from); for (let i = 0; i < order.length; i++) for (const q of near(order[i])) if (inside.delete(q)) order.push(q); return [...order, ...[...inside].sort((a, b) => a - b)]; };
  const far = reach(reach(pids[0]).at(-1)!), n = Math.floor(pids.length / 2);
  return [far.slice(0, n).sort((a, b) => a - b), far.slice(n).sort((a, b) => a - b)];
}

/** The regions a country starts with: its real divisions, the small joined to their smallest neighbour until there are few enough, the too large cut in two. */
export function defaultRegions(pids: readonly number[], near: Near, country: string): Region[] {
  if (!pids.length) return [];
  if (pids.length < REGIONS.whole) return [{ id: 'r1', name: country, pids: [...pids].sort((a, b) => a - b) }];
  const by = new Map<number, number[]>();
  for (const p of [...pids].sort((a, b) => a - b)) { const d = divisionOf(p); by.set(d, [...(by.get(d) ?? []), p]); }
  let list = [...by].map(([, p]) => ({ name: divisionName(p[0]), pids: p, core: p.length }));
  const want = Math.max(1, Math.min(REGIONS.most, Math.round(Math.sqrt(pids.length)))), cap = capFor(pids.length);
  const size = (r: { pids: number[] }) => r.pids.length, order = (a: { pids: number[] }, b: { pids: number[] }) => size(a) - size(b) || a.pids[0] - b.pids[0];
  while (list.length > want) {
    list.sort(order);
    const r = list[0], fits = list.slice(1).filter((x) => size(x) + size(r) <= cap), to = fits.find((x) => touching(r.pids, x.pids, near)) ?? fits[0];
    if (!to) break;
    list = list.filter((x) => x !== r && x !== to).concat({ name: r.core > to.core ? r.name : to.name, core: Math.max(r.core, to.core), pids: [...r.pids, ...to.pids].sort((a, b) => a - b) });
  }
  for (let big = list.find((r) => size(r) > cap); big; big = list.find((r) => size(r) > cap)) {
    const [a, b] = halves(big.pids, near), was = big;
    list = list.filter((x) => x !== was).concat({ ...was, pids: a }, { ...was, name: `${was.name}, far side`, pids: b });
  }
  return list.sort((a, b) => size(b) - size(a) || a.pids[0] - b.pids[0]).map((r, i) => ({ id: `r${i + 1}`, name: r.name, pids: r.pids }));
}

/** The regions as they are today: ground we lost drops out, ground we gained joins the region it touches (the smallest), or makes one of its own. */
export function upToDate(regions: readonly Region[], pids: readonly number[], near: Near): Region[] {
  const mine = new Set(pids), held = new Set(regions.flatMap((r) => r.pids));
  if (held.size === mine.size && pids.every((p) => held.has(p))) return regions as Region[];
  const list = regions.map((r) => ({ ...r, pids: r.pids.filter((p) => mine.has(p)) })).filter((r) => r.pids.length);
  let n = regions.reduce((m, r) => Math.max(m, Number(r.id.slice(1)) || 0), 0);
  for (const part of parts([...pids].filter((p) => !held.has(p)).sort((a, b) => a - b), near)) {
    const cap = capFor(pids.length), to = list.filter((r) => touching(part, r.pids, near) && r.pids.length + part.length <= cap).sort((a, b) => a.pids.length - b.pids.length || (a.id < b.id ? -1 : 1))[0];
    if (to) to.pids = [...to.pids, ...part].sort((a, b) => a - b); else list.push({ id: `r${++n}`, name: divisionName(part[0]), pids: part });
  }
  return list;
}

/** A region cut in two: along its states and provinces if it has more than one, else down the middle. */
export function cutInTwo(r: Region, near: Near, id: string): [Region, Region] | null {
  if (r.pids.length < 2) return null;
  const by = new Map<number, number[]>();
  for (const p of r.pids) by.set(divisionOf(p), [...(by.get(divisionOf(p)) ?? []), p]);
  if (by.size > 1) {
    const big = [...by.values()].sort((a, b) => b.length - a.length || a[0] - b[0]), a = [...big[0]], rest = big.slice(1);
    // the two sides are kept near the same size: whole divisions that touch the first go to it while it is the smaller
    for (const d of [...rest]) if (a.length + d.length <= r.pids.length / 2 && touching(a, d, near)) { a.push(...d); rest.splice(rest.indexOf(d), 1); }
    const b = rest.flat();
    return [{ ...r, pids: a.sort((x, y) => x - y) }, { id, name: divisionName(rest[0][0]), pids: b.sort((x, y) => x - y) }];
  }
  const [a, b] = halves(r.pids, near);
  return [{ ...r, pids: a }, { id, name: `${r.name}, far side`, pids: b }];
}
