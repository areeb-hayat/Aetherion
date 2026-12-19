/** Roads, highways, railways and canals as one joined network of cut paper. Each
 *  link runs province to province; where links meet they merge, because every
 *  casing is painted before any fill. Two links bend through their town; three or
 *  more meet at a junction. A road crossing a canal is carried over it. Trucks,
 *  trains and barges ride the drawn lines. */
import { useEffect, useMemo, useRef } from 'react';
import { PaperDefs } from '@/features/theatre/PaperMaterialSystem';
import { useSettingsStore } from '@/store/settingsStore';
import { Paper, Pg, R, type Shape } from '@/features/paper/paper';
import { adjacency, along, linkPath, mid, type Pt } from './routes';

export type NetKind = 'canal' | 'rail' | 'road' | 'highway';
/** `pts`: the run on screen from `a` to `b` (along zone borders); straight through the towns without it. */
export interface NetLink { a: number; b: number; kind: NetKind; pts?: Pt[] }

const INK = '#231d18';
interface Look { edge: number; fill: number; body: string; bank?: string; line?: { c: string; w: number; dash: string } }
const look = (night: boolean): Record<NetKind, Look> => ({
  // the canal is river water between grey, man-made banks
  canal: { edge: 15, fill: 8, body: night ? '#1d3f66' : '#a8cad6', bank: night ? '#737b82' : '#aeb3b5' },
  rail: { edge: 7, fill: 4.4, body: night ? '#8d8477' : '#b3a996', line: { c: INK, w: 7, dash: '1.6 4.4' } },
  road: { edge: 7, fill: 4.2, body: night ? '#cfc5a9' : '#f3ead2' },
  highway: { edge: 11, fill: 8, body: night ? '#c9a24e' : '#efc96a', line: { c: '#fff6dc', w: 1.2, dash: '5 4' } },
});
/** Parallel kinds sit side by side instead of on top of one another (px). */
const OFFSET: Record<NetKind, number> = { canal: 0, rail: -4, road: 0, highway: 3 }; // small: they stay on the border
const ORDER: NetKind[] = ['canal', 'rail', 'road', 'highway'];

const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
export const offset = (node: (pid: number) => Pt | null, kind: NetKind) => (pid: number) => {
  const p = node(pid);
  return p && { x: p.x + OFFSET[kind], y: p.y + OFFSET[kind] };
};

/** The path data for one kind of link, and the junctions on it. */
export function weave(links: NetLink[], node: (pid: number) => Pt | null): { d: string; junctions: Pt[] } {
  let d = '';
  const junctions: Pt[] = [];
  // a junction is wherever three or more arms leave one point, town or not
  const arms = new Map<string, { at: Pt; to: Set<string> }>();
  const armsAt = (p: Pt) => arms.get(f(p)) ?? arms.set(f(p), { at: p, to: new Set() }).get(f(p))!;
  for (const l of links) {
    if (!l.pts) continue;
    const dx = OFFSET[l.kind];
    const run = l.pts.map((p) => ({ x: p.x + dx, y: p.y + dx }));
    d += `M${run.map(f).join('L')}`;
    for (let i = 1; i < run.length; i++) if (f(run[i - 1]) !== f(run[i])) { armsAt(run[i - 1]).to.add(f(run[i])); armsAt(run[i]).to.add(f(run[i - 1])); }
  }
  for (const n of arms.values()) if (n.to.size > 2) junctions.push(n.at);
  for (const [pid, others] of adjacency(links.filter((l) => !l.pts))) {
    const here = node(pid);
    if (!here) continue;
    const arms = others.map(node).filter((p): p is Pt => !!p).map((p) => mid(here, p));
    // through-traffic turns a hard corner at its town; ends and junctions run straight in
    if (arms.length === 2) d += `M${f(arms[0])}L${f(here)}L${f(arms[1])}`;
    else for (const arm of arms) d += `M${f(here)}L${f(arm)}`;
    if (arms.length > 2) junctions.push(here);
  }
  return { d, junctions };
}

/** What runs on the network: flat paper cars, one card each, drawn heading right and turned to the line. */
const CAR = (...s: Shape[]) => s;
const RIDER: Record<NetKind, { id: string; shapes: Shape[]; size: number; speed: number; every: number }> = {
  canal: { id: 'barge', shapes: CAR(Pg([[-15, -4], [10, -4], [16, 0], [10, 4], [-15, 4]], 'D'), R(-10, -3, -1, 3, 'R'), R(1, -3, 8, 3, 'G')), size: 0.8, speed: 9, every: 2 },
  rail: { id: 'train', shapes: CAR(R(-26, -3, -14, 3, 'R'), R(-13, -3, -1, 3, 'G'), R(0, -3, 12, 3, 'E'), R(13, -3.5, 22, 3.5, 'D')), size: 0.8, speed: 30, every: 2 },
  road: { id: 'truck', shapes: CAR(R(-7, -3, 3, 3, 'G'), R(4, -3, 9, 3, 'D')), size: 0.9, speed: 18, every: 3 },
  highway: { id: 'tanker', shapes: CAR(R(-8, -3, 3, 3, 'S'), R(4, -3, 10, 3, 'R')), size: 0.9, speed: 26, every: 2 },
};

