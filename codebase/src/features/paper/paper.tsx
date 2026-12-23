/**
 * MAP ART — units, developments and towns as 2D icons from game-icons.net (CC BY 3.0, see mapIcons.ts and
 * docs/ASSET_MANIFEST.md), each in its own material colour (config/tokens `mapArt`), with the map's dark outline and one
 * small hard shadow (the offset the contour steps cast). No platforms, no gradients, no 3D.
 *
 * Model space: origin = where the thing stands on the ground, x right, y down; a drawing is `size` wide (100 by default)
 * and stands up from the origin. Which side a unit is on shows as a thin strip under it in the legend colour.
 */
import { mapArt, theme } from '@/config/tokens';
import { UNIT_TYPES } from '@/config/units';
import { PLACE_ART, UNIT_ART } from './mapIcons';
import { GRAIN } from '@/features/theatre/PaperMaterialSystem';
import { MODEL_ART, flatUrl, detailUrl } from './modelArt';
import { specOf } from '@/config/unitSpecs';
import type { CSSProperties } from 'react';

export const INK = mapArt.ink;
/** The hard shadow every drawing casts (px right and down, opacity). */
export const SHADOW = { dx: 2.5, dy: 3, opacity: 0.22 };
const T = theme.paper;

const mix = (hex: string, k: number, to: string = INK): string => {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(to.slice(i, i + 2), 16));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
};

/**
 * One icon, 2D: hard shadow, then the shape in its colour with a dark outline. `w` px wide, standing on (x, y).
 * `cut` keeps only the lower share of it (a building going up).
 */
export function Icon2D({ body, color, w, x = 0, y = 0, outline = 1.3, cut, shadow = true }: { body: string; color: string; w: number; x?: number; y?: number; outline?: number; cut?: number; shadow?: boolean }) {
  // outlines are non-scaling (set on the paths), so `outline` px shows the same on every icon at every size
  const k = w / 512, sw = outline * 2;
  const at = `translate(${(x - w / 2).toFixed(2)} ${(y - w).toFixed(2)}) scale(${k.toFixed(4)})`;
  const clip = cut ? `inset(${((1 - cut) * 100).toFixed(0)}% 0 0 0)` : undefined;
  return (
    <g>
      {shadow && <g transform={`translate(${SHADOW.dx} ${SHADOW.dy}) ${at}`} color={INK} opacity={SHADOW.opacity} style={{ clipPath: clip }} dangerouslySetInnerHTML={{ __html: body }} />}
      <g transform={at} color={color} stroke={INK} strokeWidth={sw} strokeLinejoin="round" paintOrder="stroke" style={{ clipPath: clip }} dangerouslySetInnerHTML={{ __html: body }} />
    </g>
  );
}

// -- places -------------------------------------------------------------------------------------------------------------

const P = mapArt.place;
/** The material colour of a development, by what it is. */
const COLOUR: [RegExp, string][] = [
  [/wheat|rice|grain/i, P.food], [/ranch|plantation|vertical farm/i, P.livestock], [/saw|timber/i, P.timber],
  [/mine/i, P.ore], [/oil|gas|refinery|rig|hydrogen/i, P.fuel], [/industry|factory/i, P.industry],
  [/power|solar|wind|dam|fusion/i, P.power], [/rail|road|highway|bridge|tunnel|depot|train|maglev|airport|airfield/i, P.transport],
  [/port|harbour|yard|barge/i, P.water], [/fort|barracks|silo|air defence|radar|cyber/i, P.military],
  [/parliament|palace|police|prison|bank/i, P.state], [/spaceport|data|drone|carbon|ground station|arcology/i, P.future],
];
export const colourOf = (name: string): string => COLOUR.find(([re]) => re.test(name))?.[1] ?? P.civic;

export type Stage = '' | '1' | '2' | 'X' | 'R';
export const STAGES: Stage[] = ['', '1', '2', 'X', 'R'];

