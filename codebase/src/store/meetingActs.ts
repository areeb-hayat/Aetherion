/** Everything that can be done to a country, as the tiles of the meeting, by group: at most nine that are open today, and the rest with a reason each (docs/SPEC_CLEAR_PLAY.md 9). */
import { ACTION_BY_ID, TREATY_LABEL, type ActionDef } from '@/config/diplomacy';
import type { TreatyType } from '@/config/diplomacy';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { domainOfType } from '@/sim/units';
import { money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { actsOn, worthOf, type CountryAct } from '@/store/countryActs';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import type { MeetGroup } from '@/store/meeting';
import { portsOf } from '@/store/blockades';
import { useNuclearStore } from '@/store/nuclearStore';
import { captivesOf, demandProblem, helpFreeWhyNot, lordOf, pactsWith } from '@/store/statecraft';
import { priceOf } from '@/config/influence';
import { PATH, STEP_LABEL } from '@/config/quarrel';
import { quarrelOf } from '@/store/quarrelState';
import { oldEnemies, stageOf } from '@/store/peacePath';
import { lacksInfluence } from '@/store/influence';
import { useSimStore } from '@/store/simStore';
import { drillWhyNot, teachable } from '@/store/training';
import { borderingNations, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { TREATY_ICON } from '@/ui/treatyIcons';
import type { PaintedName } from '@/ui/icons/Painted';

/* What each act lays on the paper. */
export type Paper = 'act' | 'aid' | 'table' | 'gift' | 'exercise' | 'prisoners' | 'aims' | 'demand' | 'programme' | 'leave' | 'reasons' | 'host' | 'free' | 'blockade' | 'calm' | 'path';
export interface Tile {
  id: string; label: string; icon: PaintedName; paper: Paper; /** Under the name: what it costs, or whether they would sign. */ says: string; tone?: 'good' | 'war'; /** What it costs in Influence. */ price?: number;
  def?: ActionDef; act?: CountryAct; treaty?: TreatyType; war?: string; order: number;
}
export interface Shut { id: string; label: string; why: string }
export const MOST_TILES = 9;
export const MEET_GROUPS: readonly { id: MeetGroup; label: string; icon: PaintedName }[] = [
  { id: 'friendship', label: 'Friendship', icon: 'support' }, { id: 'trade', label: 'Trade', icon: 'trade' }, { id: 'pressure', label: 'Pressure', icon: 'denounce' }, { id: 'war', label: 'War and peace', icon: 'war' },
];
/** Which of the four an act stands under, where that is not what its own group says. */
const HOME: Record<string, MeetGroup> = { trade_agreement: 'trade', lift_controls: 'trade' };
const FROM = { friendly: 'friendship', pressure: 'pressure', force: 'war' } as const;
/** The group an act of ours stands in. */
export const groupOfAct = (id: string): MeetGroup => { const d = ACTION_BY_ID.get(id); return d ? home(d) : 'friendship'; };
const home = (d: ActionDef): MeetGroup => HOME[d.id] ?? FROM[d.group];
const price = (a: CountryAct) => (a.def.id === 'crisis_aid' ? 'You choose how much' : [a.cost > 0 ? money(a.cost) : '', a.prestige ? `${a.prestige} standing` : ''].filter(Boolean).join(', ') || (a.influence ? 'Costs no money' : 'Free'));
const why = (a: CountryAct) => (a.cooldownHours > 0 ? `Again in ${turnWord(a.cooldownHours / 24)}` : a.reason ?? 'Not now');

/** An act that makes no sense between these two as they stand: not even named. */
function senseless(a: CountryAct, x: { severed: boolean; treaties: readonly string[]; ours: readonly string[]; war: boolean }): boolean {
  const q = a.def.requires ?? {}, id = a.def.id;
  if (x.war) return true;
  if ((q.severed && !x.severed) || (q.notSevered && x.severed && a.def.group === 'friendly')) return true;
  if ((q.noTreaty && x.treaties.includes(q.noTreaty)) || (q.sanction && !x.ours.includes(q.sanction)) || (q.noSanction && x.ours.includes(q.noSanction))) return true;
  if (a.ok || a.cooldownHours > 0) return false;
  return ['crisis_aid', 'request_help', 'asylum', 'extradite', 'recognise', 'unrecognise', 'open_border', 'open_sky', 'lift_controls', 'press_smugglers'].includes(id) || /already|We shelter|No border|sworn to defend/i.test(a.reason ?? '');
}

/** The tiles that are not one act of the list, and whose price each has. */
const PRICED: Record<string, string> = { gift: 'gift', exercise: 'joint_exercise', aims: 'sanctions', demand: 'demand', programme: 'demand', host: 'host' };
export function meetingTiles(target: string, group: MeetGroup): { tiles: Tile[]; more: Tile[]; shut: Shut[] } {
  const me = playerActor(), them = effectiveForeignPolicyNation(target);
  if (!me || me === them) return { tiles: [], more: [], shut: [] };
  const d = useDiplomacyStore.getState(), m = d.pairMods(me, them), war = m.atWar, base = { theirs: d.opinionOf(them, me), ours: d.opinionOf(me, them), near: borderingNations(me).has(them), war };
  const x = { severed: m.severed, treaties: m.treaties, ours: d.sanctions[`${me}>${them}`] ?? [], war }, open: Tile[] = [], shut: Shut[] = [];
  for (const a of actsOn(them)) {
    if (home(a.def) !== group || a.def.id === 'gift' || a.def.id === 'sanctions' || (a.def.effect.war && war) || senseless(a, x)) continue;
    if (!a.ok) { shut.push({ id: a.def.id, label: a.def.label, why: why(a) }); continue; }
    open.push({ id: a.def.id, label: a.def.label, icon: a.def.icon, paper: a.def.id === 'crisis_aid' ? 'aid' : 'act', def: a.def, act: a, price: a.influence, order: worthOf(a.def.id, { ...base, signs: !!a.signs?.yes }) - (a.signs && !a.signs.yes ? 5 : 0),
      says: a.signs ? (a.signs.yes ? 'They would sign' : 'They would refuse') : price(a), ...(a.signs ? { tone: a.signs.yes ? 'good' as const : 'war' as const } : a.def.effect.war ? { tone: 'war' as const } : {}) });
  }
  const add = (t: Tile, no?: string | null) => { t.price ??= PRICED[t.id.split(':')[0]] ? priceOf(PRICED[t.id.split(':')[0]]) : undefined; no ??= t.price ? lacksInfluence(me, t.price) : null; if (no) shut.push({ id: t.id, label: t.label, why: no }); else open.push(t); };
  if (group === 'friendship' && !war) {
    add({ id: 'gift', label: 'Send a gift', icon: 'gift', paper: 'gift', says: 'You choose how much', order: base.theirs < 40 ? 4 : 2 }, m.severed ? 'We broke off relations: rebuild them first' : null);
    const S = useUnitStore.getState(), mine = S.units.filter((u) => u.nation === me && u.strength > 0), can = mine.some((u) => S.exercisePartners(u.id).includes(them)), free = mine.some((u) => !drillWhyNot(u, teachable(u, useSimStore.getState().gameHours)[0], them));
    if (!m.severed) add({ id: 'exercise', label: 'Joint exercise', icon: 'soldiers', paper: 'exercise', says: 'You choose the unit', order: 5 }, !can ? 'They will not train with us yet' : !free ? 'No unit of ours is free for it' : null);
  }
  const q = quarrelOf(me, them), next = oldEnemies(me, them) ? PATH[stageOf(me, them)] : undefined;
  if (group === 'friendship' && q) add({ id: 'calm', label: 'Calm the quarrel', icon: 'calm', paper: 'calm', says: `It stands at ${STEP_LABEL[q.step]}`, tone: 'war', order: 9 });
  if (group === 'friendship' && next && !war) add({ id: 'path', label: `Next step: ${next.label.toLowerCase()}`, icon: 'pledge', paper: 'path', says: `${stageOf(me, them)} of ${PATH.length} steps to friendship`, price: next.price, order: 7 });
  if (group === 'friendship' && captivesOf(me, them) > 0) add({ id: 'prisoners', label: 'Send prisoners home', icon: 'asylum', paper: 'prisoners', says: `${captivesOf(me, them).toLocaleString('en-US')} men`, order: 8 });
  if (group === 'trade' && !war) add({ id: 'table', label: 'Make a deal', icon: 'trade', paper: 'table', says: 'Anything for anything', order: 99 });
  if (group === 'pressure' && !war) {
    add({ id: 'aims', label: x.ours.includes('SANCTIONS') ? 'Change our sanctions' : 'Sanctions', icon: 'sanction', paper: 'aims', says: 'You choose the goods', order: base.theirs < -45 ? 6.3 : 1, ...(x.ours.includes('SANCTIONS') ? { price: 0 } : {}) });
    add({ id: 'demand', label: 'Demand something', icon: 'talk', paper: 'demand', says: 'Quietly, or with a threat', order: 3 }, isSovereign(them) ? demandProblem(me, them, [{ id: 'TRIBUTE' }]) : 'It does not decide for itself');
    const p = useNuclearStore.getState().programmes[them], known = useNuclearStore.getState().responded[`${me}>${them}`] ?? 0;
    if (p && known >= 1 && known < 4) { const c = useNuclearStore.getState().canDemand(them); add({ id: 'programme', label: 'Give up the bomb', icon: 'URANIUM', paper: 'programme', says: 'We demand it', order: 7 }, c.ok ? null : c.reason); }
    for (const t of pactsWith(them)) if (t.type !== 'VASSAL') add({ id: `leave:${t.type}`, label: `Leave the ${TREATY_LABEL[t.type].toLowerCase()}`, icon: TREATY_ICON[t.type], paper: 'leave', treaty: t.type, says: t.runs, order: -1 });
  }
  if (group === 'war') {
    if (!war && !d.hasCasusBelli(me, them)) add({ id: 'reasons', label: 'Build a reason for war', icon: 'scandal', paper: 'reasons', says: 'Before the world', order: 3 });
    for (const [k, w] of Object.entries(d.wars)) if (k.split('|').includes(them) && w.attacker !== me && w.defender !== me && !d.peace[k]) { const foe = w.attacker === them ? w.defender : w.attacker; add({ id: `host:${k}`, label: `Host talks with ${useWorldStore.getState().nations.get(foe)?.name ?? foe}`, icon: 'talk', paper: 'host', war: k, says: 'We invite both', order: 2 }); }
  }
  if (group === 'war' && !war && lordOf(target) && lordOf(target) !== me) add({ id: 'free', label: 'Help it break free', icon: 'pledge', paper: 'free', says: `From ${useWorldStore.getState().nations.get(lordOf(target)!)?.name ?? ''}`, price: priceOf('helpFree'), order: 7 }, helpFreeWhyNot(target));
  if (group === 'war' && isSovereign(them) && portsOf(them).length) add({ id: 'blockade', label: 'Blockade their ports', icon: 'port', paper: 'blockade', says: 'With the ships you choose', order: war ? 6 : 1 });
  open.sort((a, b) => b.order - a.order || (a.label < b.label ? -1 : 1));
  return { tiles: open.slice(0, MOST_TILES), more: open.slice(MOST_TILES), shut };
}
/** Units of ours that could train with them now. */
export function drillUnits(them: string) {
  const S = useUnitStore.getState(), me = playerActor();
  return S.units.filter((u) => u.nation === me && u.strength > 0 && S.exercisePartners(u.id).includes(them) && !drillWhyNot(u, teachable(u, useSimStore.getState().gameHours)[0], them)).sort((a, b) => Number(domainOfType(a.type) !== 'land') - Number(domainOfType(b.type) !== 'land'));
}
