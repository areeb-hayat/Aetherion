import { ROSTER as B } from './units2.mjs';
import { LAND3 } from './land3.mjs';
import { AIR3 } from './air3.mjs';
import { redrawAir } from './air4.mjs';
import { SEA3 } from './sea3.mjs';
const DROP = new Set(['dd3', 'hind', 'riot', 'fswept']);
export const ROSTER = redrawAir([...B.filter((e) => !DROP.has(e.id)), ...LAND3, ...AIR3, ...SEA3]);