/** Ambient traffic: there and back along every few links. Moves its own nodes, no React renders. */
function Traffic({ links, node, scale }: { links: NetLink[]; node: (pid: number) => Pt | null; scale: number }) {
  const riders = useMemo(() => ORDER.flatMap((kind) => links.filter((l) => l.kind === kind).filter((_, i) => i % RIDER[kind].every === 0).slice(0, 10)), [links]);
  const refs = useRef<(SVGUseElement | null)[]>([]);
  const state = useRef({ node, riders });
  state.current = { node, riders };
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let id = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      const { node, riders } = state.current;
      riders.forEach((l, i) => {
        const el = refs.current[i];
        if (!el) return;
        const rider = RIDER[l.kind];
        const path = l.pts ? l.pts.map((p) => ({ x: p.x + OFFSET[l.kind], y: p.y + OFFSET[l.kind] })) : linkPath(l.a, l.b, offset(node, l.kind));
        if (!path) return el.setAttribute('visibility', 'hidden');
        const length = path.slice(1).reduce((s, p, j) => s + Math.hypot(p.x - path[j].x, p.y - path[j].y), 0);
        const phase = (((now / 1000) * rider.speed) / Math.max(40, length) + i * 0.37) % 2;
        const back = phase > 1;
        const at = along(path, back ? 2 - phase : phase);
        el.setAttribute('visibility', 'visible');
        el.setAttribute('href', `#ride-${rider.id}`);
        const heading = (Math.atan2(back ? -at.dy : at.dy, back ? -at.dx : at.dx) * 180) / Math.PI;
        el.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${heading.toFixed(0)}) scale(${(rider.size * scale).toFixed(2)})`);
      });
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [scale]);
  const drawings = useMemo(() => Object.values(RIDER).map((r) => <g key={r.id} id={`ride-${r.id}`} className="paper-art"><Paper shapes={r.shapes} /></g>), []);
  return (
    <g>
      <defs>{drawings}</defs>
      {riders.map((l, i) => <use key={`${l.kind}-${l.a}-${l.b}`} ref={(el) => { refs.current[i] = el; }} visibility="hidden" />)}
    </g>
  );
}

export function Network({ links, node, scale }: { links: NetLink[]; node: (pid: number) => Pt | null; scale: number }) {
  const night = useSettingsStore((s) => s.theme) === 'night';
  const looks = look(night);
  const layers = ORDER.map((kind) => ({ kind, style: looks[kind], ...weave(links.filter((l) => l.kind === kind), offset(node, kind)) })).filter((l) => l.d);
  return (
    <>
      <g fill="none" strokeLinecap="square" strokeLinejoin="bevel">
        <PaperDefs id="net" />
        {layers.map(({ kind, style, d, junctions }) => (
          <g key={kind}>
            {/* the cut strip: hard shadow, ink edge, flat paper, grain and fibre */}
            <path d={d} stroke={INK} strokeOpacity={0.32} strokeWidth={style.edge} transform="translate(1.5 2.5)" />
            <path d={d} stroke={INK} strokeWidth={style.edge} />
            {style.bank && <path d={d} stroke={style.bank} strokeWidth={style.edge - 2.4} />}
            {style.bank && <path d={d} stroke={INK} strokeWidth={style.fill + 1.6} />}
            <path d={d} stroke={style.body} strokeWidth={style.fill} />
            <path d={d} stroke="url(#net-grain)" strokeOpacity={0.5} strokeWidth={style.fill} />
            <path d={d} stroke="url(#net-fibre)" strokeOpacity={0.7} strokeWidth={style.fill} />
            {style.line && (
              <path d={d} stroke={style.line.c} strokeWidth={style.line.w} strokeDasharray={style.line.dash} strokeLinecap="butt">
              </path>
            )}
            {/* a slow drift of light on the water */}
            {kind === 'canal' && (
              <path d={d} stroke="#ffffff" strokeOpacity={night ? 0.28 : 0.7} strokeWidth={1} strokeDasharray="3 13">
              </path>
            )}
            {junctions.map((j, i) => <rect key={i} x={j.x - style.fill * 0.8} y={j.y - style.fill * 0.8} width={style.fill * 1.6} height={style.fill * 1.6} fill={style.body} stroke={INK} strokeWidth={1.4} />)}
          </g>
        ))}
      </g>
      <Traffic links={links} node={node} scale={scale} />
    </>
  );
}
