/**
 * The peace table (S7, spec 20.3): the terms two sides write themselves. Who has the better hand comes from the war score and how
 * worn out each side is (store/statecraft.warScore); what a term costs and whether a side signs is sim/peaceTerms; what is signed
 * goes through the ordinary ratification in the diplomacy store. The other side answers, counters, and makes offers of its own.
 */
import { MEDIATE, TABLE } from '@/config/diplomacyDictionary';
import { TURN_DAYS } from '@/config/stockpiles';
import { PEACE } from '@/config/peace';
import { judge, lostBy, mostOf, netLoss, type Agreed, type TermFacts, type TermItem } from '@/sim/peaceTerms';
import { makeProposal, onProposal } from '@/sim/dialogueEngine';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { controllerOf } from '@/store/unitStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';
import { useSimStore } from '@/store/simStore';
import { valueOf } from '@/store/landWar';
import { aimsHeld, captivesOf, nm, news, onStatecraftTurn, resting, setRest, termsText, useStatecraft, warScore } from '@/store/statecraft';
import { turnWord } from '@/lib/turnText';

const TURN_H = TURN_DAYS * 24;
const D = () => useDiplomacyStore.getState();
const now = () => useSimStore.getState().gameHours;
/** They refused us: nothing more is heard for a while. Their own offers keep their own time, and never stop us making ours. */
const key = (pk: string) => `table:${pk}`, theirs = (pk: string) => `offer:${pk}`;

let totals = { stamp: '', of: new Map<string, number>() };
/** What everything a country owns is worth; counted once a day. */
function totalOf(n: string): number {
  const stamp = `${useWorldStore.getState().sovereigntyRev}:${Math.floor(now() / 24)}`;
  if (stamp !== totals.stamp) totals = { stamp, of: new Map() };
  let v = totals.of.get(n);
  if (v === undefined) totals.of.set(n, (v = provincesOf(n).reduce((t, p) => t + valueOf(p), 0)));
  return v;
}
export const facts: TermFacts = { held: (pid) => controllerOf(pid) !== useWorldStore.getState().provinces.get(pid)?.nationId, weight: valueOf, total: totalOf };

const foeOf = (pk: string, us: string): string | null => { const w = D().wars[pk]; return !w ? null : w.attacker === us ? w.defender : w.defender === us ? w.attacker : null; };
/** The points `id` has lost this war by, as it sees it: below zero it is ahead. */
export function lostOf(pk: string, id: string): number {
  const w = D().wars[pk];
  if (!w) return 0;
  const mine = w.attacker === id ? 'attacker' : 'defender', theirs = mine === 'attacker' ? 'defender' : 'attacker';
  const side = (s: 'attacker' | 'defender') => ({ score: warScore(pk, s), exhaustion: s === 'attacker' ? w.attackerExhaustion : w.defenderExhaustion });
  return lostBy(side(mine), side(theirs), D().peace[pk]?.channel === 'MEDIATOR');
}

export interface Hand { foe: string; ours: number; theirs: number; ourWear: number; theirWear: number; /** What they would give up, in points. */ leverage: number; says: string }
export function handOf(pk: string, us = playerActor() ?? ''): Hand | null {
  const w = D().wars[pk], foe = foeOf(pk, us);
  if (!w || !foe) return null;
  const att = w.attacker === us, leverage = lostOf(pk, foe);
  return {
    foe, ours: warScore(pk, att ? 'attacker' : 'defender'), theirs: warScore(pk, att ? 'defender' : 'attacker'),
    ourWear: att ? w.attackerExhaustion : w.defenderExhaustion, theirWear: att ? w.defenderExhaustion : w.attackerExhaustion, leverage,
    says: leverage >= 60 ? 'They are beaten and know it' : leverage >= 30 ? 'They are losing and would give up a good deal' : leverage >= TABLE.offersAt ? 'They are behind and would give up a little' : leverage >= 0 ? 'They would stop as things stand, and give nothing' : leverage > -30 ? 'They are ahead, and want something from us' : 'They are winning, and want a great deal',
  };
}

