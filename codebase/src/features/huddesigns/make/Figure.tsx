/** The figure of the game with the proportions of a real person: the same people from the same seeds, redrawn for the new interface. Small eyes under
 *  lids, a nose and a mouth of several sheets, hair in locks, shoulders that fall. Read by make/person.ts, which cuts it from paper. */
import { useId } from 'react';
import { departmentOf, type Department } from '@/features/theatre/DepartmentRegistry';
import { expressionOf, type Expression } from '@/features/theatre/ExpressionResolver';
import { lookOf, type Look } from '@/features/theatre/CharacterRegistry';
import { c, CX, INK, oct, P, pts, sym, type Pt } from '@/features/theatre/faces/geo';
import { HairBack, HairFront } from '@/features/theatre/faces/Hair';
import { Headwear, HeadwearBack, hidesHair, wornBy } from '@/features/theatre/faces/Headwear';
import { poseOf, type Arm, type PropId } from '@/features/theatre/PoseResolver';
import type { ExpressionId, Personality, PoseId } from '@/features/theatre/types';

function faceOutline({ face: s, female }: Look): Pt[] {
  const j = female ? 0.84 : 1;
  const w = female ? s.w - 3 : s.w;
  return sym(c([
    [-s.crown, 74], [-w + 12, 86], [-w, 116], [-w, s.cheekY],
    [-s.jaw * j, s.jawY], [-s.chinW * j * (female ? 0.8 : 1), s.chin - (female ? 4 : 0)],
  ]));
}

/* ---- face features ------------------------------------------------------ */
const mix = (a: string, b: string, k: number) => { const n = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), p = n(a), q = n(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/** A band between two lines over the same x. */
const band = (x0: number, x1: number, up: (u: number) => number, low: (u: number) => number, n = 10): Pt[] => { const at = (i: number) => x0 + ((x1 - x0) * i) / n, u = (i: number) => (i / n) * 2 - 1; return [...Array.from({ length: n + 1 }, (_, i) => [at(i), up(u(i))] as Pt), ...Array.from({ length: n + 1 }, (_, i) => [at(n - i), low(u(n - i))] as Pt)]; };

function Eyes({ look, e }: { look: Look; e: Expression }) {
  const set = look.eyes, deep = mix(look.skinShade, INK, 0.25);
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const x = CX + s * set.gap, y = 153, w = set.w * 0.80, open = Math.min(1.12, 0.35 + 0.65 * e.eye), h = set.h * 0.60 * open * (set.lid === 'mono' ? 0.8 : 1), lo = 2.5 * (1 - (e.squint ?? 0) * 0.5);
        const up = (u: number) => y - h * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u + s * 0.15), 2.3)), 0.8) + u * s * -0.6, down = (u: number) => y + lo * (1 - u * u) + u * s * -0.6;
        const ix = x + e.lookX * 0.7, r = 4.7, round = (R: number, dy = 0): Pt[] => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, px = ix + Math.cos(a) * R, u = (px - x) / w; return [px, Math.max(up(u) + 0.2, Math.min(down(u) - 0.1, y - 0.9 + dy + e.lookY * 0.5 + Math.sin(a) * R))] as Pt; });
        return (
          <g key={s} transform={`rotate(${-s * set.tilt} ${x} ${y})`}>
            <P fill={look.skinShade} opacity={0.55} d={band(x - w - 5, x + w + 5, (u) => y - 4 - 8 * (1 - u * u), (u) => y + 2 + 5.5 * (1 - u * u))} />
            <P fill="#cfc4b1" d={band(x - w, x + w, up, down)} />
            <P fill={mix(look.eye, INK, 0.45)} d={round(r)} />
            <P fill="#120d0b" d={round(2.2)} />
            <P fill="#e9e2d4" d={[[ix - 2.6, y - 2.6], [ix - 1.3, y - 3.0], [ix - 1.1, y - 1.7], [ix - 2.4, y - 1.4]]} />
            <P fill={look.skinShade} d={band(x - w - 1.5, x + w + 1.5, (u) => down(u) + 2.6 - 1.6 * u * u, (u) => down(u) + 0.2)} />
            <P fill={mix(look.skin, look.skinShade, 0.45)} d={band(x - w - 2, x + w + 2, (u) => up(u) - (set.lid === 'hooded' ? 6.5 : 5) * (1 - 0.7 * u * u), (u) => up(u) + 0.5)} />
            <P fill={mix(INK, look.hair, 0.4)} d={band(x - w - 0.8, x + w + 0.8, (u) => up(u) - (look.female ? 1.5 : 0.7), (u) => up(u) + 0.9)} />
            {look.female && <P fill={INK} d={[[x + s * (w - 2), y - 2], [x + s * (w + 4), y - h - 1.5], [x + s * (w + 0.5), y + 0.6]]} />}
            <P fill={deep} opacity={0.7} d={band(x - w * 0.9, x + w * 0.95, (u) => up(u) - 6.6 + 3 * u * u, (u) => up(u) - 5.5 + 3 * u * u)} />
          </g>
        );
      })}
    </g>
  );
}

function Brows({ look, e }: { look: Look; e: Expression }) {
  const color = look.hairStyle.top === 'none' ? look.hairShade : look.hair, { thick, arch, tilt, len } = look.brows, t = 2.2 + thick * 0.30;
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const skew = s === 1 ? (e.browSkew ?? 0) * 0.45 : 0, a = 139.5 + e.browIn * 0.42 + skew + tilt * 0.4, b = 140 + e.browOut * 0.42 + skew - tilt * 0.4, L = len * 0.92, n = 9;
        const mid = (u: number) => a + (b - a) * u - (2.5 + arch * 0.6) * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.86), half = (u: number) => t * (0.62 + 0.5 * Math.sin(Math.min(1, u * 1.5 + 0.15) * Math.PI * 0.5)) * (1 - 0.86 * Math.pow(u, 2.4)) * 0.5;
        const up: Pt[] = Array.from({ length: n + 1 }, (_, i) => [CX + s * (10 + (L * i) / n), mid(i / n) - half(i / n)]), low: Pt[] = Array.from({ length: n + 1 }, (_, i) => [CX + s * (10 + (L * (n - i)) / n), mid((n - i) / n) + half((n - i) / n)]);
        return <P key={s} fill={color} d={[...up, ...low]} />;
      })}
    </g>
  );
}

