/** The game's own data, staged as messages. Reads the existing stores' shapes;
 *  invents no figures and adds no new rules. */
import { turnWord } from '@/lib/turnText';
import type { Briefing, BriefingSection } from '@/sim/briefing';
import type { Proposal } from '@/store/dialogueStore';
import { waysToAnswer } from '@/store/answers';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import type { GameEvent } from '@/types';
import type { TurnRecord } from '@/store/accountState';
import { toneOfEvent } from './MessageThemeResolver';
import { namedNation, noticeChoices } from '@/features/notifications/noticeChoices';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { NOTICES } from '@/config/notices';
import { placesIn } from '@/store/pings';
import { openTopic } from '@/store/askOrder';
import { aroundPhoto, capitalPhoto, landPhoto, photoOf, type Photo } from './photos';
import { usePaperStore } from './paperStore';
import { BELOW_ZERO } from '@/store/works';
import { asPersonality, speakerFor } from './people';
import { officeHolder, peopleEvents, personality } from '@/store/peopleViews';
import { useDilemmas } from '@/store/dilemmas';
import type { DepartmentId, ExpressionId, MessageAction, PaperMessage } from './types';

const home = () => useSessionStore.getState().playerNation ?? 'HOME';
/** Papers that wait until they are answered; every other one counts as read once it has been open. */
const WAITS = /^(offer|decide|trade):/;
/** What a paper can do by itself, without a button of its own: its photographs show the place, its flag opens the country, putting it away lets the matter pass. */
const BY_ITSELF = new Set(['map', 'country', 'pass', 'threaten']);

/** Up to three places a paper speaks of; the capital it concerns when it names none. */
function photosOf(e: GameEvent, them: string | null): Photo[] {
  const text = [e.headline, e.detail ?? '', ...(e.report ?? []).flatMap((s) => s.lines)].join(' . '), asked = e.id.startsWith('decide:') ? useDilemmas.getState().list.find((d) => d.id === e.id.slice(7)) : undefined, other = them ?? asked?.ctx.other ?? null;
  const list = [photoOf(e.pid), ...placesIn(text).map(photoOf), ...(other ? [capitalPhoto(other), landPhoto(other)] : [])].filter((p): p is Photo => !!p), out = list.filter((p, i) => list.findIndex((q) => q.pid === p.pid && q.land === p.land) === i).slice(0, 3);
  const own = out.length ? null : capitalPhoto(home()), all = own ? [own] : out; return all.length === 1 ? [all[0], aroundPhoto(all[0])] : all;
}

/** Who delivers an event: the person it is about when it is news of a person
 *  (their successor, if there is one), else our own office holder for the subject. */
export function speakerOfEvent(e: GameEvent) {
  // a question is signed by whoever put it on the desk
  const asked = e.id.startsWith('decide:') ? useDilemmas.getState().list.find((d) => d.id === e.id.slice(7)) : undefined;
  if (asked) return asPersonality(officeHolder(asked.nation, asked.slot));
  const news = e.detail ? peopleEvents({ limit: 200 }).find((p) => p.text === e.detail) : undefined;
  const who = news && personality(news.successorId ?? news.personId);
  return who ? asPersonality(who) : speakerFor(toneOfEvent(e).department, home());
}

/** What it says without "Minister of Finance: " in front, where the one who says it stands beside it. */
export const saidBy = (headline: string, role?: string): string => (role && headline.startsWith(`${role}: `) ? headline.slice(role.length + 2) : headline);

/** The notice, said by its speaker, with the places it speaks of and the answers it asks for. Any answer takes the notice off the table; so does reading a report. */
export function eventMessage(e: GameEvent, back?: () => void): PaperMessage {
  const t = toneOfEvent(e);
  const speaker = speakerOfEvent(e);
  const clear = () => useNotificationStore.getState().dismiss(e.id);
  const them = namedNation(e), all = noticeChoices(e).filter((c) => !BY_ITSELF.has(c.id) && c.label !== 'Show on map');
  // a question keeps every answer; anything else has one thing to do at most
  const choices: MessageAction[] = (/^(offer|act|decide|trade|worn|agent):/.test(e.id) || all.some((c) => c.id === 'refit') ? all : [...all.filter((c) => c.id !== 'talk'), ...all.filter((c) => c.id === 'talk')].slice(0, 1)).map((c) => ({
    id: c.id, label: c.label, kind: c.kind, hint: c.says ?? c.hint, chips: c.chips,
    run: () => { clear(); return c.run(); }, // first off the table: an answer that leaves something over asks again under the same name
  }));
  return {
    id: `event:${e.id}`,
    variant: e.report ? 'briefing' : t.variant,
    speaker,
    expression: e.report ? (e.severity === 'CRITICAL' ? 'worried' : 'confident') : t.expression,
    pose: e.report ? 'report' : t.pose,
    classification: t.classification,
    date: e.gameDate,
    headline: saidBy(e.headline, speaker.role),
    body: e.detail && !e.report ? e.detail.split('\n') : [],
    sections: e.report,
    sheet: e.id === BELOW_ZERO ? 'below-zero' : undefined,
    actions: e.id === BELOW_ZERO ? [{ id: 'get', label: 'Get money', run: () => { clear(); openTopic('nation.debt'); } }] : choices,
    photos: photosOf(e, them),
    country: them ?? undefined,
    back,
    read: WAITS.test(e.id) ? undefined : clear,
  };
}

