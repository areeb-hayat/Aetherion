/**
 * ============================================================================
 *  AETHERION — DEVELOPMENTS  (pure: what a province's developments do, from the dictionary)
 * ============================================================================
 *  `config/developments` says what each row does; this file turns a province's list of developments into jobs, unrest, growth, output
 *  and trade, and the other way round: what a row costs, how long it takes, what it pays back. One function (`evaluate`) is read by the
 *  building store (the national books), by the unrest model (the province's mood) and by the check; nothing else computes these.
 *
 *  A SOURCE is one thing standing in a province: a building, or some tiers of a slot, or some levels of a base, or an overseas posting.
 *  The store lists them; this file does the sums, in the same order for every nation.
 */
import { amountGoods } from '@/lib/amount';
import type { StockId } from '@/config/stockpiles';
import { BUILDING_BY_CODE, BUILD_PACE, type BuildingDef } from '@/config/buildings';
import { DEV_SLOTS, DEV_SLOT_ORDER, DEV_TIME, type DevSlotId } from '@/config/infrastructure';
import { INSTALLATIONS, INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { BASES } from '@/config/overseas';
import { DEV_BY_CODE, DEV_RULES, DEVS, SLOT_CODE, BASE_CODE, OVERSEAS_CODE, type DevSpec } from '@/config/developments';
import { devIndex, priceLevel, TAX, TRADE } from '@/config/economy';
import type { Bag } from '@/config/stockpiles';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const YEAR_DAYS = 360;

/* ---- the people of a province ------------------------------------------------------------------------------------- */

/** Share of a province's people who work or look for work, by the nation's development index (0..1). */
export const workforceShare = (dev: number): number => lerp(DEV_RULES.workforce.poor, DEV_RULES.workforce.rich, clamp(dev, 0, 1));
/** Share of that workforce out of work at the campaign start. */
export const unemployedShare = (dev: number): number => lerp(DEV_RULES.unemployed.poor, DEV_RULES.unemployed.rich, clamp(dev, 0, 1));
/** The share of its calm (or its grievance) a row still has `age` years after it opened. */
export const fadeOf = (spec: Pick<DevSpec, 'fade'>, age: number): number => {
  const [years, keeps] = spec.fade;
  return years > 0 ? 1 - (1 - keeps) * clamp(age / years, 0, 1) : 1;
};
/** How big a slot or a base is in a province of `pop` people against the reference one (the same curve that prices it, config/infrastructure sizeFactor): staff go with the money. */
export const sizeScale = (pop: number): number => clamp(0.5 + 0.5 * Math.log10(Math.max(1, pop / 200_000)), 0.5, 3.5) / clamp(0.5 + 0.5 * Math.log10(DEV_RULES.ref.people / 200_000), 0.5, 3.5);
/** Share of the province's people a building serves: what it covers over the people there, never more than all. */
export const reachOf = (covers: number, people: number): number => clamp(covers / Math.max(1, people), 0, 1);

/* ---- sources and the sum over a province -------------------------------------------------------------------------- */

export interface Source {
  code: string;
  /** Buildings, tiers or levels it counts for (1 for a building). */
  units: number;
  /** Whoever earns from it, where that is not whoever holds the province: an enemy brigade stands on its zone, or enemy warships lie at it. */
  to?: string;
  /** Knocked out: it gives nothing, and those it served are angry. */
  down?: boolean;
  /** Share of full output from its state: 1 working, `DAMAGE.pillagedOutput` pillaged, climbing while repaired. */
  out: number;
  /** 0..1: how far hiring and trade have come since it opened (config/buildings BUILD_RULES_OF.rampDays); 1 when ramped. */
  ramp?: number;
  /** Years since it opened. */
  age: number;
  /** People on the crew while it is being built; the source does nothing else until it opens. */
  crew?: number;
}

export interface DevProvince {
  /** Staff of what is open, and the crews of what is being built, after the cap. */
  jobs: number;
  crew: number;
  workforce: number;
  /** People out of work before; those taken into work; and the share of the workforce that is. */
  pool: number;
  filled: number;
  share: number;
  /** People the jobs beyond the pool draw in. */
  migrants: number;
  /** Unrest points: from the rows, from people in work, and the two together (capped). Negative calms. */
  rows: number;
  hands: number;
  unrest: number;
  /** Unrest points to spread over every province of the nation (scope: nation), as this province's share is not known here. */
  nation: number;
  /** Points a year added to the province's growth now, and the share of its output that has added up so far. */
  growth: number;
  level: number;
  /** Shares of the province's output and trade revenue the open developments add (before the economy's tax and trade rates). */
  gdp: number;
  trade: number;
  /** National index points, weighted by the people served over the nation's people. */
  living: number; legitimacy: number; security: number; pollution: number; defence: number;
}

export const NO_PROVINCE: DevProvince = { jobs: 0, crew: 0, workforce: 0, pool: 0, filled: 0, share: 0, migrants: 0, rows: 0, hands: 0, unrest: 0, nation: 0, growth: 0, level: 0, gdp: 0, trade: 0, living: 0, legitimacy: 0, security: 0, pollution: 0, defence: 0 };

/** What the shares of output and trade in config/buildings are multiplied by in a nation of `pc` a head: what a building costs there over what the people around it make,
 *  against the reference economy, so the money it returns follows the money it cost. */
export function outputScale(pc: number): number {
  const ref = DEV_RULES.ref.pc;
  return (priceLevel(devIndex(pc)) / priceLevel(devIndex(ref))) * (ref / Math.max(1, pc));
}

/** Everything the developments in one province do. `pop` its people, `dev` its nation's development index, `people` the nation's people, `scale` its outputScale. */
export function evaluate(sources: readonly Source[], pop: number, dev: number, people: number, scale = 1): DevProvince {
  const R = DEV_RULES;
  const out: DevProvince = { ...NO_PROVINCE };
  const open = sources.filter((s) => s.crew === undefined && (s.out > 0 || s.down) && DEV_BY_CODE.has(s.code));
  // what each kind covers together is capped at everyone in the province (limit by demand)
  const together = new Map<string, number>();
  const capacity = new Map<string, number>();
  for (const s of open) {
    const def = BUILDING_BY_CODE.get(s.code);
    together.set(s.code, (together.get(s.code) ?? 0) + (def ? reachOf(def.covers ?? 1e6, pop) : 1) * s.units);
    capacity.set(s.code, (capacity.get(s.code) ?? 0) + (def?.covers ?? 1e6) * s.units);
  }
  const grand = sizeScale(pop);
  let jobs = 0, rate = 0, level = 0, seaGdp = 0;
  for (const s of open) {
    const spec = DEV_BY_CODE.get(s.code)!;
    if (spec.pending) continue;
    const def = BUILDING_BY_CODE.get(s.code);
    const cover = def ? def.covers ?? 1e6 : Infinity;
    const all = together.get(s.code) ?? 1;
    const squeeze = def && all > 1 ? 1 / all : 1;
    const reach = (def ? reachOf(cover, pop) : 1) * s.units * squeeze; // people served, as a share of the province
    const earn = (def ? reachOf(Math.min(cover, R.servedMax), pop) : 1) * s.units * squeeze; // ...and those it earns money from
    const nat = (def ? reachOf(cover, people) : clamp(pop / Math.max(1, people), 0, 1)) * s.units * squeeze; // ...and of the nation
    const live = s.out * (s.ramp ?? 1);
    // staff: by size, or (a service) by the people it really serves; a slot is as big as the province it is built in, a base as big as the force it holds
    const load = spec.serves && spec.scope === 'province' ? Math.min(1, pop / Math.max(1, capacity.get(s.code) ?? 1)) : 1;
    jobs += spec.jobs * s.units * live * (def ? load : spec.kind === 'slot' ? grand : 1);
    // unrest: the calm (or the grievance) it brings, faded by age; while it is out of service a calm is anger
    const f = fadeOf(spec, s.age);
    const mood = spec.unrestElsewhere ? 0 : spec.unrest * f * (live + (spec.unrest < 0 ? -spec.anger * (1 - s.out) : 0));
    if (spec.scope === 'nation') out.nation += mood * nat; else out.rows += mood * reach;
    // growth: a lasting lift, for growthYears
    const k = def && !def.atSea ? scale : 1; // a building's return follows its cost (outputScale); a sea cell's output is its own
    const g = spec.growth * live * reach;
    if (s.age < R.growthYears) rate += g;
    level += ((spec.growth * live * earn) / 100) * Math.min(s.age, R.growthYears) * k;
    // output and trade
    if (def) {
      if (def.atSea) seaGdp += (def.eff.gdp ?? 0) * live * reach; else out.gdp += (def.eff.gdp ?? 0) * live * earn * k;
      out.trade += (def.eff.trade ?? 0) * live * earn * k;
      out.living += (def.eff.living ?? 0) * live * nat;
      out.legitimacy += (def.eff.legitimacy ?? 0) * live * nat;
      out.security += (def.eff.security ?? 0) * live * nat;
      const pol = def.eff.pollution ?? 0;
      out.pollution += pol * (pol < 0 ? live : Math.max(live, 0.2)) * nat;
    } else {
      out.gdp += (spec.gdp ?? 0) * live * s.units;
      out.trade += (spec.trade ?? 0) * live * s.units;
      const e = spec.effects;
      if (e) { // `nat` is the province's share of the nation, times the units
        out.living += (e.living ?? 0) * live * nat;
        out.security += (e.security ?? 0) * live * nat;
        out.pollution += (e.pollution ?? 0) * Math.max(live, 0.2) * nat;
        out.defence += (e.defence ?? 0) * live * s.units;
      }
    }
  }
  // bases: each level after the first is a worse neighbour than the last
  for (const s of open) {
    const spec = DEV_BY_CODE.get(s.code)!;
    if (spec.kind !== 'base' || s.units <= 1 || spec.unrest <= 0) continue;
    out.rows += spec.unrest * s.units * (s.out * (s.ramp ?? 1)) * R.overbuild * (s.units - 1) / 2;
  }
  // people at work: the crews of what is being built, and the staff of what is open
  const crew = sources.reduce((n, s) => n + (s.crew ?? 0), 0);
  out.workforce = pop * workforceShare(dev);
  const cap = R.jobsCap * out.workforce;
  const squeeze = jobs + crew > cap && jobs + crew > 0 ? cap / (jobs + crew) : 1;
  out.jobs = jobs * squeeze;
  out.crew = crew * squeeze;
  out.pool = out.workforce * unemployedShare(dev);
  out.filled = Math.min(out.jobs + out.crew, out.pool);
  out.share = out.workforce > 0 ? out.filled / out.workforce : 0;
  out.hands = -Math.min(R.jobsCalmMax, R.jobsCalm * out.share * 100);
  // the staff beyond the pool (the crews are birds of passage) draw households in
  const spill = out.jobs - Math.min(out.jobs, Math.max(0, out.pool - out.crew));
  out.migrants = Math.min(pop * R.pullMax, spill * R.household * R.pull);
  out.rows = clamp(out.rows, -R.unrestMax, R.unrestMax);
  out.unrest = clamp(out.rows + out.hands, -R.unrestMax, R.unrestMax);
  out.growth = clamp(rate, -R.growthDrain, R.growthMax);
  out.level = clamp(level, (-R.growthDrain * R.growthYears) / 100, (R.growthMax * R.growthYears) / 100);
  // a province cannot be made to earn more than a share of itself from what is built in it
  const add = out.gdp + out.level;
  if (add > R.shareMax) { const f = R.shareMax / add; out.gdp *= f; out.level *= f; }
  out.gdp += seaGdp;
  return out;
}

/* ---- cost and time of a row --------------------------------------------------------------------------------------- */

/** The slot a base is priced and timed as (config/installations: an academy is military construction, an air base an airfield, a yard a port). */
export const BASE_PRICED_AS: Record<InstallationKind, DevSlotId> = { ACADEMY: 'fortification', AIR_BASE: 'airfield', NAVAL_YARD: 'port' };
const SLOT_OF_CODE = Object.fromEntries(Object.entries(SLOT_CODE).map(([k, v]) => [v, k as DevSlotId])) as Record<string, DevSlotId>;
const KIND_OF_CODE = Object.fromEntries(Object.entries(BASE_CODE).map(([k, v]) => [v, k as InstallationKind])) as Record<string, InstallationKind>;
const OVERSEAS_OF_CODE = Object.fromEntries(Object.entries(OVERSEAS_CODE).map(([k, v]) => [v, k as keyof typeof BASES.kinds])) as Record<string, keyof typeof BASES.kinds>;

/** What the reference province costs, as `sim/infrastructure` prices a slot: size factor of a million people, an ordinary province's value. */
const refSlotFactor = (dev: number, people: number = DEV_RULES.ref.people) => clamp(0.5 + 0.5 * Math.log10(Math.max(1, people / 200_000)), 0.5, 3.5) * priceLevel(dev) * (0.75 + 0.5 * 0.4);

/** Highest tier or level of a row: a building 1 (its `max` is how many may stand), a slot its maxTier, a base its maxLevel, an overseas posting 3. */
export function topUnits(code: string): number {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return 0;
  if (spec.kind === 'slot') return DEV_SLOTS[SLOT_OF_CODE[code]].maxTier;
  if (spec.kind === 'base') return KIND_OF_CODE[code] === 'ACADEMY' ? INSTALLATIONS.maxLevel : 1;
  if (spec.kind === 'overseas') return 3;
  return BUILDING_BY_CODE.get(code)?.max ?? 1;
}

/** Money to build (rich-world prices, before the price level and the ground), one tier or level `tier` (1-based); a building's table price. */
export function priceOf(code: string, tier = 1): number {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return 0;
  if (spec.kind === 'building') return BUILDING_BY_CODE.get(code)?.cost ?? 0;
  if (spec.kind === 'slot') { const d = DEV_SLOTS[SLOT_OF_CODE[code]]; return d.baseCost * Math.pow(d.costGrowth, tier - 1); }
  if (spec.kind === 'base') { const d = DEV_SLOTS[BASE_PRICED_AS[KIND_OF_CODE[code]]]; return d.baseCost * Math.pow(d.costGrowth, tier - 1); }
  if (spec.kind === 'overseas') { const k = BASES.kinds[OVERSEAS_OF_CODE[code]]; return k.setup * (1 + BASES.tierScale * (tier - 1)); }
  return 0;
}
/** Yearly upkeep as a share of price. */
export function upkeepShare(code: string): number {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return 0;
  if (spec.kind === 'building') return BUILDING_BY_CODE.get(code)?.upkeep ?? 0;
  if (spec.kind === 'slot') return DEV_SLOTS[SLOT_OF_CODE[code]].upkeepFrac;
  if (spec.kind === 'base') return DEV_SLOTS[BASE_PRICED_AS[KIND_OF_CODE[code]]].upkeepFrac;
  if (spec.kind === 'overseas') { const k = BASES.kinds[OVERSEAS_OF_CODE[code]]; return k.upkeep / k.setup; }
  return 0;
}
/** Turns (weeks) to build, at full pace and neutral ground: buildings at BUILD_PACE of their table days (two turns at least); slots and bases at their own table
 *  days times the reference province's size scale; an overseas posting is a request, not a build. The first three years run at half (config/buildings EARLY). */
export function turnsOf(code: string, tier = 1): number {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return 0;
  if (spec.kind === 'building') return Math.max(2, Math.ceil(((BUILDING_BY_CODE.get(code)?.days ?? 0) * BUILD_PACE) / 7));
  const slot = spec.kind === 'slot' ? SLOT_OF_CODE[code] : spec.kind === 'base' ? BASE_PRICED_AS[KIND_OF_CODE[code]] : null;
  if (!slot) return 0;
  const d = DEV_SLOTS[slot];
  const scale = 1 - DEV_TIME.sizeWeight + DEV_TIME.sizeWeight * clamp(0.5 + 0.5 * Math.log10(DEV_RULES.ref.people / 200_000), 0.5, 3.5);
  return Math.max(2, Math.ceil((d.buildDays * Math.pow(d.buildDaysGrowth, tier - 1) * scale * BUILD_PACE) / 7));
}
/** Materials a row takes to build, plus its own stock; one tier or level. */
export function stockToBuild(code: string, tier = 1): Bag {
  const spec = DEV_BY_CODE.get(code);
  if (!spec || spec.pending) return {};
  const bag: Bag = { METAL: Math.max(1, Math.round((priceOf(code, tier) / 1e9) * DEV_RULES.metalPerBn)) };
  for (const [k, v] of Object.entries(spec.stock ?? {})) bag[k as keyof Bag] = (bag[k as keyof Bag] ?? 0) + v! * (spec.kind === 'slot' || spec.kind === 'base' ? tier : 1);
  return bag;
}
/** The table's days to build (before the pace the game runs at): what the crew is sized against, as a crew of a bridge does not double because the game is quicker. */
export function daysOf(code: string, tier = 1): number {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return 0;
  if (spec.kind === 'building') return BUILDING_BY_CODE.get(code)?.days ?? 0;
  const slot = spec.kind === 'slot' ? SLOT_OF_CODE[code] : spec.kind === 'base' ? BASE_PRICED_AS[KIND_OF_CODE[code]] : null;
  if (!slot) return 0;
  const d = DEV_SLOTS[slot];
  const scale = 1 - DEV_TIME.sizeWeight + DEV_TIME.sizeWeight * clamp(0.5 + 0.5 * Math.log10(DEV_RULES.ref.people / 200_000), 0.5, 3.5);
  return d.buildDays * Math.pow(d.buildDaysGrowth, tier - 1) * scale;
}
/** People on the crew while it is built: job-years per $1bn of table price, over the table's years. */
export function crewOf(code: string, tier = 1): number {
  const days = daysOf(code, tier);
  return days > 0 ? Math.round(((priceOf(code, tier) / 1e9) * DEV_RULES.jobYearsPerBn) / (days / YEAR_DAYS)) : 0;
}

/* ---- payback ------------------------------------------------------------------------------------------------------ */

export interface Payback {
  /** Years to earn its price back in treasury money; Infinity if it never does inside its life. */
  years: number;
  cost: number;
  /** Treasury money a year at its steady best, and the upkeep taken off it. */
  gross: number;
  upkeep: number;
}

/** Years for a row to pay its price back in money to the treasury in an economy of `pc` a head and a province of `people`, ready and working at year 0: tax on the
 *  output it adds and on the growth it brings (a lift that builds over `growthYears`), the trade revenue it adds, less upkeep. A row whose money return is
 *  bigger than its upkeep pays back; one that is not never does. */
export function payback(code: string, o: { pc?: number; people?: number; tier?: number } = {}): Payback {
  const R = DEV_RULES;
  const spec = DEV_BY_CODE.get(code);
  const pc = o.pc ?? R.ref.pc, tier = o.tier ?? 1;
  const served = BUILDING_BY_CODE.get(code)?.covers ?? R.ref.people;
  const people = o.people ?? clamp(served, R.ref.people, R.servedMax);
  const dev = devIndex(pc), price = priceLevel(dev), tax = TAX.base + TAX.devSlope * dev;
  const sea = !!BUILDING_BY_CODE.get(code)?.atSea;
  const g0 = sea ? R.ref.seaOutput : people * pc;
  if (!spec || spec.pending) return { years: Infinity, cost: 0, gross: 0, upkeep: 0 };
  const cost = spec.kind === 'slot' || spec.kind === 'base' ? priceOf(code, tier) * refSlotFactor(dev, people) : priceOf(code, tier) * price;
  const upkeep = cost * upkeepShare(code);
  // an overseas post pays its host (jobs, trade), not its owner: nothing comes back to our treasury
  if (spec.kind === 'overseas') return { years: Infinity, cost, gross: 0, upkeep };
  let gdp = 0, trade = 0, reach = 1, k = 1, taxLift = 0;
  if (spec.kind === 'building') {
    const def = BUILDING_BY_CODE.get(code)!;
    reach = sea ? 1 : reachOf(Math.min(def.covers ?? 1e6, R.servedMax), people);
    k = sea ? 1 : outputScale(pc);
    gdp = (def.eff.gdp ?? 0) * reach * k; trade = (def.eff.trade ?? 0) * reach * k;
  } else if (spec.kind === 'slot') {
    const e = DEV_SLOTS[SLOT_OF_CODE[code]].effect;
    // a slot's return follows its cost like a building's (E2): its shares of output and trade are read at the reference economy, and a special economic zone also lifts the tax collected
    k = outputScale(pc);
    gdp = (e.gdpPerTier ?? 0) * k; trade = (e.tradePerTier ?? 0) * k; taxLift = (e.taxPerTier ?? 0) * k;
  } else { gdp = spec.gdp ?? 0; trade = spec.trade ?? 0; }
  const growth = (spec.growth / 100) * reach * k; // (growth, like output, follows the people it earns from)
  let paid = 0;
  const step = 0.25;
  for (let y = 0; y < R.ref.life; y += step) {
    const lift = growth * Math.min(y + step / 2, R.growthYears);
    const share = sea ? gdp + lift : Math.min(R.shareMax, gdp + lift);
    const yearly = g0 * ((share + taxLift) * tax + trade * TRADE.baseShare) - upkeep;
    if (paid + yearly * step >= cost && yearly > 0) return { years: y + (cost - paid) / yearly, cost, gross: g0 * ((gdp + taxLift + growth * R.growthYears) * tax + trade * TRADE.baseShare), upkeep };
    paid += yearly * step;
  }
  return { years: Infinity, cost, gross: g0 * ((gdp + taxLift + growth * R.growthYears) * tax + trade * TRADE.baseShare), upkeep };
}

/* ---- the table, joined, for the screens, the document and the checks ---------------------------------------------- */

export interface Row {
  spec: DevSpec;
  name: string;
  /** Group on the build menu, or the kind of thing. */
  group: string;
  /** Top tier/level, price (rich-world, tier 1) and turns of tier 1 and of the top tier. */
  top: number;
  price: number;
  turns: number;
  turnsTop: number;
  upkeep: number;
  /** The row's own national effects as the table states them (buildings: config/buildings eff; the rest: the dictionary). */
  def?: BuildingDef;
}

const SLOT_NAME: Record<DevSlotId, string> = Object.fromEntries(DEV_SLOT_ORDER.map((s) => [s, DEV_SLOTS[s].name])) as Record<DevSlotId, string>;
export function rowOf(code: string): Row | undefined {
  const spec = DEV_BY_CODE.get(code);
  if (!spec) return undefined;
  const def = BUILDING_BY_CODE.get(code);
  const top = topUnits(code);
  const name = def?.name ?? (spec.kind === 'slot' ? SLOT_NAME[SLOT_OF_CODE[code]] : spec.kind === 'base' ? INSTALLATION_LABEL[KIND_OF_CODE[code]] : spec.kind === 'overseas' ? `${BASES.kinds[OVERSEAS_OF_CODE[code]].label} abroad` : 'Air-defence development (reserved)');
  const group = def?.group ?? (spec.kind === 'slot' ? 'Slot' : spec.kind === 'base' ? 'Military base' : spec.kind === 'overseas' ? 'Overseas base' : 'Reserved');
  return { spec, name, group, top, price: priceOf(code), turns: turnsOf(code), turnsTop: turnsOf(code, spec.kind === 'building' || spec.kind === 'overseas' ? 1 : top), upkeep: upkeepShare(code), def };
}
export const allRows = (): Row[] => DEVS.map((d) => rowOf(d.code)!);

/** The reference sources that stack a row to its limit in one province, to see what the maximum does. */
export function stackedSources(code: string, age = DEV_RULES.growthYears): Source[] {
  const spec = DEV_BY_CODE.get(code);
  if (!spec || spec.pending) return [];
  if (spec.kind === 'building') return Array.from({ length: BUILDING_BY_CODE.get(code)!.max }, () => ({ code, units: 1, out: 1, age }));
  return [{ code, units: topUnits(code), out: 1, age }];
}

/* ---- plain words ---------------------------------------------------------------------------------------------------- */

const round = (v: number) => (Math.abs(v) >= 100 ? Math.round(v / 10) * 10 : Math.round(v * 10) / 10);
const people = (n: number) => round(n).toLocaleString('en-US');
/** What a row does, one plain line each, for the build menu and the development's card. `pop` the province's people (default the reference). */
export function effectLines(code: string, pop: number = DEV_RULES.ref.people, dev = 0.5): string[] {
  const row = rowOf(code);
  if (!row || row.spec.pending) return [];
  const s = row.spec;
  const lines: string[] = [];
  const per = s.per === 'building' ? '' : s.per === 'tier' ? ' for each tier' : ' for each level';
  const work = workforceShare(dev) * pop;
  if (s.jobs > 0) lines.push(`Gives work to about ${people(s.jobs)} people${per} (${round((100 * s.jobs) / Math.max(1, work))}% of the workforce of ${people(pop)} people)`);
  const reach = row.def ? reachOf(row.def.covers ?? 1e6, pop) : 1;
  const sentence = (n: number, calm: string, anger: string) => `${n < 0 ? calm : anger} by about ${round(Math.abs(n * reach))} points${per}${s.scope === 'nation' ? ' in every province' : ''}`;
  if (s.unrest) lines.push(sentence(s.unrest, 'Calms the province', 'Stirs up the province'));
  if (s.unrest < 0 && s.fade[0] > 0) lines.push(`The calm wears down to ${Math.round(s.fade[1] * 100)}% over ${s.fade[0]} years`);
  if (s.unrest > 0 && s.fade[0] > 0) lines.push(`The anger fades to ${Math.round(s.fade[1] * 100)}% over ${s.fade[0]} years`);
  if (s.growth) lines.push(`${s.growth > 0 ? 'Quickens' : 'Slows'} the province's growth by ${round(Math.abs(s.growth * reach))} points a year${per}, for ${DEV_RULES.growthYears} years`);
  if (s.unrest < 0 && s.anger > 0) lines.push(`If it is bombed or closed the district turns angry`);
  if (s.run && Object.keys(s.run).length) lines.push(`Uses ${Object.entries(s.run).map(([k, v]) => amountGoods(k as StockId, v!)).join(' and ')} a turn`);
  return lines;
}
