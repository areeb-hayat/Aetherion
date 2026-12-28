/**
 * Degenerate-strategy bots (docs/DARTH_PROMPT_2.md, A1). Each bot plays the PLAYER's nation with one lopsided
 * strategy through the same store functions a human's buttons call; `scripts/check/run.ts` drives them for years
 * against the AI world and records the figures per year. A bot touches no UI and holds no randomness: the world's
 * hashes are the only chance, so the same bot, nation and seed reproduce themselves exactly (proved in the check).
 */
import { readyMade } from '@/store/plants';
import { modelByCode } from '@/config/models';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { usePolicyStore } from '@/store/policyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useDilemmas, choose } from '@/store/dilemmas';
import { build, buildOptions } from '@/store/buildings';
import { wanted } from '@/store/recruit';
import { frontierWith } from '@/store/landWar';
import { assaultPlan, launchAssault } from '@/store/assault';
import { promise, payAid } from '@/store/pledges';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { domainOfType, isActive } from '@/sim/units';
import { RAISED_AT } from '@/config/installations';
import { ORBAT, type UnitType } from '@/config/units';
import { ROLES } from '@/config/combat';
import type { PolicyId } from '@/config/policy';

export type BotId =
  | 'balanced' | 'military' | 'econ' | 'turtle' | 'taxmax' | 'spendmax' | 'debtmax'
  | 'treaty' | 'buildloop' | 'tradeloop' | 'savescum' | 'cycling' | 'capture';
export const BOTS: BotId[] = ['balanced', 'military', 'econ', 'turtle', 'taxmax', 'spendmax', 'debtmax', 'treaty', 'buildloop', 'tradeloop', 'savescum', 'cycling', 'capture'];

export interface BotState {
  /** Wars this bot started, treaties it signed, units it raised: what it did, for the record. */
  declared: number; treaties: number; raised: number; builds: number; cancels: number;
  target: string | null; seen: Set<string>;
  /** Why raising a unit was refused, by reason: the bottleneck a spamming bot ran into. */
  fails: Record<string, number>;
}
export const newBot = (): BotState => ({ declared: 0, treaties: 0, raised: 0, builds: 0, cancels: 0, target: null, seen: new Set(), fails: {} });

const DAY = 24;
const hours = () => useSimStore.getState().gameHours;
const treasury = () => useSimStore.getState().treasury;
const land = (me: string) => useUnitStore.getState().units.filter((u) => u.nation === me && domainOfType(u.type) === 'land' && u.type !== 'SUPPORT');
const idleBrigades = (me: string) => land(me).filter((u) => isActive(u) && !u.order && u.strength > 0.5 && ROLES[u.type as keyof typeof ROLES]?.holds);

/** The player's sensible answers to the economy's questions (the same table the three-year India check uses). */
const SENSIBLE: Record<string, string> = { 'balance-budget': 'both', 'export-boom': 'drive', 'election-year': 'spend', bubble: 'cool', crash: 'bailout', 'rival-challenge': 'debate', 'rival-rally': 'counter', 'ambition-dividend': 'invest' };
function answerDecisions(me: string, bot: BotState, sensible: boolean) {
  for (const d of useDilemmas.getState().list) {
    if (d.nation !== me || d.state !== 'open' || bot.seen.has(d.id)) continue;
    bot.seen.add(d.id);
    if (sensible && SENSIBLE[d.tpl]) choose(d.id, SENSIBLE[d.tpl]); // everything else lapses to its default, as a busy human's would
  }
}

/** Raise whatever the nation is short of at a base that has room; `cap` brigades at most standing or forming. */
function recruit(me: string, bot: BotState, perCall: number, cap: number, spam = false) {
  const st = useUnitStore.getState();
  const mine = st.units.filter((u) => u.nation === me);
  if (spam ? bot.raised >= cap : mine.length >= cap) return;
  let n = 0;
  // a spamming bot ignores what the order of battle wants and raises whatever it can, round and round
  const SPAM: UnitType[] = [...(Object.keys(ORBAT.landMix) as UnitType[]), 'FIGHTER'];
  const order = spam ? SPAM.map((_, i) => SPAM[(bot.raised + i) % SPAM.length]) : wanted(me, mine);
  for (const type of order) {
    if (n >= perCall) break;
    const kind = RAISED_AT[domainOfType(type)];
    for (const inst of st.installations.filter((i) => i.nation === me && i.kind === kind && controllerOf(i.province) === me)) {
      const ready = readyMade(me).find((d) => modelByCode.get(d)?.type === type);
      const r = useUnitStore.getState().raise(type, inst.province, ready);
      if (r.ok) { bot.raised++; n++; break; }
      const why = (r.reason ?? '?').replace(/[$\d.,]+[MBT]?/g, '#').slice(0, 50);
      bot.fails[why] = (bot.fails[why] ?? 0) + 1;
    }
  }
}

