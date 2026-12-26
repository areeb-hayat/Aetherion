/**
 * ============================================================================
 *  AETHERION — THE PROVINCE GRAPH  (WAR_MODEL.md)
 * ============================================================================
 *  Which land provinces share a border, from `public/data/map/adjacency.bin`
 *  (scripts/etl/build-adjacency.mjs). What units move along and supply is
 *  traced over. No imports: it is plain data, read by the map loader in the
 *  browser and from disk by the check suite.
 */

let offsets: Uint32Array = new Uint32Array(0);
let list: Uint32Array = new Uint32Array(0);
let maxId = 0;

const EMPTY = new Uint32Array(0);

/** Load the CSR buffer: [maxId, offsets[0..maxId+1], neighbours...]. */
export function setAdjacency(buf: Uint32Array) {
  if (buf.length < 2) return;
  maxId = buf[0];
  offsets = buf.subarray(1, maxId + 3);
  list = buf.subarray(maxId + 3);
  masses = null;
  if (joined.length) setCrossings(joined);
}

/** Tunnels, bridges and causeways over water (config/crossings) that stand today: each makes two provinces neighbours. The drawn borders keep their own places in the
 *  list; the provinces with a crossing have a list of their own. */
const over = new Map<number, Uint32Array>();
let joined: readonly (readonly [number, number])[] = [];
export function setCrossings(pairs: readonly (readonly [number, number])[]) {
  over.clear();
  joined = pairs;
  masses = null;
  for (const [a, b] of pairs) for (const [p, q] of [[a, b], [b, a]]) {
    if (p > maxId || q > maxId) continue;
    const own = over.get(p) ?? list.subarray(offsets[p], offsets[p + 1]);
    if (!own.includes(q)) over.set(p, Uint32Array.from([...own, q]).sort());
  }
}
/** Is it a crossing over water, not a border, that joins these two? */
export const crossingOver = (a: number, b: number): boolean => over.size > 0 && over.has(a) && joined.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) && edgeIndex(a, b) < 0;

/** Which landmass each province is on — the connected parts of the graph,
 *  labelled once. Two provinces on different landmasses have no road between
 *  them at any price: an order across water is refused without a search
 *  (a failing route search from mainland China to Taiwan walked all of China,
 *  several times a day, once the AI could land there — slice 8d). */
let masses: Int32Array | null = null;
export function landmass(pid: number): number {
  if (pid < 0 || pid > maxId) return -1;
  if (!masses) {
    masses = new Int32Array(maxId + 1).fill(-1);
    let label = 0;
    const stack: number[] = [];
    for (let start = 0; start <= maxId; start++) {
      if (masses[start] !== -1) continue;
      masses[start] = label;
      stack.push(start);
      while (stack.length) {
        const p = stack.pop()!;
        for (const nb of neighbours(p)) {
          if (masses[nb] === -1) {
            masses[nb] = label;
            stack.push(nb);
          }
        }
      }
      label++;
    }
  }
  return masses[pid];
}

export const hasGraph = (): boolean => maxId > 0;

/** `pid`'s neighbours, ascending. Empty for an island, a sea cell, or an
 *  unknown id. */
export function neighbours(pid: number): Uint32Array {
  if (pid < 0 || pid > maxId) return EMPTY;
  return (over.size ? over.get(pid) : undefined) ?? list.subarray(offsets[pid], offsets[pid + 1]);
}

export const adjacent = (a: number, b: number): boolean => {
  const n = neighbours(a);
  // Sorted: binary search.
  let lo = 0;
  let hi = n.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (n[mid] === b) return true;
    if (n[mid] < b) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
};

/** The slot of the border a→b in the neighbour list — the index a per-border
 *  measurement (sim/terrain) is stored at. -1 if they do not touch. */
export function edgeIndex(a: number, b: number): number {
  if (a < 0 || a > maxId) return -1;
  let lo = offsets[a];
  let hi = offsets[a + 1] - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] === b) return mid;
    if (list[mid] < b) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

/** Every border once, as [a, b, index of a→b], a < b. */
export function forEachEdge(fn: (a: number, b: number, i: number) => void) {
  for (let a = 0; a <= maxId; a++) {
    for (let i = offsets[a]; i < offsets[a + 1]; i++) if (list[i] > a) fn(a, list[i], i);
  }
}

/* -- the sea (WAR_MODEL slice 7c) ------------------------------------------------- */
/* The sea cells' own graph (sea_adjacency.bin): ships sail over it, brigades
 * never see it. Same CSR layout; sea ids start after the land's. */

let seaOffsets: Uint32Array = new Uint32Array(0);
let seaList: Uint32Array = new Uint32Array(0);
let seaMax = 0;

export function setSeaAdjacency(buf: Uint32Array) {
  if (buf.length < 2) return;
  seaMax = buf[0];
  seaOffsets = buf.subarray(1, seaMax + 3);
  seaList = buf.subarray(seaMax + 3);
}

export const hasSeaGraph = (): boolean => seaMax > 0;
/** One more than the highest cell number: the size of a table with a place for each. */
export const seaCells = (): number => seaMax + 1;

export function seaNeighbours(pid: number): Uint32Array {
  if (pid < 0 || pid > seaMax) return EMPTY;
  return seaList.subarray(seaOffsets[pid], seaOffsets[pid + 1]);
}
