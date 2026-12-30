/**
 * The peace table's arithmetic (spec 20.3, D2 TABLE). Pure: what a term costs its giver, what a side has lost by, and whether it
 * signs. Facts come in as arguments, so the store, the screen and the checks judge a table with the same words.
 */
import { TABLE } from '@/config/diplomacyDictionary';

export type TermKind = 'province' | 'reparations' | 'demilitarise' | 'arms' | 'vassal' | 'regime' | 'prisoners' | 'recognise' | 'bases' | 'truce' | 'rights';
/** One promise in a settlement. `from` gives it; the other principal receives it. */
export interface TermItem { kind: TermKind; from: string; pid?: number; /** Reparations: share of the full rate; a time without war: share of the longest. 0 to 1. */ share?: number; /** A province: who gets it when that is not the other principal: a friend in the war, or `FREE`, a country of its own. */ to?: string; /** Rights: for which people. */ c?: string }
/** How a war stands for one side, -100 to 100 (store/peaceTable): a country that is being beaten votes for a harder peace. A leaf's hook. */
export const warTide: { of: (pk: string, n: string) => number } = { of: () => 0 };
/** How much of a treaty's shame a parliament still minds: less the worse the war goes, and less each time it has been voted down. */
export const minds = (tide: number, rejections: number): number => Math.max(0.2, 1 - 0.65 * Math.max(0, Math.min(1, -tide / 60)) - 0.15 * rejections);
/** What two countries without a player would write into their treaty (store/peaceTable). A leaf's hook. */
export const amongThem: { terms: (pk: string, h: number) => Agreed | null } = { terms: () => null };
export const FREE = 'FREE';
/** Terms both sides have agreed, waiting to be ratified. */
export interface Agreed { items: TermItem[]; /** A settlement of limited aims binds nobody to peace. */ binding: boolean; by: string }

export interface TermFacts {
  /** Does the receiver already hold this province? */
  held: (pid: number) => boolean;
  /** What it weighs (its city, whether it is the capital, its port and output). */
  weight: (pid: number) => number;
  /** The same for everything a country owns. */
  total: (nation: string) => number;
  /** What the war was declared for costs less than anything else: a factor on the price. */
  goal?: (t: TermItem) => number;
}
export const priceOf = (t: TermItem, f: TermFacts): number => plainPrice(t, f) * (f.goal?.(t) ?? 1);
function plainPrice(t: TermItem, f: TermFacts): number {
  switch (t.kind) {
    case 'province': {
      const w = f.weight(t.pid!), share = w / Math.max(1e-6, f.total(t.from));
      return (f.held(t.pid!) ? TABLE.held : TABLE.unheld) * w * (1 + TABLE.shareOfCountry * Math.min(1, share * 10)) * (t.to === FREE ? TABLE.freed : 1);
    }
    case 'reparations': return TABLE.reparations * (t.share ?? 1);
    case 'demilitarise': return TABLE.demilitarise * Math.min(1, f.weight(t.pid!));
    case 'arms': return TABLE.armsLimit;
    case 'vassal': return TABLE.vassal;
    case 'regime': return TABLE.regime;
    case 'prisoners': return TABLE.prisoners;
    case 'recognise': return TABLE.recognise;
    case 'bases': return TABLE.bases;
    case 'truce': return TABLE.truce * (t.share ?? 1);
    case 'rights': return TABLE.rights;
  }
}
/** What `nation` gives, less what it is worth to it to receive the rest. */
export const netLoss = (nation: string, items: readonly TermItem[], f: TermFacts): number =>
  items.reduce((n, t) => n + (t.from === nation ? priceOf(t, f) : -TABLE.received * plainPrice(t, f)), 0);

/** One side's standing at the table. */
export interface Standing { score: number; exhaustion: number }
/** The points `me` has lost by: the other side's lead, how worn out we are, less how worn out they are. Below zero we are ahead. */
export const lostBy = (me: Standing, them: Standing, mediated = false): number =>
  them.score - me.score + TABLE.exhaustion * (me.exhaustion - TABLE.theirs * them.exhaustion) + (mediated ? TABLE.mediator : 0);

export interface Verdict { accept: boolean; /** Points short of a deal (0 or less: signed). */ short: number; counter?: TermItem[] }
/** Would `nation` sign? If it is close, the same table with the least it must take back struck out. */
export function judge(nation: string, items: readonly TermItem[], lost: number, f: TermFacts): Verdict {
  const short = netLoss(nation, items, f) - lost;
  if (short <= 0) return { accept: true, short };
  if (short > TABLE.counter) return { accept: false, short };
  // strike out what it gives, the smallest single term that closes the gap first, else the dearest and look again
  let left = [...items], gap = short;
  while (gap > 0) {
    const mine = left.filter((t) => t.from === nation).map((t) => ({ t, p: priceOf(t, f) })).sort((a, b) => a.p - b.p);
    if (!mine.length) return { accept: false, short };
    const cut = mine.find((x) => x.p >= gap) ?? mine[mine.length - 1];
    left = left.filter((t) => t !== cut.t);
    gap -= cut.p;
  }
  return { accept: false, short, counter: left };
}
/** The most of `wish`, in order, that `nation` would still sign. */
export function mostOf(nation: string, wish: readonly TermItem[], lost: number, f: TermFacts): TermItem[] {
  const out: TermItem[] = [];
  for (const t of wish) if (netLoss(nation, [...out, t], f) <= lost) out.push(t);
  return out;
}

export function peaceTermsSelfCheck(): boolean {
  const ok = (c: boolean, what: string) => { if (!c) throw new Error(`peace terms self-check failed: ${what}`); };
  const f: TermFacts = { held: (p) => p < 10, weight: () => 1, total: () => 100 };
  const give = (pid: number): TermItem => ({ kind: 'province', from: 'B', pid });
  ok(priceOf(give(1), f) < priceOf(give(11), f), 'ground already lost is cheaper to give than ground still held');
  ok(!judge('B', [give(1)], -5, f).accept && judge('B', [give(1)], 20, f).accept, 'a side ahead gives nothing, a side well behind does');
  const v = judge('B', [give(1), give(2), give(3)], 10, f);
  ok(!v.accept && !!v.counter && v.counter.length < 3 && judge('B', v.counter, 10, f).accept, 'a near miss comes back as a table it would sign');
  ok(judge('B', [], 0, f).accept && !judge('B', [], -1, f).accept, 'a peace with no terms suits nobody who is winning');
  ok(lostBy({ score: 0, exhaustion: 0.9 }, { score: 0, exhaustion: 0 }) > lostBy({ score: 0, exhaustion: 0.1 }, { score: 0, exhaustion: 0 }), 'a tired side gives more');
  return true;
}
