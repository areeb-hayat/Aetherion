/** Treaties are kept by pair ("A|B") and sanctions by direction ("A>B"). Whoever asks about one country gets its own rows here, sorted once for as long as the table stands (a table that changes is a new object). */
type Rows<T> = Map<string, (readonly [other: string, list: readonly T[]])[]>;
const made = new WeakMap<object, Rows<unknown>>();
const NONE: readonly never[] = [];
function rows<T>(table: Record<string, readonly T[]>, both: boolean): Rows<T> {
  let m = made.get(table) as Rows<T> | undefined;
  if (m) return m;
  m = new Map();
  const put = (n: string, other: string, l: readonly T[]) => { const v = m!.get(n); if (v) v.push([other, l]); else m!.set(n, [[other, l]]); };
  for (const [k, l] of Object.entries(table)) { const [a, b] = k.split(both ? '|' : '>'); put(b, a, l); if (both) put(a, b, l); }
  made.set(table, m as Rows<unknown>);
  return m;
}
/** Every pact `nation` has, in the order of the table: with whom, and what. */
export const pactsOf = <T>(treaties: Record<string, readonly T[]>, nation: string) => rows(treaties, true).get(nation) ?? NONE;
/** Everything others have laid on `nation`. */
export const laidOn = <T>(sanctions: Record<string, readonly T[]>, nation: string) => rows(sanctions, false).get(nation) ?? NONE;
