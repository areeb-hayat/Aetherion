/** The game's own data, staged as messages. Reads the existing stores' shapes;
 *  invents no figures and adds no new rules. */
import type { Briefing, BriefingSection } from '@/sim/briefing';
import type { Proposal } from '@/store/dialogueStore';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import type { GameEvent } from '@/types';
import { toneOfEvent } from './MessageThemeResolver';
import { speakerFor } from './stubData';
import type { DepartmentId, ExpressionId, MessageAction, PaperMessage } from './types';

const home = () => useSessionStore.getState().playerNation ?? 'HOME';
const noted: MessageAction = { id: 'ok', label: 'Noted' };

/** Who delivers an event: the player's own office holder for its subject. */
export const speakerOfEvent = (e: GameEvent) => speakerFor(toneOfEvent(e).department, home());

export function eventMessage(e: GameEvent): PaperMessage {
  const t = toneOfEvent(e);
  return {
    id: `event:${e.id}`,
    variant: t.variant,
    speaker: speakerFor(t.department, home()),
    expression: t.expression,
    pose: t.pose,
    classification: t.classification,
    date: e.gameDate,
    headline: e.headline,
    body: e.detail ? [e.detail] : [],
    actions: [noted],
  };
}

const ASK: Record<Proposal['kind'], { yes: string; no: string; expression: ExpressionId; label: string }> = {
  TREATY: { yes: 'Sign', no: 'Decline', expression: 'confident', label: 'Proposal' },
  CEASEFIRE: { yes: 'Agree', no: 'Fight on', expression: 'worried', label: 'Ceasefire offer' },
  ULTIMATUM: { yes: 'Comply', no: 'Defy', expression: 'angry', label: 'Ultimatum' },
};

/** A foreign envoy puts an offer. `answer` is the post's own handler. */
export function proposalMessage(p: Proposal, now: number, answer: (accept: boolean) => void): PaperMessage {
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
    urgency: `${days} days to answer`,
    headline: p.headline,
    body: [p.detail, p.consequence],
    actions: [
      { id: 'yes', label: k.yes, run: () => answer(true) },
      { id: 'no', label: k.no, kind: p.kind === 'ULTIMATUM' ? 'danger' : 'secondary', run: () => answer(false) },
      { id: 'later', label: 'Not yet' },
    ],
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
    classification: 'Standing report',
    date: b.date,
    headline: b.headline,
    body: lines.length ? lines.slice(0, 6).map((l) => l.text) : ['Nothing of consequence to report.'],
    actions: [{ id: 'ok', label: 'Understood' }],
  };
}
