import { ROSTER as B } from './units2.mjs';
import { LAND3 } from './land3.mjs';
import { AIR3 } from './air3.mjs';
import { SEA3 } from './sea3.mjs';
import { redrawAir } from './air5.mjs';
import { redrawLand } from './land4.mjs'; import { redrawLand2 } from './land5.mjs'; import { redrawFix2 } from './fix2.mjs';
// owner cuts: non-fighting units, merged units, duplicates
const DROP = new Set(['dd3', 'hind', 'riot', 'fswept', 'cp', 'radarv', 'bprop', 'bswing', 'ttac', 'huh', 'aew', 'darm', 'cst', 'cml', 'rsat', 'csat', 'asat', 'recon', 'tstrat']);
const rename = { tel: ['Missile launcher (cruise and ballistic)', 'BALLISTIC'], sam: ['Long-range air defence launcher (also coastal anti-ship)', 'SAM_LONG'] };
export const ROSTER = redrawFix2(redrawLand2(redrawLand(redrawAir([...B, ...LAND3, ...AIR3, ...SEA3].filter((e) => !DROP.has(e.id)))).map((e) => (rename[e.id] ? { ...e, model: rename[e.id][0], unit: rename[e.id][1] } : e))));