/** Why these terms cannot be put on the table, or null. */
export function termsProblem(pk: string, items: readonly TermItem[]): string | null {
  const w = D().wars[pk];
  if (!w) return 'That war is over';
  const talks = D().peace[pk];
  if (talks?.stage === 'RATIFICATION') return 'Terms are already agreed and are being ratified';
  if (now() - w.since < TABLE.firstTurns * TURN_H) return `Nobody listens in the first ${turnWord(TABLE.firstTurns * TURN_DAYS)} of a war`;
  if (resting(key(pk))) return 'They have just refused: wait a few turns';
  for (const t of items) {
    if (t.from !== w.attacker && t.from !== w.defender) return 'Only the two countries that began the war can sign';
    if ((t.kind === 'province' || t.kind === 'demilitarise') && useWorldStore.getState().provinces.get(t.pid ?? -1)?.nationId !== t.from) return 'That province is not theirs to give';
    if (t.kind === 'province' && t.pid === capitalProvinceOf(t.from) && provincesOf(t.from).length > 1) return 'No country signs away its capital';
    if (t.kind === 'prisoners' && !captivesOf(t.from, t.from === w.attacker ? w.defender : w.attacker)) return 'There are no prisoners to send home';
  }
  if (new Set(items.map((t) => `${t.kind}${t.from}${t.pid ?? ''}`)).size !== items.length) return 'The same thing is on the table twice';
  return null;
}
export interface Reading { accept: boolean; short: number; says: string; counter?: TermItem[] }
/** How the other side reads these terms, before we send them. */
export function readTerms(pk: string, items: readonly TermItem[], limited = false, us = playerActor() ?? ''): Reading {
  const foe = foeOf(pk, us);
  if (!foe) return { accept: false, short: 0, says: 'That war is over' };
  const v = judge(foe, items, lostOf(pk, foe) + (limited ? TABLE.limited : 0), facts);
  return { ...v, says: v.accept ? 'They would sign this' : v.counter ? 'Close: they would answer with less' : 'They would refuse this' };
}
/** Put terms to them. Signed terms go to be ratified; a near miss comes back as an offer of theirs. */
export function propose(pk: string, items: TermItem[], limited = false): { ok: boolean; reason?: string } {
  const us = playerActor() ?? '', foe = foeOf(pk, us), bad = termsProblem(pk, items);
  if (bad || !foe) return { ok: false, reason: bad ?? 'That war is over' };
  const v = readTerms(pk, items, limited, us);
  if (v.accept) { D().tableAgreed(pk, { items, binding: !limited, by: us }, now()); news('HIGH', `${nm(foe)} agrees to our terms`, `The guns are silent from now. Both parliaments vote on the treaty in ${turnWord(PEACE.ratification.days)}.`); return { ok: true }; }
  setRest(key(pk), TABLE.restTurns); setRest(theirs(pk), TABLE.restTurns);
  if (v.counter && !limited) { offer(pk, foe, us, v.counter, true, `${nm(foe)} answers with terms of its own`); return { ok: false, reason: 'They answer with less: see their offer' }; }
  news('INFO', `${nm(foe)} refuses our terms`, 'It does not think it has lost by that much. A better war, or a smaller demand, may change its mind.');
  return { ok: false, reason: 'They refuse' };
}
const aimItems = (pk: string): TermItem[] => { const a = useStatecraft.getState().aims[pk], foe = a && foeOf(pk, a.who); return a && foe ? a.demands.flatMap((d) => (d.id === 'CEDE_LAND' ? (d.pids ?? []).map((pid): TermItem => ({ kind: 'province', from: foe, pid })) : [])) : []; };
/** We hold all we went to war for and may offer to stop there. */
export const canSettle = (pk: string, who = playerActor() ?? ''): boolean => { const w = D().wars[pk]; return !!w && useStatecraft.getState().aims[pk]?.who === who && aimsHeld(pk, w.attacker === who ? 'attacker' : 'defender') >= 1; };
/** End a limited war on what it was declared for. It binds nobody: either side may start again, and pays for it. */
export const settle = (pk: string): { ok: boolean; reason?: string } => canSettle(pk) ? propose(pk, aimItems(pk), true) : { ok: false, reason: 'We do not hold everything we demanded' };

