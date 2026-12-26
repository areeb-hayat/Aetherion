/**
 * ============================================================================
 *  AETHERION — GEOGRAPHY  (who reaches the sea)
 * ============================================================================
 *  One question, asked by two systems that must never disagree about it: can
 *  this province build a PORT, and does this nation have a NAVY.
 *
 *  It used to be answered by a terrain guess — mangrove, wetland, swamp, or a
 *  fisheries deposit — which called 124 of the world's 276 polities landlocked,
 *  Italy and Spain and Greece and Norway among them. A peninsula that cannot
 *  build a harbour is not a rough edge; it is the feature not working.
 *
 *  The answer here is geometric: a land province reaches the sea when a sea
 *  province lies closer to it than its own radius plus the sea grid's. Both
 *  radii come from the map — the province's area, and the measured spacing of
 *  the sea layer — so nothing is guessed and the test rescales itself if the
 *  ETL's resolution ever changes.
 */
import type { Province } from '@/types';
import { hasShores, isWaterZone, shipRiverAt, shoreCell } from '@/sim/waterZones';
import { useWorldStore } from '@/store/worldStore';
import { hasZones, zonesOf } from '@/sim/zones';

/** Landlocked states that sit inside the test's error bar.
 *
 *  The sea layer is a Voronoi grid roughly 1.6 degrees across, so a coastline
 *  shorter than one cell is not resolved: Israel, Singapore, Jordan, Togo and
 *  Iraq own no sea province at all, and the only way to give them their coasts
 *  is a proximity test loose enough to also reach across a neighbour's
 *  territory. At that reach these eight land on the wrong side — every one of
 *  them either an enclave or a state whose border stops just short of a coast.
 *  Naming eight landlocked states is a smaller and far more checkable
 *  correction than naming the hundred-odd coastal ones, and the measurement
 *  that produced this list is in the check suite: 218 nations get a coast, 58
 *  known coastal states all have one, and no other landlocked state does.
 *
 *  ponytail: the real fix is a finer sea grid near coastlines in
 *  scripts/etl/build-sea.mjs (`FINE` / `NEAR_COAST`), after which every nation
 *  with a coast owns water and this list goes away. That regenerates the
 *  committed world data and re-derives land terrain with it, so it belongs in
 *  its own pass with the economy re-verified after. */
const LANDLOCKED = new Set(['ETH', 'LAO', 'BOL', 'MDA', 'SWZ', 'VAT', 'AND', 'SMR']);

/** How far a province may sit from the nearest sea centroid and still touch
 *  water, before its own radius is added: the MEASURED median spacing of the
 *  sea layer.
 *
 *  Geometrically half that spacing should do — the centroid of a sea cell sits
 *  in its middle. The full spacing is the allowance for the two things the
 *  geometry cannot see: coastlines are ragged, so a coastal province's centroid
 *  sits inland of the water it touches, and `sqrt(area)` understates the radius
 *  of a long thin province, which is what most coastal provinces are. Measured
 *  rather than assumed, so it rescales if the ETL's sea grid ever changes. */
let reach = 0;
const CELL = 0.05; // spatial-hash cell for the nearest-sea query (projected units)

interface SeaIndex {
  key: string;
  grid: Map<string, number[][]>;
  coastalProvinces: Set<number>;
}
let index: SeaIndex | null = null;
/** Who holds a coast today: land changes hands, so it is counted again whenever a border moves. */
let holders: { of: SeaIndex; rev: number; nations: Set<string> } | null = null;

const cellKey = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

/** Build the sea index once per loaded world. One pass over the provinces. */
function seaIndex(): SeaIndex {
  const world = useWorldStore.getState();
  const key = `${world.provinceCount}:${hasZones()}`;
  if (index && index.key === key) return index;

  const grid = new Map<string, number[][]>();
  const seaCentroids: number[][] = [];
  world.provinces.forEach((p) => {
    if (!p.isSea || isWaterZone(p.id)) return;
    seaCentroids.push(p.centroid);
    const k = cellKey(p.centroid[0], p.centroid[1]);
    // [x, y, sea province id] — the id for `nearestSea`.
    const entry = [p.centroid[0], p.centroid[1], p.id];
    const cell = grid.get(k);
    if (cell) cell.push(entry);
    else grid.set(k, [entry]);
  });
  reach = medianSpacing(grid, seaCentroids);

  const coastalProvinces = new Set<number>();
  // With the baked zones the answer is the coastline itself: a province is coastal when one of its zones touches the sea
  // (play test: the Forces tab called Italy landlocked off the proximity guess). The guess and the LANDLOCKED list remain only for a world without zones.
  const byZones = hasZones();
  world.provinces.forEach((p) => {
    if (p.isSea || !p.nationId) return;
    // the drawn coast itself (spec 1.4), and the towns on a great river below its last port
    if (hasShores()) { if (shoreCell(p.id) !== undefined || shipRiverAt(p.id)) coastalProvinces.add(p.id); return; }
    const zoneCoast = byZones && zonesOf(p.id).some((z) => z.g.includes('coast'));
    // the baked coastline never denies a coast; the proximity guess still adds the tiny ones the zones do not resolve (Monaco)
    // a landlocked state's ground counts only where a zone really has a coastline: near the sea is not on it
    if (!zoneCoast && (LANDLOCKED.has(world.home.get(p.id) ?? p.nationId) || !nearSea(grid, p))) return;
    coastalProvinces.add(p.id);
  });

  index = { key, grid, coastalProvinces };
  return index;
}

