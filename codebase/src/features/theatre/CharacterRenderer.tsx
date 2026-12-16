/** The geometric half-body figure. Flat polygons only; one light, from the
 *  upper left: every major form is a base shape plus one shade facet on its
 *  right/lower side. Frame 480x480 (x -40..440), bust cut at the bottom. */
import { useId } from 'react';
import { departmentOf, type Department } from './DepartmentRegistry';
import { expressionOf, type Expression } from './ExpressionResolver';
import { lookOf, type Look } from './CharacterRegistry';
import { poseOf, type Arm, type PropId, type Pt } from './PoseResolver';
import type { ExpressionId, Personality, PoseId } from './types';

const INK = '#231d1a';
const CX = 200;

const pts = (a: Pt[]) => a.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const P = ({ d, fill, opacity }: { d: Pt[]; fill: string; opacity?: number }) => <polygon points={pts(d)} fill={fill} opacity={opacity} />;
/** Mirror a left-half outline into a full symmetric polygon. */
const sym = (half: Pt[]): Pt[] => [...half, ...[...half].reverse().map(([x, y]) => [CX * 2 - x, y] as Pt)];

function faceOutline(shape: Look['face'], female: boolean): Pt[] {
  const s = {
    square: { w: 56, jaw: 44, chinW: 22, chin: 242, cheek: 188 },
    long: { w: 50, jaw: 34, chinW: 15, chin: 254, cheek: 192 },
    wedge: { w: 57, jaw: 30, chinW: 11, chin: 248, cheek: 176 },
    broad: { w: 61, jaw: 47, chinW: 24, chin: 238, cheek: 186 },
  }[shape];
  const j = female ? 0.82 : 1;
  const w = female ? s.w - 3 : s.w;
  return sym([
    [CX - 20, 74], [CX - w + 12, 86], [CX - w, 116], [CX - w, s.cheek - 14],
    [CX - s.jaw * j, s.cheek + 28], [CX - s.chinW * j * (female ? 0.8 : 1), s.chin - (female ? 4 : 0)],
  ]);
}

/* ---- hair -------------------------------------------------------------- */
function HairBack({ look }: { look: Look }) {
  const { hair, hairShade, hairStyle } = look;
  if (hairStyle === 'bob') return (<><P fill={hair} d={sym([[CX - 30, 62], [CX - 66, 90], [CX - 78, 226], [CX - 40, 236]])} /><P fill={hairShade} d={[[CX + 52, 90], [CX + 66, 90], [CX + 78, 226], [CX + 40, 236]]} /></>);
  if (hairStyle === 'bun') return (<><P fill={hair} d={[[CX + 22, 46], [CX + 58, 40], [CX + 78, 66], [CX + 66, 96], [CX + 34, 90]]} /><P fill={hairShade} d={[[CX + 58, 40], [CX + 78, 66], [CX + 66, 96], [CX + 52, 68]]} /></>);
  if (hairStyle === 'curls') return <P fill={hairShade} d={sym([[CX - 28, 56], [CX - 62, 66], [CX - 78, 104], [CX - 70, 128], [CX - 80, 158], [CX - 64, 180], [CX - 48, 172]])} />;
  return null;
}

