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
}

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
        for (const nb of list.subarray(offsets[p], offsets[p + 1])) {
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
  return list.subarray(offsets[pid], offsets[pid + 1]);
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

export function seaNeighbours(pid: number): Uint32Array {
  if (pid < 0 || pid > seaMax) return EMPTY;
  return seaList.subarray(seaOffsets[pid], seaOffsets[pid + 1]);
}