function Mouth({ look, e }: { look: Look; e: Expression }) {
  const y = 215, { w, full, corner } = look.mouth, W = 17.5 * w * (look.female ? 0.92 : 1), F = full * (look.female ? 1.25 : 1), base = mix(look.skinShade, look.female ? '#a8403f' : '#8a4238', look.female ? 0.6 : 0.42), dark = mix(base, INK, 0.72);
  const bend = { flat: 0, smile: -3.2, grin: -4.2, frown: 2.8, open: 0.4, grit: 1.4, o: 0, smirk: -1.6 }[e.mouth] + corner * 0.3, gap = { flat: 0.55, smile: 0.7, grin: 2.6, frown: 0.6, open: 3.6, grit: 2.2, o: 4.2, smirk: 0.7 }[e.mouth], one = e.mouth === 'smirk' ? 2.4 : 0;
  const line = (u: number) => y + bend * u * u - one * Math.max(0, u) * Math.abs(u), up = (u: number) => line(u) - gap * (1 - u * u);
  return (
    <g>
      <P fill={mix(base, INK, 0.16)} d={band(CX - W, CX + W, (u) => up(u) - 4.6 * F * Math.pow(1 - Math.abs(u), 0.75) + 1.5 * Math.exp(-u * u * 40) * F, (u) => up(u) + 0.4, 14)} />
      <P fill={mix(base, look.skin, 0.25)} d={band(CX - W * 0.88, CX + W * 0.88, (u) => line(u * 0.88) + gap * (1 - u * u) - 0.3, (u) => line(u * 0.88) + gap * (1 - u * u) + 6.2 * F * Math.pow(1 - u * u, 0.7), 12)} />
      <P fill={dark} d={band(CX - W - 1, CX + W + 1, (u) => up(u) - 0.3, (u) => line(u) + gap * (1 - u * u) + 0.4, 14)} />
      {gap > 2 && <P fill="#d8cdb8" d={band(CX - W * 0.72, CX + W * 0.72, (u) => up(u * 0.72) + 0.2, (u) => up(u * 0.72) + Math.min(2.6, gap) * (1 - u * u * 0.5), 10)} />}
      <P fill={look.skinShade} opacity={0.8} d={band(CX - 11, CX + 11, (u) => y + 11.5 + 1.4 * u * u, (u) => y + 14.6 - 2 * u * u, 8)} />
    </g>
  );
}

function Nose({ look }: { look: Look }) {
  const { w, tip } = look.nose, t = tip - 1, W = Math.min(14, w + 2.5), s = look.skinShade, light = mix(look.skin, '#fff1dc', 0.13), dark = mix(s, INK, 0.62);
  return (
    <g>
      <P fill={s} opacity={0.8} d={c([[2, 141], [5, 146], [6.5, 158], [8, 170], [W - 1, t - 9], [W + 1, t - 3], [W - 1, t + 2], [4, t + 1]])} />
      <P fill={light} d={c([[-3.6, 146], [2.4, 146], [3.2, 160], [4, 172], [5.6, t - 8], [4.6, t - 2.5], [0, t - 0.8], [-4.6, t - 2.5], [-5.6, t - 8], [-4.4, t - 14], [-4, 160]])} />
      <P fill={mix(look.skin, s, 0.35)} d={c([[-5.4, t - 8], [-W + 1.6, t - 7], [-W, t - 2.4], [-W + 2, t + 1.4], [-6, t]])} />
      <P fill={dark} d={c([[-W + 2.4, t + 0.4], [-7, t - 0.8], [-3, t + 1.2], [-4.2, t + 2.8], [-W + 4, t + 2.4]])} />
      <P fill={dark} d={c([[W - 2.4, t + 0.4], [7, t - 0.8], [3, t + 1.2], [4.2, t + 2.8], [W - 4, t + 2.4]])} />
      <P fill={s} opacity={0.35} d={c([[-1.6, t + 6], [1.6, t + 6], [2.2, 205], [-2.2, 205]])} />
    </g>
  );
}

function FacialHair({ look }: { look: Look }) {
  const { beard, face, hair, hairShade } = look;
  const w = face.w, chin = face.chin;
  switch (beard) {
    case 'stubble': return <P fill={hairShade} opacity={0.16} d={c([[-w + 3, 184], [-w + 12, 196], [-28, 203], [-12, 200], [0, 199], [12, 200], [28, 203], [w - 12, 196], [w - 3, 184], [face.jaw - 1, face.jawY], [face.chinW - 1, chin - 1], [-face.chinW + 1, chin - 1], [-face.jaw + 1, face.jawY]])} />;
    case 'short': case 'full': case 'long': {
      const drop = beard === 'long' ? 62 : beard === 'full' ? 20 : 5;
      return (
        <>
          <P fill={hair} d={c([[-w, 168], [-w + 14, 196], [-20, 200], [0, 196], [20, 200], [w - 14, 196], [w, 168], [face.jaw + 6, face.jawY + 6], [face.chinW + 6, chin + drop * 0.7], [0, chin + drop], [-face.chinW - 6, chin + drop * 0.7], [-face.jaw - 6, face.jawY + 6]])} />
          <P fill={hairShade} d={c([[w, 168], [face.jaw + 6, face.jawY + 6], [face.chinW + 6, chin + drop * 0.7], [0, chin + drop], [12, 236], [w - 14, 196]])} />
          <P fill={look.skin} d={c([[-18, 206], [18, 206], [14, 224], [-14, 224]])} />
        </>
      );
    }
    case 'goatee': return <P fill={hair} d={c([[-14, 228], [14, 228], [face.chinW + 3, chin], [0, chin + 14], [-face.chinW - 3, chin]])} />;
    case 'circle': return (<><P fill={hair} d={c([[-26, 206], [-14, 198], [14, 198], [26, 206], [22, chin - 4], [0, chin + 6], [-22, chin - 4]])} /><P fill={look.skin} d={c([[-19, 207], [19, 207], [14, 224], [-14, 224]])} /></>);
    case 'chinstrap': return <P fill={hair} d={c([[-w, 160], [-face.jaw + 4, face.jawY - 2], [-face.chinW, chin - 8], [face.chinW, chin - 8], [face.jaw - 4, face.jawY - 2], [w, 160], [face.jaw + 3, face.jawY + 6], [face.chinW + 3, chin + 4], [-face.chinW - 3, chin + 4], [-face.jaw - 3, face.jawY + 6]])} />;
    case 'soulpatch': return <P fill={hair} d={c([[-7, 224], [7, 224], [0, 238]])} />;
    default: return null;
  }
}

