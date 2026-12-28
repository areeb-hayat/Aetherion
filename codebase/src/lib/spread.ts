/**
 * Nothing on the map may lie on anything else. Each thing has a place it belongs to and a size on the screen; taken in order of
 * weight, it stands there if that is free, else at the nearest free spot round it, else it joins one of its own kind close by, else
 * it is left out. Where it stood a moment ago is tried first, so things keep their place while the map moves. Pure.
 */
export interface Thing { key: string; x: number; y: number; w: number; h: number; /** Lower goes first. */ rank: number; /** May join another with the same word. */ kin?: string; /** Never left out and never moved. */ fixed?: boolean }
export interface Spot { key: string; dx: number; dy: number }
export interface Rect { l: number; r: number; t: number; b: number }

const GAP = 3, STEPS = [0, 22, 34, 46, 60, 76, 94], TURNS = 12;
const ring: [number, number][] = STEPS.flatMap((d, i) => (d === 0 ? [[0, 0]] : Array.from({ length: TURNS }, (_, k) => { const a = (k / TURNS) * Math.PI * 2 + i * 0.26 - Math.PI / 2; return [Math.cos(a) * d, Math.sin(a) * d]; })) as [number, number][]);

export function spread(things: readonly Thing[], blocked: readonly Rect[] = [], had?: ReadonlyMap<string, readonly [number, number]>, /** How far one may stand from its own place, px. */ most = 100): { spots: Map<string, Spot>; joined: Map<string, string> } {
  const spots = new Map<string, Spot>(), joined = new Map<string, string>(), placed: (Rect & { t0?: Thing })[] = blocked.map((r) => ({ ...r }));
  const at = (q: Thing, dx: number, dy: number): Rect => ({ l: q.x + dx - q.w / 2, r: q.x + dx + q.w / 2, t: q.y + dy - q.h / 2, b: q.y + dy + q.h / 2 });
  const free = (a: Rect) => !placed.some((p) => a.l < p.r + GAP && a.r > p.l - GAP && a.t < p.b + GAP && a.b > p.t - GAP);
  const reach = (dx: number, dy: number) => dx * dx + dy * dy <= most * most;
  for (const q of [...things].sort((a, b) => a.rank - b.rank || (a.key < b.key ? -1 : 1))) {
    const put = (dx: number, dy: number) => { spots.set(q.key, { key: q.key, dx, dy }); placed.push({ ...at(q, dx, dy), t0: q }); };
    if (q.fixed) { put(0, 0); continue; }
    const was = had?.get(q.key);
    let done = false;
    // its own place, then where it was, then round about
    for (const [dx, dy] of was && (was[0] || was[1]) && reach(was[0], was[1]) ? [ring[0], was, ...ring.slice(1)] : ring) if (reach(dx, dy) && free(at(q, dx, dy))) { put(dx, dy); done = true; break; }
    if (done || !q.kin) continue;
    let best: Thing | undefined, d = Infinity;
    for (const p of placed) if (p.t0?.kin === q.kin) { const e = Math.hypot(p.t0.x - q.x, p.t0.y - q.y); if (e < d) { d = e; best = p.t0; } }
    if (best) joined.set(q.key, best.key);
  }
  return { spots, joined };
}
