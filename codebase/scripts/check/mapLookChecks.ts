/** The look of the map (docs/SPEC_SHIP.md 4 and 7): country colours, the lines, the ground pictures, and who is shown to hold what. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import colours from '@/config/countryColours.json';
import { countryColour } from '@/config/countryColours';
import { LOOK, TILES } from '@/config/mapLook';
import { cbLab, dist, lab } from '@/map/art/colourMaths.mjs';
import { GroundTiles } from '@/map/land/GroundTiles';
import { Sides } from '@/map/land/sides';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { neighbours } from '@/sim/graph';

interface Tools { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }

export function mapLookChecks({ run, ok, freshCampaign }: Tools) {
  run('map colours: neighbours are far apart, in light and dark too, and for colour-blind eyes', () => {
    const world = useWorldStore.getState(), of = colours as Record<string, string[]>;
    const land = [...world.provinces.values()].filter((p) => !p.isSea), border = new Set<string>(), next = new Map<string, Set<string>>();
    for (const p of land) for (const q of neighbours(p.id)) {
      const b = world.provinces.get(q); if (!b || b.isSea || b.nationId === p.nationId) continue;
      border.add([p.nationId, b.nationId].sort().join('|'));
      (next.get(p.nationId) ?? next.set(p.nationId, new Set()).get(p.nationId)!).add(b.nationId);
    }
    const missing = [...world.nations.keys()].filter((id) => !of[id]);
    ok(missing.length === 0, `every country has its two colours (${missing.length} have none${missing.length ? ': ' + missing.slice(0, 5).join(', ') : ''})`);
    const closest = (pairs: Iterable<string>, k: number, eye: (h: string) => number[]) => { let m = 1e9, who = ''; for (const s of pairs) { const [a, b] = s.split('|'); if (!of[a] || !of[b]) continue; const d = dist(eye(of[a][k]), eye(of[b][k])); if (d < m) { m = d; who = s; } } return { m, who }; };
    // Measured 2026-12-23 when the colours were chosen (scripts/art/build-colours.mjs): 39.2 and 31.8. The spec asked for 30; before, the closest pair was 11.6.
    const n = closest(border, 0, lab), b = closest(border, 1, cbLab);
    ok(border.size > 280 && n.m >= 38, `countries that share a border differ by at least 38 (closest ${n.who}: ${n.m.toFixed(1)}, over ${border.size} borders)`);
    ok(b.m >= 30, `and by at least 30 for red-green colour blindness with the second set (closest ${b.who}: ${b.m.toFixed(1)})`);
    const second = new Set<string>(); for (const s of next.values()) for (const x of s) for (const y of s) if (x < y && !border.has(`${x}|${y}`)) second.add(`${x}|${y}`);
    const two = closest(second, 0, lab);
    ok(two.m >= 22, `two countries with a common neighbour differ by at least 22 (closest ${two.who}: ${two.m.toFixed(1)})`);
    let dark = 1e9; for (const s of border) { const [x, y] = s.split('|'); if (of[x] && of[y]) dark = Math.min(dark, Math.abs(lab(of[x][0])[0] - lab(of[y][0])[0])); }
    ok(dark >= 6, `neighbours differ in light and dark too, so they part without colour (least ${dark.toFixed(1)})`);
    const loud = Object.entries(of).filter(([, [h]]) => { const [, a, b] = lab(h), hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360; return Math.hypot(a, b) > (hue > 170 && hue < 250 ? 52 : hue > 315 && hue < 350 ? 64 : 88); });
    ok(loud.length === 0, `paint, not neon (${loud.map(([id]) => id).join(', ') || 'none too loud'})`);
    const sea = [LOOK.sea.deep, LOOK.sea.mid].map((h) => lab(h)), drowned = Object.entries(of).filter(([, [h]]) => sea.some((s) => dist(lab(h), s) < 12));
    ok(drowned.length === 0, `no country looks like the sea (${drowned.map(([id]) => id).join(', ') || 'none'})`);
    ok([...world.provinces.values()].every((p) => p.isSea || !p.nationId || countryColour(p.nationId, false) !== ''), 'every place on land has an owner with a colour');
  });

  run('map lines: every border and coast is there once, and the land has no hole', () => {
    const b = readFileSync('public/data/map/lines.bin'), n = b.length / 24, world = useWorldStore.getState().provinces; let bad = 0, coast = 0; const pairs = new Set<number>(), end = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const l = b.readUInt32LE(i * 24 + 16), r = b.readUInt32LE(i * 24 + 20);
      if ((l && !world.has(l)) || (r && !world.has(r)) || l === r) bad++;
      if (!l || !r) coast++; else pairs.add(Math.min(l, r) * 65536 + Math.max(l, r));
      for (const o of [0, 8]) { const k = b.readFloatLE(i * 24 + o).toFixed(5) + ',' + b.readFloatLE(i * 24 + o + 4).toFixed(5); end.set(k, (end.get(k) ?? 0) + 1); }
    }
    ok(Number.isInteger(n) && n > 130_000 && bad === 0, `${n} lines, each between two places that exist (${bad} do not)`);
    ok(coast > 20_000 && coast < n / 3, `${coast} of them are coast`);
    const loose = [...end.values()].filter((c) => c === 1).length;
    ok(loose / end.size < 0.002, `the lines join up: ${loose} of ${end.size} ends hang loose`);
    let without = 0, all = 0; for (const p of world.values()) if (!p.isSea) for (const q of neighbours(p.id)) if (q > p.id && !world.get(q)?.isSea) { all++; if (!pairs.has(p.id * 65536 + q)) without++; }
    ok(without / all < 0.02, `places that touch have a line between them (${without} of ${all} pairs do not: they meet at a point or across water)`);
    // the one hole the source has (northern Mauritania) stays closed: a point in the middle of it is land
    const f = (name: string) => { const x = readFileSync('public/data/map/' + name); return x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength); };
    const xy = new Float32Array(f('fill.bin')), idx = new Uint32Array(f('fill_idx.bin')), at: [number, number] = [-0.1139, 0.5104]; let inside = false;
    for (let i = 0; i < idx.length && !inside; i += 3) { const s = (p: number, q: number) => (xy[q * 2] - xy[p * 2]) * (at[1] - xy[p * 2 + 1]) - (xy[q * 2 + 1] - xy[p * 2 + 1]) * (at[0] - xy[p * 2]); const u = s(idx[i], idx[i + 1]), v = s(idx[i + 1], idx[i + 2]), w = s(idx[i + 2], idx[i]); inside = (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0); }
    ok(inside, 'the north of Mauritania is land, not a piece of sea in the desert');
  });

  run('map ground: every tile the index names is there, no land lacks one, and it all fits the installer', () => {
    const index = JSON.parse(readFileSync('public' + TILES.index, 'utf8')) as [number, number][][]; let gone = 0, bytes = 0, spare = 0;
    index.forEach((list, level) => { const files = new Set(readdirSync(`public/data/ground/${level}`)); for (const [x, y] of list) if (!files.delete(`${x}_${y}.webp`)) gone++; spare += files.size; for (const [x, y] of list) if (existsSync('public' + TILES.url(level, x, y))) bytes += readFileSync('public' + TILES.url(level, x, y)).length; });
    ok(index.length === TILES.widths.length && gone === 0 && spare === 0, `${index.map((l) => l.length).join(' + ')} tiles in ${index.length} levels, none missing (${gone}) and none left over (${spare})`);
    ok(bytes < 90e6, `the ground takes ${(bytes / 1e6).toFixed(0)} MB`);
    const top = index.length - 1, have = new Set(index[top].map(([x, y]) => `${x},${y}`)), nx = TILES.widths[top] / TILES.px; let bare = 0, land = 0;
    const M = Math.sqrt(3) / 2, A = [1.340264, -0.081106, 0.000893, 0.003796];
    for (const p of useWorldStore.getState().provinces.values()) {
      if (p.isSea || !p.centroid) continue; land++;
      const [x, y] = p.centroid; let l = y; for (let k = 0; k < 8; k++) { const l2 = l * l, l6 = l2 ** 3; l -= (l * (A[0] + A[1] * l2 + l6 * (A[2] + A[3] * l2)) - y) / (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2)); }
      const l2 = l * l, l6 = l2 ** 3, lng = (M * x * (A[0] + 3 * A[1] * l2 + l6 * (7 * A[2] + 9 * A[3] * l2))) / Math.cos(l), lat = Math.asin(Math.max(-1, Math.min(1, Math.sin(l) / M)));
      if (!have.has(`${Math.min(nx - 1, Math.floor((lng / (2 * Math.PI) + 0.5) * nx))},${Math.min(nx / 2 - 1, Math.floor((0.5 - lat / Math.PI) * (nx / 2)))}`)) bare++;
    }
    ok(bare / land < 0.001, `every place on land has its sharpest picture (${bare} of ${land} do not)`);
    ok(existsSync('public' + TILES.sheet) && existsSync('public' + TILES.floor), 'the sheet of the whole world and the floor of the sea are there');
  });

  run('map ground on the card: no place on it is ever lost, however long the map is moved', () => {
    const g = globalThis as unknown as { fetch: unknown }, real = g.fetch; g.fetch = () => new Promise(() => {});
    try {
      const slots = 12, t = new GroundTiles(slots, 2, () => {}) as unknown as { waiting: unknown[]; there: Map<number, unknown>; free: number[]; frame: number; upload: (r: unknown) => void }, bitmap = { close: () => {} };
      const card = { initTexture: () => {}, getContext: () => new Proxy({}, { get: () => () => {} }), properties: { get: () => ({ __webglTexture: {} }) }, state: { bindTexture: () => {} } };
      for (let n = 0; n < 400; n++) { t.frame += 3; const x = (n * 7) % 60; for (const twice of [x, x, x + 1]) t.waiting.push({ tile: { level: 2, x: twice, y: 5, slot: -1, born: 0, used: t.frame }, bitmap }); while (t.waiting.length) t.upload(card); }
      ok(t.there.size + t.free.length === slots && t.there.size === slots, `after 1,200 tiles, a third of them twice, all ${slots} places are in use or free (${t.there.size} and ${t.free.length})`);
    } finally { g.fetch = real; }
  });

  run('map stripes: held land shows both colours, land being taken shows how far, and a peace clears it', () => {
    freshCampaign('IND');
    const w = useWorldStore.getState(), provinces = [...w.provinces.values()], nations = [...w.nations.values()], sides = new Sides(provinces, nations);
    const theirs = provinces.find((p) => p.nationId === 'PAK' && !p.isSea)!, other = provinces.find((p) => p.nationId === 'PAK' && !p.isSea && p.id !== theirs.id)!;
    sides.sync();
    const at = (id: number) => { const d = sides.texture.image.data as Float32Array; return [d[id * 4], d[id * 4 + 1], d[id * 4 + 2], d[id * 4 + 3]]; };
    ok(at(theirs.id)[0] > 0 && at(theirs.id)[0] === at(theirs.id)[1], 'in peace the owner holds it: one colour');
    useUnitStore.setState((s) => ({ control: { ...s.control, [theirs.id]: 'IND' }, contest: { ...s.contest, [other.id]: { by: 'IND', p: 0.4 } } as never }));
    const c = sides.sync();
    ok(c.any && c.held && at(theirs.id)[1] !== at(theirs.id)[0], 'held by us: two colours');
    ok(at(other.id)[2] === at(theirs.id)[1] && Math.abs(at(other.id)[3] - 0.4) < 1e-6, 'being taken by us: our colour, 40% of the way');
    ok(!sides.sync().any, 'nothing is painted again when nothing changed');
    useUnitStore.setState((s) => { const control = { ...s.control }, contest = { ...s.contest }; delete control[theirs.id]; delete contest[other.id]; return { control, contest }; });
    sides.sync();
    ok(at(theirs.id)[1] === at(theirs.id)[0] && at(other.id)[2] === 0, 'given back: one colour again');
    sides.dispose();
  });
}
