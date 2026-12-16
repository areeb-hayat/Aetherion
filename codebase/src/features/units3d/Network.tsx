/** Roads, highways, railways and canals as one joined network. Each link runs
 *  province to province; where links meet they merge, because every casing is
 *  painted before any fill. Two links bend through their town; three or more
 *  meet at a junction. A road crossing a canal is carried over it. */
import { mapViz } from '@/config/tokens';

export type NetKind = 'canal' | 'rail' | 'road' | 'highway';
export interface NetLink { a: number; b: number; kind: NetKind }
type Pt = { x: number; y: number };

const INK = '#231d18';
const STYLE: Record<NetKind, { edge: number; fill: number; body: string; line?: { c: string; w: number; dash: string }; off: number }> = {
  canal: { edge: 11, fill: 7.5, body: mapViz.river.core, off: 0 },
  rail: { edge: 6, fill: 3.6, body: '#8d8477', line: { c: INK, w: 6, dash: '1.4 4.2' }, off: -7 },
  road: { edge: 6, fill: 3.4, body: '#efe6cd', off: 0 },
  highway: { edge: 10, fill: 7, body: '#e9c56a', line: { c: INK, w: 1.1, dash: '' }, off: 7 },
};
const ORDER: NetKind[] = ['canal', 'rail', 'road', 'highway'];

const mid = (p: Pt, q: Pt): Pt => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/** The path data for one kind of link, and the junctions on it. */
export function weave(links: NetLink[], node: (pid: number) => Pt | null): { d: string; junctions: Pt[] } {
  const near = new Map<number, number[]>();
  const seen = new Set<string>();
  for (const l of links) {
    const key = l.a < l.b ? `${l.a}|${l.b}` : `${l.b}|${l.a}`;
    if (seen.has(key)) continue;
    seen.add(key);
    (near.get(l.a) ?? near.set(l.a, []).get(l.a)!).push(l.b);
    (near.get(l.b) ?? near.set(l.b, []).get(l.b)!).push(l.a);
  }
  let d = '';
  const junctions: Pt[] = [];
  for (const [pid, others] of near) {
    const here = node(pid);
    if (!here) continue;
    const arms = others.map(node).filter((p): p is Pt => !!p).map((p) => mid(here, p));
    // through-traffic bends smoothly; ends and junctions run straight in
    if (arms.length === 2) d += `M${f(arms[0])}Q${f(here)} ${f(arms[1])}`;
    else for (const arm of arms) d += `M${f(here)}L${f(arm)}`;
    if (arms.length > 2) junctions.push(here);
  }
  return { d, junctions };
}

export function Network({ links, node }: { links: NetLink[]; node: (pid: number) => Pt | null }) {
  const layers = ORDER.map((kind) => {
    const style = STYLE[kind];
    // parallel kinds sit side by side instead of on top of one another
    const at = (pid: number) => { const p = node(pid); return p && { x: p.x + style.off * 0.7, y: p.y + style.off * 0.7 }; };
    return { kind, style, ...weave(links.filter((l) => l.kind === kind), at) };
  }).filter((l) => l.d);
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {layers.map(({ kind, style, d, junctions }) => (
        <g key={kind}>
          {/* a pale deck under whatever crosses a canal: that is the bridge */}
          {kind !== 'canal' && <path d={d} stroke={INK} strokeWidth={style.edge + 1} />}
          {kind === 'canal' && <path d={d} stroke={INK} strokeWidth={style.edge} />}
          <path d={d} stroke={style.body} strokeWidth={style.fill} />
          {style.line && <path d={d} stroke={style.line.c} strokeWidth={style.line.w} strokeDasharray={style.line.dash || undefined} strokeLinecap="butt" />}
          {junctions.map((j, i) => <circle key={i} cx={j.x} cy={j.y} r={style.fill * 0.85} fill={style.body} stroke={INK} strokeWidth={1.4} />)}
        </g>
      ))}
    </g>
  );
}