/** A notice as it lies on the table: one report opens as itself, several as a list, each line of which opens its own paper. */
export function noticeMessage(n: Notice): PaperMessage {
  if (n.items.length === 1) return eventMessage(n.items[0]);
  const again = () => { const now = useNotificationStore.getState().toasts.find((t) => t.id === n.id); if (now) usePaperStore.getState().open(noticeMessage(now)); else usePaperStore.getState().close(); };
  const t = toneOfEvent(n), seen = new Set<number>(), photos = n.items.flatMap((e) => photosOf(e, null)).filter((p) => !seen.has(p.pid) && seen.add(p.pid)).slice(0, 3), waits = n.items.some((e) => WAITS.test(e.id));
  return {
    id: `notice:${n.id}`, variant: 'briefing', speaker: speakerOfEvent(n), expression: t.expression, pose: 'report', classification: t.classification, date: n.gameDate,
    headline: `${n.items.length} ${NOTICES[n.kind].many}`, body: [], actions: [], photos,
    lines: n.items.map((e) => ({ id: e.id, text: e.headline, under: e.detail?.split('\n')[0], tone: /^Victory|^We took|\bwon\b/.test(e.headline) ? 'good' as const : e.severity === 'CRITICAL' || e.severity === 'HIGH' ? 'war' as const : undefined, open: () => { if (e.topic) { usePaperStore.getState().close(); openTopic(e.topic); } else usePaperStore.getState().open(eventMessage(e, again)); } })),
    read: waits ? undefined : () => useNotificationStore.getState().dismiss(n.id),
  };
}

/** A past turn's account, opened again from the inbox. */
export const accountMessage = (r: TurnRecord): PaperMessage => ({
  id: `account:${r.turn}`, variant: 'briefing', speaker: speakerFor('finance', home()), expression: 'neutral', pose: 'report', classification: 'Turn account',
  date: r.date, headline: `Turn ${r.turn}`, body: [], sections: r.sections, actions: [], photos: [capitalPhoto(home())].filter((p): p is Photo => !!p),
});

const ASK: Record<Proposal['kind'], { expression: ExpressionId; label: string }> = {
  TREATY: { expression: 'confident', label: 'Proposal' },
  CEASEFIRE: { expression: 'worried', label: 'Ceasefire offer' },
  ULTIMATUM: { expression: 'angry', label: 'Ultimatum' },
  MEDIATION: { expression: 'confident', label: 'Offer to host talks' },
  CALL: { expression: 'worried', label: 'Call for help' },
  PEACE: { expression: 'worried', label: 'Terms of peace' },
  COUNTER: { expression: 'confident', label: 'Their answer' },
  GESTURE: { expression: 'confident', label: 'A friendly offer' },
  DEMAND: { expression: 'worried', label: 'A quiet request' },
  LEASE: { expression: 'confident', label: 'Request for a base' },
  BASING: { expression: 'worried', label: 'Places at our bases' },
  PATH: { expression: 'confident', label: 'A step towards peace' },
};

/** A foreign envoy puts an offer. */
export function proposalMessage(p: Proposal, now: number): PaperMessage {
  const k = ASK[p.kind];
  const days = Math.max(0, Math.ceil((p.expires - now) / 24));
  const from = useWorldStore.getState().nations.get(p.from);
  return {
    id: `proposal:${p.id}`,
    variant: p.kind === 'TREATY' ? 'diplomatic' : 'decision',
    speaker: { ...speakerFor('diplomacy', p.from), role: `Envoy of ${from?.name ?? p.from}` },
    expression: k.expression,
    pose: p.kind === 'ULTIMATUM' ? 'leaning' : 'report',
    classification: k.label,
    urgency: `${turnWord(days)} to answer`,
    headline: p.headline,
    body: [p.detail, p.consequence],
    actions: [
      ...waysToAnswer(p).map((w) => ({ id: w.id, label: w.label, kind: w.kind, hint: w.hint, run: () => w.run() })),
    ],
    photos: [capitalPhoto(p.from), landPhoto(p.from)].filter((x): x is Photo => !!x),
    country: p.from,
  };
}

const BRIEFER: Record<BriefingSection, DepartmentId> = { NATION: 'finance', WARS: 'military', HOME: 'interior', WORLD: 'diplomacy' };
const RANK = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 } as const;

/** The standing report, read by whoever owns its gravest line. */
export function briefingMessage(b: Briefing): PaperMessage {
  const lines = [...b.lines].sort((x, y) => RANK[y.severity] - RANK[x.severity]);
  const grave = lines.length > 0 && RANK[lines[0].severity] >= 3;
  return {
    id: `briefing:${b.at}`,
    variant: 'briefing',
    speaker: speakerFor(lines[0] ? BRIEFER[lines[0].section] : 'headOfState', home()),
    expression: grave ? 'worried' : 'neutral',
    pose: 'report',
    classification: 'How things stand',
    date: b.date,
    headline: b.headline,
    body: lines.length ? lines.slice(0, 6).map((l) => l.text) : ['Nothing to report.'],
    actions: [], photos: [capitalPhoto(home())].filter((p): p is Photo => !!p),
  };
}
