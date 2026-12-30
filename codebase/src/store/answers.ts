/** Every way to answer what another country puts to us (S11, spec 20.6): yes, something in between, no; what each does, and what silence means. */
import { CALL, PACTS, ULTIMATUM, VERBS } from '@/config/diplomacyDictionary';
import { answerProposal, diplomacyView, onProposal } from '@/sim/dialogueEngine';
import { DIALOGUE } from '@/config/dialogue';
import { treatyVerdict } from '@/sim/dialogue';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiPay } from '@/store/aiTreasury';
import { costOf } from '@/store/aiStatecraft';
import { temperOf } from '@/store/aiTemper';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { ANSWERS, useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { baseName, openBase } from '@/store/overseas';
import { useSimStore } from '@/store/simStore';
import { answerCall, lesser, news, nm, offerLess, useStatecraft } from '@/store/statecraft';
import { beginDrill, drillWhyNot } from '@/store/training';
import { useUnitStore } from '@/store/unitStore';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';

const D = () => useDiplomacyStore.getState();
const now = () => useSimStore.getState().gameHours;
const TURN_H = 168;
const revenue = (n: string) => nationLedger(n)?.revenue.total ?? 0;
const sign = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);

/** What an act does to how they see us, as short chips: "+10 regard, +3 trust". */
export function effectWords(verb: string): string {
  const v = VERBS[verb];
  if (!v) return '';
  return ([[v.regard, 'regard'], [v.trust, 'trust'], [v.fear, 'fear'], [v.prestige, 'standing']] as const).filter(([n]) => n).map(([n, w]) => `${sign(n!)} ${w}`).join(', ');
}
/** What a gift from them is worth in money. */
const giftOf = (p: Proposal): number => (p.act === 'gift' || p.act === 'crisis_aid' ? costOf(p.from, p.to, p.act) : 0);
/** Money they would add to a treaty they want: more, the more they want it. */
const sweetener = (p: Proposal): number => Math.round((0.004 * revenue(p.from)) / 1e6) * 1e6;
const MORE_RENT = 1.25;

export interface Way { id: 'yes' | 'middle' | 'no'; label: string; hint: string; kind?: 'secondary' | 'danger'; run: () => string }
const take = (p: Proposal) => useDialogueStore.getState().take(p.id);

/** Something between yes and no, where there is such a thing. */
function middle(p: Proposal): Omit<Way, 'id'> | null {
  switch (p.kind) {
    case 'CALL': return { label: 'Send supplies', hint: `Costs ${money((nationLedger(p.to)?.gdp ?? 0) * CALL.supplies)}. −${CALL.decline.trust} trust, but no broken word`, kind: 'secondary', run: () => { const t = take(p); if (t) answerCall(t, 'supplies'); return 'Supplies sent'; } };
    case 'TREATY': {
      if (p.renew || p.bargained) return null;
      const sum = sweetener(p);
      return sum < 1e6 ? null : { label: 'Ask for money too', hint: `${money(sum)} for our signature. If they will not pay, their offer stands as it was`, kind: 'secondary', run: () => {
        const t = take(p);
        if (!t) return 'It has lapsed';
        const v = treatyVerdict(p.to, p.from, p.treaty!, diplomacyView()), keen = Math.max(0.1, Math.min(0.8, 0.3 + (v.score - v.threshold) / 40));
        if (v.accept && unit(p.from, p.to, 'sweetener', p.at) < keen && aiPay(p.from, sum)) { spendTreasury(-sum, 'diplomacy'); answerProposal(t, true, now()); return `They pay ${money(sum)}`; }
        useDialogueStore.getState().open({ ...t, bargained: true, detail: `They will not pay for it. ${t.detail}` });
        return 'They will not pay';
      } };
    }
    case 'ULTIMATUM': {
      const u = useStatecraft.getState().ultimatums.find((x) => x.id === p.ultimatum);
      return !u || !lesser(u) ? null : { label: 'Offer less', hint: 'Part of what they want. A hard government takes that as a refusal', kind: 'secondary', run: () => { const t = take(p); if (!t) return 'It has lapsed'; return offerLess(t, 0.35 + 0.4 * temperOf(p.from).warm) ? 'They take it' : 'They call it a refusal'; } };
    }
    case 'GESTURE': {
      const back = p.act !== 'joint_exercise' && p.act !== 'summit' && p.act ? D().availability(p.act, p.from) : null;
      return !back?.ok ? null : { label: 'Answer in kind', hint: `We do the same for them${back.cost > 0 ? `, for ${money(back.cost)}` : ''}. ${effectWords(p.act!)}`, kind: 'secondary', run: () => { const t = take(p); if (!t) return 'It has lapsed'; answerProposal(t, true, now()); D().act(p.act!, p.from); return 'Both sides are pleased'; } };
    }
    case 'LEASE': return p.bargained ? null : { label: 'Ask for more rent', hint: `${money(p.lease!.rent * MORE_RENT)} a year. They may walk away`, kind: 'secondary', run: () => {
      const t = take(p);
      if (!t) return 'It has lapsed';
      if (unit(p.from, p.to, 'rent', p.at) < 0.3 + 0.4 * temperOf(p.from).warm) { answerProposal({ ...t, lease: { ...t.lease!, rent: t.lease!.rent * MORE_RENT } }, true, now()); return 'They pay it'; }
      news('INFO', `${nm(p.from)} looks elsewhere`, 'The rent we asked was more than the base is worth to it.');
      return 'They walk away';
    } };
    case 'PEACE': return p.war ? { label: 'Look at it on the map', hint: 'See which land it is about, sign it there, or change it', kind: 'secondary', run: () => { onMap.peace(p.war!); return ''; } } : null;
    default: return null;
  }
}

