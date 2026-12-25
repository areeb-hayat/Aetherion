/**
 * The mark an air force paints on its aircraft, and the army here on its vehicles and missiles: small, round, drawn by our own code. Rings
 * from the outside in, then a sign in the middle where a nation has one. A nation without a row gets rings in the colours of its flag.
 */
type Sign = 'star' | 'edged' | 'bar' | 'crescent';
interface Roundel { /** [how wide, colour], the widest first. */ rings: [number, string][]; sign?: [Sign, string, string?] }
const three = (out: string, mid: string, inn: string): Roundel => ({ rings: [[1, out], [0.71, mid], [0.36, inn]] });
export const ROUNDELS: Record<string, Roundel> = {
  PAK: { rings: [[1, '#0b4a22'], [0.55, '#f4efe2']] }, IRN: three('#2f8f4a', '#f4efe2', '#b3261e'), IND: three('#dd6a2b', '#f4efe2', '#1f6b3f'), GBR: three('#1c2b5e', '#f4efe2', '#b3262f'), FRA: three('#b8232a', '#f4efe2', '#2a5fa0'), ITA: three('#b8303a', '#f4efe2', '#1f8a50'), TUR: three('#c0202a', '#f4efe2', '#c0202a'), EGY: three('#b3262f', '#f4efe2', '#1d1b19'), NGA: three('#1b7f50', '#f4efe2', '#1b7f50'), ARG: three('#6fa3cf', '#f4efe2', '#6fa3cf'), ESP: { rings: [[1, '#b3222a'], [0.65, '#eeb62b'], [0.2, '#b3222a']] },
  JPN: { rings: [[1, '#f4efe2'], [0.9, '#b01f3a']] }, IDN: { rings: [[1, '#c42a2a'], [0.56, '#f4efe2']] }, BGD: { rings: [[1, '#155e44'], [0.56, '#c0392f']] }, UKR: { rings: [[1, '#e9c42c'], [0.54, '#2a5fa8']] }, SAU: { rings: [[1, '#155c36'], [0.87, '#f4efe2'], [0.53, '#155c36']] }, SWE: { rings: [[1, '#e9c02c'], [0.92, '#25588a'], [0.52, '#e9c02c'], [0.24, '#25588a']] }, ISR: { rings: [[1, '#f4efe2']], sign: ['star', '#233a72'] }, GRC: three('#1d3560', '#f4efe2', '#1d3560'),
  USA: { rings: [[0.62, '#1f2a4d']], sign: ['bar', '#f4efe2', '#1f2a4d'] }, CHN: { rings: [], sign: ['edged', '#c22a22', '#e9bd2c'] }, RUS: { rings: [], sign: ['edged', '#b9202a', '#f4efe2'] }, VNM: { rings: [[1, '#b9202a']], sign: ['star', '#e9c42c'] }, KOR: three('#b3262f', '#f4efe2', '#2a4f8f'), DZA: { rings: [[1, '#1f7a4a'], [0.72, '#f4efe2']], sign: ['crescent', '#b3262f'] },
};
/** One roundel in a square of `n` dots; what lies outside it stays clear. */
export function drawRoundel(g: CanvasRenderingContext2D, n: number, id: string, flag: string[]) {
  const r = ROUNDELS[id] ?? three(flag[0] ?? '#5b5a4c', flag[1] ?? '#f4efe2', flag[2] ?? flag[0] ?? '#5b5a4c'), m = n / 2, R = m * 0.96, disc = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(m, m, R * k, 0, Math.PI * 2); g.fill(); };
  const star = (k: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = R * k * (i % 2 ? 0.4 : 1); g.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q); } g.closePath(); g.fill(); };
  g.clearRect(0, 0, n, n); if (r.sign?.[0] === 'bar') { g.fillStyle = r.sign[2]!; g.fillRect(m - R, m - R * 0.26, R * 2, R * 0.52); g.fillStyle = r.sign[1]; g.fillRect(m - R * 0.94, m - R * 0.19, R * 1.88, R * 0.38); g.fillStyle = '#b3262f'; g.fillRect(m - R * 0.94, m - R * 0.06, R * 1.88, R * 0.12); }
  for (const [k, c] of r.rings) disc(k, c); if (!r.sign) return; const [kind, c, d] = r.sign; if (kind === 'star') star(0.8, c); else if (kind === 'bar') star(0.6, c); else if (kind === 'edged') { star(1, d!); star(0.78, c); } else { disc(0.42, c); g.fillStyle = r.rings[r.rings.length - 1][1]; g.beginPath(); g.arc(m + R * 0.16, m, R * 0.34, 0, Math.PI * 2); g.fill(); }
}
