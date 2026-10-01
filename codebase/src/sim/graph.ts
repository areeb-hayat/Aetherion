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