/** Hair over the forehead. Under headgear only the sides show. */
function HairFront({ look, covered }: { look: Look; covered: boolean }) {
  const { hair, hairShade, hairStyle } = look;
  const side = (
    <>
      <P fill={hair} d={[[CX - 60, 108], [CX - 46, 100], [CX - 49, 146], [CX - 55, 164], [CX - 59, 148]]} />
      <P fill={hairShade} d={[[CX + 60, 108], [CX + 46, 100], [CX + 49, 146], [CX + 55, 164], [CX + 59, 148]]} />
    </>
  );
  if (covered) return side;
  if (hairStyle === 'bald') return (<>{side}<P fill="#fff" d={[[CX - 34, 84], [CX - 12, 78], [CX - 26, 94]]} opacity={0.25} /></>);
  if (hairStyle === 'cropped')
    return (<>{side}<P fill={hair} d={sym([[CX - 22, 62], [CX - 50, 74], [CX - 60, 112], [CX - 46, 104], [CX - 34, 90]])} /><P fill={hairShade} d={[[CX + 22, 62], [CX + 50, 74], [CX + 60, 112], [CX + 46, 104], [CX + 30, 80]]} /></>);
  if (hairStyle === 'parted')
    return (<>{side}<P fill={hair} d={[[CX - 62, 124], [CX - 58, 76], [CX - 30, 56], [CX + 30, 54], [CX + 62, 78], [CX + 62, 122], [CX + 48, 96], [CX - 22, 88], [CX - 48, 98]]} /><P fill={hairShade} d={[[CX - 22, 88], [CX + 30, 54], [CX + 62, 78], [CX + 62, 122], [CX + 48, 96]]} /></>);
  if (hairStyle === 'swept')
    return (<>{side}<P fill={hair} d={[[CX - 60, 122], [CX - 64, 84], [CX - 40, 52], [CX + 6, 44], [CX + 52, 60], [CX + 66, 96], [CX + 60, 128], [CX + 46, 92], [CX + 6, 82], [CX - 44, 98]]} /><P fill={hairShade} d={[[CX + 6, 44], [CX + 52, 60], [CX + 66, 96], [CX + 60, 128], [CX + 46, 92], [CX + 30, 66]]} /></>);
  if (hairStyle === 'curls')
    return (<><P fill={hair} d={[[CX - 66, 118], [CX - 62, 78], [CX - 44, 72], [CX - 38, 52], [CX - 12, 58], [CX + 4, 44], [CX + 26, 58], [CX + 50, 54], [CX + 56, 78], [CX + 68, 92], [CX + 62, 120], [CX + 42, 90], [CX + 18, 98], [CX - 6, 86], [CX - 28, 100], [CX - 46, 92]]} /><P fill={hairShade} d={[[CX + 26, 58], [CX + 50, 54], [CX + 56, 78], [CX + 68, 92], [CX + 62, 120], [CX + 42, 90]]} /></>);
  // bob and bun share a smooth parted front
  return (<><P fill={hair} d={[[CX - 62, 132], [CX - 60, 80], [CX - 30, 56], [CX + 28, 54], [CX + 60, 78], [CX + 62, 134], [CX + 44, 98], [CX + 6, 84], [CX - 16, 96], [CX - 46, 108]]} /><P fill={hairShade} d={[[CX + 6, 84], [CX + 28, 54], [CX + 60, 78], [CX + 62, 134], [CX + 44, 98]]} /></>);
}

/* ---- headgear ----------------------------------------------------------- */
function Headgear({ dept, rank }: { dept: Department; rank: number }) {
  if (dept.headgear === 'peaked' || dept.headgear === 'police') {
    const police = dept.headgear === 'police';
    const top = police ? 36 : 26;
    return (
      <g>
        <P fill={dept.coat} d={sym([[CX - 34, top], [CX - 74, top + 22], [CX - 70, top + 42], [CX - 58, 100]])} />
        <P fill={dept.coatLight} d={[[CX - 34, top], [CX - 74, top + 22], [CX - 46, top + 26], [CX - 8, top + 6]]} />
        <P fill={dept.coatShade} d={[[CX + 34, top], [CX + 74, top + 22], [CX + 70, top + 42], [CX + 58, 100], [CX + 36, 96], [CX + 48, top + 26]]} />
        <P fill={police ? '#e9e4d4' : dept.accent} d={[[CX - 58, 94], [CX + 58, 94], [CX + 59, 114], [CX - 59, 114]]} />
        {police && [-42, -14, 14, 42].map((x) => <P key={x} fill={dept.coatShade} d={[[CX + x - 7, 94], [CX + x + 7, 94], [CX + x + 7, 104], [CX + x - 7, 104]]} />)}
        {rank >= 3 && <P fill={dept.metal} d={[[CX - 58, 108], [CX + 58, 108], [CX + 58, 112], [CX - 58, 112]]} />}
        <P fill={INK} d={[[CX - 62, 112], [CX + 62, 112], [CX + 50, 127], [CX + 24, 132], [CX - 24, 132], [CX - 50, 127]]} />
        <P fill="#fff" opacity={0.18} d={[[CX - 54, 115], [CX - 8, 115], [CX - 22, 124], [CX - 46, 122]]} />
        {/* cap badge */}
        <P fill={dept.metal} d={[[CX, 62], [CX + 8, 74], [CX + 22, 78], [CX + 10, 84], [CX, 100], [CX - 10, 84], [CX - 22, 78], [CX - 8, 74]]} />
        <P fill={dept.accent} d={[[CX, 72], [CX + 6, 80], [CX, 88], [CX - 6, 80]]} />
      </g>
    );
  }
  if (dept.headgear === 'hat') {
    return (
      <g>
        <P fill={dept.coatShade} d={[[CX - 48, 46], [CX - 16, 36], [CX, 44], [CX + 18, 36], [CX + 48, 48], [CX + 60, 104], [CX - 60, 104]]} />
        <P fill={dept.coat} d={[[CX - 48, 46], [CX - 16, 36], [CX, 44], [CX - 10, 104], [CX - 60, 104]]} />
        <P fill={dept.accent} d={[[CX - 58, 90], [CX + 58, 90], [CX + 61, 106], [CX - 61, 106]]} />
        <P fill={dept.coat} d={[[CX - 96, 116], [CX - 62, 102], [CX + 62, 102], [CX + 100, 110], [CX + 70, 126], [CX - 70, 128]]} />
        <P fill={dept.coatShade} d={[[CX - 96, 116], [CX - 70, 128], [CX + 70, 126], [CX + 100, 110], [CX + 40, 118], [CX - 40, 120]]} />
      </g>
    );
  }
  return null;
}

