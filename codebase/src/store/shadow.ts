/**
 * ============================================================================
 *  AETHERION — COVERT INFLUENCE ON PEOPLE, AND ASSASSINATION  (pin P-021 C2)
 * ============================================================================
 *  Acts a service can commit against a named person in another nation:
 *    fundOpposition  money to an opposition figure: more popular for two years
 *                    (and the existing covert ELECTION operation runs behind it)
 *    bribe           own a minister or officer for three years (an ASSET)
 *    supportCoup     back the plot's leader: better odds (the covert COUP
 *                    operation runs behind it)
 *    assassinate     five ways, each with cost, odds, detection, attribution
 *  Everything can go wrong and says so in plain words before it is done: the
 *  options carry success, exposure and what exposure costs. Consequences of
 *  exposure are real: opinion falls, grounds for war are given, the asset is
 *  lost, a scandal is in the feed. The same acts are open to AI powers against
 *  each other and against the player (monthly, rare, by a hash, not a die).
 */
import { agentNet } from '@/sim/agentChannel';
import { work } from '@/sim/buildingChannel';
import { SHADOW, type ShadowOp, type AssassinationType } from '@/config/shadow';
import { ROLE_BY_SLOT } from '@/config/people';
import { unit } from '@/sim/people';
import { holderOf, personById, usePeopleStore, personNations } from '@/store/peopleStore';
import { viewOf, type PersonView } from '@/store/peopleViews';
import { plotters } from '@/store/coups';
import { useCovertStore } from '@/store/covertStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate } from '@/lib/format';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { sharesAnyBloc } from '@/sim/diplomacy';

