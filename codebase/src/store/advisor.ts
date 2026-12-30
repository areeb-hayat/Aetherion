/** One line of advice (S12, war spec 19): what to do next and why, the most pressing first. It reads and changes nothing. */
import { ADVISOR } from '@/config/govern';
import { STOCKS, type StockId } from '@/config/stockpiles';
import type { TopicId } from '@/config/hud';
import { legitimacyOf } from '@/sim/regime';
import { turnsText } from '@/lib/turnText';
import { wishViews } from '@/store/home';
import { pleaViews } from '@/store/placeNeeds';
import { aimsNow } from '@/store/aims';
import { PROJECTS } from '@/config/projects';
import { offered, runsOf, stageOf } from '@/store/projects';
import { buildOptions, useBuildingStore } from '@/store/buildings';
import { dealIdea } from '@/store/dealDesk';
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
import { nextTurnMoney } from '@/store/nextTurn';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { fearOfList } from '@/store/fear';
import { earlyDays } from '@/store/aiTemper';
import { frontierWith } from '@/store/landWar';
import { neighbours } from '@/sim/graph';
import { domainOfType } from '@/sim/units';

/** Where "Do it" leads: a card, or a province. */
export interface Advice { id: string; text: string; why: string; go?: TopicId; pid?: number; stock?: StockId; /** Ask the map where to build. */ build?: true; unit?: string }

/** In the quiet first turns: an idle brigade, and a place of ours beside it where nobody stands: best one that faces the country we fear most, then one on any border. */
function firstMove(us: string): { unit: string; to: number; faces: string | null } | null {
  const st = useUnitStore.getState(), foe = fearOfList(us)[0]?.nation, ours = st.units.filter((u) => u.nation === us && u.strength > 0 && domainOfType(u.type) === 'land');
  if (ours.some((u) => u.order)) return null;
  const held = new Set(ours.map((u) => u.location)), { provinces: w, nations } = useWorldStore.getState();
  let best: { unit: string; to: number; faces: string | null } | null = null, top = 0;
  for (const to of provincesOf(us)) {
    if (held.has(to) || w.get(to)?.isSea) continue;
    const by = [...neighbours(to)], across = by.map((n) => w.get(n)).filter((p) => p && !p.isSea && p.nationId && p.nationId !== us).map((p) => p!.nationId);
    const rank = foe && across.includes(foe) ? 3 : across.length ? 2 : 1;
    if (rank <= top) continue;
    const unit = by.flatMap((n) => ours.filter((u) => u.location === n)).find((u) => st.routeTo(u.id, to)?.route);
    if (unit) { top = rank; best = { unit: unit.id, to, faces: across.length ? nations.get(rank === 3 ? foe! : across[0])?.name ?? null : null }; }
  }
  return best;
}

/** The deal somebody would sign now (21.7), looked for once a turn: it asks a good many countries. */
let tip: { key: string; says: string | null } = { key: '', says: null };
function dealTip(us: string, h: number): string | null {
  const key = `${us}@${Math.floor(h / 168)}`;
  if (tip.key !== key) tip = { key, says: dealIdea()?.says ?? null };
  return tip.says;
}

