/**
 * ============================================================================
 *  AETHERION — FEAR AND ARMY BUILD-UPS  (pin P-021 D)
 * ============================================================================
 *  fear(a, b): how afraid a is of b, 0..100, from relative strength (with the
 *  partners each can count on), the foe's warheads, proximity, past aggression,
 *  and how many of the foe's brigades stand on a's border. Effects, in words:
 *  arming, alliance-seeking, appeasement, bandwagoning, pre-emption risk; the
 *  AI acts on them (sim/aiForeignPolicy) and a feared neighbour is resented
 *  (opinion). A build-up (brigades of b on or at a's border, more when a is a
 *  rival, none when allied) lowers a's opinion of b with an explicit view.
 *  Pure of stored state, memoised per game day: a reload agrees with the game.
 */
import { seenNuclear } from '@/sim/nuclearChannel';
import { atHome } from '@/sim/homeChannel';
import { FEAR } from '@/config/fear';
import { NEUTRALS } from '@/config/neutrality';
import { setFearProvider } from '@/sim/fearChannel';
import { baselineOpinion, pactPartnersOf, pairKey, sharesAnyBloc } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType } from '@/sim/units';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useUnitStore, landBorder } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { dread, useBonds } from '@/store/bonds';

let day = -1, dreadSeen = -1;
const strength = new Map<string, number>();
const warheads = new Map<string, number>();
let border: Map<string, number> | null = null;
const memo = new Map<string, FearView>();

function newDay() {
  const d = Math.floor(useSimStore.getState().gameHours / 24), r = useBonds.getState().dreadRev;
  if (r !== dreadSeen) { dreadSeen = r; memo.clear(); }
  if (d === day) return;
  day = d;
  strength.clear(); warheads.clear(); memo.clear(); border = null;
}

/** Own strength plus a share of what the pact partners can add. */
function strengthOf(n: string, partnerWeight: number): number {
  newDay();
  const k = n + '|' + partnerWeight;
  let v = strength.get(k);
  if (v === undefined) {
    v = forcesOf(n).total * atHome(n).fear; // called up, it looks stronger than its regulars (S12)
    for (const p of pactPartnersOf(n)) v += partnerWeight * forcesOf(p).total * atHome(p).fear;
    strength.set(k, v);
  }
  return v;
}

/** brigades of b standing on or beside a's land, by "b>a". Built once a day from the units. */
function borders(): Map<string, number> {
  newDay();
  if (border) return border;
  const w = useWorldStore.getState().provinces;
  const m = new Map<string, number>();
  for (const u of useUnitStore.getState().units) {
    if (u.strength <= 0 || domainOfType(u.type) !== 'land') continue;
    const here = w.get(u.location)?.nationId;
    const near = new Set<string>();
    if (here && here !== u.nation) near.add(here);
    for (const q of neighbours(u.location)) {
      const o = w.get(q)?.nationId;
      if (o && o !== u.nation) near.add(o);
    }
    for (const a of near) m.set(u.nation + '>' + a, (m.get(u.nation + '>' + a) ?? 0) + 1);
  }
  border = m;
  return m;
}

export interface FearView {
  a: string;
  b: string;
  /** 0..100. */
  value: number;
  band: string;
  /** foe strength / ours, partners counted. */
  ratio: number;
  drivers: { label: string; points: number }[];
  /** What a nation this afraid does, in words. */
  effects: string[];
  buildup: BuildupView;
}
export interface BuildupView {
  /** b's brigades on or at a's border. */
  brigades: number;
  /** Opinion points a loses for b because of them (<= 0). */
  opinion: number;
  /** Plain-words reason. */
  says: string;
}

function buildupOf(a: string, b: string): BuildupView {
  const n = borders().get(b + '>' + a) ?? 0;
  if (!n) return { brigades: 0, opinion: 0, says: 'No foreign brigades at the border' };
  const allied = pactPartnersOf(a).includes(b);
  if (allied) return { brigades: n, opinion: 0, says: `${n} allied brigade${n === 1 ? '' : 's'} at the border: welcome` };
  const rivalry = 1 + Math.max(0, Math.min(1, -baselineOpinion(a, b) / 100));
  const relief = sharesAnyBloc(a, b) ? FEAR.blocRelief : 1;
  const op = -Math.min(FEAR.buildMax, n * FEAR.buildPerBrigade * rivalry * relief);
  return { brigades: n, opinion: op, says: `${n} brigade${n === 1 ? '' : 's'} on or beside the border${rivalry > 1.3 ? ', and the two are rivals' : ''}: resented` };
}