/* ---- face features ------------------------------------------------------ */
function Eyes({ look, e }: { look: Look; e: Expression }) {
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const x = CX + s * 25;
        const y = 152;
        const h = 7.5 * e.eye;
        const lower = h * (1 - (e.squint ?? 0));
        const shape: Pt[] = [[x - 14, y], [x - 7, y - h], [x + 7, y - h], [x + 14, y], [x + 7, y + lower], [x - 7, y + lower]];
        const ir = Math.min(5.2, h * 0.9);
        return (
          <g key={s} className="pt-blink" style={{ transformOrigin: `${x}px ${y}px` }}>
            <P fill="#f4efe4" d={shape} />
            <P fill={look.eye} d={[[x + e.lookX - 5, y + e.lookY - ir * 0.6], [x + e.lookX, y + e.lookY - ir], [x + e.lookX + 5, y + e.lookY - ir * 0.6], [x + e.lookX + 5, y + e.lookY + Math.min(ir * 0.6, lower)], [x + e.lookX, y + e.lookY + Math.min(ir, lower)], [x + e.lookX - 5, y + e.lookY + Math.min(ir * 0.6, lower)]]} />
            {e.eye > 0.55 && <rect x={x + e.lookX - 3.5} y={y + e.lookY - 3.5} width={2.6} height={2.6} fill="#fff" />}
            {/* upper lid: the heavy line that gives the eye its weight */}
            <P fill={INK} d={[[x - 15, y], [x - 7, y - h - 3.4], [x + 7, y - h - 3.4], [x + 15, y], [x + 7, y - h + 0.4], [x - 7, y - h + 0.4]]} />
            {/* lashes */}
            {look.female && <P fill={INK} d={[[x + s * 12, y - 3], [x + s * 21, y - h - 4], [x + s * 15, y + 1]]} />}
            {e.squint ? <P fill={look.skinShade} d={[[x - 12, y + lower + 3], [x, y + lower], [x + 12, y + lower + 3], [x, y + lower + 2.6]]} /> : null}
          </g>
        );
      })}
    </g>
  );
}

function Brows({ look, e }: { look: Look; e: Expression }) {
  const color = look.hairStyle === 'bald' ? look.hairShade : look.hair;
  return (
    <g>
      {([-1, 1] as const).map((s) => {
        const skew = s === 1 ? e.browSkew ?? 0 : 0;
        const inner: Pt = [CX + s * 9, 137 + e.browIn + skew];
        const outer: Pt = [CX + s * 43, 137 + e.browOut + skew];
        const mid: Pt = [CX + s * 27, (inner[1] + outer[1]) / 2 - 4];
        return <P key={s} fill={color} d={[[inner[0], inner[1] - look.brow / 2], [mid[0], mid[1] - look.brow / 2], [outer[0], outer[1] - 1], [mid[0], mid[1] + look.brow / 2], [inner[0], inner[1] + look.brow / 2]]} />;
      })}
    </g>
  );
}

