/** Isometric cut paper: a unit is a handful of extruded card shapes, each face a
 *  flat solid card with one hard shadow on the ground.
 *  Model space: x forward, y to the side, z up. */

export type V = [number, number, number];
export type P = [number, number];
/** An extruded footprint. `top` shrinks/shifts the upper outline for slopes. */
export interface Slab { pts: P[]; z: number; h: number; c: string; top?: { s?: number; sy?: number; dx?: number }; high?: P[]; bias?: number; noShadow?: boolean }
/** A single sheet: a wing, a tail fin, a marking. */
export interface Sheet { face: V[]; c: string; bias?: number; noShadow?: boolean }
export type Part = Slab | Sheet;

const INK = '#231d18';
export const project = ([x, y, z]: V): P => [(x - y) * 0.866, (x + y) * 0.5 - z];
const d = (pts: V[]) => `M${pts.map((p) => project(p).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`;

/** Multiply a hex colour: the light comes from above and a little to the side. */
const tone = (hex: string, k: number) => `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('')}`;

export function outline(s: Slab): { low: V[]; high: V[] } {
  const cx = s.pts.reduce((a, p) => a + p[0], 0) / s.pts.length;
  const cy = s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length;
  const k = s.top?.s ?? 1, ky = s.top?.sy ?? k, dx = s.top?.dx ?? 0;
  return {
    low: s.pts.map(([x, y]) => [x, y, s.z]),
    high: s.high ? s.high.map(([x, y]) => [x, y, s.z + s.h]) : s.pts.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * ky, s.z + s.h]),
  };
}

const depth = (p: Part): number => {
  const v: V[] = 'face' in p ? p.face : p.pts.map(([x, y]) => [x, y, p.z + p.h / 2]);
  return v.reduce((a, [x, y, z]) => a + x + y + z * 1.3, 0) / v.length + (p.bias ?? 0);
};

const isGround = (p: Part): boolean => ('face' in p ? p.face.every((v) => v[2] <= 1) : p.z <= 0 && p.h <= 4);

/** One face: solid colour, ink edge. No textures. */
function Card({ path, fill }: { path: string; fill: string }) {
  return <path d={path} fill={fill} stroke={INK} strokeWidth={0.65} strokeLinejoin="miter" strokeMiterlimit={2} />;
}

function Solid({ s }: { s: Slab }) {
  const { low, high } = outline(s);
  // footprints run clockwise seen from above; keep the faces turned to the viewer
  const sides = low.map((a, i) => {
    const j = (i + 1) % low.length;
    const nx = s.pts[j][1] - s.pts[i][1], ny = -(s.pts[j][0] - s.pts[i][0]);
    return { nx, ny, i, j, at: a[0] + a[1] + low[j][0] + low[j][1] };
  }).filter((f) => f.nx + f.ny > 0).sort((a, b) => a.at - b.at);
  return (
    <>
      {sides.map((f) => {
        const k = 0.62 + 0.26 * (Math.max(0, f.ny) / (Math.hypot(f.nx, f.ny) || 1));
        return <Card key={f.i} path={d([low[f.i], low[f.j], high[f.j], high[f.i]])} fill={tone(s.c, k)} />;
      })}
      <Card path={d(high)} fill={tone(s.c, 1.08)} />
    </>
  );
}

/** The model itself (ground shadow, then pieces back to front), for use inside any svg
 * . */
export function IsoParts({ parts, flat }: { parts: Part[]; flat?: boolean }) {
  const ground = (p: Part) => ('face' in p ? p.face.map(([x, y]) => [x, y, 0] as V) : p.pts.map(([x, y]) => [x, y, 0] as V));
  return (
    <>
      {!flat && <g transform="translate(7 9)" opacity={0.28}>{parts.map((p, i) => (p.noShadow ? null : <path key={i} d={d(ground(p))} fill="#000" />))}</g>}
      {[...parts].sort((a, b) => depth(a) - depth(b)).map((p, i) => {
        const card = 'face' in p ? <Card key={i} path={d(p.face)} fill={p.c} /> : <Solid key={i} s={p} />;
        // on the map, yards and fields are tinted into the land instead of lying on top of it
        return flat && isGround(p) ? <g key={i} opacity={0.5}>{card}</g> : card;
      })}
    </>
  );
}

export function IsoModel({ parts, size = 210, scale = 1.25 }: { parts: Part[]; size?: number; scale?: number }) {
  return (
    <svg width={size} height={size * 0.68} viewBox={`${-size / 2} ${-size * 0.4} ${size} ${size * 0.68}`}>
      <g transform={`scale(${scale})`}><IsoParts parts={parts} /></g>
    </svg>
  );
}