const YEAR_H = 360 * 24;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}bn` : `$${Math.round(n / 1e6)}m`);

/** How hard a nation's services make it for a foreign hand, 0..1. */
export function counterIntel(nation: string): number {
  const intel = holderOf(nation, 'intel');
  const spy = holderOf(nation, 'spyChief');
  const m = SHADOW.counterBase + SHADOW.counterComp * intel.stats.competence + (intel.skills.includes('spymaster') || spy.skills.includes('spymaster') ? SHADOW.counterSpy : 0) + work.guard(nation);
  return Math.max(0, Math.min(1, m));
}

const guard = (cls: string) => SHADOW.protection[cls] ?? 0.2;

export interface ShadowOption {
  op: ShadowOp;
  label: string;
  /** Dollars. */
  cost: number;
  /** 0..1 chance the act itself works. */
  success: number;
  /** 0..1 chance it is found out. */
  exposure: number;
  /** Plain words about what could go wrong. */
  risks: string[];
  ok: boolean;
  reason?: string;
}

function cost(op: ShadowOp, p: { rank: number }): number {
  if (op === 'bribe' || op === 'fundOpposition') return SHADOW.bribeCost * (1 + p.rank / 2);
  if (op === 'supportCoup') return SHADOW.bribeCost * 18;
  return SHADOW.types[op as AssassinationType].cost * (1 + p.rank / 4);
}

/** What an actor could do to this person, with odds and risks in words. */
export function shadowOptions(personId: string, actor: string | null = playerActor()): ShadowOption[] {
  const p = personById(personId);
  if (!p || !actor || p.nation === actor) return [];
  const v = viewOf(p);
  const ci = counterIntel(p.nation);
  const out: ShadowOption[] = [];
  const treasury = useSimStore.getState().treasury;
  const add = (o: Omit<ShadowOption, 'ok' | 'reason'>) => {
    const fund = actor === playerActor() && treasury < o.cost, need = o.op === 'supportCoup' ? 5 : o.op === 'bribe' || o.op === 'fundOpposition' ? 3 : 4, level = agentNet.level(actor, p.nation), shallow = level !== null && level < need;
    out.push({ ...o, ok: !fund && !shallow, reason: shallow ? `Needs agents at level ${need}, and ours are at ${level}` : fund ? `It costs ${money(o.cost)}, more than we have` : undefined });
  };
  const exposeBase = Math.min(0.95, SHADOW.exposeBase + SHADOW.exposeCounter * ci);
  if (p.role.cls === 'opposition') {
    add({ op: 'fundOpposition', label: 'Fund this opposition figure', cost: cost('fundOpposition', v), success: 0.85, exposure: exposeBase,
      risks: ['If it comes out, the government names us and calls it foreign interference', 'A funded figure can be painted as a puppet and lose the crowd'] });
  }
  if (p.role.cls === 'minister' || p.role.cls === 'general' || p.role.cls === 'figure') {
    const succ = Math.max(0.05, Math.min(0.9, SHADOW.bribeBase + SHADOW.bribeCorruption * p.stats.corruption - SHADOW.bribeLoyalty * p.stats.loyalty));
    add({ op: 'bribe', label: 'Bribe into serving us', cost: cost('bribe', v), success: succ, exposure: Math.min(0.95, exposeBase + 0.25 * p.stats.loyalty),
      risks: [p.stats.loyalty > 0.65 ? 'A devoted official may report the approach' : 'A tempted official may still talk', 'If found, the asset is lost and the incident is public'] });
  }
  const pl = plotters(p.nation);
  if (pl[0] && pl[0].view.id === p.id) {
    add({ op: 'supportCoup', label: 'Back this officer\'s coup', cost: cost('supportCoup', v), success: 0.7, exposure: Math.min(0.95, exposeBase + 0.15),
      risks: ['A blown coup is an act of war in all but name', 'Even a successful one leaves a government that owes us, and resents it'] });
  }
  for (const t of Object.keys(SHADOW.types) as AssassinationType[]) {
    const T = SHADOW.types[t];
    const success = Math.max(0.03, T.success - SHADOW.protectionWeight * (guard(p.role.cls) - 0.2) - SHADOW.counterWeight * (ci - 0.4));
    const exposure = Math.min(0.97, T.detect * (0.6 + ci * 0.8));
    add({ op: t, label: `Assassinate: ${T.label}`, cost: cost(t, v), success, exposure,
      risks: [T.collateral, `If it is traced to us (about ${Math.round(exposure * T.trace * 100)}%) the nation turns on us and has grounds for war`, p.role.cls === 'head' ? 'Killing a head of state makes a martyr and a succession crisis' : 'A martyr can make the successor stronger'] });
  }
  return out;
}

export interface ShadowResult { ok: boolean; reason?: string; outcome?: 'done' | 'failed' | 'exposed' | 'traced'; text?: string }

function note(severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail: string) {
  const at = useSimStore.getState().gameHours;
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(at), category: 'INTELLIGENCE', severity, headline, detail });
}

/** Commit an act. The player pays; an AI actor does not (its books are derived). */
export function shadowAct(op: ShadowOp, personId: string, actor: string | null = playerActor(), asAI = false): ShadowResult {
  const me = playerActor();
  const opt = shadowOptions(personId, actor).find((o) => o.op === op);
  const p = personById(personId);
  if (!opt || !p || !actor) return { ok: false, reason: 'That cannot be done to this person' };
  if (!opt.ok) return { ok: false, reason: opt.reason };
  const now = useSimStore.getState().gameHours;
  const store = usePeopleStore.getState();
  if (!asAI) spendTreasury(opt.cost, 'secret');
  const n = store.seq + (store.lastShadow << 8);
  const roll = (what: string) => unit(actor, p.id, op, what, Math.floor(now / 24), n);
  const D = useDiplomacyStore.getState();
  const works = roll('works') < opt.success;
  const seen = roll('seen') < opt.exposure;
  const who = `${p.name}${p.nation ? ` of ${nationName(p.nation)}` : ''}`;
  let text = '';
  let outcome: ShadowResult['outcome'] = 'done';

  if (op === 'fundOpposition') {
    if (works) usePeopleStore.setState((s) => ({ boosts: { ...s.boosts, [p.id]: { pop: SHADOW.fundPop, until: now + SHADOW.fundYears * YEAR_H, by: actor } } }));
    if (works) useCovertStore.getState().launchFor(actor, 'ELECTION', p.nation, 0.6);
    text = works ? `${p.name}'s campaign is quietly paid for; they grow more popular.` : `The money to ${p.name} goes nowhere.`;
    if (!works) outcome = 'failed';
  } else if (op === 'bribe') {
    if (works) usePeopleStore.setState((s) => ({ assets: { ...s.assets, [p.id]: { by: actor, until: now + SHADOW.assetYears * YEAR_H } } }));
    text = works ? `${p.name} agrees to serve us.` : `${p.name} turns the offer down.`;
    if (!works) outcome = 'failed';
  } else if (op === 'supportCoup') {
    if (works) {
      usePeopleStore.setState((s) => ({ backed: { ...s.backed, [p.id]: { pop: SHADOW.coupOddsBoost, until: now + SHADOW.coupYears * YEAR_H, by: actor } } }));
      useCovertStore.getState().launchFor(actor, 'COUP', p.nation, 0.6);
    }
    text = works ? `${p.name} has the money and the promise of recognition; the plot is better funded.` : `${p.name} will not be drawn in.`;
    if (!works) outcome = 'failed';
  } else {
    const T = SHADOW.types[op as AssassinationType];
    const slot = p.slot;
    if (works) {
      const cur = holderOf(p.nation, slot);
      if (cur.id !== p.id) return { ok: false, reason: 'They no longer hold the office' };
      const ev = store.vacate(p.nation, slot, 'assassinated', now);
      if (ev && ev.successorId && slot === 'head') usePeopleStore.setState((s) => ({ boosts: { ...s.boosts, [ev.successorId!]: { pop: SHADOW.martyrPop, until: now + SHADOW.martyrYears * YEAR_H, by: 'martyr' } } }));
      text = `${who} is dead (${T.label.toLowerCase()}).${slot === 'head' ? ' A succession crisis opens and the successor draws sympathy.' : ''}`;
    } else {
      text = `The attempt on ${p.name} fails (${T.label.toLowerCase()}): ${seen ? 'the plot is foiled and the hands are found.' : 'it comes to nothing.'}`;
      outcome = 'failed';
    }
    // traced? only if it is seen, and then by chance
    const traced = (works ? roll('detect') < T.detect * (0.6 + counterIntel(p.nation) * 0.8) : seen) && roll('trace') < T.trace + (works ? 0 : 0.2);
    if (traced) {
      outcome = 'traced';
      D.applyDelta(p.nation, actor, SHADOW.attributedOpinion);
      D.addCasusBelli(p.nation, actor, `the assassination of ${p.name}`, 'covert');
      text += ` It is traced to ${nationName(actor)}: ${nationName(p.nation)} has grounds for war.`;
    }
  }

  // Exposure of the quieter acts
  if ((op === 'fundOpposition' || op === 'bribe' || op === 'supportCoup') && seen) {
    outcome = 'exposed';
    D.applyDelta(p.nation, actor, SHADOW.exposedOpinion);
    usePeopleStore.setState((s) => {
      const boosts = { ...s.boosts }; const assets = { ...s.assets }; const backed = { ...s.backed };
      delete boosts[p.id]; delete assets[p.id]; delete backed[p.id];
      return { boosts, assets, backed };
    });
    if (op === 'supportCoup') D.addCasusBelli(p.nation, actor, 'backing a coup', 'covert');
    text += ` It comes out: ${nationName(p.nation)} names ${nationName(actor)}. The asset is lost.`;
  }

  if (outcome === 'exposed' || outcome === 'traced' || p.nation === me || actor === me) {
    note(outcome === 'traced' || outcome === 'exposed' ? 'HIGH' : 'INFO', actor === me ? 'Our covert act' : `A covert act against ${nationName(p.nation)}`, text);
  }
  if (outcome === 'exposed') {
    usePeopleStore.setState((s) => ({ seq: s.seq + 1, events: [...s.events, { id: s.seq + 1, at: now, nation: p.nation, kind: 'scandal' as const, personId: p.id, name: p.name, slot: p.slot, roleLabel: ROLE_BY_SLOT[p.slot].label, text }].slice(-200) }));
  }
  return { ok: true, outcome, text };
}

