/** The wonder we build ourselves (docs/SPEC_REALISM.md 18.7): three shapes, a house of prayer after the faith of the country, and the works while it rises. */
import { C, M, type Kit, type Model } from './kit';

const PI = Math.PI;
/** A square of trees and paving with water in front: every one of them is a place to walk to. */
const square = (k: Kit, r = 14) => { k.ground(r * 2, r * 2, '#ddd0b2', 0.5); for (const s of [-1, 1]) for (let i = 0; i < (k.near ? 5 : 3); i++) k.tree(s * (r - 1.6), -r + 3 + (i * (r * 2 - 6)) / (k.near ? 4 : 2), 1.1); };

/** A tower that turns as it climbs, with a hall of light at the top. */
export const ourTower: Model = (k) => {
  square(k); const g = '#7f9fae', w = '#efe9da', n = k.near ? 26 : 13, H = 66, at = (u: number) => 6.2 - 3.3 * u ** 0.8;
  k.box(17, 3.4, 17, 0, 0.5, 0, w, 'stone'); for (let e = 0; e < 4; e++) k.group(() => k.arch(15, 3, 0.4, 1.6, 2.4, 0, 0.6, 8.6, w, { n: 5, back: M.night }), 0, 0, 0, (e * PI) / 2);
  for (let i = 0; i < n; i++) { const u = i / n, r = at(u), h = H / n, a = PI / 4 + u * PI * 0.5, y = 3.9 + u * H; k.poly(4, r * 1.41, r * 1.38, h * 0.8, 0, y, 0, g, 'pane', a); k.poly(4, r * 1.5, r * 1.5, h * 0.2, 0, y + h * 0.8, 0, w, 'paint', a); }
  const y = 3.9 + H; k.cyl(4.6, 4.6, 0.7, 0, y, 0, w, 'paint', 18); k.cyl(3.4, 3.4, 2.4, 0, y + 0.7, 0, C.lamp, 'lamp', 18); k.cyl(4.2, 3.2, 0.8, 0, y + 3.1, 0, w, 'paint', 18); k.cone(1.5, 13, 0, y + 3.9, 0, M.gold, 'metal', 8); k.ball(0.35, 0, y + 17, 0, C.lamp, 'hot');
};
/** A hall for music and pictures: a great lattice dome on a ring of pillars, over water. */
export const ourHall: Model = (k) => {
  k.disc(15.4, M.water, 0.5, 'pane'); k.cyl(12.4, 12, 1.2, 0, 0.3, 0, M.stone, 'stone', 30); k.box(5, 1.1, 9, 0, 0.3, 11.6, M.stone, 'stone'); const w = '#f5f1e6', R = 10;
  k.cyl(8.4, 8.4, 5.4, 0, 1.5, 0, M.night, 'pane', 28); k.round(k.near ? 22 : 11, 10.6, (x, z) => k.cyl(0.42, 0.36, 5.4, x, 1.5, z, w, 'paint', 8)); k.cyl(11.6, 11.6, 1, 0, 6.9, 0, w, 'paint', 30); k.dome(R - 0.35, 0, 7.8, 0, '#8fb2bd', 0.92, 'pane');
  const ribs = k.near ? 16 : 8, p = (a: number, v: number): [number, number, number] => [Math.cos(v) * Math.sin(a) * R, 7.8 + Math.sin(v) * R * 0.92, Math.cos(v) * Math.cos(a) * R], rows = k.near ? 6 : 3;
  for (let i = 0; i < ribs; i++) for (let j = 0; j < rows; j++) { const v = (j / rows) * PI * 0.46, q = ((j + 1) / rows) * PI * 0.46, a = (i / ribs) * PI * 2, d = PI / ribs; for (const s of [-1, 1]) k.bar(p(a + s * d * j, v), p(a + s * d * (j + 1), q), 0.2, w, 'paint', 4); }
  k.cyl(1.9, 1.4, 1.6, 0, 16.6, 0, w, 'paint', 14); k.cyl(1.2, 1.2, 1.2, 0, 18.2, 0, C.lamp, 'lamp', 12); k.cone(1.6, 2.6, 0, 19.4, 0, M.gold, 'metal', 12);
};
/** Three blades of stone that lean together over a flame. */
export const ourMonument: Model = (k) => {
  square(k); const w = '#ece4d0', y = k.steps(22, 22, 4, 0.5, M.stone) + 0.1; k.disc(0.1);
  for (let i = 0; i < 3; i++) k.group(() => { k.shape([[-3, 8.4], [3, 8.4], [1.9, 4.4], [-1.9, 4.4]], [[-1.7, 3.7], [1.7, 3.7], [1.2, 1.9], [-1.2, 1.9]], y, y + 24, w); k.shape([[-1.7, 3.7], [1.7, 3.7], [1.2, 1.9], [-1.2, 1.9]], [[-0.5, 1.5], [0.5, 1.5], [0.3, 0.5], [-0.3, 0.5]], y + 24, y + 46, w); if (k.near) for (let j = 1; j < 6; j++) k.box(4.6 - j * 0.44, 0.24, 0.5, 0, y + j * 4, 8.3 - j * 0.78, M.gold, 'metal'); }, 0, 0, 0, (i * PI * 2) / 3);
  k.cyl(0.5, 0.2, 9, 0, y + 45.6, 0, M.gold, 'metal', 8); k.cyl(1.5, 2.1, 1.4, 0, y, 0, M.dark, 'metal', 12); k.cone(1.2, 3, 0, y + 1.4, 0, '#ffb14a', 'hot', 8);
};
/** Houses of prayer: a mosque, a cathedral, a temple, a stupa, a pagoda, each of white stone and gold. */
export const ourMosque: Model = (k) => {
  k.box(30, 0.8, 28, 0, 0, 0, M.marble, 'stone'); const w = '#f5f0e3', d = '#3f8f8d'; k.box(17, 7, 15, 0, 0.8, -4, w); for (let e = 0; e < 4; e++) if (e !== 1) k.group(() => k.arch(e === 2 ? 17 : 15, 6.4, 0.5, 2, 4.8, 0, 0.8, e === 0 ? 3.6 : e === 2 ? 11.7 : 8.6, w, { n: 5, sharp: 0.4, back: '#cfc4a6' }), 0, 0, 0, (e * PI) / 2);
  k.box(6, 10, 1.6, 0, 0.8, 4, w); k.niche(4, 8, 0, 0.8, 4.9, d); k.cap(6, 0, 7.8, -4, d, { drum: 3, wall: w }); for (const [x, z] of [[-6, 1], [6, 1], [-6, -9], [6, -9]]) k.cap(2, x, 7.8, z, d, { drum: 1, wall: w });
  for (const x of [-12.6, 12.6]) for (const z of [-11.4, 11.4]) k.minaret(x, z, 27, 1.05, w, d, { rings: 2, y: 0.8 }); k.box(9, 0.2, 6, 0, 0.75, 9, M.water, 'pane');
};
export const ourCathedral: Model = (k) => {
  k.ground(26, 30, M.stone, 0.6); const w = '#e6dcc4', r = '#6b7f86'; k.box(8.6, 13, 20, 0, 0.6, -2, w); k.gable(9.4, 6, 20.4, 0, 13.6, -2, r); k.box(20, 12, 7.6, 0, 0.6, -5, w); k.gable(8.4, 5.4, 20.4, 0, 12.6, -5, r, PI / 2);
  k.poly(8, 4.6, 4.6, 6, 0, 13.6, -5, w); k.dome(4.6, 0, 19.6, -5, '#7fa595', 1.25); k.cyl(1, 1, 2, 0, 25.2, -5, w, 'paint', 8); k.cone(1.1, 3.6, 0, 27.2, -5, M.gold, 'metal', 8);
  for (const x of [-6, 6]) { k.box(5, 24, 5, x, 0.6, 9, w); for (let i = 1; i < 4; i++) { k.box(5.5, 0.5, 5.5, x, i * 6.2, 9, '#d3c6a8'); k.niche(1.7, 3.8, x, i * 6.2 + 1, 11.55, M.dark, 0, 0.6); } k.poly(8, 3, 0.05, 13, x, 24.6, 9, r); k.cone(0.3, 2, x, 37, 9, M.gold, 'metal', 5); }
  k.box(7.4, 14, 1, 0, 0.6, 10.6, w); k.gable(7.6, 4, 1.2, 0, 14.6, 10.6, w); k.niche(3, 6, 0, 0.7, 11.15, M.dark, 0, 0.5); k.cyl(1.9, 1.9, 0.3, 0, 11, 11, C.lamp, 'lamp', 16);
  for (const s of [-1, 1]) for (let i = 0; i < (k.near ? 4 : 2); i++) k.niche(1.1, 7, s * 4.36, 3, 1.5 + i * 1.5, C.lamp, (s * PI) / 2, 0.6, 'lamp');
};
export const ourTemple: Model = (k) => {
  const y = k.steps(28, 28, 4, 0.7, '#e2cfa6', 0, 0, 1.2), w = '#ecdcb8', g = M.gold; for (const [x, z, s] of [[0, -3, 1], [-8, 6, 0.42], [8, 6, 0.42], [-8, -9, 0.42], [8, -9, 0.42]] as const) k.group(() => {
    k.box(9, 5, 9, 0, 0, 0, w, 'stone'); for (let e = 0; e < 4; e++) k.group(() => k.niche(3, 4, 0, 0, 4.55, M.dark), 0, 0, 0, (e * PI) / 2); const n = k.near ? 12 : 6; for (let i = 0; i < n; i++) { const u = i / n, r = 4.7 * (1 - u ** 1.7 * 0.8), h = 21 / n; k.poly(8, r * 1.12, r, h * 0.72, 0, 5 + u * 21, 0, i % 2 ? w : '#dcc48f'); k.poly(8, r * 1.2, r * 1.2, h * 0.28, 0, 5 + (u + 0.72 / n) * 21, 0, '#c99f5c'); }
    k.ball(1.5, 0, 26.4, 0, g, 'metal', [1, 0.5, 1]); k.cone(0.7, 4, 0, 26.8, 0, g, 'metal', 8); }, x, y, z, 0, s);
  k.box(11, 4.6, 8, 0, y, 7, w, 'stone'); k.arch(11, 4.4, 0.4, 1.8, 3.4, 0, y, 11.1, w, { n: 4, back: M.dark }); for (let i = 0; i < 4; i++) k.box(11 - i * 2.4, 1.1, 8 - i * 1.6, 0, y + 4.6 + i * 1.1, 7, i % 2 ? '#dcc48f' : w); k.cone(0.6, 2.4, 0, y + 9, 7, g, 'metal', 8);
};
export const ourPagoda: Model = (k) => {
  const y = k.steps(24, 24, 3, 0.8, M.stone, 0, 0, 1.4), red = '#a3442f', roof = '#4d6a58'; k.row(-10, 10, 10, 10, 9, 0.22, 1.4, y - 0.8, M.marble);
  for (let i = 0; i < 7; i++) { const w = 13 - i * 1.25, h = 4 - i * 0.18, b = y + i * 4.7 - i * (i - 1) * 0.11; k.box(w * 0.72, h, w * 0.72, 0, b, 0, i ? red : '#8f3b2a'); for (let e = 0; e < (k.near ? 4 : 0); e++) k.group(() => k.arch(w * 0.7, h * 0.86, 0.2, w * 0.13, h * 0.62, 0, b, w * 0.37, red, { n: 3, back: C.lamp }), 0, 0, 0, (e * PI) / 2); k.tiles(w * 1.16, w * 1.16, 1.7, 0, b + h, 0, roof, 0.9, 0.1); }
  const t = y + 7 * 4.7 - 4.4; k.cyl(0.9, 0.6, 1, 0, t + 0.6, 0, M.gold, 'metal', 10); for (let i = 0; i < 6; i++) k.cyl(0.9 - i * 0.1, 0.9 - i * 0.1, 0.3, 0, t + 2 + i * 1.1, 0, M.gold, 'metal', 10); k.cyl(0.18, 0.05, 10, 0, t + 1.6, 0, M.gold, 'metal', 6);
};
export const ourStupa: Model = (k) => {
  const w = '#f4efe2', g = '#dcaa3a', y = k.steps(28, 28, 5, 0.9, w, 0, 0, 1.5); k.turn([[8.6, 0], [8.9, 1.4], [8, 2.2], [7.8, 6], [6.6, 9.6], [4.2, 12.2], [2.6, 13.2]], 0, y, 0, g, 'metal', 30); k.box(4, 2.6, 4, 0, y + 13, 0, g, 'metal'); k.turn([[2.4, 0], [2, 3], [1.2, 9], [0.5, 15], [0.05, 21]], 0, y + 15.6, 0, g, 'metal', 16); if (k.near) for (let i = 0; i < 6; i++) k.cyl(2.3 - i * 0.3, 2.3 - i * 0.3, 0.3, 0, y + 16.8 + i * 2, 0, '#b9861f', 'metal', 16);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.turn([[2, 0], [2, 1.4], [1.3, 3], [0.6, 4], [0.4, 6], [0.03, 9.6]], a * 11.4, 0.9, b * 11.4, g, 'metal', 14); for (let e = 0; e < 4; e++) k.group(() => { k.box(3, 5.2, 2, 0, y, 8.4, w); k.niche(1.6, 3.6, 0, y, 9.45, M.dark); k.gable(3.4, 2.6, 2.4, 0, y + 5.2, 8.4, g); k.box(3, 0.8, 7, 0, 0, 14, w, 'stone'); }, 0, 0, 0, (e * PI) / 2);
};
/** A crane of the building place. */
const crane = (k: Kit, x: number, z: number, h: number, ry: number) => k.group(() => { const y = '#d09a35'; k.lattice([0, 0, 0.7], [0, 0, 0.7], 0.5, h, 9, 0.12, y); k.box(1.8, 1.5, 1.8, 0, h, 0, y); k.lattice([0, 0, 0.1], [0, 0, 0.1], h + 1.5, h + 5, 1, 0.12, y); k.bar([-5, h + 1.8, 0], [15, h + 1.8, 0], 0.3, y, 'paint', 4); k.bar([0, h + 5, 0], [12, h + 1.9, 0], 0.08, M.dark, 'paint', 3); k.bar([0, h + 5, 0], [-4.6, h + 1.9, 0], 0.08, M.dark, 'paint', 3); k.box(2, 1.6, 1.4, -4.6, h + 0.6, 0, M.grey); k.bar([10, h + 1.7, 0], [10, h - 7, 0], 0.06, M.dark, 'paint', 3); k.box(2, 0.5, 1, 10, h - 7.5, 0, M.iron); }, x, 0, z, ry);
const yard = (k: Kit) => { k.box(28, 0.4, 28, 0, 0, 0, '#b59a72', 'stone'); for (const s of [-1, 1]) { k.box(28, 1.6, 0.25, 0, 0.3, s * 14, '#c9b48c'); k.box(0.25, 1.6, 28, s * 14, 0.3, 0, '#c9b48c'); } for (let i = 0; i < 3; i++) { k.box(4, 1.8, 2, -10, 0.4, -9 + i * 2.6, ['#5d7f92', '#a9573f', '#5d7f92'][i]); k.box(3, 0.8 + i * 0.4, 1.6, 10.6, 0.4, 8 - i * 2.4, i % 2 ? M.brown : M.grey, 'stone'); } };
/** The first half of the work: the pit, the first walls, a crane. */
export const ourWorks: Model = (k) => { yard(k); k.box(16, 0.5, 16, 0, 0.3, 0, '#8d7450', 'stone'); k.box(14, 1.6, 14, 0, 0.6, 0, M.grey, 'stone'); for (const x of [-5.4, -1.8, 1.8, 5.4]) for (const z of [-5.4, -1.8, 1.8, 5.4]) k.box(0.7, 3 + ((x * 7 + z * 3) & 3), 0.7, x, 2.2, z, '#c4beb0'); crane(k, -9.5, 6, 24, 0.5); };
/** The second half: it stands behind its scaffolding, and two cranes swing over it. */
export const ourRising: Model = (k) => { yard(k); const n = k.near ? 8 : 4, H = 26; for (let i = 0; i < n; i++) { const y = 0.4 + (i * H) / n; k.box(11.4, 0.5, 11.4, 0, y, 0, '#cfc8b8', 'stone'); k.box(9, H / n - 0.5, 9, 0, y + 0.5, 0, i > n * 0.6 ? '#9b9484' : '#a9b6b8', i > n * 0.6 ? 'paint' : 'pane'); }
  for (let e = 0; e < 4; e++) k.group(() => { for (let i = 0; i <= 6; i++) k.bar([-6.4 + i * 2.13, 0.4, 6.4], [-6.4 + i * 2.13, H - 2, 6.4], 0.1, M.wood, 'paint', 4); for (let j = 1; j < (k.near ? 8 : 4); j++) k.box(13, 0.14, 0.9, 0, (j * H) / (k.near ? 8 : 4) - 1, 6.4, '#b98f5a'); }, 0, 0, 0, (e * PI) / 2);
  crane(k, -9.8, 6, 36, 0.4); crane(k, 9.6, -7, 31, 2.7); };
