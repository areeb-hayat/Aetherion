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
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { useNotificationStore } from '@/store/notificationStore';
import { usePaperStore } from './paperStore';
import { asPersonality, speakerFor } from './people';
import { officeHolder, peopleEvents, personality } from '@/store/peopleViews';
import { useDilemmas } from '@/store/dilemmas';
import type { DepartmentId, ExpressionId, MessageAction, PaperMessage } from './types';

const home = () => useSessionStore.getState().playerNation ?? 'HOME';
const noted: MessageAction = { id: 'ok', label: 'Noted' };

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

/** The notice, said by its speaker, with what can be done about it as the buttons. Any choice, or Noted, takes the notice off the stack. */
export function eventMessage(e: GameEvent): PaperMessage {
  const t = toneOfEvent(e);
  const speaker = speakerOfEvent(e);
  const clear = () => useNotificationStore.getState().dismiss(e.id);
  const choices: MessageAction[] = noticeChoices(e).map((c) => ({
    id: c.id, label: c.label, kind: c.kind, hint: c.hint,
    run: () => {
      clear(); // first: an answer that leaves something over asks again under the same name
      const said = c.run();
      // The answer comes back on the same paper, with one button to put it away.
      if (said) usePaperStore.getState().open({ ...base, id: `event:${e.id}:reply`, body: [said], sections: undefined, facts: undefined, actions: [{ id: 'ok', label: 'Noted' }] });
    },
  }));
  const base: PaperMessage = {
    id: `event:${e.id}`,
    variant: e.report ? 'briefing' : t.variant,
    speaker,
    expression: e.report ? (e.severity === 'CRITICAL' ? 'worried' : 'confident') : t.expression,
    pose: e.report ? 'report' : t.pose,
    classification: t.classification,
    date: e.gameDate,
    headline: e.headline,
    body: e.detail && !e.report ? e.detail.split('\n') : [],
    sections: e.report,
    actions: [],
    stacked: /^(offer|act|decide):/.test(e.id),
  };
  return { ...base, actions: [...choices, { ...noted, kind: choices.length ? 'secondary' : undefined, run: clear }] };
}

/** A past turn's account, opened again from the inbox. */
export const accountMessage = (r: TurnRecord): PaperMessage => ({
  id: `account:${r.turn}`, variant: 'briefing', speaker: speakerFor('finance', home()), expression: 'neutral', pose: 'report', classification: 'Turn account',
  date: r.date, headline: `Turn ${r.turn}`, body: [], sections: r.sections, actions: [noted],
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
      ...waysToAnswer(p).map((w) => ({ id: w.id, label: w.label, kind: w.kind, hint: w.hint, run: () => { w.run(); } })),
      { id: 'later', label: 'Not yet' },
    ],
    stacked: true,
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
    actions: [{ id: 'ok', label: 'Understood' }],
  };
}
