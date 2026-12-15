/** Renders a FlagDesign (or a bare emblem as insignia) as flat SVG. No filters or gradients. */
import { useId } from 'react';
import { EMBLEMS, FIELDS, RATIOS, type EmblemPlacement, type FlagDesign } from '@/config/flagParts';

const H = 200;

function offsets(e: EmblemPlacement, w: number): [number, number][] {
  const cx = e.x * w, cy = e.y * H, s = e.size * H;
  switch (e.repeat) {
    case 'row3': return [-1, 0, 1].map((i) => [cx + i * s * 0.9, cy]);
    case 'grid2x2': return [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([a, b]) => [cx + a * s, cy + b * s]);
    case 'ring6': return Array.from({ length: 6 }, (_, i) => [cx + Math.cos((i * Math.PI) / 3) * s * 0.9, cy + Math.sin((i * Math.PI) / 3) * s * 0.9]);
    default: return [[cx, cy]];
  }
}

export function EmblemShape({ e, scale, x, y }: { e: EmblemPlacement; scale: number; x: number; y: number }) {
  const def = EMBLEMS.find((d) => d.id === e.id);
  if (!def) return null;
  const k = scale / 100;
  const t = `translate(${x} ${y}) rotate(${e.rot}) scale(${e.mirror ? -k : k} ${k}) translate(-50 -50)`;
  const layer = (dx: number, dy: number, shadow: boolean) =>
    def.layers.map((l, i) => (
      <path
        key={`${shadow ? 's' : 'l'}${i}`}
        d={l.d}
        transform={shadow ? `translate(${dx} ${dy})` : undefined}
        fill={shadow ? 'rgba(0,0,0,0.35)' : l.slot === 2 ? 'none' : e.colors[l.slot]}
        stroke={shadow ? 'none' : l.slot === 2 ? e.colors[2] : e.outline > 0 ? e.colors[2] : 'none'}
        strokeWidth={shadow ? 0 : l.slot === 2 ? Math.max(2, e.outline) : e.outline}
        strokeLinejoin="round"
        fillRule="evenodd"
      />
    ));
  return <g transform={t}>{e.shadow && layer(4, 4, true)}{layer(0, 0, false)}</g>;
}

function Pattern({ d, w, id }: { d: FlagDesign['pattern']; w: number; id: string }) {
  if (d.id === 'none') return null;
  const c = d.color, o = d.opacity;
  const pid = `${id}-p`;
  let tile: JSX.Element, size = 16;
  switch (d.id) {
    case 'stripes': tile = <rect width="8" height="16" fill={c} />; break;
    case 'dots': tile = <circle cx="8" cy="8" r="3" fill={c} />; break;
    case 'diamonds': tile = <path d="M8 1L15 8L8 15L1 8Z" fill={c} />; break;
    case 'checks': tile = <><rect width="8" height="8" fill={c} /><rect x="8" y="8" width="8" height="8" fill={c} /></>; break;
    case 'rays': size = 24; tile = <path d="M0 24L12 0L24 24Z" fill={c} />; break;
    case 'waves': tile = <path d="M0 8Q4 2 8 8T16 8" fill="none" stroke={c} strokeWidth="2" />; break;
    case 'stars': size = 20; tile = <path d="M10 2L12 8H18L13 12L15 18L10 14L5 18L7 12L2 8H8Z" fill={c} />; break;
    default: tile = <path d="M0 0H16M0 0V16" fill="none" stroke={c} strokeWidth="1.5" />;
  }
  return (
    <>
      <defs><pattern id={pid} width={size} height={size} patternUnits="userSpaceOnUse">{tile}</pattern></defs>
      <rect width={w} height={H} fill={`url(#${pid})`} opacity={o} />
    </>
  );
}

export function FlagSvg({ design, className, frame = true }: { design: FlagDesign; className?: string; frame?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const r = RATIOS.find((x) => x.id === design.ratio) ?? RATIOS[1];
  const w = (H * r.w) / r.h;
  const field = FIELDS.find((f) => f.id === design.field) ?? FIELDS[0];
  return (
    <svg viewBox={`0 0 ${w} ${H}`} className={className} role="img" aria-label={design.name} preserveAspectRatio="xMidYMid meet">
      <clipPath id={`${uid}c`}><rect width={w} height={H} /></clipPath>
      <g clipPath={`url(#${uid}c)`}>
        {field.shapes(w, H).map((s, i) => <path key={i} d={s.d} fill={design.colors[s.fill] ?? design.colors[0]} />)}
        <Pattern d={design.pattern} w={w} id={uid} />
        {design.emblems.flatMap((e, i) => offsets(e, w).map(([x, y], j) => <EmblemShape key={`${i}-${j}`} e={e} scale={e.repeat === 'one' ? e.size * H : e.size * H * 0.5} x={x} y={y} />))}
      </g>
      {frame && <rect width={w} height={H} fill="none" stroke="var(--th-ink)" strokeWidth="4" />}
    </svg>
  );
}
