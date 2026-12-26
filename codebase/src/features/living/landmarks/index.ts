/** Every landmark and natural wonder as a row for the table of pieces. A new one is a model in one of these files, and a line in config/landmarks. */
import type { G } from '../parts';
import type { Tools } from '../kit';
import { build } from './kit';
import * as americas from './americas';
import * as eastasia from './eastasia';
import * as europe from './europe';
import * as middle from './middle';
import * as nature from './nature';
import * as ours from './ours';
import * as southasia from './southasia';

const BUILT = { ...europe, ...americas, ...middle, ...southasia, ...eastasia, ...ours };
export type LandmarkModel = keyof typeof BUILT; export type NatureModel = keyof typeof nature;
export type LandmarkPiece = `lm:${LandmarkModel}` | `nat:${NatureModel}`;
export const LANDMARK_MODELS = Object.keys(BUILT) as LandmarkModel[], NATURE_MODELS = Object.keys(nature) as NatureModel[];
/** Landmarks stand at the size of the great towers around them; a natural wonder is planted at the radius of its zone (its model reaches 26). */
export const LANDMARK_SCALE = 0.2, NATURE_SCALE = 1 / 26;
export function landmarkRows<R>(row: (name: string, scale: number, model: (t: Tools) => G) => R): Record<LandmarkPiece, R> {
  const o: Record<string, R> = {}; for (const k of LANDMARK_MODELS) o[`lm:${k}`] = row('Landmark', LANDMARK_SCALE, build(BUILT[k])); for (const k of NATURE_MODELS) o[`nat:${k}`] = row('Natural wonder', NATURE_SCALE, build(nature[k])); return o as Record<LandmarkPiece, R>;
}