function Moustache({ look }: { look: Look }) {
  const shapes: Record<Exclude<Look['moustache'], 'none'>, Pt[]> = {
    chevron: [[-30, 210], [-12, 196], [0, 201], [12, 196], [30, 210], [10, 207], [0, 209], [-10, 207]],
    pencil: [[-22, 206], [0, 202], [22, 206], [0, 207]],
    handlebar: [[-38, 196], [-30, 208], [-10, 197], [0, 201], [10, 197], [30, 208], [38, 196], [32, 214], [8, 208], [0, 209], [-8, 208], [-32, 214]],
    walrus: [[-30, 218], [-20, 198], [0, 196], [20, 198], [30, 218], [12, 212], [0, 215], [-12, 212]],
    thin: [[-18, 208], [-3, 201], [0, 204], [3, 201], [18, 208], [0, 207]],
    horseshoe: [[-28, 232], [-24, 202], [0, 198], [24, 202], [28, 232], [19, 232], [18, 207], [0, 208], [-18, 207], [-19, 232]],
  };
  return look.moustache === 'none' ? null : <P fill={look.hair} d={c(shapes[look.moustache].map(([x, y]) => [x * 0.86, 206 + (y - 206) * 0.8] as Pt))} />;
}

function Glasses({ look }: { look: Look }) {
  const kind = look.glasses;
  if (kind === 'none') return null;
  const x = look.eyes.gap;
  const lens = (s: 1 | -1): Pt[] => {
    const m = (l: Pt[]) => l.map(([dx, y]) => [CX + s * (x + dx), y] as Pt);
    if (kind === 'round') return oct(CX + s * x, 154, 16, 15);
    if (kind === 'small') return oct(CX + s * x, 157, 12, 10);
    if (kind === 'halfRim') return m([[-16, 156], [16, 156], [11, 168], [-11, 168]]);
    if (kind === 'aviator') return m([[-17, 141], [18, 140], [17, 162], [5, 172], [-12, 166]]);
    if (kind === 'square' || kind === 'browline') return m([[-17, 141], [17, 141], [16, 166], [-16, 166]]);
    return m([[-17, 141], [15, 140], [18, 157], [10, 167], [-12, 166], [-18, 154]]);
  };
  return (
    <g fill="none" stroke={INK} strokeWidth={kind === 'aviator' || kind === 'small' ? 2.2 : 3.2} strokeLinejoin="miter">
      {([-1, 1] as const).map((s) => <polygon key={s} points={pts(lens(s))} />)}
      {kind === 'browline' && ([-1, 1] as const).map((s) => <P key={s} fill={INK} d={[[CX + s * (x - 18), 138], [CX + s * (x + 18), 138], [CX + s * (x + 17), 146], [CX + s * (x - 17), 146]]} />)}
      <path d={`M${CX - x + 16} 150L${CX} 146L${CX + x - 16} 150M${CX - x - 16} 147L${CX - 62} 152M${CX + x + 16} 147L${CX + 62} 152`} />
    </g>
  );
}

function Marks({ look }: { look: Look }) {
  const mark = look.skin < '#9' ? '#d29a82' : '#a4604c';
  switch (look.scar) {
    case 'brow': return <P fill={mark} d={c([[-34, 124], [-30, 123], [-24, 147], [-27, 148]])} />;
    case 'cheek': return <P fill={mark} d={c([[-44, 170], [-41, 168], [-28, 196], [-31, 197]])} />;
    case 'chin': return <P fill={mark} d={c([[-8, 232], [-5, 230], [2, 240], [-1, 241]])} />;
    case 'lip': return <P fill={mark} d={c([[9, 200], [12, 200], [16, 213], [13, 213]])} />;
    case 'mole': return <P fill="#4a2c20" d={oct(CX + 34, 196, 3)} />;
    default: return null;
  }
}

function Locks({ look }: { look: Look }) {
  const { top, vol } = look.hairStyle, w = look.face.w; if (top === 'none' || top === 'buzz' || top === 'afro' || top === 'curls' || top === 'spikes') return null;
  const y = 74 - vol, n = 19, lean = look.hairStyle.line === 'partR' ? -1 : 1;
  return (<g>{Array.from({ length: n }, (_, i) => { const u = (i / (n - 1)) * 2 - 1, x = u * (w - 5), top0 = y + 5 + (74 - y + 22) * Math.pow(Math.abs(u), 2.8), low = 90 + 11 * u * u + ((i * 7) % 5) * 1.6, bend = lean * 15 * (1 - u * u), W = 3.6; const at = (k: number, d: number): Pt => [CX + x * (1 - 0.06 * k) + bend * k * k + d * (k < 0.25 ? 0.25 + k * 3 : 1), low + (top0 - low) * k]; const ks = [0, 0.12, 0.25, 0.4, 0.6, 0.8, 1], up = ks.map((k) => at(k, -W)), down = [...ks].reverse().map((k) => at(k, W)); return <P key={i} fill={mix(look.hair, '#a08468', [0.03, 0.10, 0.05, 0.13, 0.0][i % 5] * (1 - u * 0.5))} d={[...up, ...down]} />; })}</g>);
}