/** What a stage adds over the drawing: a damage cross, or repair tape and a crane. */
function Marks({ size, stage }: { size: number; stage: Stage }) {
  const s = size;
  if (stage === 'X') return <path d={`M${-s * 0.18} ${-s * 0.5}L${s * 0.18} ${-s * 0.12}M${s * 0.18} ${-s * 0.5}L${-s * 0.18} ${-s * 0.12}`} stroke={mapArt.fire} strokeWidth={s * 0.05} fill="none" />;
  if (stage === 'R') return <g><path d={`M${-s * 0.34} ${-s * 0.08}L${s * 0.3} ${-s * 0.18}`} stroke={mapArt.works} strokeWidth={s * 0.045} strokeDasharray={`${s * 0.07} ${s * 0.05}`} fill="none" /><Icon2D body={PLACE_ART.crane.body} color={mapArt.works} w={s * 0.28} x={s * 0.36} /></g>;
  return null;
}

/** A town of several houses, by tier (0 hamlet ... 9 metropolis); the seed varies the layout so no two towns repeat. */
function Town({ tier, seed, size, stage }: { tier: number; seed: number; size: number; stage: Stage }) {
  let r = (seed % 233280) || 1;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const kinds = tier >= 6 ? ['city', 'family-house', 'house', 'clock-tower'] : tier >= 3 ? ['family-house', 'house', 'house', 'church'] : ['house', 'hut', 'family-house'];
  const n = Math.min(7, 2 + Math.round(tier * 0.6));
  const tones = [mapArt.town.roof, mapArt.town.stone, mapArt.town.slate, mapArt.town.brick];
  const items = Array.from({ length: n }, (_, i) => {
    const big = i === 0 && tier >= 3;
    const w = size * (big ? 0.44 : 0.25 + rnd() * 0.08) * (0.85 + tier * 0.025);
    return {
      kind: big ? (tier >= 6 ? 'city' : 'church') : kinds[Math.floor(rnd() * kinds.length)], w,
      x: (i === 0 ? 0 : (i % 2 ? -1 : 1) * Math.ceil(i / 2) * size * 0.19) + (rnd() - 0.5) * size * 0.05,
      y: i % 2 === 1 ? -size * 0.07 : size * 0.04, c: tones[Math.floor(rnd() * tones.length)],
    };
  }).sort((a, b) => a.y - b.y);
  const burnt = stage === 'X';
  return (
    <g>
      {items.map((t, i) => <Icon2D key={i} body={PLACE_ART[t.kind].body} color={burnt ? mix(t.c, 0.55, mapArt.char) : t.c} w={t.w} x={t.x} y={t.y} />)}
      {(stage === 'X' || stage === 'R') && <Marks size={size} stage={stage} />}
    </g>
  );
}

/** A development by name, at a stage: the same icon throughout, so a place keeps its identity while it is built or burnt. */
export function PlaceArt({ name, stage = '', size = 100, seed = 1, tier = 2 }: { name: string; stage?: Stage; size?: number; seed?: number; tier?: number }) {
  if (name === 'CITY') return <Town tier={tier} seed={seed} size={size} stage={stage} />;
  const art = PLACE_ART[name === 'Rare metals mine' ? 'Gold mine' : name] ?? PLACE_ART.Industry;
  const c = colourOf(name), w = size * 0.6;
  if (stage === '1') {
    // site cleared: the footprint pegged out, a crane waiting
    return (
      <g>
        <path d={`M${-w * 0.5} ${-w * 0.08}h${w}v${w * 0.16}h${-w}z`} fill={T.header} fillOpacity={0.85} stroke={INK} strokeWidth={1} strokeDasharray="4 3" />
        <Icon2D body={PLACE_ART.crane.body} color={mapArt.works} w={w * 0.6} x={w * 0.1} />
      </g>
    );
  }
  // going up: the lower half of the finished building, the crane beside it
  if (stage === '2') return <g><Icon2D body={art.body} color={c} w={w} cut={0.5} /><Icon2D body={PLACE_ART.crane.body} color={mapArt.works} w={w * 0.55} x={w * 0.55} /></g>;
  return <g><Icon2D body={art.body} color={stage === 'X' ? mix(c, 0.55, mapArt.char) : c} w={w} />{(stage === 'X' || stage === 'R') && <Marks size={size} stage={stage} />}</g>;
}

