/** A pose is two arms (shoulder, elbow, wrist, hand), an optional held prop and
 *  a body lean. Coordinates are the character's own 480x480 frame, centre x=200.
 *  Shoulders are filled in from the person's build. */
import type { PoseId } from './types';

export type Pt = [number, number];
export type HandShape = 'fist' | 'open' | 'point' | 'grip';
export type PropId = 'map' | 'report' | 'folder';

export interface Arm {
  elbow: Pt;
  wrist: Pt;
  hand: HandShape;
  /** hand direction in degrees; default follows the forearm */
  angle?: number;
}

export interface Pose {
  /** viewer's left / right arm */
  left: Arm;
  right: Arm;
  prop?: PropId;
  lean: number;
  drop: number;
}

export const POSES: Record<PoseId, Pose> = {
  confident: {
    left: { elbow: [44, 398], wrist: [112, 436], hand: 'fist' },
    right: { elbow: [356, 398], wrist: [288, 436], hand: 'fist' },
    lean: 0, drop: 0,
  },
  map: {
    left: { elbow: [50, 420], wrist: [92, 410], hand: 'grip', angle: -10 },
    right: { elbow: [350, 420], wrist: [308, 410], hand: 'grip', angle: 190 },
    prop: 'map', lean: 0, drop: 0,
  },
  report: {
    left: { elbow: [52, 404], wrist: [112, 384], hand: 'grip', angle: -20 },
    right: { elbow: [350, 402], wrist: [350, 462], hand: 'fist' },
    prop: 'report', lean: 0, drop: 0,
  },
  pointing: {
    left: { elbow: [44, 398], wrist: [112, 436], hand: 'fist' },
    right: { elbow: [352, 398], wrist: [384, 318], hand: 'point', angle: -28 },
    lean: 2, drop: 0,
  },
  gesturing: {
    left: { elbow: [58, 404], wrist: [66, 456], hand: 'fist' },
    right: { elbow: [338, 414], wrist: [386, 366], hand: 'open', angle: -34 },
    lean: -1.5, drop: 0,
  },
  leaning: {
    left: { elbow: [42, 388], wrist: [96, 442], hand: 'fist', angle: 10 },
    right: { elbow: [358, 388], wrist: [304, 442], hand: 'fist', angle: 170 },
    lean: 3.5, drop: 14,
  },
  folder: {
    left: { elbow: [66, 420], wrist: [144, 396], hand: 'grip', angle: -5 },
    right: { elbow: [350, 402], wrist: [352, 462], hand: 'fist' },
    prop: 'folder', lean: 0, drop: 0,
  },
  raising: {
    left: { elbow: [58, 404], wrist: [66, 456], hand: 'fist' },
    right: { elbow: [374, 356], wrist: [356, 260], hand: 'open', angle: -94 },
    lean: 0, drop: 0,
  },
};

export const poseOf = (id: PoseId | undefined): Pose => POSES[id ?? 'confident'] ?? POSES.confident;
