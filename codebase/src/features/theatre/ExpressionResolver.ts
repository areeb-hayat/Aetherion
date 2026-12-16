/** An expression is geometry: where the brows sit, how open the eyes are, what
 *  shape the mouth takes, how the head is held. */
import type { ExpressionId } from './types';

export type MouthShape = 'flat' | 'smile' | 'grin' | 'frown' | 'open' | 'grit' | 'o' | 'smirk';

export interface Expression {
  /** px offsets for the inner / outer brow ends (positive = lower). */
  browIn: number;
  browOut: number;
  /** Raise one brow only (suspicious). */
  browSkew?: number;
  /** 0..1.4 eye opening. */
  eye: number;
  /** Lower lid pushed up (smiling eyes). */
  squint?: number;
  /** pupil offset */
  lookX: number;
  lookY: number;
  mouth: MouthShape;
  /** head rotation (deg) and drop (px) */
  tilt: number;
  dy: number;
}

export const EXPRESSIONS: Record<ExpressionId, Expression> = {
  neutral: { browIn: 0, browOut: 0, eye: 1, lookX: 0, lookY: 0, mouth: 'flat', tilt: 0, dy: 0 },
  happy: { browIn: -5, browOut: -5, eye: 0.8, squint: 0.55, lookX: 0, lookY: 0, mouth: 'grin', tilt: -3, dy: 0 },
  confident: { browIn: 2, browOut: -4, eye: 0.82, lookX: 0, lookY: 0, mouth: 'smile', tilt: -2, dy: -3 },
  worried: { browIn: -10, browOut: 4, eye: 1.05, lookX: -2, lookY: 2, mouth: 'frown', tilt: 4, dy: 4 },
  angry: { browIn: 11, browOut: -6, eye: 0.62, lookX: 0, lookY: -1, mouth: 'grit', tilt: 0, dy: 3 },
  shocked: { browIn: -15, browOut: -13, eye: 1.4, lookX: 0, lookY: 0, mouth: 'o', tilt: 0, dy: -5 },
  suspicious: { browIn: 5, browOut: -1, browSkew: -9, eye: 0.48, lookX: 4, lookY: 0, mouth: 'flat', tilt: -5, dy: 0 },
  sad: { browIn: -7, browOut: 7, eye: 0.62, lookX: 0, lookY: 3, mouth: 'frown', tilt: 6, dy: 9 },
  urgent: { browIn: 5, browOut: -9, eye: 1.2, lookX: 0, lookY: 0, mouth: 'open', tilt: 0, dy: 2 },
  smug: { browIn: 1, browOut: -3, browSkew: -5, eye: 0.55, lookX: -3, lookY: 0, mouth: 'smirk', tilt: -6, dy: 0 },
};

export const expressionOf = (id: ExpressionId | undefined): Expression => EXPRESSIONS[id ?? 'neutral'] ?? EXPRESSIONS.neutral;