export function fearView(a: string, b: string): FearView {
  newDay();
  const k = a + '>' + b;
  const hit = memo.get(k);
  if (hit) return hit;
  const mine = Math.max(1, strengthOf(a, FEAR.allyWeightSelf));
  const theirs = strengthOf(b, FEAR.allyWeightFoe);
  const ratio = theirs / mine;
  const border = landBorder(a, b);
  const ca = capitalProvinceOf(a), cb = capitalProvinceOf(b);
  const km = ca !== null && cb !== null ? distanceKm(ca, cb) : Infinity;
  const prox = border ? FEAR.proxBorder : km < FEAR.nearKm ? FEAR.proxNear : FEAR.proxFar;
  const drivers: { label: string; points: number }[] = [];
  const mil = FEAR.mil * Math.max(0, Math.min(1, (ratio - FEAR.ratioZero) / (FEAR.ratioFull - FEAR.ratioZero))) * prox;
  if (mil > 0.5) drivers.push({ label: `${ratio >= 1.5 ? 'A much stronger' : 'A stronger'} army and navy than we and our partners can field${border ? ', across a shared border' : km < FEAR.nearKm ? ', not far away' : ', far away'}`, points: mil });
  const fa = forcesOf(a), fb = forcesOf(b);
  const known = seenNuclear.share(a, b); // a bomb kept secret frightens only those who found it out
  let nuc = fb.warheads > 0 ? known * FEAR.nuc * Math.min(1, fb.warheads / (fa.warheads * 2 + FEAR.nucScale)) * Math.max(0.8, prox) : 0;
  if (fa.warheads > 0) nuc *= FEAR.ownNucRelief;
  if (nuc > 0.5) drivers.push({ label: fa.warheads > 0 ? 'They hold nuclear weapons, though we have our own' : 'They hold nuclear weapons and we have none', points: nuc });
  const atWar = !!useDiplomacyStore.getState().wars[pairKey(a, b)];
  if (atWar) drivers.push({ label: 'We are at war with them', points: FEAR.atWar });
  // The standing grudge, not the live opinion: opinion itself reads fear, and a fear that asked for it would never end.
  if (baselineOpinion(a, b) < FEAR.hostileBelow) drivers.push({ label: 'Relations are deeply hostile', points: FEAR.hostile });
  const bu = buildupOf(a, b);
  if (bu.brigades > 0 && bu.opinion < 0) drivers.push({ label: bu.says, points: Math.min(FEAR.buildup, bu.brigades * 4) });
  const done = dread(a, b);
  if (done > 0.5) drivers.push({ label: 'They have shown what they are ready to do', points: done });
  if (done < -0.5) drivers.push({ label: 'Students and visits have taken the edge off it', points: done });
  const umbrella = pactPartnersOf(a).some((p) => forcesOf(p).total > fb.total);
  if (umbrella && drivers.length) drivers.push({ label: 'A stronger partner stands behind us', points: -FEAR.umbrella });
  const value = Math.max(0, Math.min(100, drivers.reduce((t, d) => t + d.points, 0)));
  let band = 'calm';
  for (const [at, name] of FEAR.bands) if (value >= at) band = name;
  const effects: string[] = [];
  if (value >= FEAR.allianceAt) effects.push('Looks for allies against them');
  if (value >= FEAR.armingAt) effects.push('Builds up its own forces');
  if (value >= FEAR.appeaseAt && ratio > 1.5) effects.push('Avoids provoking them: no denunciations or sanctions');
  if (value >= FEAR.bandwagonAt && ratio > 1.5) effects.push('May bandwagon: seeks their friendship and an alliance');
  if (value >= FEAR.preemptAt && ratio <= 1.5) effects.push('Pre-emption risk: close to parity and terrified, it may strike first');
  const v: FearView = { a, b, value, band, ratio, drivers: drivers.sort((x, y) => Math.abs(y.points) - Math.abs(x.points)), effects, buildup: bu };
  memo.set(k, v);
  return v;
}

/** How afraid `me` is of the world's powers, most feared first (those above a murmur). */
export function fearOfList(me: string): { nation: string; value: number; band: string; top: string }[] {
  return ACTING_POWERS.filter((n) => n !== me).map((n) => fearView(me, n)).filter((f) => f.value >= 10)
    .sort((x, y) => y.value - x.value).map((f) => ({ nation: f.b, value: f.value, band: f.band, top: f.drivers[0]?.label ?? '' }));
}
/** Who is afraid of `me`, most afraid first. */
export function whoFears(me: string): { nation: string; value: number; band: string }[] {
  return ACTING_POWERS.filter((n) => n !== me).map((n) => fearView(n, me)).filter((f) => f.value >= 10)
    .sort((x, y) => y.value - x.value).map((f) => ({ nation: f.a, value: f.value, band: f.band }));
}
export const buildupView = (a: string, b: string): BuildupView => { newDay(); return buildupOf(a, b); };

setFearProvider({
  fear: (a, b) => fearView(a, b).value,
  opinion: (a, b) => {
    // A declared neutral resents no one for being strong or for being near: that is its whole policy.
    if (a in NEUTRALS) return 0;
    const f = fearView(a, b).value;
    return buildupOf(a, b).opinion - (f > FEAR.opinionFloor ? (f - FEAR.opinionFloor) * FEAR.fearOpinion : 0);
  },
});