/** The sea layer's own median cell spacing — every sea centroid's distance to
 *  its nearest neighbour, sampled. */
function medianSpacing(grid: Map<string, number[][]>, centroids: number[][]): number {
  const d: number[] = [];
  for (let i = 0; i < centroids.length; i += 3) {
    const [x, y] = centroids[i];
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    let best = Infinity;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const o of grid.get(`${cx + a},${cy + b}`) ?? []) {
          if (o[0] === x && o[1] === y) continue;
          const dist = Math.hypot(o[0] - x, o[1] - y);
          if (dist < best) best = dist;
        }
      }
    }
    if (Number.isFinite(best)) d.push(best);
  }
  if (d.length === 0) return 0;
  d.sort((a, b) => a - b);
  return d[d.length >> 1];
}

/** Is a sea centroid within this province's own radius plus the grid's? */
function nearSea(grid: Map<string, number[][]>, p: Province): boolean {
  const [x, y] = p.centroid;
  const limit = reach + Math.sqrt(p.data.area ?? 0) * 0.707;
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  const span = Math.ceil(limit / CELL);
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      const cell = grid.get(`${cx + i},${cy + j}`);
      if (!cell) continue;
      for (const s of cell) {
        if (Math.hypot(s[0] - x, s[1] - y) <= limit) return true;
      }
    }
  }
  return false;
}

/** The sea cell a coastal province puts to sea into (WAR_MODEL slice 7c):
 *  the nearest sea centroid within the same reach the coast test uses. null
 *  for an inland province. */
export function nearestSea(p: Province): number | null {
  if (p.isSea) return p.id;
  if (hasShores()) return shoreCell(p.id) ?? shipRiverAt(p.id)?.mouth ?? null;
  if (!provinceCoastal(p)) return null;
  const { grid } = seaIndex();
  const [x, y] = p.centroid;
  const limit = reach + Math.sqrt(p.data.area ?? 0) * 0.707;
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  const span = Math.ceil(limit / CELL);
  let best: number | null = null;
  let bestD = Infinity;
  for (let i = -span; i <= span; i++) {
    for (let j = -span; j <= span; j++) {
      for (const s of grid.get(`${cx + i},${cy + j}`) ?? []) {
        const d = Math.hypot(s[0] - x, s[1] - y);
        if (d <= limit && (d < bestD || (d === bestD && best !== null && s[2] < best))) {
          best = s[2];
          bestD = d;
        }
      }
    }
  }
  return best;
}

/** Does this province reach the sea? (Gates ports.) */
export function provinceCoastal(p: Province): boolean {
  if (p.isSea) return true;
  return seaIndex().coastalProvinces.has(p.id);
}

/** Does this nation have a coast? (Gates navies, and maritime trade later.) */
export function nationCoastal(id: string): boolean {
  return coastalNations().has(id);
}

/** Every nation with a coastline — for panels and the self-check. */
export function coastalNations(): ReadonlySet<string> {
  const of = seaIndex(), { sovereigntyRev: rev, provinces } = useWorldStore.getState();
  if (!holders || holders.of !== of || holders.rev !== rev) {
    const nations = new Set<string>();
    for (const id of of.coastalProvinces) { const owner = provinces.get(id)?.nationId; if (owner) nations.add(owner); }
    holders = { of, rev, nations };
  }
  return holders.nations;
}

/* ---- Self-check ---------------------------------------------------------- */
export function geographySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`geography self-check failed: ${what}`);
  };
  const coastal = coastalNations();
  ok(coastal.size > 150, `most of the world has a coast (${coastal.size})`);

  // The nations the old terrain guess denied a harbour to.
  for (const id of ['MCO', 'GIB', 'HRV', 'ALB', 'BGR', 'ROU', 'DNK', 'IRL', 'PRT', 'NLD', 'BEL', 'POL', 'TUR', 'VNM', 'PHL', 'KEN', 'TZA', 'MOZ', 'AGO', 'GHA', 'CIV', 'SEN', 'TUN', 'SOM', 'YEM', 'OMN', 'SAU', 'ITA', 'ESP', 'GRC', 'NOR', 'SWE', 'ISL', 'CHL', 'ZAF', 'EGY', 'MAR', 'ISR', 'SGP', 'IRQ', 'JOR', 'TGO', 'BEN', 'LTU', 'SVN', 'MNE', 'ARE', 'QAT', 'KWT', 'LBN', 'SYR', 'LBY', 'URY', 'PAK', 'IRN', 'DZA', 'FIN', 'EST', 'GEO']) {
    ok(coastal.has(id), `${id} has a coast`);
  }
  // And the ones that genuinely have none.
  for (const id of ['CHE', 'AUT', 'HUN', 'CZE', 'SVK', 'SRB', 'MKD', 'BLR', 'MNG', 'NPL', 'BTN', 'AFG', 'UZB', 'KGZ', 'TJK', 'MLI', 'NER', 'TCD', 'CAF', 'SSD', 'UGA', 'RWA', 'BDI', 'ZMB', 'ZWE', 'MWI', 'BWA', 'LSO', 'PRY', 'BFA', 'ETH', 'LAO', 'BOL', 'MDA', 'SWZ', 'ARM', 'LUX', 'SMR', 'AND', 'VAT', 'LIE']) {
    ok(!coastal.has(id), `${id} is landlocked`);
  }
  // Caspian states have a fleet on it — the ETL's sea layer includes the
  // Caspian, and so do their navies in fact.
  for (const id of ['KAZ', 'TKM', 'AZE']) ok(coastal.has(id), `${id} reaches the Caspian`);
  return true;
}
