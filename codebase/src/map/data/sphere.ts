/**
 * Runtime spherification — turns the ETL's flat Equal-Earth geometry into 3D
 * positions on a globe of radius `GLOBE_R`. The ETL ships projected XY; here we
 * invert Equal-Earth (XY → lng/lat, the same Newton solve the old terrain shader
 * used) and place each vertex on the sphere. Done once at load, so every layer
 * (fills, borders, rivers, lakes, sea, cities) reuses the existing binaries with
 * no ETL change.
 *
 * Convention (must match the in-shader inverse used for relief/ocean):
 *   x = R·cos(lat)·sin(lng)
 *   y = R·sin(lat)
 *   z = R·cos(lat)·cos(lng)
 *   ⇒ lng = atan2(x, z),  lat = asin(y / R)
 * So (lng 0, lat 0) faces +Z (toward the camera at rest).
 */

export const GLOBE_R = 1.0;

/** Radians kept clear of the ±180° seam (≈0.0006°, far below a pixel). */
export const SEAM = 1e-5;

/** Equal-Earth world extent (unit sphere): half-width at the equator, half-height at the poles. */
export const EE_HALF_W = 2.70629;
export const EE_HALF_H = 1.31736;

const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M = Math.sqrt(3) / 2;

/** Inverse Equal-Earth: projected (x,y) → [lngRad, latRad]. Clamps gracefully so
 *  stray edge vertices never produce NaN (every real data vertex is in-range). */
function invEqualEarth(x: number, y: number): [number, number] {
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
  let sinphi = Math.sin(th) / M;
  sinphi = Math.max(-1, Math.min(1, sinphi));
  // Keep the antimeridian off the exact seam: a vertex at lng = ±π would land on
  // the same sphere point from both sides, so the flat projection could not tell
  // which edge of the map it belongs to. ±(π − SEAM) keeps its side recoverable.
  lng = Math.max(-(Math.PI - SEAM), Math.min(Math.PI - SEAM, lng));
  return [lng, Math.asin(sinphi)];
}

/** lng/lat (radians) → sphere XYZ at radius r. */
export function lonLatToSphere(lng: number, lat: number, r = GLOBE_R): [number, number, number] {
  const cl = Math.cos(lat);
  return [r * cl * Math.sin(lng), r * Math.sin(lat), r * cl * Math.cos(lng)];
}

/** Equal-Earth XY buffer (2 floats/vertex) → sphere XYZ buffer (3 floats/vertex). */
export function spherifyPositions(xy: Float32Array, r = GLOBE_R): Float32Array {
  const n = xy.length / 2;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [lng, lat] = invEqualEarth(xy[i * 2], xy[i * 2 + 1]);
    const cl = Math.cos(lat);
    out[i * 3] = r * cl * Math.sin(lng);
    out[i * 3 + 1] = r * Math.sin(lat);
    out[i * 3 + 2] = r * cl * Math.cos(lng);
  }
  return out;
}

/** Project a single Equal-Earth XY to sphere XYZ (for cities/labels). */
export function spherifyPoint(x: number, y: number, r = GLOBE_R): [number, number, number] {
  const [lng, lat] = invEqualEarth(x, y);
  return lonLatToSphere(lng, lat, r);
}

/** Forward Equal-Earth: lng/lat (radians) → projected XY (the same plane the ETL ships). */
export function equalEarth(lng: number, lat: number): [number, number] {
  const th = Math.asin(M * Math.sin(lat));
  const t2 = th * th, t6 = t2 * t2 * t2;
  const x = (2 * Math.sqrt(3) * lng * Math.cos(th)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
  const y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, y];
}

/**
 * A lng/lat grid on the sphere (radius r), seam-safe: columns run from
 * −(π−SEAM) to +(π−SEAM) so the flat projection never wraps a triangle across
 * the map. Replaces THREE.SphereGeometry for the full-world layers (ocean,
 * relief, satellite, pick backstop), whose own seam vertices are ambiguous.
 */
export function sphereGridGeometry(r: number, cols: number, rows: number): { position: Float32Array; index: Uint32Array } {
  const nx = cols + 1, ny = rows + 1;
  const position = new Float32Array(nx * ny * 3);
  const lim = Math.PI - SEAM, latLim = Math.PI / 2 - 1e-4;
  for (let j = 0; j < ny; j++) {
    const lat = -latLim + (2 * latLim * j) / rows;
    for (let i = 0; i < nx; i++) {
      const lng = -lim + (2 * lim * i) / cols;
      const [x, y, z] = lonLatToSphere(lng, lat, r);
      const o = (j * nx + i) * 3;
      position[o] = x; position[o + 1] = y; position[o + 2] = z;
    }
  }
  const index = new Uint32Array(cols * rows * 6);
  let k = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    index[k++] = a; index[k++] = c; index[k++] = b;
    index[k++] = b; index[k++] = c; index[k++] = d;
  }
  return { position, index };
}
