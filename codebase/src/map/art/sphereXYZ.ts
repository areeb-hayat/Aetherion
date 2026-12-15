import { toSphere } from './eqearth';

/** Projected (x, y) → globe XYZ at radius r, written into `out` at `at`. */
export function invEqualEarthXYZ(x: number, y: number, r: number, out: Float32Array, at: number): void {
  const [a, b, c] = toSphere(x, y, r);
  out[at] = a; out[at + 1] = b; out[at + 2] = c;
}
