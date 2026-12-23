/** One line of advice (S12, war spec 19): what to do next and why, the most pressing first. It reads and changes nothing. */
import { ADVISOR } from '@/config/govern';
import { STOCKS, type StockId } from '@/config/stockpiles';
import type { DrawerId } from '@/store/uiStore';
import { legitimacyOf } from '@/sim/regime';
import { turnsText } from '@/lib/turnText';
import { goalNow, goalView } from '@/store/goals';
import { useBuildingStore } from '@/store/buildings';
import { useDialogueStore } from '@/store/dialogueStore';
import { dilemmas } from '@/store/dilemmas';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { poolOf } from '@/store/manpower';
import { useOccupation } from '@/store/occupation';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useStanding } from '@/store/standing';
import { stockView } from '@/store/stockpiles';
import { nextTurnMoney } from '@/store/turnAccount';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

/** Where a click on it leads: a drawer of the rail and a section in it, or a province. */
export interface Advice { id: string; text: string; why: string; go?: { drawer: DrawerId; section?: string }; pid?: number; stock?: StockId }

export function advice(): Advice[] {
  const us = playerActor(), out: Advice[] = [];
  if (!us) return out;
  const h = useSimStore.getState().gameHours, treasury = useSimStore.getState().treasury, w = useWorldStore.getState().provinces;
  const say = (id: string, text: string, why: string, to: Partial<Advice> = {}) => out.push({ id, text, why, ...to });
  const asks = useDialogueStore.getState().pending.filter((p) => p.to === us).length + dilemmas().length;
  if (asks) say('asks', 'Answer what waits in the inbox', `${asks === 1 ? 'One question has' : `${asks} questions have`} a deadline, and silence is an answer too.`, { go: { drawer: 'inbox' } });
  const net = nextTurnMoney().total, left = net < 0 ? treasury / -net : Infinity;
  if (left < ADVISOR.broke) say('broke', 'Stop the money running out', `At this rate the treasury is empty in ${turnsText(Math.max(1, Math.floor(left)))}. Raise taxes, cut costs or borrow.`, { go: { drawer: 'nation', section: 'nation.budget' } });
  const short = stockView(us).filter((r) => r.short || (r.turnsLeft !== null && r.turnsLeft <= ADVISOR.stock)).sort((a, b) => a.fill - b.fill || (a.turnsLeft ?? 0) - (b.turnsLeft ?? 0))[0];
  if (short) say('stock', `Find more ${STOCKS[short.id].label.toLowerCase()}`, short.short ? `Only ${Math.round(short.fill * 100)}% of what we need is there.` : `It runs out in ${turnsText(short.turnsLeft!)}.`, { stock: short.id });
  const lost = Object.keys(usePoliticsStore.getState().breakaways).map(Number).filter((p) => w.get(p)?.nationId === us);
  if (lost.length) say('revolt', `Win back ${w.get(lost[0])?.name ?? 'a province'}`, `${lost.length === 1 ? 'It has' : `${lost.length} provinces have`} broken away: talk, home rule or force.`, { pid: lost[0] });
  const legit = legitimacyOf(useRegimeStore.getState().factsFor(us, h));
  if (legit < ADVISOR.stability) say('stability', 'Calm the country', `Stability is ${Math.round(legit)}. Below this governments fall: end a war, feed people, ease taxes.`, { go: { drawer: 'nation', section: 'nation.government' } });
  const wars = Object.values(useDiplomacyStore.getState().wars).filter((x) => x.attacker === us || x.defender === us);
  if (wars.length) {
    const foe = wars[0].attacker === us ? wars[0].defender : wars[0].attacker, name = useWorldStore.getState().nations.get(foe)?.name ?? foe;
    const tired = Math.max(...wars.map((x) => (x.attacker === us ? x.attackerExhaustion : x.defenderExhaustion)));
    if (tired > 0.6) say('peace', `Talk peace with ${name}`, 'We are nearly spent; the terms get worse from here.', { go: { drawer: 'army', section: 'army.war' } });
    else if (!useStanding.getState().fronts.length) say('front', `Give a general the front against ${name}`, 'They fill gaps, rest tired units and attack if you say so.', { go: { drawer: 'army', section: 'army.fronts' } });
  }
  const p = poolOf(us);
  if (p.serving + p.lost > 0 && p.left < ADVISOR.pool * p.cap) say('pool', 'Find more soldiers', 'Few people of service age are left. Call more up, or draft.', { go: { drawer: 'army', section: 'army.people' } });
  const angry = Object.entries(useOccupation.getState().land).filter(([, x]) => x.by === us && x.anger >= 60)[0];
  if (angry) say('occupied', `Calm ${w.get(Number(angry[0]))?.name ?? 'the land we took'}`, 'It is close to rising. Militia or a unit there would hold it.', { pid: Number(angry[0]) });
  if (!useResearchStore.getState().current[us]) say('research', 'Start some research', 'Nobody in our laboratories has anything to do.', { go: { drawer: 'build', section: 'build.research' } });
  const busy = Object.values(useBuildingStore.getState().sites).flat().some((s) => s.nation === us && s.doneAt > h), revenue = useEconomyStore.getState().ledger?.revenue.total ?? 0;
  if (!busy && treasury > ADVISOR.idleCash * revenue * 0.1) say('build', 'Build something that pays', 'Money is lying idle and nothing is being built.', { go: { drawer: 'build' } });
  if (!useUnitStore.getState().units.some((u) => u.nation === us && u.strength > 0)) say('army', 'Raise a first unit', 'We have no soldiers at all, and others can see it.', { go: { drawer: 'army', section: 'army.recruit' } });
  const g = goalView();
  if (goalNow() !== 'free' && !g.reached && !g.failed) say('goal', `Work on our goal: ${g.label.toLowerCase()}`, g.stands, { go: { drawer: 'nation', section: 'nation.goal' } });
  if (!out.length) say('quiet', 'All is well: look for a friend', 'A treaty or a trade deal in a quiet year is worth most later.', { go: { drawer: 'world' } });
  return out;
}
