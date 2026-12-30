/**
 * Which notices are about our own country, and what kind each is (S10; owner decision 8: "only see notifications for our countries"). An emitter that knows says so
 * (`about`, `kind` on the event); for the rest the words decide: a notice that says "we", names us or stands on our ground is ours; one that names another country
 * or stands on its ground, and does neither, is not.
 */
import type { NoticeKind } from '@/config/notices';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import type { EventCategory, GameEvent } from '@/types';

const BY_ID: [RegExp, NoticeKind][] = [[/^(post|offer|decide|plea|worn|deal-end|lease-end|lease-leave):/, 'answer'], [/^trade:/, 'offers'], [/^unsold:/, 'trade'], [/^made:/, 'made'], [/^battle:/, 'battle'], [/^turn-/, 'account']];
const BY_CATEGORY: Partial<Record<EventCategory, NoticeKind>> = { MILITARY: 'war', DIPLOMATIC: 'abroad', ECONOMIC: 'trade', INTELLIGENCE: 'secret' };

export const kindOf = (e: GameEvent): NoticeKind => e.kind ?? BY_ID.find(([re]) => re.test(e.id))?.[1] ?? BY_CATEGORY[e.category] ?? 'home';

/** Country names, longest first, so that "Nigeria" is not read as "Niger". */
let names: { n: number; list: { id: string; name: string }[] } | null = null;
function countries() {
  const nations = useWorldStore.getState().nations;
  if (names?.n !== nations.size) names = { n: nations.size, list: [...nations].map(([id, x]) => ({ id, name: x.name })).filter((x) => x.name.length > 3).sort((a, b) => b.name.length - a.name.length) };
  return names.list;
}

/** Us, our, we: never the "US" of a name in capitals. */
const WE = /\b(?:[Ww]e|us|Us|[Oo]urs?)\b/;

export function isOurs(e: GameEvent): boolean {
  const me = playerActor();
  if (!me) return true;
  if (e.about) return e.about.includes(me);
  const kind = kindOf(e);
  if (kind === 'answer' || kind === 'offers' || kind === 'made') return true; // put to us, whoever it names
  let text = `${e.headline} ${e.detail ?? ''}`;
  if (WE.test(text)) return true;
  let other = false;
  for (const c of countries()) {
    if (!text.includes(c.name)) continue;
    if (c.id === me) return true;
    other = true;
    text = text.split(c.name).join(' ');
  }
  const owner = e.pid === undefined ? undefined : useWorldStore.getState().provinces.get(e.pid)?.nationId;
  if (owner) return owner === me;
  return !other;
}

const some = (n: number, one: string, many = `${one}s`): string => (n ? `${n} ${n === 1 ? one : many}` : '');
/** All the strikes on a card as one line: "India struck 7 times: 2 bases and 1 unit damaged". */
export function struckLine(items: readonly GameEvent[]): string {
  const by = new Map<string, { n: number; bases: number; works: number; units: number }>();
  for (const { struck: x } of items) if (x) { const s = by.get(x.by) ?? { n: 0, bases: 0, works: 0, units: 0 }; by.set(x.by, { n: s.n + (x.n ?? 1), bases: s.bases + x.bases, works: s.works + x.works, units: s.units + x.units }); }
  return [...by].sort((a, b) => b[1].n - a[1].n).map(([who, s]) => {
    const got = [some(s.bases, 'base'), some(s.works, 'building'), some(s.units, 'unit')].filter(Boolean), list = got.length > 1 ? `${got.slice(0, -1).join(', ')} and ${got[got.length - 1]}` : got[0];
    return `${who === playerActor() ? 'We' : countries().find((c) => c.id === who)?.name ?? 'The enemy'} struck ${s.n === 1 ? 'once' : s.n === 2 ? 'twice' : `${s.n} times`}: ${list ? `${list} damaged` : 'nothing was hit'}`;
  }).join('. ');
}
