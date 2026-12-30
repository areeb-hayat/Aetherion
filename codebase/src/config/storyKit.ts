/** How a short story is written down (config/storiesWar, config/storiesHome): the same as in config/stories, with its ends in one line each. A leaf. */
import type { Next, Story, StoryFx, StoryOption, StoryStep, Tone } from '@/config/stories';
import type { PaintedName } from '@/ui/icons/Painted';

export const o = (id: string, label: string, says: string, to: Next, fx?: StoryFx): StoryOption => ({ id, label, says, to, fx });
interface Short { label: string; icon: PaintedName; first: string; steps: Record<string, StoryStep>; ends: Record<Tone, [string, string, StoryFx]> }
export const stories = <K extends string>(x: Record<K, Short>): Record<K, Story> =>
  Object.fromEntries((Object.entries(x) as [K, Short][]).map(([k, s]) => [k, { ...s, ends: Object.fromEntries((Object.entries(s.ends) as [Tone, [string, string, StoryFx]][]).map(([tone, [title, says, fx]]) => [tone, { tone, title, says, fx }])) }])) as Record<K, Story>;