function offer(pk: string, from: string, to: string, items: TermItem[], binding: boolean, headline: string): void {
  const text = items.length ? termsText(items, (id) => (id === from ? to : from)) : 'The war stops where it stands and nobody gives anything up.';
  // what is held but not signed over goes back, and the paper says so before we sign
  const signed = new Set(items.map((t) => t.pid)), back = (owner: string, holder: string) => provincesOf(owner).filter((p) => controllerOf(p) === holder && !signed.has(p)).length;
  const ours = binding ? back(from, to) : 0, theirsBack = binding ? back(to, from) : 0, n = (q: number) => (q === 1 ? 'The one other province' : `The other ${q} provinces`);
  const goes = [ours ? `${n(ours)} of theirs that we hold ${ours === 1 ? 'goes' : 'go'} back to them.` : '', theirsBack ? `${n(theirsBack)} of ours that they hold ${theirsBack === 1 ? 'comes' : 'come'} back to us.` : ''].filter(Boolean).join(' ');
  useDialogueStore.getState().open(makeProposal({ kind: 'PEACE', from, to, war: pk, items, binding, at: now(), headline, detail: [text, goes].filter(Boolean).join(' '), consequence: `Say no and the war goes on. They will not offer again for ${turnWord(TABLE.restTurns * TURN_DAYS)}.${binding ? '' : ' These terms bind nobody: either side could start again.'}` }));
}
/** What a losing country would put on the table: the ground already lost to us, dearest first, then money. */
export function offerOf(pk: string, foe: string, us: string): TermItem[] {
  const lost = lostOf(pk, foe), cap = capitalProvinceOf(foe);
  const land = provincesOf(foe).filter((p) => p !== cap && controllerOf(p) === us).sort((a, b) => valueOf(b) - valueOf(a) || a - b).slice(0, 40).map((pid): TermItem => ({ kind: 'province', from: foe, pid }));
  const out = mostOf(foe, land, lost, facts);
  for (const share of [1, 0.5]) { const pay: TermItem = { kind: 'reparations', from: foe, share }; if (netLoss(foe, [...out, pay], facts) <= lost) return [...out, pay]; }
  return out;
}
/** What a winning country asks: the ground it holds, then money, until it would sign. Far ahead, it asks for all of that: a war it has won must have a price too. */
export function demandOf(pk: string, foe: string, us: string): TermItem[] {
  const lost = lostOf(pk, foe), cap = capitalProvinceOf(us), out: TermItem[] = [];
  const wish: TermItem[] = [...provincesOf(us).filter((p) => p !== cap && controllerOf(p) === foe).sort((a, b) => valueOf(b) - valueOf(a) || a - b).slice(0, 40).map((pid): TermItem => ({ kind: 'province', from: us, pid })), { kind: 'reparations', from: us, share: 1 }, { kind: 'arms', from: us }];
  for (const t of wish) { if (netLoss(foe, out, facts) <= lost) break; out.push(t); }
  return out;
}
function tableTurn(h: number): void {
  const us = playerActor();
  if (!us) return;
  for (const [pk, w] of Object.entries(D().wars)) {
    const foe = foeOf(pk, us), stage = D().peace[pk]?.stage;
    if (!foe || stage === 'RATIFICATION' || h - w.since < MEDIATE.after * TURN_H || resting(theirs(pk)) || useDialogueStore.getState().pending.some((p) => p.kind === 'PEACE' && p.war === pk)) continue;
    if (canSettle(pk, foe)) { setRest(theirs(pk), TABLE.restTurns * 2); offer(pk, foe, us, aimItems(pk), false, `${nm(foe)} has what it came for and offers to stop`); continue; }
    // while the two are talking they always have something to say, if only that each keeps its own
    const lost = lostOf(pk, foe), talking = stage === 'CEASEFIRE' || stage === 'FRAMEWORK', items = lost >= (talking ? 0 : TABLE.offersAt) ? offerOf(pk, foe, us) : lost <= (talking ? 0 : -TABLE.offersAt) ? demandOf(pk, foe, us) : null;
    if (!items || (!items.length && !talking)) continue;
    setRest(theirs(pk), TABLE.restTurns * 2);
    offer(pk, foe, us, items, true, !items.length ? `${nm(foe)} offers peace: each side keeps its own land` : lost > 0 ? `${nm(foe)} asks for peace` : `${nm(foe)} names its price for peace`);
  }
}
onStatecraftTurn(tableTurn);
onProposal('PEACE', (p, yes, h) => {
  if (!yes) { setRest(theirs(p.war!), TABLE.restTurns); return; }
  if (!p.war || !D().wars[p.war]) return;
  // ground may have changed hands while the offer lay on the desk: only what the giver still owns can be signed for
  const items = p.items!.filter((t) => t.pid === undefined || useWorldStore.getState().provinces.get(t.pid)?.nationId === t.from);
  D().tableAgreed(p.war, { items, binding: p.binding !== false, by: p.from } satisfies Agreed, h);
});