/** A service cap, of the shape they really have. */
function Cap({ dept, police, rank }: { dept: Department; police: boolean; rank: number }) {
  const crown: Pt[] = [[-57, 100], [-68, 86], [-83, 69], [-83, 60], [-72, 50], [-45, 40], [-15, 34], [20, 34], [48, 39], [73, 49], [84, 60], [83, 69], [68, 86], [57, 100]], trim = police ? dept.metal : '#b08a3c';
  return (
    <g>
      <P fill={dept.coat} d={c(crown)} />
      <P fill={dept.coatShade} d={c([[30, 100], [44, 84], [52, 66], [84, 62], [83, 69], [68, 86], [57, 100]])} />
      <P fill={mix(dept.coatLight, dept.coat, 0.35)} d={c([[-82, 60], [-72, 50], [-45, 40], [-15, 34], [20, 34], [48, 39], [73, 49], [84, 60], [58, 65], [28, 62], [0, 59], [-28, 61], [-58, 65]])} />
      <P fill={police ? mix(dept.coatShade, INK, 0.45) : mix(dept.accent, INK, 0.12)} d={band(CX - 58, CX + 58, (u) => 91 + 3 * u * u, (u) => 113 - 3 * u * u)} />
      <P fill={INK} d={band(CX - 62, CX + 62, (u) => 110 - 3 * u * u, (u) => 110 + 19 * Math.pow(1 - u * u, 0.62), 16)} />
      <P fill="#6d6a66" opacity={0.7} d={band(CX - 50, CX + 6, (u) => 119 - 5 * u * u + u * 3, (u) => 120.6 - 5 * u * u + u * 3)} />
      <P fill={trim} d={band(CX - 59, CX + 59, (u) => 108.4 - 3 * u * u, (u) => 111.6 - 3 * u * u)} />
      {rank >= 3 && <P fill={trim} d={band(CX - 46, CX + 46, (u) => 124.6 - 9 * u * u, (u) => 126.6 - 9 * u * u)} />}
      <P fill={trim} d={c([[-9, 88], [-11, 80], [-7, 72], [0, 69], [7, 72], [11, 80], [9, 88], [0, 95]])} />
      <P fill={police ? dept.coatShade : mix(dept.accent, INK, 0.2)} d={c([[0, 74], [2, 79], [6, 80], [3, 83.5], [4, 88], [0, 85.5], [-4, 88], [-3, 83.5], [-6, 80], [-2, 79]])} />
    </g>
  );
}

function Head({ look, e, dept, rank }: { look: Look; e: Expression; dept: Department; rank: number }) {
  const clip = useId();
  const face = faceOutline(look);
  const { chin, w } = look.face;
  const worn = wornBy(look, dept);
  const covered = worn !== 'none';
  const hidden = hidesHair(worn) || worn === 'turban';
  return (
    <g className="pt-head" style={{ transformOrigin: `${CX}px 250px`, transform: `translateY(${e.dy}px) rotate(${e.tilt}deg)` }}>
      <HeadwearBack worn={worn} dept={dept} look={look} />
      {!hidden && <HairBack look={look} covered={covered} />}
      {!hidesHair(worn) && ([-1, 1] as const).map((s) => (
        <g key={s}>
          <P fill={s < 0 ? look.skin : look.skinShade} d={c([[s * (w - 4), 150], [s * (w + 12), 144], [s * (w + 14), 164], [s * (w + 6), 188], [s * (w - 4), 184]])} />
          <P fill={look.skinShade} d={c([[s * (w + 1), 156], [s * (w + 8), 154], [s * (w + 6), 172]])} />
          {look.female && look.build % 2 === 0 && <P fill={dept.metal} d={oct(CX + s * (w + 5), 193, 4)} />}
        </g>
      ))}
      <clipPath id={clip}><polygon points={pts(face)} /></clipPath>
      <P fill={look.skin} d={face} />
      <g clipPath={`url(#${clip})`}>
        {/* shade: right cheek and jaw */}
        <P fill={look.skinShade} d={c([[w - 9, 60], [w + 34, 60], [w + 34, 280], [2, 280], [10, chin - 5], [20, chin - 12], [w - 25, 216], [w - 21, 200], [w - 13, 184], [w - 6, 168], [w - 7, 140], [w - 13, 112]])} />
        <P fill={mix(look.skin, look.skinShade, 0.5)} d={c([[-w - 20, 176], [-w + 3, 178], [-w + 14, 192], [-w + 21, 208], [-22, chin - 9], [-8, chin - 3], [0, chin + 30], [-w - 20, chin + 30]])} />
        {covered && <P fill={INK} opacity={0.16} d={c([[-80, 100], [80, 100], [80, 138], [-80, 133]])} />}
      </g>
      {look.lines > 0 && (
        <g fill={look.skinShade}>
          <P fill={look.skinShade} d={c([[-15, 189], [-14, 190], [-21, 200], [-25.5, 214], [-27.5, 213], [-23, 199]])} />
          <P fill={look.skinShade} d={c([[15, 189], [14, 190], [21, 200], [25.5, 214], [27.5, 213], [23, 199]])} />
          {look.lines > 1 && <><P fill={look.skinShade} d={band(CX - 35, CX - 16, (u) => 167 - 2 * u * u, (u) => 168.6 - 3 * u * u)} /><P fill={look.skinShade} d={band(CX + 16, CX + 35, (u) => 167 - 2 * u * u, (u) => 168.6 - 3 * u * u)} /></>}
          {look.lines > 2 && !covered && <><rect x={CX - 22} y={106} width={44} height={1.3} /><rect x={CX - 14} y={115} width={28} height={1.3} /></>}
        </g>
      )}
      <FacialHair look={look} />
      <Eyes look={look} e={e} />
      <Brows look={look} e={e} />
      <Nose look={look} />
      <Mouth look={look} e={e} />
      <Moustache look={look} />
      <Marks look={look} />
      <Glasses look={look} />
      {!hidden && <HairFront look={look} covered={covered} />}
      {!hidden && !covered && <Locks look={look} />}
      {worn === 'peaked' || worn === 'police' ? <Cap dept={dept} police={worn === 'police'} rank={rank} /> : <Headwear worn={worn} dept={dept} look={look} rank={rank} />}
    </g>
  );
}

