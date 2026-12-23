/** Turns a game event headline into the sound it should make. Pure, so the
 *  mapping is easy to read against the real notifications the sim files. */
import type { GameEvent } from '@/types';
import type { SfxName } from './engine';

type EventLike = Pick<GameEvent, 'headline' | 'severity'> & { detail?: string };

export function classifyEvent(e: EventLike): SfxName | null {
  const h = e.headline;
  if (/declares war on|war is declared|declaration of war/i.test(h)) return 'war';
  if (/\bdefeats\b|\bprevails\b|sues for peace|capitulat|victory|war is won|won the war|has won|agree a ceasefire|peace (deal|treaty|signed)|(sign a|make) peace|armistice/i.test(h)) return 'victory';
  if (/Battle for\b|Fighting at sea|The air war:|^Ambush at\b|surrenders in\b|\bis lost\b|falls to\b|is broken\b|knocked out in\b|is destroyed\b|is grounded\b|We sink\b|is badly damaged\b|cut off\b|breaks? through\b|closes on a decision\b|\bWe hold\b|^Victory at\b|^Defeat at\b|Our attack on\b|^We take\b/i.test(h)) return 'battle';
  if (/ready in\b|Research complete|\bis ready\b| open: |completed —|^Works finished|is repaired\b|is complete\b|has been built\b/i.test(h)) return 'build';
  if (e.severity === 'HIGH' || e.severity === 'CRITICAL') return 'alert';
  return null;
}

/** Day factor from the campaign clock: 1 at midday, 0 at night, smooth dawn (05–08) and dusk (17–20). */
export function dayFactor(gameHours: number): number {
  const h = ((gameHours % 24) + 24) % 24;
  const up = Math.min(1, Math.max(0, (h - 5) / 3));
  const down = Math.min(1, Math.max(0, (20 - h) / 3));
  return up * down;
}
