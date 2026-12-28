/**
 * Fear and build-up channel (pure). store/fear registers a provider when it loads;
 * the opinion model and the AI read through here. A provider that is a pure
 * function of the state (memoised per game day) means a reloaded game reads the
 * same fear as the live one, with nothing to republish.
 */
export interface FearProvider {
  /** How afraid `a` is of `b`, 0..100. */
  fear(a: string, b: string): number;
  /** Opinion points `a` feels toward `b` from its fear and from `b`'s build-up at its border (<= 0). */
  opinion(a: string, b: string): number;
}
let provider: FearProvider | null = null;
export const getFearProvider = () => provider;
export const setFearProvider = (p: FearProvider | null) => { provider = p; };
export const fearOf = (a: string, b: string): number => provider?.fear(a, b) ?? 0;
/** Other state-free opinion terms (investment, bases...): each a pure function of (a, b) and the game state. */
const terms: ((a: string, b: string) => number)[] = [], called = new Map<(a: string, b: string) => number, string>();
export const addOpinionTerm = (f: (a: string, b: string) => number, says: string) => { if (!terms.includes(f)) terms.push(f); called.set(f, says); };
/** Each of them by name, for whoever asks why. */
export const opinionTerms = (a: string, b: string): { says: string; v: number }[] => [{ says: 'They fear us', v: provider?.opinion(a, b) ?? 0 }, ...terms.map((f) => ({ says: called.get(f)!, v: f(a, b) }))];
/** The same without the fear itself, which only ever takes away: the most `fearOpinion` can be, at a fraction of the cost. */
export const fearOpinionAtMost = (a: string, b: string): number => terms.reduce((v, t) => v + t(a, b), 0);
export const fearOpinion = (a: string, b: string): number => {
  let v = provider?.opinion(a, b) ?? 0;
  for (const t of terms) v += t(a, b);
  return v;
};