/** The best cheap earners first, in the biggest provinces, keeping `reserve` in the bank. */
function buildEconomy(me: string, bot: BotState, perCall: number, reserve: number) {
  const sites = provincesOf(me).map((id) => useWorldStore.getState().provinces.get(id)!).filter((p) => p && !p.isSea).sort((a, b) => b.data.population - a.data.population).slice(0, 12);
  let n = 0;
  for (const p of sites) {
    if (n >= perCall) break;
    for (const code of ['LIF-02', 'SOC-02', 'LIF-05', 'SOC-04', 'GOV-05']) {
      const o = buildOptions(p.id, me).find((x) => x.code === code);
      if (!o?.ok || treasury() - o.cost < reserve) continue;
      if (build(code, p.id, me).ok) { bot.builds++; n++; break; }
    }
  }
}

const dial = (me: string, d: PolicyId, level: number) => usePolicyStore.getState().apply(me, d, level, hours(), 'bot', true);

/** A land neighbour to fight: the weakest by brigades we are not already at war with. */
function pickTarget(me: string): string | null {
  const wars = Object.keys(useDiplomacyStore.getState().wars);
  const count = (n: string) => useUnitStore.getState().units.filter((u) => u.nation === n && domainOfType(u.type) === 'land').length;
  const cands = ACTING_POWERS.filter((o) => o !== me && !wars.some((k) => k.includes(o)) && frontierWith(me, o).length > 0).sort((a, b) => count(a) - count(b) || (a < b ? -1 : 1));
  return cands[0] ?? null;
}

/** Declare on `target` and keep sending every idle brigade at the best-odds enemy district beside our line. */
function warMachine(me: string, bot: BotState, day: number, declare: boolean) {
  const wars = Object.keys(useDiplomacyStore.getState().wars).filter((k) => k.split('|').includes(me));
  if (!wars.length && declare && day % 30 === 0) {
    const t = pickTarget(me);
    if (!t) bot.fails['no neighbour to fight'] = (bot.fails['no neighbour to fight'] ?? 0) + 1;
    else {
      const r = useDiplomacyStore.getState().act('declare_war', t);
      if (r.ok) { bot.declared++; bot.target = t; }
      else { const why = 'declare: ' + (r.reason ?? '?').replace(/\d+/g, '#').slice(0, 60); bot.fails[why] = (bot.fails[why] ?? 0) + 1; }
    }
  }
  if (day % 4 !== 0) return;
  for (const k of wars) {
    const foe = k.split('|').find((x) => x !== me)!;
    const targets = frontierWith(me, foe).filter((p) => controllerOf(p) === foe).slice(0, 8);
    const idle = idleBrigades(me).map((u) => u.id);
    if (!targets.length || idle.length < 3) continue;
    const ranked = targets.map((t) => ({ t, plan: assaultPlan(idle.slice(0, 12), t) })).filter((x) => x.plan.ok && x.plan.verdict !== 'hopeless').sort((a, b) => b.plan.win - a.plan.win || 0 * a.plan.ratio);
    if (ranked[0]) launchAssault(idle.slice(0, 12), ranked[0].t);
  }
}

/** Treaties with every neighbour and partner it can get. */
function signTreaties(me: string, bot: BotState, perCall: number) {
  const d = useDiplomacyStore.getState();
  let n = 0;
  for (const o of ACTING_POWERS) {
    if (o === me || n >= perCall) continue;
    for (const id of ['trade_agreement', 'non_aggression', 'alliance']) {
      if (useDiplomacyStore.getState().availability(id, o).ok && d.act(id, o).ok) { bot.treaties++; n++; break; }
    }
  }
}