/* ---- torso -------------------------------------------------------------- */
function Torso({ dept: d, rank, W, look }: { dept: Department; rank: number; W: number; look: Look }) {
  const waist = look.female ? 14 : 0;
  const body = sym([[CX - 34, 262], [CX - 78, 274], [CX - W, 302], [CX - W - 8, 344], [CX - W + 22 + waist, 396], [CX - W + 30 + waist / 2, 490]]);
  const shade: Pt[] = [[CX + 34, 262], [CX + 78, 274], [CX + W, 302], [CX + W + 8, 344], [CX + W - 22, 370], [CX + W - 30, 490], [CX + 46, 490], [CX + 66, 380], [CX + 58, 300]];
  const lapel = (s: 1 | -1, fill: string, depth: number) => (
    <P fill={fill} d={[[CX + s * 30, 256], [CX + s * 62, 270], [CX + s * 52, 300], [CX + s * 66, 308], [CX, depth], [CX + s * 16, 302]]} />
  );
  const vee = <P fill={d.shirt} d={[[CX - 30, 256], [CX + 30, 256], [CX, 356]]} />;
  const tie = (fill: string) => (
    <>
      <P fill={fill} d={[[CX - 10, 268], [CX + 10, 268], [CX + 6, 284], [CX - 6, 284]]} />
      <P fill={fill} d={[[CX - 6, 284], [CX + 6, 284], [CX + 12, 340], [CX, 358], [CX - 12, 340]]} />
    </>
  );
  const collar = (
    <>
      <P fill={d.shirt} d={[[CX - 32, 250], [CX - 2, 272], [CX - 20, 290], [CX - 40, 262]]} />
      <P fill={d.shirt} d={[[CX + 32, 250], [CX + 2, 272], [CX + 20, 290], [CX + 40, 262]]} />
    </>
  );
  const buttons = (y0: number, n: number) => Array.from({ length: n }, (_, i) => {
    const y = y0 + i * 34;
    return <P key={i} fill={d.metal} d={[[CX, y - 6], [CX + 6, y], [CX, y + 6], [CX - 6, y]]} />;
  });
  const military = d.outfit === 'uniform' || d.outfit === 'police';
  const dress = military ? null : look.dress;

  return (
    <g>
      <P fill={d.coat} d={body} />
      <P fill={d.coatShade} d={shade} />
      <P fill={d.coatLight} d={[[CX - 78, 274], [CX - W, 302], [CX - W + 8, 312], [CX - 70, 290], [CX - 40, 268]]} />

      {military && (
        <g>
          {vee}
          {tie(d.outfit === 'police' ? d.coatShade : '#4c4a32')}
          {collar}
          {lapel(-1, d.coatLight, 362)}
          {lapel(1, d.coatShade, 362)}
          {([-1, 1] as const).map((s) => <P key={s} fill={d.outfit === 'police' ? d.metal : d.accent} d={[[CX + s * 36, 268], [CX + s * 52, 274], [CX + s * 40, 300], [CX + s * 28, 294]]} />)}
          {buttons(384, 3)}
          {/* epaulettes: the rank is read here */}
          {([-1, 1] as const).map((s) => (
            <g key={s}>
              <P fill={s < 0 ? d.accent : mix(d.accent, INK, 0.28)} d={[[CX + s * 66, 271], [CX + s * (W + 6), 298], [CX + s * (W - 2), 322], [CX + s * 60, 291]]} />
              {rank >= 3 && <P fill={d.metal} d={[[CX + s * (W + 6), 298], [CX + s * (W - 2), 322], [CX + s * (W - 14), 318], [CX + s * (W - 6), 294]]} />}
              {Array.from({ length: Math.min(rank, 3) }, (_, i) => {
                const x = CX + s * (76 + i * 13), y = 284 + i * 5.6;
                return <P key={i} fill={d.metal} d={[[x, y - 6], [x + 2, y - 2], [x + 6, y], [x + 2, y + 2], [x, y + 6], [x - 2, y + 2], [x - 6, y], [x - 2, y - 2]]} />;
              })}
            </g>
          ))}
          {/* ribbon bars and medals */}
          {Array.from({ length: rank * 3 }, (_, i) => {
            const x = CX + 46 + (i % 3) * 19, y = 342 + Math.floor(i / 3) * 10;
            const c = ['#9a3f34', '#3d6a8a', '#d8ac48', '#e8e1cc', '#4d7a52'][(i * 3 + rank) % 5];
            return <g key={i}><rect x={x} y={y} width={17} height={8} fill={c} /><rect x={x + 6.5} y={y} width={4} height={8} fill={INK} opacity={0.25} /></g>;
          })}
          {rank >= 3 && [0, 1].map((i) => (
            <g key={i}>
              <P fill={d.accent} d={[[CX - 88 + i * 26, 344], [CX - 76 + i * 26, 344], [CX - 76 + i * 26, 366], [CX - 82 + i * 26, 362], [CX - 88 + i * 26, 366]]} />
              <P fill={d.metal} d={[[CX - 82 + i * 26, 364], [CX - 72 + i * 26, 374], [CX - 82 + i * 26, 386], [CX - 92 + i * 26, 374]]} />
            </g>
          ))}
          {rank >= 4 && <path d={`M${CX - W + 14} 312L${CX - 96} 366L${CX - 68} 374L${CX - 36} 330M${CX - W + 20} 326L${CX - 100} 392L${CX - 66} 400L${CX - 30} 344`} fill="none" stroke={d.metal} strokeWidth={5} strokeLinejoin="bevel" />}
        </g>
      )}

      {dress && <RegionalDress kind={dress} d={d} W={W} />}
      {!dress && (d.outfit === 'suit' || d.outfit === 'sash') && (
        <g>
          {vee}
          {look.female ? <path d={`M${CX - 20} 274L${CX} 306L${CX + 20} 274`} fill="none" stroke={d.metal} strokeWidth={3} /> : <>{tie(d.accent)}{collar}</>}
          {lapel(-1, d.coatLight, 398)}{lapel(1, d.coatShade, 398)}
          {buttons(420, 1)}
          <P fill={d.shirt} d={[[CX + 58, 352], [CX + 90, 348], [CX + 88, 356], [CX + 74, 352], [CX + 60, 360]]} />
          {d.outfit === 'sash' ? (
            <g>
              <P fill={d.accent} d={[[CX - W + 14, 300], [CX - W + 56, 286], [CX + 96, 490], [CX + 44, 490]]} />
              <P fill={d.metal} d={[[CX - 70, 368], [CX - 62, 386], [CX - 44, 392], [CX - 62, 398], [CX - 70, 416], [CX - 78, 398], [CX - 96, 392], [CX - 78, 386]]} />
              <P fill="#f2ecdd" d={[[CX - 70, 382], [CX - 60, 392], [CX - 70, 402], [CX - 80, 392]]} />
            </g>
          ) : (
            <P fill={d.metal} d={[[CX - 54, 318], [CX - 46, 326], [CX - 54, 334], [CX - 62, 326]]} />
          )}
        </g>
      )}

      {!dress && d.outfit === 'waistcoat' && (
        <g>
          <P fill={d.shirt} d={sym([[CX - 34, 262], [CX - 72, 280], [CX - 60, 490]])} />
          <P fill={d.coat} d={[[CX - 62, 278], [CX - 34, 268], [CX, 372], [CX + 34, 268], [CX + 62, 278], [CX + 70, 490], [CX - 70, 490]]} />
          <P fill={d.coatShade} d={[[CX, 372], [CX + 34, 268], [CX + 62, 278], [CX + 70, 490], [CX, 490]]} />
          {tie(d.accent)}{collar}
          {buttons(390, 3)}
          <path d={`M${CX + 4} 420L${CX + 24} 438L${CX + 42} 436L${CX + 58} 416`} fill="none" stroke={d.metal} strokeWidth={3.5} />
        </g>
      )}

      {!dress && d.outfit === 'trench' && (
        <g>
          {vee}{tie(d.accent)}
          <P fill={d.coatLight} d={[[CX - 34, 236], [CX - 80, 262], [CX - 58, 318], [CX - 82, 322], [CX - 4, 404], [CX - 16, 292]]} />
          <P fill={d.coat} d={[[CX + 34, 236], [CX + 80, 262], [CX + 58, 318], [CX + 82, 322], [CX + 4, 404], [CX + 16, 292]]} />
          <P fill={d.coatShade} d={[[CX - W + 26, 432], [CX + W - 26, 432], [CX + W - 28, 456], [CX - W + 28, 456]]} />
          <P fill={d.metal} d={[[CX - 16, 430], [CX + 16, 430], [CX + 16, 458], [CX - 16, 458]]} />
          <P fill={d.coatShade} d={[[CX - 9, 437], [CX + 9, 437], [CX + 9, 451], [CX - 9, 451]]} />
          {buttons(398, 1)}
        </g>
      )}

      {!dress && d.outfit === 'civilian' && (
        <g>
          <P fill={d.shirt} d={[[CX - 36, 258], [CX + 36, 258], [CX, 340]]} />
          {collar}
          {lapel(-1, d.coatLight, 440)}{lapel(1, d.coatShade, 440)}
          <P fill={d.accent} d={[[CX - 30, 252], [CX + 30, 252], [CX + 8, 298], [CX + 24, 392], [CX, 404], [CX - 4, 300]]} />
        </g>
      )}
    </g>
  );
}

