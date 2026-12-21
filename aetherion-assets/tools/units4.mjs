import { ROSTER as B } from './units2.mjs';
import { LAND3 } from './land3.mjs';
import { AIR3 } from './air3.mjs';
import { SEA3 } from './sea3.mjs';
const DROP = new Set(['dd3', 'hind', 'riot']);
export const ROSTER = [...B.filter((e) => !DROP.has(e.id)), ...LAND3, ...AIR3, ...SEA3];
