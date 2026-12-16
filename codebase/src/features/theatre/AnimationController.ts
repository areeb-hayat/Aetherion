/** Entrance choreography: background, cut layers, figure, message paper, text,
 *  actions. CSS only; delays and durations scale with --pt-speed. */
import type { CSSProperties } from 'react';

export const TIMELINE = {
  board: [0, 260],
  layerA: [90, 420],
  layerB: [170, 420],
  decor: [260, 380],
  figure: [300, 520],
  front: [380, 380],
  paper: [420, 440],
  text: [700, 320],
  actions: [860, 280],
} as const;

export type Cue = keyof typeof TIMELINE;

export function cue(name: Cue, motion: 'left' | 'up' | 'fade' | 'unfold' | 'drop', extra = 0): CSSProperties {
  const [delay, dur] = TIMELINE[name];
  return { animation: `pt-${motion} calc(${dur}ms / var(--pt-speed, 1)) cubic-bezier(.16,1,.3,1) calc(${delay + extra}ms / var(--pt-speed, 1)) both` };
}
