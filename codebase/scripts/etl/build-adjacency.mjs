/**
 * Province adjacency — which land provinces share a border (WAR_MODEL.md).
 *
 * Read off the shipped fill geometry rather than the source shapes: two
 * districts that share a border share its vertices (the smoothing pins every
 * junction), so a vertex position owned by more than one province id is a
 * border between them. Quantised to 1e-5 projected units (~60 m) to absorb
 * float noise. Measured: 136,931 pairs over 48,886 land provinces, median six
 * neighbours; 511 islands have none (they join by sea).
 *
 * Output: public/data/map/adjacency.bin, Uint32 CSR —
 *   [maxId, offsets[0..maxId+1], neighbours...]
 * where province p's neighbours are neighbours[offsets[p] .. offsets[p+1]),
 * sorted ascending.
 *
 * Usage: pnpm etl:adj   (after etl:build)
 */
import fs from 'node:fs';
import path from 'node:path';
import { PATHS } from './config.mjs';
import { log } from './lib/util.mjs';

export function buildAdjacency() {
  // Land, and — for the war model's navies (slice 7c) — the sea, each its own
  // graph: brigades never route across water, ships never across land. The
  // sea cells are Voronoi polygons that share their edges exactly (18,816
  // pairs); the coast is linked at runtime (sim/geography `nearestSea`),
  // because coastlines do not share vertices with the sea cells.
  buildCsr('fill.bin', 'fill_id.bin', 'adjacency.bin', 'land');
  if (fs.existsSync(path.join(PATHS.mapOut, 'sea_fill.bin'))) buildCsr('sea_fill.bin', 'sea_id.bin', 'sea_adjacency.bin', 'sea');
}

function buildCsr(fillName, idName, outName, label) {
  const t0 = Date.now();
  const read = (n) => {
    const b = fs.readFileSync(path.join(PATHS.mapOut, n));
    return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
  const fill = read(fillName);
  const ids = read(idName);
  const n = ids.length;

  // Sort vertex indices by quantised position; runs of equal keys are shared.
  const key = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    key[i] = (Math.round(fill[2 * i] * 1e5) + 300000) * 1e6 + (Math.round(fill[2 * i + 1] * 1e5) + 300000);
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((a, b) => key[a] - key[b]);

  let maxId = 0;
  for (let i = 0; i < n; i++) if (ids[i] > maxId) maxId = ids[i];
  const lists = Array.from({ length: maxId + 1 }, () => new Set());
  for (let i = 0; i < n; ) {
    let j = i;
    const k = key[order[i]];
    while (j < n && key[order[j]] === k) j++;
    if (j - i > 1) {
      const here = new Set();
      for (let t = i; t < j; t++) here.add(ids[order[t]]);
      if (here.size > 1) {
        const arr = [...here];
        for (const a of arr) for (const b of arr) if (a !== b) lists[a].add(b);
      }
    }
    i = j;
  }

  let total = 0;
  for (const s of lists) total += s.size;
  const out = new Uint32Array(1 + (maxId + 2) + total);
  out[0] = maxId;
  let at = 1 + (maxId + 2);
  for (let p = 0; p <= maxId; p++) {
    out[1 + p] = at - (1 + maxId + 2);
    for (const q of [...lists[p]].sort((a, b) => a - b)) out[at++] = q;
  }
  out[1 + maxId + 1] = at - (1 + maxId + 2);
  fs.writeFileSync(path.join(PATHS.mapOut, outName), Buffer.from(out.buffer));
  log.ok(`${label} adjacency: ${total / 2} pairs, max id ${maxId}, in ${Date.now() - t0}ms`);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('build-adjacency.mjs')) {
  buildAdjacency();
}
