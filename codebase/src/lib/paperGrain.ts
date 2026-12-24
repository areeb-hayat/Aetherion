/** The grain of the paper: fine speckle and short fibres on a square that repeats without a seam. One sheet, for the panels (as a picture) and the map (as a texture). Our own, made here. */
export const GRAIN = 256;
let made: Float32Array | null = null;

/** How much lighter or darker each point is than the sheet, about -1 to 1. */
export function grain(): Float32Array {
  if (made) return made;
  const n = GRAIN, out = new Float32Array(n * n); let seed = 20261224;
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const at = (x: number, y: number) => ((y + n) % n) * n + ((x + n) % n);
  // speckle, twice: point by point, and in small soft clumps
  const raw = Float32Array.from({ length: n * n }, () => r() * 2 - 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += raw[at(x + i, y + j)];
    out[y * n + x] = raw[y * n + x] * 0.34 + (sum / 9) * 0.9;
  }
  // fibres: short bent hairs, half of them light
  for (let k = 0; k < 210; k++) {
    let x = r() * n, y = r() * n, a = r() * Math.PI * 2; const turn = (r() - 0.5) * 0.22, long = 6 + r() * 16, tone = (r() < 0.5 ? 1 : -1) * (0.35 + r() * 0.45);
    for (let s = 0; s < long; s++) { const o = at(Math.floor(x), Math.floor(y)); out[o] = out[o] * 0.4 + tone; x += Math.cos(a); y += Math.sin(a); a += turn; }
  }
  return (made = out);
}

/** The grain as a see-through picture to lay over any flat colour, for CSS. Empty where there is no canvas (the checks). */
export function grainUrl(strength: number): string {
  const c = typeof document === 'undefined' ? null : document.createElement('canvas'), g = c?.getContext('2d'); if (!c || !g) return 'none';
  c.width = c.height = GRAIN; const d = g.createImageData(GRAIN, GRAIN), v = grain();
  for (let i = 0; i < v.length; i++) { const light = v[i] > 0 ? 255 : 0; d.data[i * 4] = light; d.data[i * 4 + 1] = light ? 252 : 0; d.data[i * 4 + 2] = light ? 240 : 0; d.data[i * 4 + 3] = Math.min(255, Math.abs(v[i]) * strength * 255); }
  g.putImageData(d, 0, 0); return `url(${c.toDataURL('image/png')})`;
}