/** A development by name for a menu tile or card (a small svg). */
export function DevGlyph({ name, size = 72, stage = '' }: { name: string; size?: number; stage?: Stage }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="-52 -70 108 84" aria-hidden className="paper-art">
      <PlaceArt name={name === 'City district' ? 'CITY' : name} stage={stage} tier={4} seed={7} />
    </svg>
  );
}

// -- units --------------------------------------------------------------------------------------------------------------

export type Side = 'own' | 'enemy' | 'held' | 'allied';
/** The relation legend's colours: own green, allied blue, neutral grey, enemy red. */
export const SIDE_COLOUR: Record<Side, string> = { own: T.good, allied: T.info, held: T.muted, enemy: T.war };
const DOMAIN = new Map<string, string>(Object.values(UNIT_TYPES).map((u) => [u.icon, u.domain]));
export const unitColour = (glyph: string): string => (mapArt.unit as Record<string, string>)[DOMAIN.get(glyph) ?? 'land'] ?? mapArt.unit.land;

/** The live model a unit is drawn as: its own, or the plain model of its type (a unit raised before models existed). Undefined for a retired model (the type's glyph stands in). */
export const modelOfUnit = (u: Parameters<typeof specOf>[0]): string | undefined => { const c = specOf(u)?.code; return c && MODEL_ART[c] ? c : undefined; };
/** Width of a model drawing against the plain counter width. */
const MODEL_K = 1.5;
const INK_BOX = '-6 -8 132 82';

/**
 * One model's drawing, feet at (x, y), `w` wide. `detail` = the colour art (ink models inline, owner colour from `owner`; the
 * paper-set models as their baked image), otherwise the baked dark standee (one cheap image: zoomed out, many on screen).
 */
export function ModelPic({ code, detail, owner, x = 0, y = 0, w }: { code: string; detail?: boolean; owner: string; x?: number; y?: number; w: number }) {
  const m = MODEL_ART[code];
  if (!m) return null;
  const h = w / m.aspect, top = y - h + h * 0.05; // the drawings keep a thin margin under their feet
  if (detail && m.detail) return <svg x={x - w / 2} y={top} width={w} height={h} viewBox={INK_BOX} style={{ '--owner': owner, overflow: 'visible' } as CSSProperties} dangerouslySetInnerHTML={{ __html: m.detail }} />;
  return <image href={(detail ? detailUrl(m.id) : undefined) ?? flatUrl(m.id)} x={x - w / 2} y={top} width={w} height={h} />;
}

export interface StandeeProps { /** the unit TYPE's glyph (the fallback drawing) */ glyph: string; /** live model code: its own silhouette */ model?: string; /** zoomed in: the detailed colour art, not the flat standee */ detail?: boolean; side?: Side; count?: number; strength?: number; picked?: boolean; label?: string; w?: number; /** the colour of its country, for the strip it stands on */ strip?: string }

/**
 * A unit on the map: its machine in 2D, in its material colour, standing on a thin strip in its side's colour (gold when
 * picked), with the count beside it when several stand together. Origin = where it stands; `w` is the icon width.
 */
