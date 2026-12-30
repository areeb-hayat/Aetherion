/** Pictures instead of words (docs/SPEC_SHIP.md 5): a dial, two stacked bars, a ring of flags, a rope, an odds bar, a line with marks, a row of figures, a tree.
 *  Each takes plain numbers and says the same in words to whoever cannot see it. Nothing here reads the game. */
import { useState, type ReactNode } from 'react';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

const at = (cx: number, cy: number, r: number, deg: number): [number, number] => { const a = (deg * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const arc = (r0: number, r1: number, a: number, b: number) => { const p = at(100, 100, r1, a), q = at(100, 100, r1, b), s = at(100, 100, r0, b), t = at(100, 100, r0, a); return `M${p}A${r1} ${r1} 0 0 1 ${q}L${s}A${r0} ${r0} 0 0 0 ${t}Z`; };
export interface Push { label: string; points: number }
const DIAL = ['#a8342b', '#d98b2b', '#93a94a', '#2f7d4f'];

/** How firmly something stands, out of 100: four parts, a needle, a mark for what it must reach, and what pushes it up and down. */
export function Dial({ value, need, needSays, says, pushes = [] }: { value: number; need?: number; needSays?: string; says: string; pushes?: readonly Push[] }) {
  const v = Math.max(0, Math.min(100, value)), deg = (x: number) => 180 + x * 1.8, tip = at(100, 100, 70, deg(v)), l = at(100, 100, 5, deg(v) - 90), r = at(100, 100, 5, deg(v) + 90);
  const up = pushes.filter((p) => p.points >= 0.5).sort((a, b) => b.points - a.points), down = pushes.filter((p) => p.points <= -0.5).sort((a, b) => a.points - b.points);
  const col = (list: readonly Push[], good: boolean) => (
    <ul className="min-w-0 flex-1 space-y-1">
      {list.slice(0, 5).map((p) => <li key={p.label} className="flex items-start justify-between gap-2 text-th-label"><span>{p.label}</span><b className={`shrink-0 ${good ? 'text-th-good' : 'text-th-war'}`}>{good ? '▲' : '▼'} {Math.round(Math.abs(p.points))}</b></li>)}
      {!list.length && <li className="text-th-label text-th-muted">Nothing</li>}
    </ul>
  );
  return (
    <div data-picture="dial">
      <svg viewBox="0 0 200 122" role="img" aria-label={`${Math.round(v)} of 100. ${says}`} className="mx-auto block w-56 max-w-full">
        {DIAL.map((c, i) => <path key={c} d={arc(74, 94, 180 + i * 45 + 1, 225 + i * 45 - 1)} fill={c} opacity={v >= i * 25 && (v < i * 25 + 25 || (i === 3 && v >= 100)) ? 1 : 0.35} />)}
        {need !== undefined && (() => { const a = at(100, 100, 70, deg(need)), b = at(100, 100, 98, deg(need)); return <path d={`M${a}L${b}`} stroke="var(--th-ink)" strokeWidth={2.5}><title>{needSays}</title></path>; })()}
        <path d={`M${tip}L${l}L${r}Z`} fill="var(--th-ink)" className="transition-all duration-th" /><circle cx={100} cy={100} r={7} fill="var(--th-ink)" />
      </svg>
      <p className="-mt-2 text-center"><b className="text-th-display">{Math.round(v)}</b><span className="block text-th-row">{says}</span>{needSays && <span className="block text-th-label text-th-muted">{needSays}</span>}</p>
      {pushes.length > 0 && <div className="mt-3 flex gap-4 border-t border-th-hair pt-3">{col(up, true)}{col(down, false)}</div>}
    </div>
  );
}

export interface Part { label: string; value: number; color: string }
/** What comes in over what goes out, on one scale, with the parts named under them. */
export function Stacks({ rows, show }: { rows: readonly { title: string; total: string; parts: readonly Part[] }[]; show: (v: number) => string }) {
  const top = Math.max(1, ...rows.map((r) => r.parts.reduce((n, p) => n + p.value, 0)));
  return (
    <div data-picture="stacks" className="space-y-4">
      {rows.map((r) => (
        <div key={r.title}>
          <p className="mb-1 flex items-baseline justify-between text-th-row font-semibold"><span>{r.title}</span><span>{r.total}</span></p>
          <div className="flex h-6 gap-px overflow-hidden" role="img" aria-label={r.parts.map((p) => `${p.label} ${show(p.value)}`).join(', ')}>
            {r.parts.filter((p) => p.value > 0).map((p) => <span key={p.label} title={`${p.label}: ${show(p.value)}`} className="h-full transition-all duration-th" style={{ width: `${(100 * p.value) / top}%`, background: p.color }} />)}
          </div>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
            {r.parts.filter((p) => p.value > 0).map((p) => <li key={p.label} className="flex items-baseline gap-2 text-th-label"><span className="h-2 w-2 shrink-0" style={{ background: p.color }} /><span className="min-w-0 flex-1 leading-tight">{p.label}</span><b>{show(p.value)}</b></li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

export interface RingFlag { id: string; name: string; flag: ReactNode; opinion: number; says: string }
/** Us in the middle; near is friendly, far is hostile. */
export function FlagRing({ me, flags, onPick }: { me: ReactNode; flags: readonly RingFlag[]; onPick: (id: string) => void }) {
  const W = 368, C = W / 2, R0 = 46, R1 = C - 18, rOf = (o: number) => R0 + ((100 - Math.max(-100, Math.min(100, o))) / 200) * (R1 - R0);
  // each gets its own direction by the golden turn, then is moved round until it touches no other
  const set: { x: number; y: number }[] = [], places = [...flags].sort((a, b) => b.opinion - a.opinion).map((f, i) => {
    const r = rOf(f.opinion); let p = { x: C, y: C };
    for (let k = 0; k < 72; k++) { const [x, y] = at(C, C, r, i * 137.5 + k * 5); p = { x, y }; if (!set.some((q) => Math.abs(q.x - x) < 34 && Math.abs(q.y - y) < 26)) break; }
    set.push(p); return { f, ...p };
  });
  return (
    <div data-picture="ring" className="relative mx-auto" style={{ width: W, height: W }}>
      <svg viewBox={`0 0 ${W} ${W}`} className="absolute inset-0" aria-hidden>
        <circle cx={C} cy={C} r={R1 + 14} fill="var(--th-header)" />
        <circle cx={C} cy={C} r={rOf(-30)} fill="none" stroke="var(--th-war)" strokeWidth={1} strokeDasharray="3 5" />
        <circle cx={C} cy={C} r={rOf(30)} fill="var(--th-chip-good-bg)" stroke="var(--th-good)" strokeWidth={1} />
      </svg>
      <span className="absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: C, top: C }}>{me}</span>
      {places.map(({ f, x, y }) => <button key={f.id} data-noorder title={`${f.name}: ${f.says}`} aria-label={`${f.name}: ${f.says}`} onClick={() => onPick(f.id)} className="absolute -translate-x-1/2 -translate-y-1/2 bg-transparent p-1 transition-transform duration-th hover:z-10 hover:scale-125" style={{ left: x, top: y }}>{f.flag}</button>)}
      <span className="pointer-events-none absolute bottom-1 left-1 text-th-label text-th-muted">Near: friends. Far: hostile.</span>
    </div>
  );
}

/** A war as a rope: the knot stands where it goes; the two columns are what each side has left before it is tired of it. */
export function Tug({ left, right, score, leftLeft, rightLeft, colors }: { left: ReactNode; right: ReactNode; /** -100 to 100, from the left side. */ score: number; leftLeft: number; rightLeft: number; colors: [string, string] }) {
  const s = Math.max(-100, Math.min(100, score)), x = 50 + s / 2, col = (v: number, c: string, who: string) => <span className="relative h-16 w-3 shrink-0 overflow-hidden bg-th-hair" role="img" aria-label={`${who}: ${Math.round(v * 100)}% of the will to fight is left`} title={`${who}: ${Math.round(v * 100)}% of the will to fight is left`}><span className="absolute inset-x-0 bottom-0 transition-all duration-th" style={{ height: `${Math.max(4, v * 100)}%`, background: v < 0.3 ? 'var(--th-war)' : c }} /></span>;
  return (
    <div data-picture="tug" className="flex items-center gap-3">
      {col(leftLeft, colors[0], 'We')}
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-center justify-between">{left}{right}</div>
        <div className="relative h-4" role="img" aria-label={s > 3 ? 'The front runs our way' : s < -3 ? 'The front runs their way' : 'Neither side is ahead'}>
          <span className="absolute inset-y-1 left-0 transition-all duration-th" style={{ width: `${x}%`, background: colors[0] }} /><span className="absolute inset-y-1 right-0 rounded-r-full transition-all duration-th" style={{ width: `${100 - x}%`, background: colors[1] }} />
          <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-th-ink opacity-60" /><span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 border-2 border-th-panel bg-th-ink transition-all duration-th" style={{ left: `${x}%` }} />
        </div>
        <p className="mt-2 text-center text-th-row font-semibold">{s > 60 ? 'We hold most of the ground that matters' : s > 3 ? 'We are gaining ground' : s < -60 ? 'They hold most of the ground that matters' : s < -3 ? 'They are gaining ground' : 'Neither side is gaining ground'}</p>
      </div>
      {col(rightLeft, colors[1], 'They')}
    </div>
  );
}

/** Whose strength it is, in both flags' colours: us from the left. */
export function OddsBar({ share, left, right, colors, says }: { share: number; left?: ReactNode; right?: ReactNode; colors: [string, string]; says: string }) {
  const w = Math.max(4, Math.min(96, share * 100));
  return (
    <span data-picture="odds" className="flex items-center gap-2" title={says}>
      {left}
      <span role="img" aria-label={says} className="relative flex h-4 min-w-24 flex-1 overflow-hidden"><span className="h-full transition-all duration-th" style={{ width: `${w}%`, background: colors[0] }} /><span className="h-full w-0.5 bg-th-panel" /><span className="h-full flex-1" style={{ background: colors[1] }} /></span>
      {right}
    </span>
  );
}

/** One line over time; a mark where something bent it. */
export function Line({ points, marks = [], show, label }: { points: readonly { t: number; v: number }[]; marks?: readonly { t: number; says: string; good: boolean }[]; show: (v: number) => string; label: string }) {
  const [on, setOn] = useState<number | null>(null), W = 340, H = 120;
  if (points.length < 2) return <p data-picture="line" className="text-th-label text-th-muted">{label}: the line starts after two months.</p>;
  const t0 = points[0].t, t1 = points[points.length - 1].t, vs = points.map((p) => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.02 || 1;
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W, y = (v: number) => H - 8 - ((v - lo + pad) / (hi - lo + pad * 2)) * (H - 16);
  const near = (t: number) => { let b = points[0]; for (const p of points) if (Math.abs(p.t - t) < Math.abs(b.t - t)) b = p; return b.v; };
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''), shown = marks.filter((m) => m.t >= t0 && m.t <= t1), sel = on === null ? shown.length - 1 : on;
  return (
    <div data-picture="line">
      <p className="mb-1 flex items-baseline justify-between text-th-label"><span className="text-th-muted">{label}</span><b className="text-th-row">{show(points[points.length - 1].v)}</b></p>
      <svg viewBox={`-4 0 ${W + 8} ${H}`} className="block w-full" role="img" aria-label={`${label}: from ${show(points[0].v)} to ${show(points[points.length - 1].v)}`}>
        <path d={`${d}L${W} ${H}L0 ${H}Z`} fill="var(--th-header)" /><path d={d} fill="none" stroke="var(--th-ink)" strokeWidth={2} strokeLinejoin="round" />
        {shown.map((m, i) => <circle key={i} cx={x(m.t)} cy={y(near(m.t))} r={i === sel ? 6 : 4.5} fill={m.good ? 'var(--th-good)' : 'var(--th-war)'} stroke="var(--th-panel)" strokeWidth={2} onMouseEnter={() => setOn(i)}><title>{m.says}</title></circle>)}
      </svg>
      {shown[sel] && <p className="mt-1 text-th-label"><b className={shown[sel].good ? 'text-th-good' : 'text-th-war'}>●</b> {shown[sel].says}</p>}
    </div>
  );
}

/** Five moods, each its own sign on its own ground, so they differ without the colour. */
const FACE: Record<'calm' | 'grumbling' | 'protest' | 'riot' | 'revolt', string> = { calm: '#9fc0a0', grumbling: '#dcc684', protest: '#dda05c', riot: '#cc6b51', revolt: '#a8402f' };
/** The sign of a mood. */
export function Face({ mood, size = 32 }: { mood: keyof typeof FACE; size?: number }) {
  return <span role="img" aria-label={mood} className="grid shrink-0 place-items-center border-th border-th-line text-[#1d1915]" style={{ width: size, height: size, background: FACE[mood] }}><Painted name={mood} size={size > 28 ? 24 : 16} /></span>;
}
/** A class of people: as many figures as its share, the face shows the mood. */
export function Folk({ label, share, mood, anger, title }: { label: string; share: number; mood: keyof typeof FACE; anger: number; title?: string }) {
  const n = Math.max(1, Math.round(share * 20)), fill = FACE[mood];
  return (
    <div data-picture="folk" title={title} className="flex min-h-10 items-center gap-3 border-b border-th-hair py-1 last:border-b-0">
      <Face mood={mood} />
      <span className="min-w-0 flex-1"><span className="block text-th-row">{label} <span className="text-th-label text-th-muted">{Math.max(1, Math.round(share * 100))}%</span></span>
        <svg viewBox={`0 0 ${20 * 9} 12`} className="block h-3" style={{ width: 180 }} aria-hidden>{Array.from({ length: n }, (_, i) => <g key={i} transform={`translate(${i * 9} 0)`} fill={fill} stroke="var(--th-ink)" strokeWidth={0.8}><path d="M2 1h4v4H2zM0.800 12V6h6.400v6z" /></g>)}</svg></span>
      <b className="w-8 shrink-0 text-right text-th-row" title="Anger, out of 100">{Math.round(anger)}</b>
    </div>
  );
}

export interface TreeNode { id: string; name: string; icon: PaintedName; needs: readonly string[]; state: 'known' | 'researching' | 'available' | 'locked'; progress: number; /** Shown under the name. */ sub: string; /** A photograph of what it opens. */ src?: string }
/** A tree from left to right: what is known, what is being studied, what can start, what must wait. */
export function Tree({ nodes, picked, onPick }: { nodes: readonly TreeNode[]; picked: string | null; onPick: (id: string) => void }) {
  const by = new Map(nodes.map((n) => [n.id, n])), depth = new Map<string, number>();
  const deep = (id: string): number => { const h = depth.get(id); if (h !== undefined) return h; depth.set(id, 0); const n = by.get(id), d = n ? Math.max(0, ...n.needs.filter((x) => by.has(x)).map((x) => deep(x) + 1)) : 0; depth.set(id, d); return d; };
  nodes.forEach((n) => deep(n.id));
  const NW = 188, NH = 64, GX = 20, COLS = 4, GY = 8, pos = new Map<string, { x: number; y: number }>();
  // children stand beside their parent: walk from the roots
  let line = 0; const taken = new Set<string>(), key = (c: number, r: number) => `${c}:${r}`;
  const walk = (id: string, row: number): void => { if (pos.has(id)) return; const c = depth.get(id)!; let r = row; while (taken.has(key(c, r))) r++; taken.add(key(c, r)); pos.set(id, { x: c * (NW + GX), y: r * (NH + GY) }); line = Math.max(line, r); nodes.filter((n) => n.needs.includes(id) && depth.get(n.id) === c + 1).forEach((k, i) => walk(k.id, r + (i ? 1 : 0))); };
  // whatever nothing leads to or from stands together, in rows, under the trees
  const alone = new Set(nodes.filter((n) => depth.get(n.id) === 0 && !nodes.some((k) => k.needs.includes(n.id))).map((n) => n.id));
  for (const n of nodes) if (depth.get(n.id) === 0 && !alone.has(n.id)) walk(n.id, pos.size ? line + 1 : 0);
  for (const n of nodes) if (!pos.has(n.id) && !alone.has(n.id)) walk(n.id, line + 1);
  const from = pos.size ? line + 1 : 0; [...alone].forEach((id, i) => { line = from + Math.floor(i / COLS); pos.set(id, { x: (i % COLS) * (NW + GX), y: line * (NH + GY) }); });
  const W = Math.max(...[...pos.values()].map((p) => p.x)) + NW, H = (line + 1) * (NH + GY);
  const skin: Record<TreeNode['state'], string> = { known: 'bg-th-chip-good-bg border-th-good', researching: 'bg-th-panel border-th-action border-2', available: 'bg-th-panel border-th-ink', locked: 'bg-th-header border-th-hair' };
  return (
    <div data-picture="tree" className="overflow-x-auto pb-2">
      <div className="relative" style={{ width: W, height: H }}>
        <svg className="absolute inset-0" width={W} height={H} aria-hidden>{nodes.flatMap((n) => n.needs.filter((x) => pos.has(x)).map((x) => { const a = pos.get(x)!, b = pos.get(n.id)!, x0 = a.x + NW, y0 = a.y + NH / 2, y1 = b.y + NH / 2, m = b.x - GX / 2; return <path key={`${x}${n.id}`} d={`M${x0} ${y0}H${m}V${y1}H${b.x}`} fill="none" stroke={by.get(x)!.state === 'known' ? 'var(--th-good)' : 'var(--th-line)'} strokeWidth={2} />; }))}</svg>
        {nodes.map((n) => { const p = pos.get(n.id)!; return (
          <button key={n.id} data-noorder data-tech={n.id} aria-pressed={picked === n.id} onClick={() => onPick(n.id)} title={n.name} className={`absolute flex items-center gap-2 border pr-2 text-left ${skin[n.state]} ${picked === n.id ? 'ring-2 ring-th-action' : ''}`} style={{ left: p.x, top: p.y, width: NW, height: NH }}>
            {n.src ? <img src={n.src} alt="" draggable={false} className={`h-full w-16 shrink-0 object-cover ${n.state === 'locked' ? 'opacity-50 grayscale' : ''}`} /> : <span className="grid h-full w-16 shrink-0 place-items-center"><Painted name={n.icon} size={32} /></span>}<span className="min-w-0 flex-1 leading-tight"><span className="line-clamp-2 text-th-label font-semibold">{n.name}</span><span className="block text-th-label text-th-muted">{n.sub}</span></span>
            {n.state === 'researching' && <span className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-th-hair"><span className="block h-full bg-th-action" style={{ width: `${n.progress * 100}%` }} /></span>}
          </button>); })}
      </div>
    </div>
  );
}
