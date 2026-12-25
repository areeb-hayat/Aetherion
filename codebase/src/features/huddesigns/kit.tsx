/** The parts all four designs share: what is chosen now, the picture of the ground with its zones and signs, faces, small maps. How they look is each design's own. */
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import signs from '@/features/living/signs.json';
import signsUrl from '@/features/living/signs.png';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import mini from './data/mini.json';
import { askOf, GOODS, OILZONE, SCENE_OF, SCENES, TARGET, targets, type Dir, type Mark, type Post, type SceneId, type Sit } from './content';

const files = import.meta.glob('./art/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
import { shot } from '@/features/living/Shot';
export const art = (path: string) => files[`./art/${path}.webp`] ?? '';

export interface Hud {
  dir: Dir; sit: Sit; night: boolean; W: number; H: number; scene: SceneId; calm: boolean; near: boolean; go: (s: Sit) => void;
  on: boolean[]; toggle: (i: number) => void; target: number; aim: (id: number) => void; zone: number; pickZone: (id: number) => void; msg: number; read: (i: number) => void; setNear: (v: boolean) => void;
  orders: number; order: () => void; undo: () => void; at: (x: number, y: number) => { x: number; y: number }; ox: number; k: number; hover: number | null; setHover: (id: number | null) => void; note: string; say: (s: string) => void; queue: string[]; build: (s: string) => void; setNight: (v: boolean) => void;
}
const Ctx = createContext<Hud | null>(null);
export const useHud = () => useContext(Ctx)!;
export function useHudState(dir: Dir, sit: Sit, night: boolean, W: number, H: number, setSit: (s: Sit) => void, setNight: (v: boolean) => void): Hud {
  const [on, setOn] = useState([false, false, true]), [target, setTarget] = useState(TARGET), [zone, setZone] = useState(OILZONE), [msg, setMsg] = useState(0), [orders, setOrders] = useState(0), [hover, setHover] = useState<number | null>(null), [near, setNear] = useState(true), [note, say] = useState(''), [queue, setQueue] = useState<string[]>([]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => say(''), 2600); return () => clearTimeout(t); }, [note]);
  const k = Math.max(W / 1920, H / 1080), ox = (W - 1920 * k) / 2 + (dir === 'c' ? 256 : 0), oy = (H - 1080 * k) / 2;
  return { calm: new URLSearchParams(location.search).has('calm'), dir, sit, night, W, H, near, setNear, scene: sit === 'signs' ? (near ? 'front' : 'wide') : SCENE_OF[sit], go: (s) => { setHover(null); setSit(s); }, on, toggle: (i) => setOn((l) => l.map((v, j) => (j === i ? !v : v))), target, aim: (id) => { setTarget(id); setSit('ask'); }, zone, pickZone: (id) => { setZone(id); setSit('zone'); }, msg, read: (i) => { setMsg(i); setSit('minister'); },
    orders, order: () => { setOrders((n) => n + 1); }, undo: () => setOrders((n) => Math.max(0, n - 1)), ox, at: (x, y) => ({ x: ox + x * k, y: oy + y * k }), k, hover, setHover, note, say, queue, build: (s) => { setQueue((q) => [...q, s]); setOrders((n) => n + 1); }, setNight };
}
export const HudProvider = Ctx.Provider;
export const B = ({ className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" data-plain className={className} {...p} />;
export const useAsk = () => { const h = useHud(); return askOf(h.target, h.on); };
export const ready = (on: boolean[]) => on.filter(Boolean).length;

/** The silhouette of a unit, as on the map today. */
export function Sil({ piece, w = 60, className = '' }: { piece: string; w?: number; className?: string }) { const i = Math.max(0, (signs as string[]).indexOf(piece)); return <i className={`hd-sil ${className}`} style={{ width: w, height: (w * 140) / 240, backgroundImage: `url(${signsUrl})`, backgroundSize: '800% auto', backgroundPosition: `${((i % 8) / 7) * 100}% ${(Math.floor(i / 8) / (Math.ceil(signs.length / 8) - 1)) * 100}%` }} />; }
export function SilAt({ pos, w = 60 }: { pos: string; w?: number }) { return <i className="hd-sil" style={{ width: w, height: (w * 140) / 240, backgroundImage: `url(${signsUrl})`, backgroundSize: '800% auto', backgroundPosition: pos }} />; }
export const Nation = ({ id, h = 14 }: { id: string; h?: number }) => <span className="hd-flag" style={{ height: h }}><Flag iso2={id === 'IND' ? 'in' : 'pk'} className="h-full" /></span>;
export const Thing = ({ id, className = '' }: { id: string; className?: string }) => (id ? <img className={`hd-thing ${className}`} src={shot(id)} alt="" draggable={false} /> : <span className={`hd-thing hd-none ${className}`} />);
/** A face, cut out of the whole figure. */
export function Face({ who, size, className = '', room, style }: { who: string; size: number; className?: string; room?: boolean; style?: CSSProperties }) { const { night } = useHud(), t = night ? 'night' : 'day', hat = who === 'army' || who === 'interior'; return <span className={`hd-face ${className}`} style={{ width: size, height: size, backgroundImage: `url(${art(`people/${who}${room ? '-room' : ''}-${t}`)})`, ...(room ? { backgroundSize: `${size * (hat ? 1.42 : 1.5)}px`, backgroundPosition: `${-size * (hat ? 0.20 : 0.24)}px ${-size * (hat ? 0.0 : 0.03)}px` } : { backgroundSize: `${size * (hat ? 1.95 : 2.2)}px`, backgroundPosition: `${-size * (hat ? 0.51 : 0.64)}px ${-size * (hat ? 0.07 : 0.14)}px` }), ...style }} />; }
export function Person({ who, h, className = '' }: { who: string; h: number; className?: string }) { const { night } = useHud(); return <img className={`hd-person ${className}`} src={art(`people/${who}-${night ? 'night' : 'day'}`)} style={{ height: h }} alt="" draggable={false} />; }

const PLACE: Partial<Record<SceneId, [number, number]>> = mini.pts as never;
/** The small map: the picture is the design's own, what stands on it is the same everywhere. */
export function Mini({ kind, w, h, big, names = big, children }: { kind: 'paper' | 'staff' | 'press' | 'clear'; w: number; h: number; big?: boolean; names?: boolean; children?: ReactNode }) {
  const hud = useHud(), c = PLACE[hud.scene] ?? [900, 600], half = hud.scene === 'far' ? 430 : big ? 26 : 30, ratio = w / h, vw = big ? 1800 : 1080, vh = vw / ratio, x0 = big ? 0 : 300, y0 = big ? (1200 - vh) / 2 : Math.max(0, 560 - vh / 2), s = vw / w;
  return (
    <span className="hd-mini" style={{ width: w, height: h }}>
      <svg viewBox={`${x0} ${y0} ${vw} ${vh}`} width={w} height={h} preserveAspectRatio="none" onClick={() => hud.go('map')}>
        <image href={art(`maps/${kind}-${hud.night ? 'night' : 'day'}`)} x="0" y="0" width="1800" height="1200" preserveAspectRatio="none" />
        {mini.idle.map(([x, y], i) => <rect key={i} className="m-idle" x={x - 3.4 * s} y={y - 3.4 * s} width={6.8 * s} height={6.8 * s} transform={`rotate(45 ${x} ${y})`} strokeWidth={1.1 * s} />)}
        {([['Karachi', mini.pts.karachi], ['Lahore', mini.pts.front], ['Islamabad', mini.pts.islamabad], ['New Delhi', mini.pts.delhi]] as [string, number[]][]).map(([n, [x, y]]) => names && <g key={n}><circle className="m-town" cx={x} cy={y} r={3.6 * s} strokeWidth={1.6 * s} /><text className="m-city" x={x + 8 * s} y={y + 4 * s} fontSize={12.5 * s} strokeWidth={3 * s}>{n}</text></g>)}
        {names && mini.names.filter((n) => (n[3] as number) > 20 && n[0] !== 'United Arab Emirates').map((n) => <text key={n[0]} className="m-name" x={n[1] as number} y={(n[2] as number) + (n[0] === 'Pakistan' ? 60 : 0)} fontSize={(n[0] === 'India' || n[0] === 'Pakistan' ? 19 : 14) * s} strokeWidth={3.4 * s} textAnchor="middle">{n[0]}</text>)}
        <rect className="m-view" x={c[0] - half * 1.78} y={c[1] - half} width={half * 3.56} height={half * 2} strokeWidth={2.2 * s} />
      </svg>
      {children}
    </span>
  );
}

/** Signs that would lie on each other stand side by side. */
const spread = (l: Post[]) => { const out: Post[] = []; for (const p of l) { const q = out.find((o) => Math.abs(o.x - p.x) < 92 && Math.abs(o.y - p.y) < 40); out.push(q ? { ...p, x: q.x + (p.x >= q.x ? 94 : -94), y: q.y, up: q.up } : p); } return out; };

const OVER = '.a-sheet,.b-doc,.b-tape,.b-turn,.b-felt,.b-photo,.c-rail,.c-card,.c-gazette,.c-note,.c-stamp,.c-seal,.c-hint,.d-at,.d-top>div,.d-strip,.d-line,.d-end,.d-globe,.d-calls,.d-says,.d-week,.hd-person';
/** The middle of a zone on the picture. */
export const middleOf = (scene: SceneId, id: number) => { const n = (SCENES[scene].zones.find((z) => z[0] === id)?.[3] ?? 'M960 540').match(/-?\d+(\.\d+)?/g)!.map(Number); let x = 0, y = 0; for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; } return [(2 * x) / n.length, (2 * y) / n.length] as const; };

/** The ground as the game draws it (a picture of it, without today's interface), its places, its zones and the design's own signs. */
export function World({ sign, mark, label, ahead }: { ahead?: boolean; sign: (p: Post, i: number) => ReactNode; mark: (m: Mark, i: number) => ReactNode; label?: (name: string) => ReactNode }) {
  const h = useHud(), S = SCENES[h.scene], picking = h.sit === 'pick' || h.sit === 'ask' || (!!ahead && h.sit === 'base'), w = 1920 * h.k, H = 1080 * h.k;
  const list = useMemo(() => S.zones.map(([id, words, nation, d]) => ({ id, words, nation, d, live: h.scene === 'front' ? targets.has(id) : h.scene === 'hyderabad' })), [S, h.scene]);
  const base = h.scene === 'front' && (h.sit === 'base' || picking) ? list.find((z) => z.words.includes('air base')) : null, box = useRef<HTMLDivElement>(null);
  // a sign or a name that a card would cut in two is not shown
  useLayoutEffect(() => {
    const look = () => { const me = box.current, hud = me?.closest('.hd-hud'); if (!me || !hud) return; const over = [...hud.querySelectorAll(OVER)].filter((e) => !me.contains(e)).map((e) => e.getBoundingClientRect()); for (const e of me.querySelectorAll<HTMLElement>('.hd-post,.hd-town')) { const r = e.getBoundingClientRect(); e.style.visibility = over.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top) ? 'hidden' : ''; } };
    look(); const t = setTimeout(look, 250); return () => clearTimeout(t);
  });
  return (
    <div ref={box} className="hd-world" style={{ width: w, height: H, left: h.ox, top: (h.H - H) / 2 }}>
      <img src={art(`ground/${h.scene}-${h.night ? 'night' : 'day'}`)} alt="" draggable={false} />
      <svg viewBox="0 0 1920 1080" width={w} height={H}>
        {picking && list.filter((z) => z.live).map((z) => <path key={z.id} d={z.d} className={`z-can ${h.target === z.id && h.sit === 'ask' ? 'z-on' : ''}`} onMouseEnter={() => h.setHover(z.id)} onMouseLeave={() => h.setHover(null)} onClick={() => (ready(h.on) ? h.aim(z.id) : h.say('Pick at least one striker first'))} />)}
        {h.scene === 'hyderabad' && list.map((z) => <path key={z.id} d={z.d} className={`z-own ${z.id === h.zone ? 'z-on' : ''}`} onClick={() => ([154642, 154707, 154721, 154722].includes(z.id) ? h.pickZone(z.id) : h.say(`${z.words[0].toUpperCase()}${z.words.slice(1)}. This page holds the cards of four zones here: try the oil, the rare earths, the cotton or the empty zone`))} />)}
        {base && <path d={base.d} className="z-base" onClick={() => h.go('base')} />}
        {!picking && h.scene === 'front' && !base && list.filter((z) => z.words.includes('air base')).map((z) => <path key={z.id} d={z.d} className="z-own" onClick={() => h.go('base')} />)}
      </svg>
      {h.scene !== 'far' && S.labels.filter((l) => l[2] > 30 && l[2] < 1860).map(([name, cls, x, y, side]) => <span key={name} className={`hd-town t${cls} ${side}`} style={{ left: x * h.k, top: y * h.k }}>{label ? label(name) : name}</span>)}
      {spread(S.posts).map((p, i) => <span key={i} className="hd-post" style={{ left: p.x * h.k, top: (p.y - p.up * 0.5) * h.k }}>{sign(p, i)}</span>)}
      {S.marks.map((m, i) => <span key={i} className="hd-post" style={{ left: m.x * h.k, top: m.y * h.k }}>{mark(m, i)}</span>)}
    </div>
  );
}
/** The colour a strength is told in. */
export const strong = (s: number) => (s >= 75 ? 'good' : s >= 40 ? 'mid' : 'weak');

