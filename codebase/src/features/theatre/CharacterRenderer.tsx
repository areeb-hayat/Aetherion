/** The geometric half-body figure. Flat polygons only; one light, from the
 *  upper left: every major form is a base shape plus one shade facet on its
 *  right/lower side. Frame 480x480 (x -40..440), bust cut at the bottom. */
import { useId } from 'react';
import { departmentOf, type Department } from './DepartmentRegistry';
import { expressionOf, type Expression } from './ExpressionResolver';
import { lookOf, type Look } from './CharacterRegistry';
import { c, CX, INK, oct, P, pts, sym, type Pt } from './faces/geo';
import { HairBack, HairFront } from './faces/Hair';
import { Headwear, HeadwearBack, hidesHair, wornBy } from './faces/Headwear';
import { poseOf, type Arm, type PropId } from './PoseResolver';
import type { ExpressionId, Personality, PoseId } from './types';

function faceOutline({ face: s, female }: Look): Pt[] {
  const j = female ? 0.84 : 1;
  const w = female ? s.w - 3 : s.w;
  return sym(c([
    [-s.crown, 74], [-w + 12, 86], [-w, 116], [-w, s.cheekY],
    [-s.jaw * j, s.jawY], [-s.chinW * j * (female ? 0.8 : 1), s.chin - (female ? 4 : 0)],
  ]));
}

/* ---- face features ------------------------------------------------------ */
function Eyes({ look, e }: { look: Look; e: Expression }) {
  const set = look.eyes;
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const x = CX + s * set.gap;
        const y = 152;
        const w = set.w;
        const h = set.h * e.eye * (set.lid === 'mono' ? 0.82 : 1);
        const lower = h * (1 - (e.squint ?? 0));
        const q = set.lid === 'round' ? 0.6 : 0.5;
        const shape: Pt[] = [[x - w, y], [x - w * q, y - h], [x + w * q, y - h], [x + w, y], [x + w * q, y + lower], [x - w * q, y + lower]];
        const ir = Math.min(5.4, h * 0.9);
        const ix = x + e.lookX, iy = y + e.lookY;
        const low = Math.max(1, Math.min(ir * 0.6, lower));
        return (
          <g key={s} transform={`rotate(${-s * set.tilt} ${x} ${y})`}>
            <g className="pt-blink" style={{ transformOrigin: `${x}px ${y}px` }}>
              <P fill="#f4efe4" d={shape} />
              <P fill={look.eye} d={[[ix - 5, iy - ir * 0.6], [ix, iy - ir], [ix + 5, iy - ir * 0.6], [ix + 5, iy + low], [ix, iy + Math.max(low, Math.min(ir, lower))], [ix - 5, iy + low]]} />
              {e.eye > 0.55 && <rect x={ix - 3.5} y={iy - 3.5} width={2.6} height={2.6} fill="#fff" />}
              {/* upper lid: the heavy line that gives the eye its weight */}
              <P fill={INK} d={[[x - w - 1, y], [x - w * q, y - h - 3.4], [x + w * q, y - h - 3.4], [x + w + 1, y], [x + w * q, y - h + 0.4], [x - w * q, y - h + 0.4]]} />
              {look.female && <P fill={INK} d={[[x + s * (w - 2), y - 3], [x + s * (w + 7), y - h - 4], [x + s * (w + 1), y + 1]]} />}
              {set.lid === 'hooded' && <P fill={look.skinShade} d={[[x - w - 1, y - 3], [x - w * q, y - h - 7], [x + w * q, y - h - 7], [x + w + 1, y - 3], [x + w * q, y - h - 2.5], [x - w * q, y - h - 2.5]]} />}
              {(set.lid === 'open' || set.lid === 'round') && <P fill={look.skinShade} d={[[x - w * 0.8, y - h - 6], [x, y - h - 9], [x + w * 0.8, y - h - 6], [x, y - h - 7.4]]} />}
              {e.squint ? <P fill={look.skinShade} d={[[x - 12, y + lower + 3], [x, y + lower], [x + 12, y + lower + 3], [x, y + lower + 2.6]]} /> : null}
            </g>
          </g>
        );
      })}
    </g>
  );
}

