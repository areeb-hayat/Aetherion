/**
 * J2: WARNINGS. Ministers and the intelligence services warn the player ahead
 * of coups, attacks, unrest, shortages, terror and foreign agents. How sure
 * they are depends on the quality of our intelligence; they can be wrong (a
 * false alarm) or silent (a miss). Derived each day, deterministic by hash.
 * warnings() is read-only; nothing here changes the world.
 */
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { hungerNear } from '@/store/stockpiles';
import { useSecurity, securityView } from '@/store/security';
import { holderOf } from '@/store/peopleStore';
import { useCovertStore } from '@/store/covertStore';
import { coupView } from '@/store/coups';
import { fearOf } from '@/sim/fearChannel';
import { liveFoodShock } from '@/sim/trade';
import { warningOf, plotWatch } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { yearsElapsed } from '@/sim/growth';
import { counterIntel } from '@/store/shadow';
import { unit } from '@/sim/people';
import type { SlotId } from '@/config/people';

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export type WarningKind = 'coup' | 'attack' | 'unrest' | 'shortage' | 'terror' | 'agents';
export interface Warning {
  id: string; kind: WarningKind; from: string; fromRole: string; text: string;
  /** 0..1 how sure the source is. */
  confidence: number; level: 'rumour' | 'likely' | 'certain';
  /** What the player can do about it, plain words. */
  actions: string[]; target?: string; real: boolean | null;
}
const level = (c: number): Warning['level'] => (c >= 0.75 ? 'certain' : c >= 0.45 ? 'likely' : 'rumour');
const who = (nation: string, slot: SlotId) => { const p = holderOf(nation, slot); return { from: p.name, fromRole: p.role.label, comp: p.stats.competence }; };

export function warnings(): Warning[] {
  const me = playerActor();
  if (!me) return [];
  const h = useSimStore.getState().gameHours, day = Math.floor(h / 24), years = yearsElapsed(h);
  const out: Warning[] = [];
  const push = (kind: WarningKind, slot: SlotId, text: string, quality: number, real: boolean, actions: string[], target?: string) => {
    const w = who(me, slot);
    // noise: a good chief reads the signals better, a poor service guesses
    const noise = (unit(me, kind, target ?? '', Math.floor(day / 7), 'noise') - 0.5) * (0.5 - 0.3 * w.comp);
    const conf = Math.max(0.05, Math.min(0.97, quality * (0.7 + 0.3 * w.comp) + noise));
    const missed = real && unit(me, kind, target ?? '', Math.floor(day / 30), 'miss') > 0.35 + quality * 0.65;
    if (missed) return; // the signal is real and nobody saw it
    out.push({ id: `${kind}:${target ?? me}`, kind, from: w.from, fromRole: w.fromRole, text, confidence: conf, level: level(conf), actions, target, real });
  };
  // coups: the plot is real; or pressure is high and the service smells smoke
  const rg = useRegimeStore.getState();
  const cv = coupView(me);
  const q = plotWatch(me, null, years);
  if (rg.plots[me] != null) push('coup', 'interior', `${cv.leader?.name ?? 'Officers'} and others are plotting to seize power (${Math.round((cv.progress ?? 0) * 100)}% ripe).`, q, true, ['Purge the officer corps', 'Raise army pay', 'Strengthen police and intelligence'], cv.leader?.id);
  else if (cv.pressure > 0.5 && unit(me, 'coupfalse', Math.floor(day / 30)) < 0.4) push('coup', 'interior', 'Grumbling in the barracks, but nothing concrete.', q * 0.5, false, ['Watch the officer corps', 'Raise army pay']);
  // attacks: a hostile, feared neighbour massing
  const d = useDiplomacyStore.getState();
  for (const k of Object.keys(d.wars)) if (k.split('|').includes(me)) continue;
  for (const x of [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && d.opinionOf(n, me) < -35 && fearOf(me, n) > 0.45 && !d.wars[[me, n].sort().join('|')]).slice(0, 4)) {
    const wq = warningOf(me, x, years, liveTies());
    push('attack', 'defence', `${nm(x)} is massing forces and its tone is hostile.`, wq, true, ['Raise readiness', 'Seek an alliance', 'Open talks with them'], x);
  }
  // shortages
  const food = liveFoodShock(me);
  const hungry = food > 0 && hungerNear(me);
  if (food > (hungry ? 0.04 : 0.1)) push('shortage', 'finance', `Food imports are short by ${Math.round(food * 100)}%: ${hungry ? 'hunger may follow' : 'bread gets dearer, but our own stores hold'}.`, 0.85, true, ['Seek other suppliers', 'Lift tariffs on food', 'Release stocks']);
  // terror and unrest
  const sv = securityView(me);
  if (sv.threat > 25) push('terror', 'intel', `The terror threat is rising (${Math.round(sv.threat)}/100).`, Math.min(1, 0.3 + sv.detection), true, ['Raise counter-terror', 'Crack down on a group', 'Tighten laws, at a price to freedom']);
  const grp = useSecurity.getState().groups.find((g) => g.nation === me && !g.crushed && g.strength > 20);
  if (grp) push('unrest', 'interior', `The ${grp.name} is growing and drawing recruits.`, 0.4 + sv.detection * 0.5, true, ['Crack down', 'Cut off its funding', 'Address the grievance']);
  // foreign agents: sometimes we learn of an operation against us before it lands
  const op = useCovertStore.getState().ops.find((o) => o.target === me && o.exposedAt === undefined && h < o.until);
  if (op) push('agents', 'spyChief', `A foreign service is working against us (${op.kind.toLowerCase()}).`, counterIntel(me), true, ['Step up counter-intelligence', 'Protest to them', 'Expose the operation'], op.actor);
  return out.sort((a, b) => b.confidence - a.confidence);
}