/** Regional dress for civil offices; the office still shows in the colours. */
function RegionalDress({ kind, d, W }: { kind: NonNullable<Look['dress']>; d: Department; W: number }) {
  if (kind === 'thobe') {
    return (
      <g>
        <P fill="#f1ede2" d={sym(c([[-34, 260], [-74, 280], [-70, 490]]))} />
        <P fill="#d9d4c6" d={c([[0, 262], [34, 260], [74, 280], [70, 490], [8, 490]])} />
        {/* the cloak over the shoulders, edged */}
        {([-1, 1] as const).map((s) => (
          <g key={s}>
            <P fill={s < 0 ? d.coatLight : d.coatShade} d={c([[s * 46, 266], [s * 78, 274], [s * W, 302], [s * (W + 8), 344], [s * (W - 20), 490], [s * 52, 490]])} />
            <P fill={d.metal} d={c([[s * 44, 266], [s * 52, 268], [s * 60, 490], [s * 50, 490]])} />
          </g>
        ))}
      </g>
    );
  }
  if (kind === 'nehru') {
    return (
      <g>
        <P fill={d.shirt} d={c([[-30, 244], [-2, 254], [-4, 276], [-32, 266]])} />
        <P fill={d.shirt} d={c([[30, 244], [2, 254], [4, 276], [32, 266]])} />
        <P fill={d.coatShade} d={c([[-4, 272], [4, 272], [4, 490], [-4, 490]])} />
        {[298, 334, 370, 406].map((y) => <P key={y} fill={d.metal} d={oct(CX, y, 5)} />)}
        <P fill={d.accent} d={c([[52, 340], [84, 336], [82, 346], [68, 341], [54, 350]])} />
      </g>
    );
  }
  return (
    <g>
      {/* wide robe with an embroidered neckline */}
      <P fill={d.coatLight} d={sym(c([[-36, 260], [-92, 272], [-W - 30, 330], [-W - 24, 490]]))} />
      <P fill={d.coatShade} d={c([[40, 262], [92, 272], [W + 30, 330], [W + 24, 490], [70, 490]])} />
      <P fill={d.metal} d={c([[-44, 258], [-26, 254], [0, 318], [26, 254], [44, 258], [30, 342], [0, 372], [-30, 342]])} />
      <P fill={d.accent} d={c([[-28, 262], [0, 326], [28, 262], [18, 334], [0, 354], [-18, 334]])} />
    </g>
  );
}

