/**
 * A PROVINCE'S OWN BOOKS (docs/SPEC_REALISM.md 14.1): what it brings the treasury a year and what it costs, line by line. Nothing here is a second reckoning: it lays the country's own books
 * (store/economyStore) out over the ground they come from, so the lines of all our provinces add up to exactly what the treasury books.
 */
import { OCCUPIED } from '@/config/hardWar';
import { resourceById } from '@/config/resources';
import { baseInfra, upkeepCost } from '@/sim/infrastructure';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { yearsElapsed } from '@/sim/growth';
import { priceIndex } from '@/sim/market';
import { siegeEffects } from '@/sim/siegeChannel';
import { tradeKeptOf } from '@/sim/tradeChannel';
import { isActive } from '@/sim/units';
import { placeLift, placeParts } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { lastBooks, type BookParts } from '@/store/economyStore';
import { guardCost, useOccupation } from '@/store/occupation';
import { madeIn } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { takenShare } from '@/store/zoneHold';

/** Dollars a year. */
export interface ProvinceBook {
  tax: number; resources: number; trade: number; visitors: number;
  works: number; police: number; soldiers: number;
  /** What it makes a year, which the tax is taken from. */
  output: number;
  /** What was built here makes of that. */
  built: number;
  /** The first four, and those less the works, the police and the soldiers. */
  earns: number; left: number;
}
const NONE = (): ProvinceBook => ({ tax: 0, resources: 0, trade: 0, visitors: 0, works: 0, police: 0, soldiers: 0, output: 0, built: 0, earns: 0, left: 0 });
const world = () => useWorldStore.getState().provinces;

/** What a province gives its holder of what its people make: all of it, an occupier's part of it, or nothing of what a ring has shut. */
const giving = (pid: number, who: string): number => madeIn(pid) * takenShare(pid, who) * (1 - (siegeEffects().get(pid)?.share ?? 0));
const rawIn = (pid: number, y: number): number => { let v = 0; for (const [id, n] of Object.entries(world().get(pid)?.data.resources ?? {})) v += n * (resourceById.get(id)?.value ?? 0) * priceIndex(id, y); return v; };

let kept: { parts: BookParts; units: unknown; control: unknown; day: number; by: Map<number, ProvinceBook> } | null = null;
/** The books of everything we hold: our own ground and what we have taken. */
export function provinceBooks(): ReadonlyMap<number, ProvinceBook> {
  const parts = lastBooks(), me = playerActor(), { units, control } = useUnitStore.getState(), h = useSimStore.getState().gameHours, day = Math.floor(h / 24);
  if (!parts || !me || parts.ledger.id !== me) return new Map();
  if (kept && kept.parts === parts && kept.units === units && kept.control === control && kept.day === day) return kept.by;
  const by = new Map<number, ProvinceBook>(), { base, taxRate, places } = parts, own = provincesOf(me).filter((p) => !world().get(p)?.isSea), y = yearsElapsed(h);
  const held = [...own.filter((p) => controllerOf(p) === me), ...Object.entries(control).filter(([p, n]) => n === me && world().get(Number(p))?.nationId !== me).map(([p]) => Number(p))];
  const at = (pid: number) => { let b = by.get(pid); if (!b) by.set(pid, (b = NONE())); return b; };
  /** Share a sum of the country's out over the places by what each weighs. */
  const share = (sum: number, weigh: (pid: number) => number, put: (b: ProvinceBook, v: number) => void) => {
    const ws = held.map(weigh), all = ws.reduce((a, b) => a + b, 0);
    held.forEach((pid, i) => put(at(pid), all > 0 ? (sum * ws[i]) / all : sum / held.length));
  };
  if (held.length) {
    // the country's books without what was built on top: output, and the taxes, duties and royalties that go with it
    const made = new Map(held.map((pid) => [pid, giving(pid, me)])), weight = (pid: number) => made.get(pid)!;
    share(base.gdp, weight, (b, v) => { b.output += v; });
    share(base.revenue.tax, weight, (b, v) => { b.tax += v; });
    share(base.revenue.trade, weight, (b, v) => { b.trade += v; });
    share(base.revenue.resource, (pid) => (world().get(pid)?.nationId === me ? rawIn(pid, y) : 0), (b, v) => { b.resources += v; });
    const dev = devIndex(perCapitaFor(me));
    share(base.spending.infrastructure, (pid) => { const p = world().get(pid)!; return upkeepCost(p, baseInfra(p, dev)) + 1; }, (b, v) => { b.works += v; });
  }
  // the tiers and roads laid since, each where it lies
  for (const [pid, x] of places) { const b = at(pid); b.output += x.gdp; b.built += x.gdp; b.tax += taxRate * (x.gdp + x.taxBase); b.trade += x.trade; b.works += x.upkeep; }
  // buildings, landmarks and wonders
  const lift = placeLift(me), come = tradeKeptOf(me);
  for (const [pid, x] of placeParts(me)) { const b = at(pid), made = x.gdp * lift.gdp; b.output += made + x.known; b.built += made; b.tax += taxRate * made; b.trade += x.trade * lift.trade; b.visitors += x.visitors * come + taxRate * x.known; b.works += x.upkeep; }
  for (const [pid, l] of Object.entries(useOccupation.getState().land)) if (l.by === me) at(Number(pid)).police += guardCost(Number(pid), l.guard);
  for (const u of units) if (u.nation === me && isActive(u) && u.upkeep && by.has(u.location)) by.get(u.location)!.soldiers += u.upkeep;
  for (const b of by.values()) { b.earns = b.tax + b.resources + b.trade + b.visitors; b.left = b.earns - b.works - b.police - b.soldiers; }
  kept = { parts, units, control, day, by };
  return by;
}
export const bookOf = (pid: number): ProvinceBook => provinceBooks().get(pid) ?? NONE();

/** What a place that is not ours would bring the treasury a year if we took it: at once, while its people are angry, and one day, as ours. */
export function wouldEarn(pid: number): { taken: number; ours: number } {
  const parts = lastBooks(), p = world().get(pid); if (!parts || !p?.nationId || p.isSea || !(parts.base.gdp > 0)) return { taken: 0, ours: 0 };
  const full = madeIn(pid) * ((parts.base.revenue.tax + parts.base.revenue.trade) / parts.base.gdp);
  return { taken: full * OCCUPIED.yield, ours: full };
}