export function advice(): Advice[] {
  const us = playerActor(), out: Advice[] = [];
  if (!us) return out;
  const h = useSimStore.getState().gameHours, treasury = useSimStore.getState().treasury, w = useWorldStore.getState().provinces;
  const say = (id: string, text: string, why: string, to: Partial<Advice> = {}) => out.push({ id, text, why, ...to });
  const asks = useDialogueStore.getState().pending.filter((p) => p.to === us).length + dilemmas().length;
  if (asks) say('asks', 'Answer what waits for us', `${asks === 1 ? 'One question has' : `${asks} questions have`} a deadline, and silence is an answer too.`, { go: 'waiting' });
  const net = nextTurnMoney().total, left = net < 0 ? treasury / -net : Infinity;
  if (left < ADVISOR.broke) say('broke', 'Stop the money running out', `At this rate the treasury is empty in ${turnsText(Math.max(1, Math.floor(left)))}. Raise taxes, cut costs or borrow.`, { go: 'nation.budget' });
  const short = stockView(us).filter((r) => r.short || (r.turnsLeft !== null && r.turnsLeft <= ADVISOR.stock)).sort((a, b) => a.fill - b.fill || (a.turnsLeft ?? 0) - (b.turnsLeft ?? 0))[0];
  if (short) say('stock', `Find more ${STOCKS[short.id].label.toLowerCase()}`, short.short ? `Only ${Math.round(short.fill * 100)}% of what we need is there.` : `It runs out in ${turnsText(short.turnsLeft!)}.`, { stock: short.id });
  const lost = Object.keys(usePoliticsStore.getState().breakaways).map(Number).filter((p) => w.get(p)?.nationId === us);
  if (lost.length) say('revolt', `Win back ${w.get(lost[0])?.name ?? 'a province'}`, `${lost.length === 1 ? 'It has' : `${lost.length} provinces have`} broken away: talk, home rule or force.`, { pid: lost[0] });
  const given = pleaViews(h).filter((p) => p.promised && !p.started).sort((a, b) => a.turnsLeft - b.turnsLeft)[0];
  if (given) say('plea', `Begin what we promised ${given.place}`, `${given.short} is due in ${turnsText(given.turnsLeft)}, and nothing has been begun.`, { pid: given.pid });
  const word = wishViews(us, h).filter((x) => x.promised && x.turnsLeft <= ADVISOR.word).sort((a, b) => a.turnsLeft - b.turnsLeft)[0];
  if (word) say('word', `Keep our word: ${word.short.toLowerCase()}`, `We promised it. It falls due in ${turnsText(word.turnsLeft)}, and breaking it costs dear.`, { go: word.open });
  const legit = legitimacyOf(useRegimeStore.getState().factsFor(us, h));
  if (legit < ADVISOR.stability) say('stability', 'Calm the country', `Stability is ${Math.round(legit)}. Below this governments fall: end a war, feed people, ease taxes.`, { go: 'nation.government' });
  const wars = Object.values(useDiplomacyStore.getState().wars).filter((x) => x.attacker === us || x.defender === us);
  if (wars.length) {
    const foe = wars[0].attacker === us ? wars[0].defender : wars[0].attacker, name = useWorldStore.getState().nations.get(foe)?.name ?? foe;
    const tired = Math.max(...wars.map((x) => (x.attacker === us ? x.attackerExhaustion : x.defenderExhaustion)));
    if (tired > 0.6) say('peace', `Talk peace with ${name}`, 'We are nearly spent; the terms get worse from here.', { go: 'army.war' });
    else if (!useStanding.getState().groups.some((g) => g.aim) && frontierWith(us, foe).length) say('front', `Make an army group against ${name}`, 'It stands along the front by itself, rests tired units and attacks if you say so.', { go: 'army.fronts' });
  }
  const p = poolOf(us);
  if (p.serving + p.lost > 0 && p.left < ADVISOR.pool * p.cap) say('pool', 'Find more soldiers', 'Few people of service age are left. Call more up, or draft.', { go: 'army.people' });
  const angry = Object.entries(useOccupation.getState().land).filter(([, x]) => x.by === us && x.anger >= 60)[0];
  if (angry) say('occupied', `Calm ${w.get(Number(angry[0]))?.name ?? 'the land we took'}`, 'It is close to rising. Militia or a unit there would hold it.', { pid: Number(angry[0]) });
  if (!useResearchStore.getState().current[us]) say('research', 'Start some research', 'Nobody in our laboratories has anything to do.', { go: 'build.research' });
  const move = earlyDays() ? firstMove(us) : null;
  const busy = Object.values(useBuildingStore.getState().sites).flat().some((s) => s.nation === us && s.doneAt > h), revenue = useEconomyStore.getState().ledger?.revenue.total ?? 0;
  // never something we have neither the money, the ground nor the materials for
  if (!busy && treasury > ADVISOR.idleCash * revenue * 0.1 && provincesOf(us).slice(0, 8).some((p) => buildOptions(p).some((o) => o.ok))) say('build', 'Build something that pays', 'Money lies idle and nothing is being built. Pick a province, then a building.', { build: true });
  if (move) say('move', `Guard ${w.get(move.to)?.name ?? 'the border'}`, `Nobody of ours stands there${move.faces ? `, and it faces ${move.faces}` : ''}. Click the place and confirm.`, { unit: move.unit, pid: move.to });
  if (!useUnitStore.getState().units.some((u) => u.nation === us && u.strength > 0)) say('army', 'Raise a first unit', 'We have no soldiers at all, and others can see it.', { go: 'army.recruit' });
  const wish = wishViews(us, h).filter((x) => !x.promised)[0];
  if (wish) say('wish', 'Hear what our people want', `${wish.says}. Meet it, promise it or let it lie: support has to be earned.`, { go: 'nation.living' });
  const deal = dealTip(us, h);
  if (deal) say('deal', 'Sign a deal', `${deal}.`, { go: 'trade' });
  if (h > 0 && !runsOf(us).length) { const o = offered(us).find((x) => !x.why && stageOf(us, x.what, 'safe').cost < useSimStore.getState().treasury * 0.4); if (o) say('project', `Begin a great work: ${PROJECTS[o.what].label.toLowerCase()}`, `${PROJECTS[o.what].says} Two can be built at once, and we build none.`, { go: 'build.projects' }); }
  const aim = aimsNow().filter((a) => !a.done && a.kind !== 'safe' && a.kind !== 'first').sort((a, b) => a.progress - b.progress)[0];
  if (aim) say('goal', aim.says, `${aim.stands}. It is one of the aims we began with.`, { go: aim.go });
  if (!out.length) say('quiet', 'All is well: look for a friend', 'A treaty or a trade deal in a quiet year is worth most later.', { go: 'world.countries' });
  return out;
}