function Mouth({ look, e }: { look: Look; e: Expression }) {
  const y = 214;
  const lip = look.female ? '#a8403f' : '#8d463c';
  const dark = '#3a1d1b';
  const teeth = '#f2ecdc';
  switch (e.mouth) {
    case 'flat': return <P fill={lip} d={[[CX - 19, y], [CX - 8, y - 3], [CX + 8, y - 3], [CX + 19, y], [CX + 8, y + 3], [CX - 8, y + 3]]} />;
    case 'smile': return <P fill={lip} d={[[CX - 24, y - 6], [CX - 10, y], [CX + 10, y], [CX + 24, y - 7], [CX + 12, y + 6], [CX - 10, y + 6]]} />;
    case 'grin': return (<><P fill={dark} d={[[CX - 27, y - 8], [CX + 27, y - 8], [CX + 16, y + 10], [CX - 16, y + 10]]} /><P fill={teeth} d={[[CX - 24, y - 6], [CX + 24, y - 6], [CX + 19, y + 1], [CX - 19, y + 1]]} /></>);
    case 'frown': return <P fill={lip} d={[[CX - 22, y + 7], [CX - 10, y - 2], [CX + 10, y - 2], [CX + 22, y + 7], [CX + 9, y + 3], [CX - 9, y + 3]]} />;
    case 'open': return (<><P fill={dark} d={[[CX - 17, y - 7], [CX + 17, y - 7], [CX + 21, y + 4], [CX + 10, y + 15], [CX - 10, y + 15], [CX - 21, y + 4]]} /><P fill={teeth} d={[[CX - 15, y - 6], [CX + 15, y - 6], [CX + 14, y - 1], [CX - 14, y - 1]]} /><P fill={lip} d={[[CX - 9, y + 10], [CX + 9, y + 10], [CX + 6, y + 14], [CX - 6, y + 14]]} /></>);
    case 'grit': return (
      <>
        <P fill={dark} d={[[CX - 25, y - 1], [CX - 16, y - 8], [CX + 16, y - 8], [CX + 25, y - 1], [CX + 20, y + 10], [CX - 20, y + 10]]} />
        <P fill={teeth} d={[[CX - 19, y - 3], [CX + 19, y - 3], [CX + 17, y + 6], [CX - 17, y + 6]]} />
        {[-8, 0, 8].map((x) => <rect key={x} x={CX + x - 0.8} y={y - 3} width={1.6} height={9} fill={dark} opacity={0.55} />)}
        <rect x={CX - 18} y={y + 0.8} width={36} height={1.6} fill={dark} opacity={0.55} />
      </>
    );
    case 'o': return <P fill={dark} d={[[CX - 8, y - 10], [CX + 8, y - 10], [CX + 13, y - 2], [CX + 11, y + 12], [CX + 4, y + 17], [CX - 4, y + 17], [CX - 11, y + 12], [CX - 13, y - 2]]} />;
    case 'smirk': return (<><P fill={lip} d={[[CX - 18, y + 1], [CX + 2, y - 1], [CX + 24, y - 10], [CX + 12, y + 3], [CX - 8, y + 5]]} /><P fill={look.skinShade} d={[[CX + 24, y - 16], [CX + 30, y - 9], [CX + 24, y - 4], [CX + 26, y - 10]]} /></>);
  }
}

function Nose({ look }: { look: Look }) {
  const w = [11, 14, 9][look.nose];
  const tip = [190, 188, 194][look.nose];
  return (
    <g>
      <P fill={look.skinShade} d={[[CX + 1, 144], [CX + 6, 168], [CX + w, tip - 4], [CX + 3, tip + 4], [CX - 2, tip]]} />
      <P fill={look.skinShade} opacity={0.55} d={[[CX - w, tip - 3], [CX - 2, tip], [CX + 3, tip + 4], [CX - w + 4, tip + 2]]} />
    </g>
  );
}

