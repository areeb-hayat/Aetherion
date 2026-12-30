/**
 * Full geo ETL: download sources → flags + colors → build the vector map.
 * Usage:  pnpm etl
 */
import { download } from './01-download.mjs';
import { buildFlags } from './flags.mjs';
import { buildElevation } from './build-elevation.mjs';
import { buildCoast } from './build-coast.mjs';
import { buildMap } from './build-map.mjs';
import { buildSea } from './build-sea.mjs';
import { buildResources } from './build-resources.mjs';
import { buildAdjacency } from './build-adjacency.mjs';
import { execFileSync } from 'node:child_process';
import { buildTerrain } from './build-terrain.mjs';
import { buildReaches } from './build-reaches.mjs';
import { buildZones } from './build-zones.mjs';
import { buildRiverZones } from './build-river-zones.mjs';
import { buildHarbours } from './build-harbours.mjs';
import { log } from './lib/util.mjs';

const t0 = Date.now();
await download();
await buildFlags();
await buildElevation();
buildMap();
await buildCoast(); // one clean geometry for fill, coast and borders
buildAdjacency(); // province graph for the war model (needs the fills)
await buildSea(); // sea provinces + land terrain classification
buildTerrain(); // relief, rivers and the ground on every border (needs fills, graph, DEM)
buildResources(); // deposits + economy (needs terrain from buildSea)
execFileSync(process.execPath, ['scripts/etl/build-names.mjs'], { stdio: 'inherit' }); // names a person would use, before anything is named after them
buildReaches(); // navigable rivers, ids after the last province
buildZones(); // building zones on the coast-clean fill
buildRiverZones(); // each province's share of the navigable river
buildHarbours(); // which provinces truly lie on the sea, and how far each great river takes a ship
execFileSync(process.execPath, ['scripts/etl/build-towns.mjs'], { stdio: 'inherit' }); // the real towns: provinces are named after them and their people laid out by them
execFileSync(process.execPath, ['scripts/etl/build-peoples.mjs'], { stdio: 'inherit' }); // who lives where: a people and a faith for every province
execFileSync(process.execPath, ['scripts/etl/build-dams.mjs'], { stdio: 'inherit' }); // where a river can be dammed, and what goes under
log.step(`ALL DONE in ${((Date.now() - t0) / 1000).toFixed(1)}s — data in public/data/`);
