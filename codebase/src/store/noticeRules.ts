/**
 * Which notices are about our own country, and what kind each is (S10; owner decision 8: "only see notifications for our countries"). An emitter that knows says so
 * (`about`, `kind` on the event); for the rest the words decide: a notice that says "we", names us or stands on our ground is ours; one that names another country
 * or stands on its ground, and does neither, is not.
 */
import type { NoticeKind } from '@/config/notices';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import type { EventCategory, GameEvent } from '@/types';

const BY_ID: [RegExp, NoticeKind][] = [[/^(post|offer|decide|worn|deal-end|lease-end|lease-leave):/, 'answer'], [/^trade:/, 'offers'], [/^unsold:/, 'trade'], [/^made:/, 'made'], [/^battle:/, 'battle'], [/^turn-/, 'account']];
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