function Head({ look, e, dept, rank }: { look: Look; e: Expression; dept: Department; rank: number }) {
  const clip = useId();
  const face = faceOutline(look.face, look.female);
  const chin = face[5][1];
  return (
    <g className="pt-head" style={{ transformOrigin: `${CX}px 250px`, transform: `translateY(${e.dy}px) rotate(${e.tilt}deg)` }}>
      <HairBack look={look} />
      {([-1, 1] as const).map((s) => (
        <g key={s}>
          <P fill={s < 0 ? look.skin : look.skinShade} d={[[CX + s * 52, 150], [CX + s * 68, 144], [CX + s * 70, 164], [CX + s * 62, 188], [CX + s * 52, 184]]} />
          <P fill={look.skinShade} d={[[CX + s * 57, 156], [CX + s * 64, 154], [CX + s * 62, 172]]} />
        </g>
      ))}
      <clipPath id={clip}><polygon points={pts(face)} /></clipPath>
      <P fill={look.skin} d={face} />
      <g clipPath={`url(#${clip})`}>
        {/* shade: right cheek and jaw */}
        <P fill={look.skinShade} d={[[CX + 44, 60], [CX + 90, 60], [CX + 90, 280], [CX + 4, 280], [CX + 14, chin - 4], [CX + 34, 204], [CX + 46, 150]]} />
        {look.beard && <P fill={look.hair} d={[[CX - 70, 172], [CX - 36, 204], [CX - 20, 198], [CX, 202], [CX + 20, 198], [CX + 36, 204], [CX + 70, 172], [CX + 70, 280], [CX - 70, 280]]} />}
        {dept.headgear && <P fill={INK} opacity={0.16} d={[[CX - 80, 100], [CX + 80, 100], [CX + 80, 138], [CX - 80, 133]]} />}
      </g>
      {look.lines > 0 && (
        <g fill={look.skinShade}>
          <P fill={look.skinShade} d={[[CX - 18, 190], [CX - 16, 191], [CX - 28, 214], [CX - 31, 212]]} />
          <P fill={look.skinShade} d={[[CX + 18, 190], [CX + 16, 191], [CX + 28, 214], [CX + 31, 212]]} />
          {look.lines > 1 && (
            <>
              <rect x={CX - 40} y={166} width={16} height={2.5} />
              <rect x={CX + 24} y={166} width={16} height={2.5} />
              {!dept.headgear && <rect x={CX - 20} y={108} width={40} height={2.5} />}
            </>
          )}
        </g>
      )}
      <Eyes look={look} e={e} />
      <Brows look={look} e={e} />
      <Nose look={look} />
      {look.beard && <P fill={look.skin} d={[[CX - 24, 208], [CX + 24, 208], [CX + 16, 228], [CX - 16, 228]]} />}
      <Mouth look={look} e={e} />
      {look.female && e.mouth === 'flat' && <P fill="#a8403f" d={[[CX - 12, 216], [CX + 12, 216], [CX + 6, 222], [CX - 6, 222]]} />}
      {look.moustache && <P fill={look.hair} d={[[CX - 30, 210], [CX - 12, 196], [CX, 201], [CX + 12, 196], [CX + 30, 210], [CX + 10, 207], [CX, 209], [CX - 10, 207]]} />}
      {look.glasses && (
        <g fill="none" stroke={INK} strokeWidth={3.2} strokeLinejoin="miter">
          {([-1, 1] as const).map((s) => <polygon key={s} points={pts([[CX + s * 8, 141], [CX + s * 40, 140], [CX + s * 43, 157], [CX + s * 35, 167], [CX + s * 13, 166], [CX + s * 7, 154]])} />)}
          <path d={`M${CX - 8} 149L${CX} 145L${CX + 8} 149M${CX - 40} 145L${CX - 58} 150M${CX + 40} 145L${CX + 58} 150`} />
        </g>
      )}
      <HairFront look={look} covered={!!dept.headgear} />
      <Headgear dept={dept} rank={rank} />
    </g>
  );
}

/* ---- torso -------------------------------------------------------------- */
function Torso({ dept: d, rank, W }: { dept: Department; rank: number; W: number }) {
  const body = sym([[CX - 34, 262], [CX - 78, 274], [CX - W, 302], [CX - W - 8, 344], [CX - W + 22, 370], [CX - W + 30, 490]]);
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

      {(d.outfit === 'suit' || d.outfit === 'sash') && (
        <g>
          {vee}{tie(d.accent)}{collar}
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

      {d.outfit === 'waistcoat' && (
        <g>
          <P fill={d.shirt} d={sym([[CX - 34, 262], [CX - 72, 280], [CX - 60, 490]])} />
          <P fill={d.coat} d={[[CX - 62, 278], [CX - 34, 268], [CX, 372], [CX + 34, 268], [CX + 62, 278], [CX + 70, 490], [CX - 70, 490]]} />
          <P fill={d.coatShade} d={[[CX, 372], [CX + 34, 268], [CX + 62, 278], [CX + 70, 490], [CX, 490]]} />
          {tie(d.accent)}{collar}
          {buttons(390, 3)}
          <path d={`M${CX + 4} 420L${CX + 24} 438L${CX + 42} 436L${CX + 58} 416`} fill="none" stroke={d.metal} strokeWidth={3.5} />
        </g>
      )}

      {d.outfit === 'trench' && (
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

      {d.outfit === 'civilian' && (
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
  const nw = look.female ? 21 : 27;
  const sl: Pt = [CX - W + 20, 320];
  const sr: Pt = [CX + W - 20, 320];
  return (
    <svg viewBox={bust ? '90 16 220 270' : '-40 0 480 480'} className={className} style={style} role="img" aria-label={`${person.name}, ${person.role}`}>
      <g className="pt-body" style={{ transformOrigin: `${CX}px 480px`, transform: `translateY(${p.drop}px) rotate(${p.lean}deg)` }}>
        {/* neck */}
        <P fill={look.skin} d={[[CX - nw, 200], [CX + nw, 200], [CX + nw + 4, 268], [CX, 296], [CX - nw - 4, 268]]} />
        <P fill={look.skinShade} d={[[CX - nw, 214], [CX + nw, 214], [CX + nw + 1, 246], [CX, 262], [CX - nw - 1, 236]]} />
        <Torso dept={dept} rank={person.rank} W={W} />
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