/* ---- arms, hands, props -------------------------------------------------- */
function quad(a: Pt, b: Pt, wa: number, wb: number): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  return [[a[0] + nx * wa, a[1] + ny * wa], [b[0] + nx * wb, b[1] + ny * wb], [b[0] - nx * wb, b[1] - ny * wb], [a[0] - nx * wa, a[1] - ny * wa]];
}
function Limb({ s, arm, dept, side }: { s: Pt; arm: Arm; dept: Department; side: -1 | 1 }) {
  const { elbow: e, wrist: w } = arm, S: Pt = [s[0] + side * 1, s[1] + 10], rolled = dept.outfit === 'waistcoat', sleeve = rolled ? dept.shirt : mix(dept.coat, side < 0 ? dept.coatLight : dept.coatShade, 0.3), shade = rolled ? '#cfc4a8' : mix(dept.coat, dept.coatShade, side < 0 ? 0.65 : 1);
  const lerp = (a: Pt, b: Pt, k: number): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], A = lerp(S, e, 0.66), B = lerp(e, w, 0.34), path: Pt[] = [], wide: number[] = [];
  for (let i = 0; i <= 4; i++) { path.push(lerp(S, A, i / 4)); wide.push(26.5 - i * 0.9); } for (let i = 1; i <= 6; i++) { const t = i / 6, p = lerp(lerp(A, e, t), lerp(e, B, t), t); path.push(p); wide.push(22.9 - i * 0.55 + Math.sin(t * Math.PI) * 1.2); } for (let i = 1; i <= 4; i++) { path.push(lerp(B, w, i / 4)); wide.push(19.6 - i * 1.05); }
  const nor = path.map((_, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as Pt; }), off = (i: number, k: number): Pt => [path[i][0] + nor[i][0] * wide[i] * k, path[i][1] + nor[i][1] * wide[i] * k];
  const a0 = Math.atan2(nor[0][1], nor[0][0]), cap = Array.from({ length: 9 }, (_, i) => { const a = a0 + Math.PI - ((i + 1) / 10) * Math.PI; return [S[0] + Math.cos(a) * wide[0], S[1] + Math.sin(a) * wide[0]] as Pt; }), all = path.map((_, i) => i), low = nor[3][0] + nor[3][1] > 0 ? 1 : -1;
  const cuff = (from: number, to: number, r: number) => quad(lerp(e, w, from), lerp(e, w, to), r, r - 0.6);
  return (
    <g>
      <P fill={sleeve} d={[...all.map((i) => off(i, 1)), ...[...all].reverse().map((i) => off(i, -1)), ...cap]} />
      <P fill={shade} d={[...all.map((i) => off(i, low)), ...[...all].reverse().map((i) => off(i, low * (0.16 + 0.07 * Math.sin(i * 0.9))))]} />
      {[6, 8, 9].map((i, k) => <P key={i} fill={mix(shade, INK, 0.28)} d={[off(i, -low * 0.95), off(i, -low * (0.2 - k * 0.12)), off(i + 1, -low * 0.9)]} />)}
      <P fill={rolled ? dept.coat : mix(dept.coatShade, dept.coat, 0.4)} d={cuff(0.86, 1, 16.6)} />
      {(dept.outfit === 'uniform' || dept.outfit === 'police') && <P fill={dept.outfit === 'police' ? dept.metal : '#b08a3c'} d={cuff(0.88, 0.92, 16.9)} />}
    </g>
  );
}

/** Hands are drawn pointing along +x from the wrist, then turned. Angled, four
 *  fingers implied by the cuts, a separate thumb. */