function Brows({ look, e }: { look: Look; e: Expression }) {
  const color = look.hairStyle.top === 'none' ? look.hairShade : look.hair;
  const { thick, arch, tilt, len } = look.brows;
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const skew = s === 1 ? e.browSkew ?? 0 : 0;
        const inner: Pt = [CX + s * 9, 137 + e.browIn + skew + tilt * 0.5];
        const outer: Pt = [CX + s * (9 + len), 137 + e.browOut + skew - tilt * 0.5];
        const mid: Pt = [CX + s * (9 + len * 0.55), (inner[1] + outer[1]) / 2 - arch];
        return <P key={s} fill={color} d={[[inner[0], inner[1] - thick / 2], [mid[0], mid[1] - thick / 2], [outer[0], outer[1] - 1], [mid[0], mid[1] + thick / 2], [inner[0], inner[1] + thick / 2]]} />;
      })}
    </g>
  );
}

function Mouth({ look, e }: { look: Look; e: Expression }) {
  const y = 214;
  const deep = look.skin < '#9';
  const lip = look.female ? (deep ? '#7a2f38' : '#a8403f') : deep ? '#5a2c26' : '#8d463c';
  const dark = '#3a1d1b';
  const teeth = '#f2ecdc';
  const { w, full, corner } = look.mouth;
  const fy = look.female ? full * 1.25 : full;
  const shape = (() => {
    switch (e.mouth) {
      case 'flat': return <P fill={lip} d={c([[-19, y - corner], [-8, y - 3 * fy], [0, y - 2 * fy], [8, y - 3 * fy], [19, y - corner], [8, y + 3.4 * fy], [-8, y + 3.4 * fy]])} />;
      case 'smile': return <P fill={lip} d={c([[-24, y - 6], [-10, y], [10, y], [24, y - 7], [12, y + 6], [-10, y + 6]])} />;
      case 'grin': return (<><P fill={dark} d={c([[-27, y - 8], [27, y - 8], [16, y + 10], [-16, y + 10]])} /><P fill={teeth} d={c([[-24, y - 6], [24, y - 6], [19, y + 1], [-19, y + 1]])} /></>);
      case 'frown': return <P fill={lip} d={c([[-22, y + 7], [-10, y - 2], [10, y - 2], [22, y + 7], [9, y + 3], [-9, y + 3]])} />;
      case 'open': return (<><P fill={dark} d={c([[-17, y - 7], [17, y - 7], [21, y + 4], [10, y + 15], [-10, y + 15], [-21, y + 4]])} /><P fill={teeth} d={c([[-15, y - 6], [15, y - 6], [14, y - 1], [-14, y - 1]])} /><P fill={lip} d={c([[-9, y + 10], [9, y + 10], [6, y + 14], [-6, y + 14]])} /></>);
      case 'grit': return (
        <>
          <P fill={dark} d={c([[-25, y - 1], [-16, y - 8], [16, y - 8], [25, y - 1], [20, y + 10], [-20, y + 10]])} />
          <P fill={teeth} d={c([[-19, y - 3], [19, y - 3], [17, y + 6], [-17, y + 6]])} />
          {[-8, 0, 8].map((x) => <rect key={x} x={CX + x - 0.8} y={y - 3} width={1.6} height={9} fill={dark} opacity={0.55} />)}
          <rect x={CX - 18} y={y + 0.8} width={36} height={1.6} fill={dark} opacity={0.55} />
        </>
      );
      case 'o': return <P fill={dark} d={oct(CX, y + 3, 11, 13)} />;
      case 'smirk': return (<><P fill={lip} d={c([[-18, y + 1], [2, y - 1], [24, y - 10], [12, y + 3], [-8, y + 5]])} /><P fill={look.skinShade} d={c([[24, y - 16], [30, y - 9], [24, y - 4], [26, y - 10]])} /></>);
    }
  })();
  return <g transform={`translate(${CX} ${y}) scale(${w} 1) translate(${-CX} ${-y})`}>{shape}</g>;
}

function Nose({ look }: { look: Look }) {
  const { w, tip, bridge } = look.nose;
  const s = look.skinShade;
  const ridge: Pt[] = bridge === 'hook' ? [[1, 140], [11, 166], [w, tip - 4], [2, tip + 5], [-2, tip]]
    : bridge === 'button' ? [[2, 164], [w, tip - 5], [3, tip + 3], [-2, tip]]
      : bridge === 'broad' ? [[2, 150], [8, 170], [w + 1, tip - 3], [w - 5, tip + 4], [-2, tip]]
        : bridge === 'long' ? [[1, 136], [6, 170], [w, tip - 3], [2, tip + 6], [-2, tip]]
          : [[1, 144], [6, 168], [w, tip - 4], [3, tip + 4], [-2, tip]];
  return (
    <g>
      <P fill={s} d={c(ridge)} />
      <P fill={s} opacity={0.55} d={c([[-w, tip - 3], [-2, tip], [3, tip + 4], [-w + 4, tip + 2]])} />
    </g>
  );
}

