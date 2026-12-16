/** Hair built from a style row: crown profile, hairline, sides, gathered hair.
 *  HairBack goes behind the face, HairFront over it. */
import type { Look } from '../CharacterRegistry';
import { c, oct, P, type Pt } from './geo';

/** The crown, from the left temple over to the right, relative to centre. */
function crown(look: Look): Pt[] {
  const { top, vol } = look.hairStyle;
  const w = look.face.w + 3;
  const y = 74 - vol;
  if (top === 'flat') return [[-w, 112], [-w - 1, 82], [-w + 14, y], [w - 14, y], [w + 1, 82], [w, 112]];
  if (top === 'tall') return [[-w, 112], [-w - 2, 82], [-w + 8, 62], [-24, y], [14, y - 6], [w - 12, y + 14], [w + 2, 84], [w, 112]];
  if (top === 'buzz') return [[-w + 1, 116], [-w + 4, 90], [-28, 72 - vol], [0, 69 - vol], [28, 72 - vol], [w - 4, 90], [w - 1, 116]];
  const afro = top === 'afro';
  const rx = w + (afro ? vol * 0.9 : 4);
  const cy = afro ? 100 : 108;
  const ry = cy - y;
  const n = top === 'curls' || top === 'spikes' ? 16 : afro ? 14 : 9;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI + (i / n) * Math.PI;
    const bump = top === 'curls' ? (i % 2 ? 1.09 : 0.97) : top === 'spikes' ? (i % 2 ? 1.14 : 0.96) : afro ? (i % 2 ? 1.04 : 0.99) : 1;
    return [Math.cos(a) * rx * bump, cy + Math.sin(a) * ry * bump] as Pt;
  });
}

/** The hairline, from the right temple back to the left. */
function hairline(look: Look): Pt[] {
  const w = look.face.w;
  const s = w - 8;
  switch (look.hairStyle.line) {
    case 'peak': return [[s, 100], [24, 86], [0, 98], [-24, 86], [-s, 100]];
    case 'partL': return [[s, 108], [20, 92], [-24, 86], [-30, 78], [-s, 104]];
    case 'partR': return [[s, 104], [30, 78], [24, 86], [-20, 92], [-s, 108]];
    case 'middle': return [[s, 118], [30, 92], [0, 80], [-30, 92], [-s, 118]];
    case 'swept': return [[s, 106], [6, 90], [-s, 96]];
    case 'sweep': return [[s, 116], [28, 106], [-10, 90], [-s, 94]];
    case 'fringe': return [[s, 116], [30, 112], [6, 118], [-18, 110], [-s, 118]];
    case 'recede': return [[s, 96], [28, 76], [0, 88], [-28, 76], [-s, 96]];
    default: return [[s, 102], [26, 90], [-26, 90], [-s, 102]];
  }
}

const SIDE_END = { none: 0, short: 162, ear: 192, jaw: 226, shoulder: 278, long: 340 } as const;

function Sides({ look }: { look: Look }) {
  const { side } = look.hairStyle;
  if (side === 'none') return null;
  const w = look.face.w;
  const end = SIDE_END[side];
  if (side === 'short') {
    return (
      <>
        <P fill={look.hair} d={c([[-w - 3, 104], [-w + 12, 98], [-w + 8, 146], [-w + 1, 166], [-w - 2, 146]])} />
        <P fill={look.hairShade} d={c([[w + 3, 104], [w - 12, 98], [w - 8, 146], [w - 1, 166], [w + 2, 146]])} />
      </>
    );
  }
  const out = side === 'ear' ? 14 : 16;
  const lock = (s: 1 | -1): Pt[] => c([[s * (w - 12), 96], [s * (w + 6), 92], [s * (w + out), 130], [s * (w + out), end - 14], [s * (w + 2), end], [s * (w - 6), end - 22], [s * (w - 2), 150]]);
  return (<><P fill={look.hair} d={lock(-1)} /><P fill={look.hairShade} d={lock(1)} /></>);
}

