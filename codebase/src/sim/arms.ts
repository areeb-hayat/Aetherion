/**
 * ============================================================================
 *  AETHERION — THE GLOBAL ARMS MARKET  (GDD Ch.09; pure math, state in armsStore)
 * ============================================================================
 *  Will a seller sell (9.2 step 2), how long it takes (9.1), what a delivered
 *  contract is worth at the front (sim/military's own terms), and what happens
 *  to it when the seller withholds the parts (9.3).
 */
import { CATEGORIES, SUPPLY_CATEGORY, EULA, type ArmsCategory, type Domain, type Lever } from '@/config/arms';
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
  /** Reverse-engineered (Ch.10): the buyer builds and keeps it itself, and
   *  the seller's levers no longer reach it. */
  indigenous?: boolean;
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
export function contractPower(c: Contract, now: number, levers: LeverSet = {}): number {
  if (!c.delivered) return 0;
  const years = Math.max(0, (now - c.due) / (360 * 24));
  const life = Math.max(0, 1 - years / MILITARY.serviceLife);
  const fights = leverFactor(levers, domainOf(c.category), c.generation, now);
  return (c.value * genQuality(c.generation) * life * c.readiness * fights) / 1e9;
}

/* -- the EULA levers (slice 3) ---------------------------------------------- */

/** The levers a seller has pulled on a buyer, and the gameHours each was. */
export type LeverSet = Partial<Record<Lever, number>>;

const MONTH_H = 30 * 24;
const pulled = (l: LeverSet, k: Lever) => l[k] !== undefined;

/** What of a buyer's hardware from this seller still FIGHTS, before wear —
 *  the levers that act at once rather than month by month (config EULA). */
export function leverFactor(levers: LeverSet, domain: Domain, generation: number, now: number): number {
  if (pulled(levers, 'SOFTWARE') && generation >= EULA.softwareMinGen) return 0;
  let f = 1;
  if (pulled(levers, 'AMMO') && now - levers.AMMO! >= EULA.ammoStockMonths * MONTH_H) f *= EULA.ammoFactor;
  if (pulled(levers, 'INTEL') && domain === 'air') f *= 1 - EULA.intelLoss;
  return f;
}

/** The monthly share of readiness lost under `levers` (0: it is maintained,
 *  and recovers). The parts embargo wears everything at its category's rate;
 *  the recall wears the complex domains at theirs; together they compound. */
export function decayRate(category: ArmsCategory, levers: LeverSet): number {
  const r = CATEGORIES[category].partsDecayPerMonth;
  const parts = pulled(levers, 'PARTS') ? r : 0;
  const crew = pulled(levers, 'PERSONNEL') && EULA.personnelDomains.includes(domainOf(category)) ? r : 0;
  return 1 - (1 - parts) * (1 - crew);
}

/** A seeded supply relationship carries every domain, so the recall wears
 *  the complex share of it — the air and naval part of the force. */
export function linkDecayRate(levers: LeverSet): number {
  const r = CATEGORIES[SUPPLY_CATEGORY].partsDecayPerMonth;
  const d = MILITARY.domains;
  const complex = EULA.personnelDomains.reduce((n, k) => n + d[k], 0);
  const parts = pulled(levers, 'PARTS') ? r : 0;
  const crew = pulled(levers, 'PERSONNEL') ? r * complex : 0;
  return 1 - (1 - parts) * (1 - crew);
}

/** Months of wear or recovery. Readiness recovers at the category's own rate
 *  — the technicians return, the backlog clears. */
export function readinessStep(readiness: number, decay: number, recover: number, months: number): number {
  return decay > 0 ? Math.max(0, readiness * Math.pow(1 - decay, months)) : Math.min(1, readiness + recover * months);
}

/** A month without parts (9.3), or a month with them back. Readiness recovers
 *  at the rate it was lost — the technicians return, the backlog clears. */
export function readinessAfter(c: { category: ArmsCategory; readiness: number }, months: number, cut: boolean): number {
  return readinessStep(c.readiness, cut ? decayRate(c.category, { PARTS: 0 }) : 0, CATEGORIES[c.category].partsDecayPerMonth, months);
}

/* -- the supply web (slice 2) ----------------------------------------------- */

/** One seeded supply relationship: `share` of `buyer`'s imported force is
 *  `seller`'s hardware, and `readiness` of it still works. */
export interface Link {
  buyer: string;
  seller: string;
  share: number;
  readiness: number;
}

/** Months of the web's levers — the same 9.3 rules a contract lives by, at
 *  the supply relationship's category. */
export function linkAfter(l: Link, months: number, levers: LeverSet): number {
  return readinessStep(l.readiness, linkDecayRate(levers), CATEGORIES[SUPPLY_CATEGORY].partsDecayPerMonth, months);
}

/** How much of a buyer's imported force no longer works — worn out, or (with
 *  `fights`) locked, unarmed or blind. */
export function lostShare(links: readonly Link[], fights: (l: Link) => number = () => 1): number {
  let lost = 0;
  for (const l of links) lost += l.share * (1 - l.readiness * fights(l));
  return Math.min(1, lost);
}

/** A buyer that has moved its custom to a seller it already buys from keeps
 *  one relationship with it, the hardware's readiness weighted by share. */
export function mergeLinks(links: readonly Link[]): Link[] {
  const by = new Map<string, Link>();
  for (const l of links) {
    const k = `${l.buyer}>${l.seller}`;
    const cur = by.get(k);
    if (!cur) { by.set(k, { ...l }); continue; }
    const share = cur.share + l.share;
    by.set(k, { ...cur, share, readiness: share > 0 ? (cur.share * cur.readiness + l.share * l.readiness) / share : 1 });
  }
  return [...by.values()];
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

  const l: Link = { buyer: 'A', seller: 'B', share: 0.5, readiness: 1 };
  ok(lostShare([l]) === 0, 'a working web loses nothing');
  ok(Math.abs(lostShare([{ ...l, readiness: 0 }]) - 0.5) < 1e-12, 'a cut supplier grounds exactly its share');
  const m = mergeLinks([l, { ...l, share: 0.25, readiness: 0 }]);
  ok(m.length === 1 && Math.abs(m[0].share - 0.75) < 1e-12 && Math.abs(lostShare(m) - 0.25) < 1e-12, 'merging keeps what is lost');

  // The levers (9.3).
  const H = 30 * 24;
  ok(leverFactor({ SOFTWARE: 0 }, 'land', 4.5, 0) === 0 && leverFactor({ SOFTWARE: 0 }, 'land', 3.5, 0) === 1,
    'the software kill locks Gen 4+ hardware, and only that');
  ok(leverFactor({ AMMO: 0 }, 'land', 4.5, H) === 1 && leverFactor({ AMMO: 0 }, 'land', 4.5, 3 * H) === EULA.ammoFactor,
    'an ammunition cutoff bites when the stocks run out, not before');
  ok(leverFactor({ INTEL: 0 }, 'air', 4.5, 0) < 1 && leverFactor({ INTEL: 0 }, 'land', 4.5, 0) === 1, 'losing the intelligence blinds the air arm');
  ok(decayRate('AIRCRAFT', { PERSONNEL: 0 }) > 0 && decayRate('TANKS', { PERSONNEL: 0 }) === 0,
    'the technicians going home grounds aircraft, not tanks');
  ok(decayRate('AIRCRAFT', { PARTS: 0, PERSONNEL: 0 }) > decayRate('AIRCRAFT', { PARTS: 0 }), 'and with the parts gone too, faster');
  ok(contractPower(c, 0, { SOFTWARE: 0 }) === 0, 'a locked fleet is worth nothing');
  return true;
}
