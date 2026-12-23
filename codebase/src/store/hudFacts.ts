/** What the interface says without being asked (S13, SPEC_HUD 2 and 4): four numbers for each lens, the stocks that matter now, and what End turn will do. It reads and changes nothing. */
import { HUD, type LensId, type TopicId } from '@/config/hud';
import { BAR_STOCKS, STOCKS, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { yearsElapsed } from '@/sim/growth';
import { forcesOf } from '@/sim/military';
import { legitimacyOf } from '@/sim/regime';
import { compact, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { blockadesNow } from '@/store/blockades';
import { useBuildingStore } from '@/store/buildings';
import { offers } from '@/store/dealDesk';
import { useDialogueStore } from '@/store/dialogueStore';
import { dilemmas } from '@/store/dilemmas';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { fearOfList } from '@/store/fear';
import { growthNow } from '@/store/growthWhy';
import { battleClusters } from '@/store/landWar';
import { prestigeOf } from '@/store/prestige';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { stockView } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const HOURS = TURN_DAYS * 24;
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? '';
const now = () => useSimStore.getState().gameHours;

/** The stocks that run out first, or are lowest against what the store holds. */
export function vitalStocks(me: string): { id: StockId; text: string; bad: boolean }[] {
  return stockView(me).filter((r) => BAR_STOCKS.includes(r.id))
    .sort((a, b) => Number(b.short) - Number(a.short) || (a.turnsLeft ?? 1e9) - (b.turnsLeft ?? 1e9) || a.fill - b.fill).slice(0, HUD.stocks)
    .map((r) => ({ id: r.id, bad: r.short || (r.turnsLeft !== null && r.turnsLeft <= 8), text: r.short ? 'Short' : r.turnsLeft === null ? (r.made - r.used - r.sold > 0.5 ? 'Growing' : 'Steady') : r.turnsLeft > 99 ? 'Over 99 turns' : `${turnsText(r.turnsLeft)} left` }));
}
export const stockLabel = (id: StockId): string => STOCKS[id].label;

/** Battles we are in. */
export const ourBattles = (me: string) => battleClusters().filter((c) => { const w = useDiplomacyStore.getState().wars; return Object.values(w).some((x) => { const a = [x.attacker, ...x.attackerAllies], d = [x.defender, ...x.defenderAllies]; return (a.includes(me) || d.includes(me)) && [...a, ...d].includes(c.attacker) && [...a, ...d].includes(c.defender); }); });

export interface KeyNumber { label: string; value: string; topic: TopicId; why: string; bad?: boolean }
/** Four numbers under the top strip, by lens; each opens the card that explains it. */
export function keyNumbers(lens: LensId, me: string): KeyNumber[] {
  const h = now(), eco = useEconomyStore.getState(), units = useUnitStore.getState().units.filter((u) => u.nation === me && u.strength > 0);
  if (lens === 'overview') {
    const s = Math.round(legitimacyOf(useRegimeStore.getState().factsFor(me, h))), threat = fearOfList(me)[0], asks = useDialogueStore.getState().pending.filter((p) => p.to === me).length + dilemmas().length + offers().length;
    return [
      { label: 'Stability', value: String(s), topic: 'nation.government', bad: s < 35, why: 'How far the people accept the government, out of 100. Growth, wars, sanctions and lost land move it.' },
      { label: 'Prestige', value: String(Math.round(prestigeOf())), topic: 'people.standing', why: 'Our standing before the world. Wars without a reason cost it; wins, treaties and growth earn it.' },
      { label: 'Threat', value: threat && threat.value >= 20 ? `${nameOf(threat.nation)}, ${threat.value >= 60 ? 'grave' : threat.value >= 40 ? 'high' : 'some'}` : 'None', topic: 'world.relations', bad: !!threat && threat.value >= 60, why: 'The country we have most to fear from, by its arms, its closeness and its mood.' },
      { label: 'Waiting', value: asks ? count(asks, 'question') : 'Nothing', topic: 'waiting', bad: asks > 0, why: 'Offers and decisions that wait for our answer. Silence is an answer too.' },
    ];
  }
  if (lens === 'economy') {
    const g = growthNow(me, h), l = eco.ledger, works = Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me && s.doneAt > h).length, short = stockView(me).filter((r) => r.short).length;
    return [
      { label: 'Output', value: l ? `${money(l.gdp)} a year` : '', topic: 'nation.summary', why: 'Everything the country makes in a year. Taxes follow it.' },
      { label: 'Growth', value: `${g >= 0 ? '+' : '−'}${Math.abs(g * 100).toFixed(1)}% a year`, topic: 'nation.summary', bad: g < 0, why: 'How fast output grows. Wars and sanctions slow it, building and research help it.' },
      { label: 'Short of', value: short ? count(short, 'stock') : 'Nothing', topic: 'stocks', bad: short > 0, why: 'Stocks that do not cover what we need. Works slow down and units weaken.' },
      { label: 'Being built', value: count(works, 'work'), topic: 'build.now', why: 'What is under way now.' },
    ];
  }
  if (lens === 'military') {
    const cut = units.filter((u) => u.supply !== undefined && u.supply < 1).length, b = ourBattles(me).length;
    return [
      { label: 'Units', value: String(units.length), topic: 'army.forces', why: 'Brigades, squadrons, batteries and ships ready to fight.' },
      { label: 'Soldiers', value: compact(forcesOf(me, yearsElapsed(h)).personnel), topic: 'army.people', why: 'People in uniform.' },
      { label: 'Out of supply', value: String(cut), topic: 'army.forces', bad: cut > 0, why: 'Units past the reach of our depots and roads. They weaken until they are reached.' },
      { label: 'Battles', value: String(b), topic: 'army.battles', bad: b > 0, why: 'Fights we are in now.' },
    ];
  }
  const d = useDiplomacyStore.getState(), wars = Object.values(d.wars).filter((w) => [w.attacker, w.defender].includes(me)).length;
  const allies = Object.entries(d.treaties).filter(([k, t]) => t.includes('ALLIANCE') && k.split('|').includes(me)).length, against = blockadesNow(useUnitStore.getState().units, h, true).filter((b) => b.target === me).length;
  const banned = Object.entries(d.sanctions).filter(([k, v]) => k.endsWith(`>${me}`) && v.length).length;
  return [
    { label: 'Allies', value: String(allies), topic: 'world.relations', why: 'Countries bound to fight beside us.' },
    { label: 'Wars', value: String(wars), topic: 'army.war', bad: wars > 0, why: 'Wars we are in.' },
    { label: 'Offers', value: String(offers().length), topic: 'trade', bad: offers().length > 0, why: 'Trade offers that wait for an answer.' },
    { label: 'Closed to us', value: banned || against ? `${count(banned, 'country', 'countries')}${against ? `, ${count(against, 'blockade')}` : ''}` : 'Nothing', topic: 'world.abroad', bad: banned + against > 0, why: 'Countries that refuse to trade with us, and blockades on our ports.' },
  ];
}

/** What the turn about to run will finish and what goes on: "4 orders finish, 1 battle goes on". */
export function turnWill(me: string): string {
  const h = now(), end = h + HOURS, units = useUnitStore.getState().units;
  let done = 0;
  for (const u of units) {
    if (u.nation !== me || !u.order) continue;
    const o = u.order as { arrive?: number; until?: number };
    if ((o.arrive ?? o.until ?? Infinity) <= end) done++;
  }
  done += Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me && s.doneAt > h && s.doneAt <= end).length;
  const b = ourBattles(me).length;
  return [done ? `${count(done, 'order')} will finish` : 'Nothing finishes yet', ...(b ? [`${count(b, 'battle goes on', 'battles go on')}`] : [])].join(', ');
}