function Extras({ look }: { look: Look }) {
  const { hair, hairShade, face } = look;
  const w = face.w;
  switch (look.hairStyle.extra) {
    case 'bunHigh': return (<><P fill={hair} d={oct(200, 52, 28, 22)} /><P fill={hairShade} d={c([[6, 34], [28, 44], [28, 62], [10, 68]])} /></>);
    case 'bunLow': return (<><P fill={hair} d={oct(200 + w - 2, 208, 23, 20)} /><P fill={hairShade} d={c([[w, 196], [w + 22, 204], [w + 16, 226], [w - 4, 226]])} /></>);
    case 'knot': return (<><P fill={hair} d={oct(200, 62, 18, 15)} /><P fill={hairShade} d={c([[2, 49], [17, 57], [15, 72], [2, 74]])} /></>);
    case 'tail': return <P fill={hairShade} d={c([[w - 14, 100], [w + 22, 120], [w + 36, 200], [w + 20, 292], [w + 10, 220], [w - 4, 150]])} />;
    case 'highTail': return (<><P fill={hair} d={c([[0, 58], [w - 6, 34], [w + 38, 82], [w + 42, 176], [w + 18, 130], [w - 8, 84]])} /><P fill={hairShade} d={c([[w - 6, 34], [w + 38, 82], [w + 42, 176], [w + 22, 90]])} /></>);
    case 'braids': return (
      <>
        {([-1, 1] as const).map((s) => Array.from({ length: 7 }, (_, i) => (
          <P key={`${s}${i}`} fill={i % 2 ? hairShade : hair} d={oct(200 + s * (w + 3 + i), 180 + i * 17, 11 - i * 0.5, 11)} />
        )))}
      </>
    );
    case 'locs': return (
      <>
        {([-1, 1] as const).map((s) => [0, 1, 2].map((i) => (
          <P key={`${s}${i}`} fill={i % 2 ? hairShade : hair} d={c([[s * (w - 8 + i * 9), 92 + i * 6], [s * (w + 1 + i * 9), 96 + i * 6], [s * (w + 6 + i * 11), 250 - i * 16], [s * (w - 3 + i * 11), 252 - i * 16]])} />
        )))}
      </>
    );
    default: return null;
  }
}

export function HairBack({ look, covered }: { look: Look; covered: boolean }) {
  const { side, extra, top } = look.hairStyle;
  const w = look.face.w;
  const end = SIDE_END[side];
  const low = extra === 'bunLow' || extra === 'tail' || extra === 'braids' || extra === 'locs';
  return (
    <>
      {end > 200 && <P fill={look.hairShade} d={c([[-w - 6, 96], [-w - 18, end - 18], [-w + 10, end + 6], [w - 10, end + 6], [w + 18, end - 18], [w + 6, 96], [0, 66]])} />}
      {top === 'afro' && look.hairStyle.vol > 24 && !covered && <P fill={look.hairShade} d={oct(200, 118, w + 30, 78)} />}
      {(!covered || low) && <Extras look={look} />}
    </>
  );
}

export function HairFront({ look, covered }: { look: Look; covered: boolean }) {
  const { top, line, extra } = look.hairStyle;
  if (covered) return <Sides look={look} />;
  if (top === 'none') {
    return (
      <>
        <Sides look={look} />
        {line !== 'ring' && <P fill="#fff" opacity={0.2} d={c([[-34, 84], [-10, 78], [-24, 94]])} />}
      </>
    );
  }
  const over = crown(look);
  const under = hairline(look);
  const w = look.face.w;
  return (
    <>
      <Sides look={look} />
      <P fill={look.hair} opacity={top === 'buzz' ? 0.9 : 1} d={c([...over, ...under])} />
      {/* shade facet: the right third of the same shape */}
      <P fill={look.hairShade} d={c([...over.filter(([x]) => x > w * 0.3), ...under.filter(([x]) => x > w * 0.3)])} />
      {line === 'partL' && <P fill={look.hairShade} d={c([[-30, 78], [-24, 86], [-14, 62], [-19, 60]])} />}
      {line === 'partR' && <P fill={look.hairShade} d={c([[30, 78], [24, 86], [14, 62], [19, 60]])} />}
      {extra === 'rows' && [-36, -18, 0, 18, 36].map((x) => <P key={x} fill={look.skinShade} opacity={0.55} d={c([[x * 0.8 - 2, 68], [x * 0.8 + 1, 68], [x + 1, 90], [x - 2, 90]])} />)}
    </>
  );
}