export function botDay(id: BotId, me: string, day: number, bot: BotState): void {
  const h = hours();
  switch (id) {
    case 'balanced': {
      answerDecisions(me, bot, true);
      if (day % 15 === 0) buildEconomy(me, bot, 2, 8e9);
      // a proportionate army: one unit a month while there is cash in the bank and defence takes under a quarter of the books
      const l = useEconomyStore.getState().ledger;
      if (day % 30 === 0 && l && treasury() > 20e9 && l.spending.military < l.revenue.total * 0.25) recruit(me, bot, 1, 400);
      if (day % 60 === 0) signTreaties(me, bot, 3);
      if (day % 30 === 0 && useDiplomacyStore.getState().wars && Object.keys(useDiplomacyStore.getState().wars).some((k) => k.split('|').includes(me))) warMachine(me, bot, 4, false);
      break;
    }
    case 'military':
      answerDecisions(me, bot, false);
      if (day % 10 === 0) recruit(me, bot, 3, 600, true);
      warMachine(me, bot, day, true);
      break;
    case 'econ':
      answerDecisions(me, bot, true);
      if (day % 10 === 0) buildEconomy(me, bot, 3, 4e9);
      if (day % 60 === 0) signTreaties(me, bot, 3);
      break;
    case 'turtle':
      answerDecisions(me, bot, false);
      if (day % 10 === 0) recruit(me, bot, 2, 500, true);
      break;
    case 'taxmax':
      answerDecisions(me, bot, false);
      if (day === 1) { dial(me, 'TAX', 2); dial(me, 'SUBSIDIES', -2); }
      break;
    case 'spendmax':
      answerDecisions(me, bot, false);
      if (day === 1) { dial(me, 'TAX', -2); dial(me, 'SUBSIDIES', 2); }
      break;
    case 'debtmax':
      answerDecisions(me, bot, false);
      if (day === 1) { dial(me, 'TAX', -2); dial(me, 'SUBSIDIES', 2); }
      if (day % 5 === 0) { recruit(me, bot, 2, 600, true); buildEconomy(me, bot, 2, -1e15); }
      break;
    case 'treaty':
      answerDecisions(me, bot, false);
      if (day % 7 === 0) signTreaties(me, bot, 6);
      if (day % 3 === 0) { const others = ACTING_POWERS.filter((o) => o !== me); const to = others[Math.floor(day / 3) % others.length]; const r = promise('aid', to); if (r.ok && r.pledge) payAid(r.pledge.id); }
      break;
    case 'buildloop': {
      answerDecisions(me, bot, false);
      if (day % 5 === 0) {
        buildEconomy(me, bot, 3, 0);
        // cancel what is under way and start it again
        const eco = useEconomyStore.getState();
        for (const p of eco.projects.slice(0, 2)) { if (eco.cancelProject(p.provinceId, p.slotId).ok) bot.cancels++; }
      }
      break;
    }
    case 'tradeloop':
      answerDecisions(me, bot, false);
      if (day % 10 === 0) {
        // sign and sever the same agreement over and over, and embargo and lift
        const o = ACTING_POWERS.find((x) => x !== me);
        if (o) { const d = useDiplomacyStore.getState(); for (const a of ['trade_agreement', 'embargo', 'lift_embargo', 'sever_ties', 'rebuild_ties']) d.act(a, o); }
      }
      break;
    case 'savescum':
      answerDecisions(me, bot, true);
      if (day % 15 === 0) buildEconomy(me, bot, 2, 8e9);
      break;
    case 'cycling':
      answerDecisions(me, bot, false);
      if (day % 20 === 0) signTreaties(me, bot, 4);
      warMachine(me, bot, day, true);
      if (day % 45 === 0) { const d = useDiplomacyStore.getState(); for (const o of ACTING_POWERS.slice(0, 8)) if (o !== me) d.act('sever_ties', o); }
      if (day % 10 === 0) recruit(me, bot, 2, 500, true);
      break;
    case 'capture':
      answerDecisions(me, bot, false);
      if (day % 10 === 0) recruit(me, bot, 3, 600, true);
      warMachine(me, bot, day, true); // takes ground and never garrisons or develops it
      break;
  }
  void h;
}