function FacialHair({ look }: { look: Look }) {
  const { beard, face, hair, hairShade } = look;
  const w = face.w, chin = face.chin;
  switch (beard) {
    case 'stubble': return <P fill={hairShade} opacity={0.28} d={c([[-w, 190], [-22, 200], [0, 196], [22, 200], [w, 190], [face.jaw, face.jawY + 6], [face.chinW, chin], [-face.chinW, chin], [-face.jaw, face.jawY + 6]])} />;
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
  return look.moustache === 'none' ? null : <P fill={look.hair} d={c(shapes[look.moustache])} />;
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
        <P fill={look.skinShade} d={c([[w - 12, 60], [w + 34, 60], [w + 34, 280], [4, 280], [14, chin - 4], [w - 22, 204], [w - 10, 150]])} />
        {covered && <P fill={INK} opacity={0.16} d={c([[-80, 100], [80, 100], [80, 138], [-80, 133]])} />}
      </g>
      {look.lines > 0 && (
        <g fill={look.skinShade}>
          <P fill={look.skinShade} d={c([[-18, 190], [-16, 191], [-28, 214], [-31, 212]])} />
          <P fill={look.skinShade} d={c([[18, 190], [16, 191], [28, 214], [31, 212]])} />
          {look.lines > 1 && <><rect x={CX - 40} y={167} width={16} height={2.5} /><rect x={CX + 24} y={167} width={16} height={2.5} /></>}
          {look.lines > 2 && !covered && <><rect x={CX - 22} y={106} width={44} height={2.5} /><rect x={CX - 14} y={115} width={28} height={2.5} /></>}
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
      <Headwear worn={worn} dept={dept} look={look} rank={rank} />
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
              <P fill={s < 0 ? d.accent : '#7c322a'} d={[[CX + s * 66, 271], [CX + s * (W + 6), 298], [CX + s * (W - 2), 322], [CX + s * 60, 291]]} />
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
/** The half of a limb facing down/right: its shade facet. */
function shadeHalf(q: Pt[], a: Pt, b: Pt): Pt[] {
  const [p1, p2, p3, p4] = q;
  return p1[0] - a[0] + (p1[1] - a[1]) > 0 ? [a, b, p2, p1] : [a, b, p3, p4];
}

function Limb({ s, arm, dept, side }: { s: Pt; arm: Arm; dept: Department; side: -1 | 1 }) {
  const { elbow: e, wrist: w } = arm;
  const up = quad(s, e, 28, 23);
  const fore = quad(e, w, 23, 16);
  const cuffA: Pt = [e[0] + (w[0] - e[0]) * 0.84, e[1] + (w[1] - e[1]) * 0.84];
  const rolled = dept.outfit === 'waistcoat';
  const sleeve = rolled ? dept.shirt : side < 0 ? dept.coatLight : dept.coat;
  const shade = rolled ? '#cfc4a8' : side < 0 ? dept.coat : dept.coatShade;
  const joint = (c: Pt, r: number): Pt[] => [[c[0] - r, c[1] - r * 0.4], [c[0] - r * 0.4, c[1] - r], [c[0] + r * 0.4, c[1] - r], [c[0] + r, c[1] - r * 0.4], [c[0] + r, c[1] + r * 0.4], [c[0] + r * 0.4, c[1] + r], [c[0] - r * 0.4, c[1] + r], [c[0] - r, c[1] + r * 0.4]];
  return (
    <g>
      <P fill={sleeve} d={joint(s, 26)} />
      <P fill={sleeve} d={up} />
      <P fill={shade} d={shadeHalf(up, s, e)} />
      <P fill={sleeve} d={joint(e, 23)} />
      <P fill={sleeve} d={fore} />
      <P fill={shade} d={shadeHalf(fore, e, w)} />
      <P fill={rolled ? dept.coat : dept.coatShade} d={quad(cuffA, w, 19, 18)} />
      {(dept.outfit === 'uniform' || dept.outfit === 'police') && <P fill={dept.metal} d={quad(cuffA, [cuffA[0] + (w[0] - cuffA[0]) * 0.3, cuffA[1] + (w[1] - cuffA[1]) * 0.3], 19.4, 19.2)} />}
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
  const nw = look.female ? 21 : Math.min(32, Math.round(look.face.jaw * 0.66));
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