/** The second bar: every resource, always. */
export const Goods = ({ className = '', size = 20 }: { className?: string; size?: 16 | 20 | 24 }) => <div className={`hd-goods ${className}`}>{GOODS.map((g) => <span key={g.id} className={`hd-tip ${g.low ? 'low' : ''}`}><Painted name={g.id} size={size} /><i>{g.label}</i><b>{g.value}</b><small className={g.change.startsWith('−') ? 'bad' : g.change === '0' ? '' : 'ok'}>{g.change}</small><em className="hd-says"><b>{g.label}</b>{g.low ? `Lasts ${g.lasts} at this rate.` : g.lasts === 'grows' ? 'The store grows.' : g.lasts === 'holds level' ? 'The store holds level.' : `Lasts ${g.lasts} at this rate.`}</em></span>)}</div>;

/** Lines turned round a middle by reckoning, as on a banknote. */
export function Rosette({ size, lobes = 12, rings = 9, className = '' }: { size: number; lobes?: number; rings?: number; className?: string }) {
  const paths = useMemo(() => Array.from({ length: rings }, (_, r) => { let d = ''; for (let i = 0; i <= 360; i += 2) { const a = (i * Math.PI) / 180, m = 38 + 9 * Math.cos(lobes * a + (r * Math.PI * 2) / rings) + 2.4 * Math.cos(lobes * 3 * a); d += `${i ? 'L' : 'M'}${(50 + m * Math.cos(a)).toFixed(2)} ${(50 + m * Math.sin(a)).toFixed(2)}`; } return d; }), [lobes, rings]);
  return <svg className={`hd-rose ${className}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">{paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth=".32" />)}</svg>;
}
/** A band of the same lines, for an edge. */
const wave = (w: number, h: number, n: number, across: boolean) => { let out = ''; for (let k = 0; k < n; k++) { let d = ''; for (let i = 0; i <= w; i += 1) { const v = (h / 2) * (1 + 0.86 * Math.sin((i / w) * Math.PI * 4 + (k / n) * Math.PI * 2) * Math.cos((i / w) * Math.PI * 2)); d += `${i ? 'L' : 'M'}${across ? `${i} ${v.toFixed(1)}` : `${v.toFixed(1)} ${i}`}`; } out += `<path d='${d}'/>`; } return out; };
export const band = (colour: string, across = true, w = 84, h = 14, n = 7) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${across ? w : h}' height='${across ? h : w}'><g fill='none' stroke='${colour}' stroke-width='.6'>${wave(w, h, n, across)}</g></svg>`)}")`;

/** The four great tools; on this page each leads to the picture that shows it best. */
export const NAV = [['map', 'Map', 'main'], ['build', 'Build', 'zone'], ['war', 'War', 'signs'], ['world', 'World', 'far']] as const;
export const navOf = (s: Sit) => (s === 'zone' ? 'zone' : s === 'signs' || s === 'base' || s === 'pick' || s === 'ask' ? 'signs' : s === 'far' ? 'far' : 'main');