function Hand({ arm, look, flip }: { arm: Arm; look: Look; flip: boolean }) {
  const { wrist: w, elbow: e } = arm;
  const angle = arm.angle ?? (Math.atan2(w[1] - e[1], w[0] - e[0]) * 180) / Math.PI;
  const m = flip ? -1 : 1;
  const at = (l: Pt[]): Pt[] => l.map(([x, y]) => [x, y * m]);
  const s = look.skin, sh = look.skinShade;
  return (
    <g transform={`translate(${w[0]} ${w[1]}) rotate(${angle})`}>
      {arm.hand === 'open' && (<>
        <P fill={s} d={at([[-2, -15], [24, -19], [30, -16], [52, -20], [54, -12], [34, -8], [56, -5], [56, 3], [34, 3], [52, 10], [49, 17], [26, 16], [-2, 14]])} />
        <P fill={s} d={at([[6, -14], [20, -34], [28, -32], [22, -12]])} />
        <P fill={sh} d={at([[-2, 2], [26, 8], [52, 10], [49, 17], [26, 16], [-2, 14]])} />
      </>)}
      {arm.hand === 'point' && (<>
        <P fill={s} d={at([[-2, -15], [28, -18], [34, -10], [68, -10], [68, 1], [34, 1], [32, 16], [-2, 14]])} />
        <P fill={sh} d={at([[8, 1], [34, 1], [32, 16], [-2, 14]])} />
        <P fill={s} d={at([[4, -13], [24, -12], [32, 0], [22, 4], [14, -5]])} />
        <P fill={s} d={at([[20, 5], [32, 5], [31, 10], [20, 10]])} />
      </>)}
      {arm.hand === 'fist' && (<>
        <P fill={s} d={at([[-2, -15], [22, -18], [34, -10], [34, 10], [24, 18], [-2, 14]])} />
        <P fill={sh} d={at([[-2, 4], [34, 0], [34, 10], [24, 18], [-2, 14]])} />
        <P fill={s} d={at([[8, -14], [30, -4], [26, 4], [10, -2]])} />
      </>)}
      {arm.hand === 'grip' && (<>
        <P fill={s} d={at([[-2, -15], [20, -17], [28, -12], [28, 14], [18, 18], [-2, 14]])} />
        <P fill={s} d={at([[20, -14], [40, -12], [40, -5], [22, -4]])} />
        <P fill={sh} d={at([[20, -3], [38, -2], [38, 5], [22, 6]])} />
        <P fill={s} d={at([[20, 7], [35, 8], [35, 15], [20, 16]])} />
      </>)}
    </g>
  );
}

function Prop({ id, dept }: { id: PropId; dept: Department }) {
  if (id === 'map') {
    return (
      <g transform="translate(0 18)">
        <P fill="#000" opacity={0.25} d={[[102, 350], [170, 364], [238, 348], [310, 362], [320, 456], [242, 442], [174, 458], [92, 444]]} />
        <P fill="#e6d8b0" d={[[96, 344], [164, 358], [232, 342], [304, 356], [314, 450], [236, 436], [168, 452], [86, 438]]} />
        <P fill="#cdbd90" d={[[164, 358], [232, 342], [236, 436], [168, 452]]} />
        <P fill="#9fb59a" d={[[108, 366], [140, 374], [156, 398], [130, 412], [112, 400], [100, 408]]} />
        <P fill="#9fb59a" d={[[246, 368], [290, 372], [296, 420], [262, 414], [248, 392]]} />
        <path d="M118 424L150 414L178 394L206 402L226 372" fill="none" stroke={dept.accent} strokeWidth={5} strokeDasharray="10 6" />
        <P fill={dept.accent} d={[[216, 366], [240, 358], [234, 384]]} />
      </g>
    );
  }
  if (id === 'report') {
    return (
      <g transform="rotate(-7 150 372)">
        <P fill="#000" opacity={0.25} d={[[110, 322], [202, 322], [202, 444], [110, 444]]} />
        <P fill="#f4eedd" d={[[104, 316], [196, 316], [196, 438], [104, 438]]} />
        <P fill={dept.accent} d={[[104, 316], [196, 316], [196, 334], [104, 334]]} />
        {[348, 362, 376, 390, 404].map((y, i) => <rect key={y} x={116} y={y} width={i % 2 ? 56 : 68} height={5} fill="#8c8270" />)}
      </g>
    );
  }
  return (
    <g transform="rotate(-9 186 382)">
      <P fill="#000" opacity={0.25} d={[[130, 342], [266, 352], [266, 454], [130, 454]]} />
      <P fill="#c9a45f" d={[[124, 334], [168, 334], [178, 346], [260, 346], [260, 448], [124, 448]]} />
      <P fill="#dcbc78" d={[[124, 352], [260, 352], [260, 448], [124, 448]]} />
      <P fill={dept.accent} d={[[124, 396], [260, 372], [260, 392], [124, 416]]} />
      <P fill="#f4eedd" d={[[196, 340], [250, 340], [250, 346], [196, 346]]} />
    </g>
  );
}

/* ---- the whole figure ---------------------------------------------------- */
export function CharacterRenderer({
  person, expression, pose, className, style, bust = false,
}: {
  person: Personality;
  expression?: ExpressionId;
  pose?: PoseId;
  className?: string;
  style?: React.CSSProperties;
  /** Head and shoulders only (compact notices). */
  bust?: boolean;
}) {
  const look = lookOf(person);
  const dept = departmentOf(person.department);
  const e = expressionOf(expression ?? dept.expression);
  const p = poseOf(pose ?? dept.pose);
  const W = look.build;
  const nw = look.female ? 21 : Math.min(38, Math.round(look.face.jaw * 0.66) + 6);
  const sl: Pt = [CX - W + 20, 320];
  const sr: Pt = [CX + W - 20, 320];
  return (
    <svg viewBox={bust ? '90 16 220 270' : '-40 0 480 480'} className={className} style={style} role="img" aria-label={`${person.name}, ${person.role}`}>
      <g className="pt-body" style={{ transformOrigin: `${CX}px 480px`, transform: `translateY(${p.drop}px) rotate(${p.lean}deg)` }}>
        {/* neck */}
        <P fill={look.skin} d={[[CX - nw, 200], [CX + nw, 200], [CX + nw + 4, 268], [CX, 296], [CX - nw - 4, 268]]} />
        <P fill={look.skinShade} d={[[CX - nw, 214], [CX + nw, 214], [CX + nw + 1, 246], [CX, 262], [CX - nw - 1, 236]]} />
        <Torso dept={dept} rank={person.rank} W={W} look={look} />
        <Head look={look} e={e} dept={dept} rank={person.rank} />
        {!bust && (
          <>
            <Limb s={sl} arm={p.left} dept={dept} side={-1} />
            <Limb s={sr} arm={p.right} dept={dept} side={1} />
            {p.prop && <Prop id={p.prop} dept={dept} />}
            <Hand arm={p.left} look={look} flip={false} />
            <Hand arm={p.right} look={look} flip />
          </>
        )}
      </g>
    </svg>
  );
}
