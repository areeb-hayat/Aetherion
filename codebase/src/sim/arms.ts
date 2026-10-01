/**
 * ============================================================================
 *  AETHERION — THE GLOBAL ARMS MARKET  (GDD Ch.09; pure math, state in armsStore)
 * ============================================================================
 *  Will a seller sell (9.2 step 2), how long it takes (9.1), what a delivered
 *  contract is worth at the front (sim/military's own terms), and what happens
 *  to it when the seller withholds the parts (9.3).
 */
import { CATEGORIES, type ArmsCategory, type Domain } from '@/config/arms';
import { MILITARY, genQuality } from '@/config/military';
import { STANCE_BANDS, type StanceId } from '@/config/diplomacy';

export interface Contract {
  id: string;
  buyer: string;
  seller: string;
  category: ArmsCategory;
  /** $ paid at signing. */
  value: number;
  /** The seller's hardware generation when it signed — what is delivered. */
  generation: number;
  /** gameHours signed, and due. */
  signed: number;
  due: number;
  delivered: boolean;
  /** 0..1: how much of it works (9.3's parts embargo). */
  readiness: number;
}

/** What the seller's evaluation reads about the two of them. */
export interface SellerView {
  /** The seller's stance toward the buyer. */
  stance: StanceId;
  /** The seller sanctions, has severed ties with, or is at war with the buyer. */
  hostileActs: boolean;
  /** The buyer is at war with anyone. */
  buyerAtWar: boolean;
  /** Bound to each other — a defence pact or an alliance. */
  allied: boolean;
  /** The buyer is a rival on the record (blocs.json) of the seller, or of a
   *  state the seller is bound to defend — GDD 9.1's "regional stability
   *  impact": nobody arms its own allies' enemies. */
  rivalOfCamp: boolean;
  /** The seller's own yearly procurement, $ — its industry's pace. */
  capacity: number;
}

const rank = (s: StanceId) => STANCE_BANDS.findIndex((b) => b.id === s); // 0 = warmest

/** GDD 9.2 step 2: would `seller` sell this, and if not, why — in the
 *  seller's terms. "alignment_score + strategic_benefit − regional_risk": the
 *  alignment is the stance band the category demands; an alliance is the
 *  strategic benefit that outweighs the rest; a buyer at war is the regional
 *  risk, and only an ally takes it. */
export function sellerVerdict(category: ArmsCategory, v: SellerView): { ok: boolean; reason?: string } {
  if (v.hostileActs) return { ok: false, reason: 'They are sanctioning us, have cut ties, or are at war with us' };
  if (v.buyerAtWar && !v.allied) return { ok: false, reason: 'They will not arm a state at war unless bound to it' };
  if (v.rivalOfCamp && !v.allied) return { ok: false, reason: 'We are a rival of theirs, or of an ally they are bound to' };
  if (v.allied) return { ok: true };
  const need = CATEGORIES[category].minStance;
  if (rank(v.stance) > rank(need)) return { ok: false, reason: `They sell this only to states they regard as ${need.toLowerCase()} or better` };
  return { ok: true };
}

/** GDD 9.1's delivery range, and where in it an order lands: a small order
 *  against a big industry ships at the fast end, an order the size of the
 *  seller's whole year at the slow end. */
export function deliveryMonths(category: ArmsCategory, value: number, capacity: number): number {
  const [lo, hi] = CATEGORIES[category].months;
  const load = capacity > 0 ? Math.min(1, value / capacity) : 1;
  return lo + (hi - lo) * load;
}

/** What a delivered contract adds to its domain, in sim/military's power
 *  units: the same `$ × quality / 1e9` the Hardware Registry builds a force
 *  from, at the SELLER's generation, wearing out over the same service life,
 *  and as much of it as still works. */
export function contractPower(c: Contract, now: number): number {
  if (!c.delivered) return 0;
  const years = Math.max(0, (now - c.due) / (360 * 24));
  const life = Math.max(0, 1 - years / MILITARY.serviceLife);
  return (c.value * genQuality(c.generation) * life * c.readiness) / 1e9;
}

/** A month without parts (9.3), or a month with them back. Readiness recovers
 *  at the rate it was lost — the technicians return, the backlog clears. */
export function readinessAfter(c: Contract, months: number, cut: boolean): number {
  const rate = CATEGORIES[c.category].partsDecayPerMonth;
  return cut
    ? Math.max(0, c.readiness * Math.pow(1 - rate, months))
    : Math.min(1, c.readiness + rate * months);
}

export function domainOf(category: ArmsCategory): Domain {
  return CATEGORIES[category].domain;
}

/* -- self-check ------------------------------------------------------------------ */

export function armsSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`arms self-check failed: ${what}`);
  };
  const view = (o: Partial<SellerView>): SellerView => ({
    stance: 'NEUTRAL', hostileActs: false, buyerAtWar: false, allied: false, rivalOfCamp: false, capacity: 100e9, ...o,
  });
  ok(sellerVerdict('SMALL_ARMS', view({})).ok, 'small arms are sold to anyone not hostile');
  ok(!sellerVerdict('AIRCRAFT', view({})).ok, 'combat aircraft are not sold to a neutral');
  ok(sellerVerdict('AIRCRAFT', view({ stance: 'FRIENDLY' })).ok, 'but are to a friend');
  ok(sellerVerdict('AIRCRAFT', view({ allied: true, stance: 'COOL' })).ok, 'and to an ally, however cool the day');
  ok(!sellerVerdict('SMALL_ARMS', view({ hostileActs: true, allied: true })).ok, 'never to a state it is sanctioning');
  ok(!sellerVerdict('SMALL_ARMS', view({ rivalOfCamp: true, stance: 'FRIENDLY' })).ok, "nor to its allies' enemy");
  ok(!sellerVerdict('ARMOUR', view({ buyerAtWar: true })).ok && sellerVerdict('ARMOUR', view({ buyerAtWar: true, allied: true })).ok,
    'a state at war is armed only by its allies');

  ok(deliveryMonths('AIRCRAFT', 1e9, 500e9) < deliveryMonths('AIRCRAFT', 50e9, 60e9), 'a big order on a small industry takes longer');
  ok(deliveryMonths('WARSHIPS', 1e12, 1e9) === CATEGORIES.WARSHIPS.months[1], 'and never longer than the GDD range');

  const c: Contract = { id: 'x', buyer: 'A', seller: 'B', category: 'AIRCRAFT', value: 1e9, generation: 5, signed: 0, due: 0, delivered: true, readiness: 1 };
  ok(contractPower(c, 0) > contractPower({ ...c, generation: 4 }, 0), 'newer hardware is worth more');
  ok(contractPower({ ...c, delivered: false }, 0) === 0, 'nothing until delivery');
  ok(contractPower(c, MILITARY.serviceLife * 360 * 24) === 0, 'and nothing at the end of its life');
  const starved = readinessAfter(c, 6, true);
  ok(starved < 0.5 && starved > 0, `six months without parts grounds most of a fleet (${starved.toFixed(2)})`);
  ok(readinessAfter({ ...c, readiness: starved }, 12, false) === 1, 'and the parts coming back restores it');
  return true;
}
