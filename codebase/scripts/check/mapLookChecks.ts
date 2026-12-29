/** The look of the map (docs/SPEC_SHIP.md 4 and 7): country colours, the lines, the stepped land, and who is shown to hold what. */
import { existsSync, readFileSync } from 'node:fs';
import colours from '@/config/countryColours.json';
import { CROSSINGS } from '@/config/crossings';
import { isUnfounded } from '@/sim/sovereignty';
import { countryColour } from '@/config/countryColours';
import { LOOK, MAP_LIGHT, STEPS } from '@/config/mapLook';
import { cbLab, dist, lab } from '@/map/art/colourMaths.mjs';
import { KINDS, readSteps } from '@/map/land/Steps';
import { equalEarth } from '@/map/data/sphere';
import { allZones, zoneCorners } from '@/sim/zones';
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
      if (CROSSINGS.some((x) => (x.a === p.id && x.b === q) || (x.b === p.id && x.a === q))) continue; // a tunnel or a bridge over the sea: they do not touch on the map
      const b = world.provinces.get(q); if (!b || b.isSea || b.nationId === p.nationId) continue;
      border.add([p.nationId, b.nationId].sort().join('|'));
      (next.get(p.nationId) ?? next.set(p.nationId, new Set()).get(p.nationId)!).add(b.nationId);
    }
    const missing = [...world.nations.keys()].filter((id) => !of[id] && !isUnfounded(id));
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
    const { day } = MAP_LIGHT, sea = [day.sea, ...day.shelf].map((h) => lab(h)), drowned = Object.entries(of).filter(([, [h]]) => sea.some((s) => dist(lab(h), s) < 12));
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

  // The owner missed the stepped land when photographs took its place (2026-12-24): it must not vanish again.
  run('map steps: the land rises in cut steps that follow the zones, and they are drawn when the map is near', () => {
    const DIR = 'public/data/map/', head = JSON.parse(readFileSync(DIR + 'steps.json', 'utf8')) as { zones: number; kinds: string[]; counts: number[] }, b = readFileSync(DIR + 'steps.bin'), bin = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    const zones = [...allZones()], xy = zoneCorners(), { kind, height, index } = readSteps(head, bin, zones, xy.length / 2), at = (z: { po: number }) => height[z.po / 2];
    ok(head.zones === zones.length && index.length === head.counts[0] && head.kinds.join() === KINDS.join(), `${zones.length} zones, ${index.length / 3} triangles`);
    ok(zones.every((z) => KINDS[kind[z.po / 2] - 1] === z.t), 'each zone has the flat colour of its own kind of land');
    // a triangle never leaves its zone, so no step can cross the border of a zone or a province
    const of = new Uint32Array(xy.length / 2); zones.forEach((z, i) => { const n = z.pr.reduce((x, y) => x + y, 0); of.fill(i, z.po / 2, z.po / 2 + n); });
    let astray = 0, disorder = 0; for (let i = 0; i < index.length; i += 3) if (of[index[i]] !== of[index[i + 1]] || of[index[i]] !== of[index[i + 2]]) astray++;
    head.counts.forEach((n, step) => { for (let i = 0; i < index.length; i += 300) if (i < n !== height[index[i]] >= step) disorder++; });
    ok(astray === 0 && disorder === 0, `no step crosses a border (${astray}), and each step is under the next (${disorder} out of order)`);
    const share = (t: string) => { const l = zones.filter((z) => z.t === t); return l.filter((z) => at(z) > 0).length / l.length; }, mean = (t: string) => { const l = zones.filter((z) => z.t === t); return l.reduce((s, z) => s + at(z), 0) / l.length; };
    ok(['GRASSLAND', 'DESERT', 'FOREST', 'SWAMP'].every((t) => share(t) === 0), 'flat land stays flat');
    ok(share('MOUNTAINS') > 0.9 && share('ALPINE') > 0.9 && mean('HILLS') < mean('HIGHLANDS') && mean('HIGHLANDS') < mean('MOUNTAINS'), `hills, highlands and mountains rise one above the other (${['HILLS', 'HIGHLANDS', 'MOUNTAINS', 'ALPINE'].map((t) => mean(t).toFixed(1)).join(', ')} steps)`);
    const near = (lng: number, lat: number) => { const [x, y] = equalEarth((lng * Math.PI) / 180, (lat * Math.PI) / 180); return Math.max(...zones.filter((z) => Math.hypot(z.c[0] - x, z.c[1] - y) < 0.02).map(at)); };
    ok([[86, 28], [10, 46.6], [-69, -16]].every(([x, y]) => near(x, y) >= 4) && near(80, 26) <= 1, 'the Himalaya, the Alps and the Andes stand high; the plain of the Ganges does not');
    const land = readFileSync('src/map/land/LandLayer.ts', 'utf8');
    ok(STEPS.full >= 0.25 && STEPS.start > STEPS.full && /col = stepped\(own/.test(land) && /this\.steps\.render\(/.test(land), `they show from ${STEPS.start} down and are whole from ${STEPS.full}`);
    ok(!existsSync('public/data/ground') && !/uTiles|GroundTiles/.test(land), 'and no photograph lies over them');
  });

  run('map stripes: held land shows both colours, land only fought over does not, and a peace clears it', () => {
    freshCampaign('IND');
    const w = useWorldStore.getState(), provinces = [...w.provinces.values()], nations = [...w.nations.values()], sides = new Sides(provinces, nations);
    const theirs = provinces.find((p) => p.nationId === 'PAK' && !p.isSea)!, other = provinces.find((p) => p.nationId === 'PAK' && !p.isSea && p.id !== theirs.id)!;
    sides.sync();
    const at = (id: number) => { const d = sides.texture.image.data as Float32Array; return [d[id * 4], d[id * 4 + 1], d[id * 4 + 2], d[id * 4 + 3]]; };
    ok(at(theirs.id)[0] > 0 && at(theirs.id)[0] === at(theirs.id)[1], 'in peace the owner holds it: one colour');
    useUnitStore.setState((s) => ({ control: { ...s.control, [theirs.id]: 'IND' }, contest: { ...s.contest, [other.id]: { by: 'IND', p: 0.4 } } as never }));
    const c = sides.sync();
    ok(c.any && c.held && at(theirs.id)[1] !== at(theirs.id)[0], 'held by us: two colours');
    ok(at(other.id)[1] === at(other.id)[0] && at(other.id)[2] === 0, 'fought over but not held: no stripes, the ring round the town tells it');
    ok(!sides.sync().any, 'nothing is painted again when nothing changed');
    useUnitStore.setState((s) => { const control = { ...s.control }, contest = { ...s.contest }; delete control[theirs.id]; delete contest[other.id]; return { control, contest }; });
    sides.sync();
    ok(at(theirs.id)[1] === at(theirs.id)[0] && at(other.id)[2] === 0, 'given back: one colour again');
    sides.dispose();
  });
}