export function Standee({ glyph, model, detail, side = 'own', count = 1, strength, picked, label, w: w0 = 34, strip: own }: StandeeProps) {
  const art = UNIT_ART[glyph], pic = model && MODEL_ART[model] ? model : undefined;
  // long, low machines get a wider square so their detail reads
  const w = pic ? w0 * MODEL_K : w0 * (art?.k ?? 1);
  const top = pic ? w / MODEL_ART[pic].aspect : art?.height ? (art.height / 512) * w : w;
  const strip = picked ? T.action : own ?? SIDE_COLOUR[side];
  const half = w * 0.55, fill = Math.max(0, Math.min(1, strength ?? 1));
  return (
    <g>
      <path d={`M${-half} -1h${half * 2}v4h${-half * 2}z`} fill={strip} stroke={INK} strokeWidth={1} />
      {strength !== undefined && <path d={`M${-half + 1.5} 0.4h${(half * 2 - 3) * fill}v1.2h${-(half * 2 - 3) * fill}z`} fill={INK} opacity={0.5} />}
      {pic ? <ModelPic code={pic} detail={detail} owner={strip} w={w} y={-2} />
        : art ? <Icon2D body={art.body} color={unitColour(glyph)} w={w} y={-2} outline={picked ? 1.5 : 0.85} />
        : <text y={-w * 0.3} textAnchor="middle" fontSize={w * 0.4} fontWeight={700} fill={INK}>{glyph}</text>}
      {count > 1 && (
        <g transform={`translate(${half + 1} ${-Math.max(16, top) - 4})`}>
          <path d="M-7 0h14v13h-14z" fill={T.panel} stroke={INK} strokeWidth={1.2} />
          <text y={10} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={INK}>{count}</text>
        </g>
      )}
      {label && <text y={-top - 8} textAnchor="middle" fontSize={11} fontWeight={700} fill={INK} stroke={T.panel} strokeWidth={3} paintOrder="stroke">{label}</text>}
    </g>
  );
}

/** The paper grain the unit drawings are cut from: mounted once, every drawing on the page refers to it. */
export function UnitPaper() {
  return (
    <svg width={0} height={0} aria-hidden style={{ position: 'absolute' }}>
      <defs><style>{'.own{fill:var(--owner,#2f7d4f)}'}</style><pattern id="unit-grain" width="1100" height="1100" patternUnits="userSpaceOnUse"><image href={GRAIN} width="1100" height="1100" opacity={0.7} /></pattern></defs>
    </svg>
  );
}

/** The unit's drawing alone, cropped to itself: menus, lists and tiles. */
export function UnitArt({ glyph, model, width = 40, height = 24, color }: { glyph: string; model?: string; width?: number | string; height?: number; color?: string }) {
  if (model && MODEL_ART[model]) return <ModelCard code={model} width={width} height={height} />;
  const art = UNIT_ART[glyph];
  if (!art) return <span className="font-semibold leading-none">{glyph}</span>;
  const h = art.height ?? 512;
  return <svg width={width} height={height} viewBox={`-4 ${512 - h - 4} 520 ${h + 8}`} aria-hidden color={color ?? unitColour(glyph)} stroke={INK} strokeWidth={1} paintOrder="stroke" dangerouslySetInnerHTML={{ __html: art.body }} />;
}

/** A model's detailed drawing alone, fitted into width x height: unit cards and recruit rows. */
export function ModelCard({ code, width = 120, height = 60, owner = T.good }: { code: string; width?: number | string; height?: number; owner?: string }) {
  const m = MODEL_ART[code];
  if (!m) return null;
  return (
    <svg width={width} height={height} viewBox={m.detail ? INK_BOX : `0 0 ${m.aspect * 100} 100`} preserveAspectRatio="xMidYMax meet" aria-hidden style={{ '--owner': owner } as CSSProperties}>
      {m.detail ? <g dangerouslySetInnerHTML={{ __html: m.detail }} /> : <image href={detailUrl(m.id) ?? flatUrl(m.id)} width={m.aspect * 100} height={100} />}
    </svg>
  );
}

/** A unit as its own small svg, for DOM counters and menu tiles. */
export function StandeeSvg(p: StandeeProps & { scale?: number }) {
  const s = p.scale ?? 1, w = (p.w ?? 34) * (p.model && MODEL_ART[p.model] ? MODEL_K : UNIT_ART[p.glyph]?.k ?? 1);
  return (
    <svg width={(w + 26) * s} height={(w + 14) * s} viewBox={`${-w / 2 - 10} ${-w - 8} ${w + 26} ${w + 14}`} aria-hidden className="paper-art" style={{ overflow: 'visible' }}>
      <Standee {...p} />
    </svg>
  );
}