/** An asset or a funded figure whose term has run out is forgotten (monthly). */
export function expireShadow(now: number) {
  usePeopleStore.setState((s) => {
    const clean = <T extends { until: number }>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.until > now));
    return { boosts: clean(s.boosts), assets: clean(s.assets), backed: clean(s.backed) };
  });
}

/** What we know of our own assets and funded people (for a panel). */
export function assetsOf(actor: string | null = playerActor()): { person: PersonView; kind: 'asset' | 'funded' | 'backed'; until: number }[] {
  if (!actor) return [];
  const s = usePeopleStore.getState();
  const out: { person: PersonView; kind: 'asset' | 'funded' | 'backed'; until: number }[] = [];
  for (const [id, a] of Object.entries(s.assets)) if (a.by === actor) { const p = personById(id); if (p) out.push({ person: viewOf(p), kind: 'asset', until: a.until }); }
  for (const [id, a] of Object.entries(s.boosts)) if (a.by === actor) { const p = personById(id); if (p) out.push({ person: viewOf(p), kind: 'funded', until: a.until }); }
  for (const [id, a] of Object.entries(s.backed)) if (a.by === actor) { const p = personById(id); if (p) out.push({ person: viewOf(p), kind: 'backed', until: a.until }); }
  return out;
}

/** AI services at work, monthly: a hostile power funds a rival's opposition; at war, now and then, it tries for an enemy head. Hash-driven, so replays agree. */
export function aiShadowMonth(gameHours: number) {
  const done = Math.floor(gameHours / (30 * 24));
  if (usePeopleStore.getState().lastShadow >= done) return;
  usePeopleStore.setState({ lastShadow: done });
  const me = playerActor();
  const D = useDiplomacyStore.getState();
  const month = Math.floor(gameHours / (30 * 24));
  const nations = new Set(personNations());
  const atWarWith = new Map<string, string[]>();
  for (const w of Object.values(D.wars)) {
    for (const [x, y] of [[w.attacker, w.defender], [w.defender, w.attacker]] as const) atWarWith.set(x, [...(atWarWith.get(x) ?? []), y]);
  }
  for (const a of ACTING_POWERS) {
    if (a === me || !nations.has(a)) continue;
    // Three hash-chosen candidates a month, not every pair: 50 powers x 50 opinions a month cost a sixth of the sim.
    let foe = '', worst = SHADOW.aiOpinion;
    for (let k = 0; k < 3; k++) {
      const b = ACTING_POWERS[Math.floor(unit(a, 'cand', month, k) * ACTING_POWERS.length)];
      if (b === a || !nations.has(b) || sharesAnyBloc(a, b)) continue; // (nobody subverts a partner in its own bloc)
      const o = D.opinionOf(a, b);
      if (o < worst) { worst = o; foe = b; }
    }
    if (foe && unit(a, foe, 'fund', month) < SHADOW.aiFundPerMonth * 4) {
      const opp = holderOf(foe, unit(a, 'which', month) < 0.5 ? 'opp1' : 'opp2');
      shadowAct('fundOpposition', opp.id, a, true);
    }
    const enemies = atWarWith.get(a);
    if (enemies && unit(a, 'kill', month) < SHADOW.aiKillPerMonth) {
      const e = enemies[Math.floor(unit(a, 'who', month) * enemies.length)];
      if (nations.has(e)) {
        const types = Object.keys(SHADOW.types) as AssassinationType[];
        shadowAct(types[Math.floor(unit(a, 'type', month) * types.length)], holderOf(e, 'head').id, a, true);
      }
    }
  }
}