/** The peace table lies on the map (store/peaceDesk sets this: it needs the answers itself). */
export const onMap = { peace: (_pk: string): void => {} };

const YES: Partial<Record<Proposal['kind'], (p: Proposal) => string>> = {
  TREATY: (p) => PACTS[p.treaty!].oblige,
  GESTURE: (p) => (p.act === 'joint_exercise' ? `${effectWords('joint_exercise')}. One of our units trains for ${turnsText(2)}` : `${giftOf(p) > 0 ? `+${money(giftOf(p))}. ` : ''}They like us and we like them a little more`),
  DEMAND: () => `+${-ULTIMATUM.demand.regard} regard`,
  BASING: () => 'Their squadrons fly from our bases, beside ours. +3 trust',
  LEASE: (p) => `${money(p.lease!.rent)} a year for ${turnsText(p.lease!.turns)}`,
  ULTIMATUM: (p) => (p.ultimatum ? 'The threat is lifted. The world sees us yield' : p.headline),
  CALL: () => `We are in the war. +${VERBS.alliance.trust} trust`,
  PEACE: () => 'The war ends on these terms, once both parliaments have voted',
  MEDIATION: () => 'The guns stop while we talk',
  CEASEFIRE: () => 'The guns stop where the armies stand',
  PATH: () => 'We take it together, at no price',
  COUNTER: () => 'We take what they offer, and the matter is closed',
};
const NO: Partial<Record<Proposal['kind'], (p: Proposal) => string>> = {
  TREATY: () => `${sign(DIALOGUE.treaty.refusalOpinion)} regard`,
  GESTURE: () => `${sign(-SNUB)} regard`,
  DEMAND: () => `${sign(ULTIMATUM.demand.regard)} regard`,
  LEASE: () => 'Nothing is lost',
  BASING: () => 'Their aircraft stay at home. −2 trust',
};
/** Turning a friendly act down. */
const SNUB = 4;

export function waysToAnswer(p: Proposal): Way[] {
  const say = (yes: boolean) => () => { const t = take(p); if (t) answerProposal(t, yes, now()); return yes ? 'We have accepted.' : 'We have turned it down.'; };
  const quiet = (yes: boolean) => (!!p.silentYes === yes ? ' (also if we say nothing)' : '');
  const mid = middle(p);
  return [
    { id: 'yes', label: ANSWERS[p.kind][0], hint: (YES[p.kind]?.(p) ?? p.headline).replace(/\.$/, '') + quiet(true), run: say(true) },
    ...(mid ? [{ id: 'middle' as const, ...mid }] : []),
    { id: 'no', label: ANSWERS[p.kind][1], kind: p.kind === 'ULTIMATUM' ? 'danger' as const : 'secondary' as const, hint: (NO[p.kind]?.(p) ?? p.consequence).replace(/\.$/, '') + quiet(false), run: say(false) },
  ];
}

onProposal('GESTURE', (p, yes) => {
  if (!yes) { D().applyDelta(p.from, p.to, -SNUB); return; }
  if (p.act === 'joint_exercise') {
    const u = ourUnitFor(p), r = u ? beginDrill(u, p.from, undefined, true) : { ok: false, reason: 'No unit of ours is free' };
    if (!r.ok) news('INFO', 'The exercise is called off', `${r.reason}. They understand.`);
    return;
  }
  const m = giftOf(p);
  if (m > 0 && aiPay(p.from, m)) spendTreasury(-m, 'diplomacy');
  D().aiAct(p.from, p.to, p.act!, p.motive);
});
const ourUnitFor = (p: Proposal): string | undefined => useUnitStore.getState().units.find((u) => u.nation === p.to && !drillWhyNot(u, undefined, p.from))?.id;
onProposal('LEASE', (p, yes, h) => {
  const l = p.lease!;
  if (!yes) return;
  const id = openBase({ by: p.from, host: p.to, kind: l.kind, tier: l.tier, province: l.province, zone: l.zone, rent: l.rent, until: h + l.turns * TURN_H, land: l.land });
  if (id) news('INFO', `${nm(p.from)} opens an ${baseName(l.kind, l.tier)} here`.replace(/an (?=[^aeiou])/, 'a '), `It pays ${money(l.rent)} a year for ${turnsText(l.turns)}. We can tell it to leave.`);
  else news('INFO', `${nm(p.from)} cannot build its base`, 'The ground is taken, or its money ran out.');
});
