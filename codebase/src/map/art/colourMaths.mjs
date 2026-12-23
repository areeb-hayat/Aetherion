/** Colour distances: CIE Lab, and the same as seen with red-green colour blindness (Machado 2009, both kinds side by side). Used by the
 *  script that chooses the country colours and by the check that holds it to them. */
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)]; };
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const toLab = ([r, g, b]) => { const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const PROTAN = [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998];
const DEUTAN = [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881];
const seen = (m, [r, g, b]) => [0, 3, 6].map((i) => Math.max(0, Math.min(1, m[i] * r + m[i + 1] * g + m[i + 2] * b)));
export const lab = (h) => toLab(rgb(h));
/** Six numbers: Lab as each of the two kinds sees it. */
export const cbLab = (h) => [...toLab(seen(DEUTAN, rgb(h))), ...toLab(seen(PROTAN, rgb(h)))];
/** The distance; for two eyes, the worse of the two. */
export const dist = (a, b) => { let m = 1e9; for (let k = 0; k < a.length; k += 3) m = Math.min(m, Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2])); return m; };
