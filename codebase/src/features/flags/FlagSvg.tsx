/** Renders a FlagDesign (or a bare emblem as insignia) as flat SVG. No filters or gradients.
 *  Every design is normalised first so flags saved before motto/border existed still open. */
import { useId } from 'react';
import { font } from '@/config/tokens';
import {
  EMBLEMS, FIELDS, RATIOS, normalizeFlag,
  type EmblemPlacement, type FlagBorder, type FlagDesign, type Motto, type MottoFont,
} from '@/config/flagParts';

const H = 200;

const MOTTO_FAMILY: Record<MottoFont, string> = { sans: font.sans, serif: font.title, display: font.title, mono: "Consolas, 'Courier New', monospace" };
const MOTTO_WEIGHT: Record<MottoFont, number> = { sans: 500, serif: 400, display: 700, mono: 500 };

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
  const layer = (shadow: boolean) =>
    def.layers.map((l, i) => (
      <path
        key={`${shadow ? 's' : 'l'}${i}`}
        d={l.d}
        transform={l.t}
        fill={shadow ? 'rgba(0,0,0,0.35)' : l.slot === 2 ? 'none' : e.colors[l.slot]}
        stroke={shadow ? 'none' : l.slot === 2 ? e.colors[2] : e.outline > 0 ? e.colors[2] : 'none'}
        strokeWidth={shadow ? 0 : l.slot === 2 ? Math.max(2, e.outline) : e.outline}
        strokeLinejoin="miter"
        fillRule="evenodd"
      />
    ));
  return <g transform={t}>{e.shadow && <g transform="translate(4 4)">{layer(true)}</g>}{layer(false)}</g>;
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
    case 'stipple': tile = (
      <>
        <rect x="1" y="2" width="2" height="2" fill={c} /><rect x="9" y="1" width="1.5" height="1.5" fill={c} />
        <rect x="5" y="6" width="2" height="2" fill={c} /><rect x="13" y="7" width="2" height="2" fill={c} />
        <rect x="2" y="11" width="1.5" height="1.5" fill={c} /><rect x="9" y="12" width="2" height="2" fill={c} />
      </>
    ); break;
    default: tile = <path d="M0 0H16M0 0V16" fill="none" stroke={c} strokeWidth="1.5" />;
  }
  return (
    <>
      <defs><pattern id={pid} width={size} height={size} patternUnits="userSpaceOnUse">{tile}</pattern></defs>
      <rect width={w} height={H} fill={`url(#${pid})`} opacity={o} />
    </>
  );
}

/** Decorative border drawn inside the flag box. width is a fraction of flag height. */
function Border({ border, w }: { border: FlagBorder; w: number }) {
  const bw = Math.min(0.16, Math.max(0.01, border.width)) * H;
  const c = border.color;
  switch (border.style) {
    case 'frame':
      return <rect x={bw / 2} y={bw / 2} width={w - bw} height={H - bw} fill="none" stroke={c} strokeWidth={bw} />;
    case 'double': {
      const o = bw * 0.4, m = o + bw * 3.2;
      return (
        <>
          <rect x={o} y={o} width={w - 2 * o} height={H - 2 * o} fill="none" stroke={c} strokeWidth={bw * 0.8} />
          <rect x={m} y={m} width={w - 2 * m} height={H - 2 * m} fill="none" stroke={c} strokeWidth={bw * 0.4} />
        </>
      );
    }
    case 'inset': {
      const i = 0.09 * H;
      return <rect x={i} y={i} width={w - 2 * i} height={H - 2 * i} fill="none" stroke={c} strokeWidth={Math.max(2, bw * 0.45)} />;
    }
    case 'corners': {
      const o = bw / 2, L = 0.2 * H;
      return (
        <path
          d={`M${o} ${o + L}V${o}H${o + L}M${w - o} ${o + L}V${o}H${w - o - L}M${o} ${H - o - L}V${H - o}H${o + L}M${w - o} ${H - o - L}V${H - o}H${w - o - L}`}
          fill="none" stroke={c} strokeWidth={bw} strokeLinejoin="miter"
        />
      );
    }
    case 'topbottom':
      return <><rect x={0} y={0} width={w} height={bw} fill={c} /><rect x={0} y={H - bw} width={w} height={bw} fill={c} /></>;
    case 'hoist':
      return <rect x={0} y={0} width={bw} height={H} fill={c} />;
    case 'dashes': {
      const sw = Math.max(2, bw * 0.6), off = sw / 2;
      return (
        <rect
          x={off} y={off} width={w - sw} height={H - sw} fill="none" stroke={c}
          strokeWidth={sw} strokeDasharray={`${sw * 2.4} ${sw * 1.6}`}
        />
      );
    }
    default:
      return null;
  }
}

function MottoText({ motto, w }: { motto: Motto; w: number }) {
  if (!motto.text.trim()) return null;
  const fs = Math.max(6, motto.size * H);
  return (
    <text
      x={motto.x * w}
      y={motto.y * H}
      fill={motto.color}
      fontFamily={MOTTO_FAMILY[motto.font] ?? font.sans}
      fontWeight={MOTTO_WEIGHT[motto.font] ?? 600}
      fontSize={fs}
      textAnchor="middle"
      dominantBaseline="central"
      letterSpacing={fs * 0.05}
    >
      {motto.text}
    </text>
  );
}

export function FlagSvg({ design, className, frame = true }: { design: FlagDesign; className?: string; frame?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const d = normalizeFlag(design);
  const r = RATIOS.find((x) => x.id === d.ratio) ?? RATIOS[1];
  const w = (H * r.w) / r.h;
  const field = FIELDS.find((f) => f.id === d.field) ?? FIELDS[0];
  return (
    <svg viewBox={`0 0 ${w} ${H}`} className={className} role="img" aria-label={d.name} preserveAspectRatio="xMidYMid meet">
      <clipPath id={`${uid}c`}><rect width={w} height={H} /></clipPath>
      <g clipPath={`url(#${uid}c)`}>
        {field.shapes(w, H).map((s, i) => <path key={i} d={s.d} fill={d.colors[s.fill] ?? d.colors[0]} />)}
        <Pattern d={d.pattern} w={w} id={uid} />
        {d.emblems.flatMap((e, i) => offsets(e, w).map(([x, y], j) => <EmblemShape key={`${i}-${j}`} e={e} scale={e.repeat === 'one' ? e.size * H : e.size * H * 0.5} x={x} y={y} />))}
        {d.border && d.border.style !== 'none' && <Border border={d.border} w={w} />}
        {d.motto && <MottoText motto={d.motto} w={w} />}
      </g>
      {frame && <rect width={w} height={H} fill="none" stroke="var(--th-ink)" strokeWidth="4" />}
    </svg>
  );
}
