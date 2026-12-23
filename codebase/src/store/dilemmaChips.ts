/** Effect chips for a decision card (SPEC 3.9): what each choice does, in symbols and numbers, read from the choice's own effects. */
import { TEMPLATES, type Dilemma } from '@/store/dilemmas';
import { useWorldStore } from '@/store/worldStore';

export interface Chip { text: string; tone: 'good' | 'bad' | 'neutral' }

export function optionChips(d: Pick<Dilemma, 'tpl' | 'nation' | 'ctx'>, optionId: string): Chip[] {
  const o = TEMPLATES.find((t) => t.id === d.tpl)?.options.find((x) => x.id === optionId);
  if (!o) return [];
  const fx = o.fx(d.nation, d.ctx), out: Chip[] = [];
  if (fx.treasury) out.push({ text: `${fx.treasury > 0 ? '−' : '+'}$${Math.abs(fx.treasury) >= 1e9 ? (Math.abs(fx.treasury) / 1e9).toFixed(1) + 'B' : Math.round(Math.abs(fx.treasury) / 1e6) + 'M'}`, tone: fx.treasury > 0 ? 'bad' : 'good' });
  if (fx.unrest) out.push({ text: fx.unrest > 0 ? 'more unrest' : 'less unrest', tone: fx.unrest > 0 ? 'bad' : 'good' });
  if (fx.rep) out.push({ text: `standing abroad ${fx.rep > 0 ? '+' : '−'}${Math.abs(fx.rep)}`, tone: fx.rep > 0 ? 'good' : 'bad' });
  for (const [x, dl] of fx.opinion ?? []) out.push({ text: `${useWorldStore.getState().nations.get(x)?.name ?? x} ${dl > 0 ? '+' : '−'}${Math.abs(dl)}`, tone: dl > 0 ? 'good' : 'bad' });
  if (fx.boost) out.push({ text: `growth ${fx.boost[1] > 0 ? '+' : ''}${(fx.boost[1] * 100).toFixed(1)}`, tone: fx.boost[1] > 0 ? 'good' : 'bad' });
  if (fx.crack) out.push({ text: 'crackdown', tone: 'neutral' });
  if (fx.sack) out.push({ text: 'someone is dismissed', tone: 'neutral' });
  if (fx.dial) out.push({ text: 'a law changes', tone: 'neutral' });
  if (fx.cb) out.push({ text: 'grounds for war', tone: 'neutral' });
  return out.slice(0, 4);
}

/** A title shortened to at most `n` words. */
export const shortTitle = (t: string, n = 6): string => {
  const w = t.replace(/[.?!]+$/, '').split(/\s+/);
  return w.length <= n ? w.join(' ') : w.slice(0, n).join(' ');
};
