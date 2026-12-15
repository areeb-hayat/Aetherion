/**
 * Equal-Earth projection, forward and inverse, with NO imports so the art build
 * script can load this file directly (node strips the types). The runtime
 * `map/data/sphere.ts` keeps its own copy of the inverse; both use the same
 * published coefficients.
 */
const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;

/** lng/lat in radians → projected [x, y]. */
export function equalEarth(lng: number, lat: number): [number, number] {
  const th = Math.asin(M * Math.sin(lat));
  const t2 = th * th, t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * lng * Math.cos(th)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
  const y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, y];
}

/** Projected (x, y) → [lng, lat] radians. */
export function invEqualEarth(x: number, y: number): [number, number] {
  let th = y;
  for (let i = 0; i < 8; i++) {
    const t2 = th * th, t6 = t2 * t2 * t2, t8 = t6 * t2;
    const f = A1 * th + A2 * th * t2 + A3 * th * t6 + A4 * th * t8 - y;
    const df = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t8;
    th -= f / df;
  }
  const t2 = th * th, t6 = t2 * t2 * t2, t8 = t6 * t2;
  const denom = A1 + 3 * A2 * t2 + 7 * A3 * t6 + 9 * A4 * t8;
  let lng = (x * 3 * denom) / (2 * Math.sqrt(3) * Math.cos(th));
  const sinphi = Math.max(-1, Math.min(1, Math.sin(th) / M));
  lng = Math.max(-Math.PI, Math.min(Math.PI, lng));
  return [lng, Math.asin(sinphi)];
}

/** Projected → unit-sphere XYZ (the globe's convention: lng 0, lat 0 faces +Z). */
export function toSphere(x: number, y: number, r = 1): [number, number, number] {
  const [lng, lat] = invEqualEarth(x, y);
  const cl = Math.cos(lat);
  return [r * cl * Math.sin(lng), r * Math.sin(lat), r * cl * Math.cos(lng)];
}
