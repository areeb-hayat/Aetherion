/** What the other side says and how they look, from how they stand to us, what was just done, and what lies on the paper. */
import type { Deal } from '@/sim/deals';
import type { Answer } from '@/store/dealDesk';
import type { ExpressionId } from '@/features/theatre/types';
import { money } from '@/lib/format';

export interface Said { text: string; face: ExpressionId }
const q = (s: string) => `“${s}”`;
/** Coming in: by what they think of us. */
export function greets(regard: number, war: boolean, severed: boolean): Said {
  if (war) return { text: q('We are at war. Speak of terms, or of nothing.'), face: 'angry' };
  if (severed) return { text: q('We have not spoken for a while. Why now?'), face: 'suspicious' };
  if (regard > 60) return { text: q('You are among friends here. What can we do?'), face: 'happy' };
  if (regard > 30) return { text: q('Good to see you. What is on your mind?'), face: 'confident' };
  if (regard > 10) return { text: q('Let us see what we can do for each other.'), face: 'neutral' };
  if (regard > -10) return { text: q('We are listening.'), face: 'neutral' };
  if (regard > -30) return { text: q('Say what you have come to say.'), face: 'suspicious' };
  if (regard > -60) return { text: q('We have little to say to you.'), face: 'worried' };
  return { text: q('You have some nerve to come here.'), face: 'angry' };
}
/** After something was done to them: `by` is how far it moved them. */
export function reacts(by: number): Said {
  if (by >= 8) return { text: q('We will not forget this.'), face: 'happy' };
  if (by >= 0.5) return { text: q('We thank you.'), face: 'confident' };
  if (by <= -12) return { text: q('You will regret this.'), face: 'angry' };
  if (by <= -0.5) return { text: q('We take note of it.'), face: 'suspicious' };
  return { text: q('Very well.'), face: 'neutral' };
}
/** Over the paper. */
export function answers(d: Deal, a: Answer | null, gift: { why: string | null; warms: number }): Said {
  if (!d.give.length && !d.get.length) return { text: q('What do you have in mind?'), face: 'neutral' };
  if (a?.ok) return { text: q('Good. We would sign today.'), face: 'happy' };
  if (d.give.length && !d.get.length) return gift.why === null ? { text: q('That is kind of you. Or do you want something for it?'), face: 'confident' } : { text: q('And what do you want for it?'), face: 'neutral' };
  if (d.get.length && !d.give.length && !a?.gap) return a && !/^(Offer something|Ask for)/.test(a.says) ? { text: `${a.says}.`, face: 'worried' } : { text: q('And what do we get for it?'), face: 'suspicious' };
  if (a && a.gap > 0) return { text: q(`Not enough for us: ${money(a.gap)} is missing.`), face: 'suspicious' };
  return { text: a ? `${a.says}.` : '', face: 'worried' };
}
