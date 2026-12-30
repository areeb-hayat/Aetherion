/** What the game tells the research about a country (store/research `ground`): its working buildings, its factories, what its units have lived through, its stores. */
import { COMPUTING, type Lived } from '@/config/research';
import type { UnitType } from '@/config/units';
import { domainOfType } from '@/sim/units';
import { workingAt } from '@/store/buildingWork';
import { addStudy, kindOfPlant, lineOf, plantsOf } from '@/store/plants';
import { doneBy } from '@/store/projects';
import { spendTreasury } from '@/engine/engineSingleton';
import { nationLedger } from '@/sim/nationLedger';
import { labBills } from '@/sim/worksChannel';
import { aiPay } from '@/store/aiTreasury';
import { playerActor } from '@/store/diplomacyStore';
import { ground, labBill, makesComputing } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { spendBag, stockOf } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import type { StockId } from '@/config/stockpiles';

const TANKS: readonly UnitType[] = ['ARMOURED'], FOOT: readonly UnitType[] = ['INFANTRY', 'AIRBORNE', 'SPECIAL_FORCES'];
const kindOfLife = (t: UnitType): Lived | null => (TANKS.includes(t) ? 'tanks' : FOOT.includes(t) ? 'foot' : domainOfType(t) === 'naval' ? 'sea' : domainOfType(t) === 'air' ? 'air' : null);
let memo: { units: unknown; by: Map<string, number> } | null = null;
/** Every fight and every exercise that a unit still in service has been through. */
function lived(n: string, l: Lived): number {
  const { units } = useUnitStore.getState();
  if (memo?.units !== units) {
    const by = new Map<string, number>();
    for (const u of units) { const k = kindOfLife(u.type); if (!k || u.strength <= 0) continue; const r = u.record, x = r.engagements + r.exercises + r.jointExercises + r.aircraftDowned; if (x) by.set(`${u.nation}|${k}`, (by.get(`${u.nation}|${k}`) ?? 0) + x); }
    memo = { units, by };
  }
  return memo!.by.get(`${n}|${l}`) ?? 0;
}
ground.lived = lived;
ground.built = (n, code) => workingAt(n, code).length;
ground.plant = (n, kind) => plantsOf(n).reduce((k, s) => (kindOfPlant(s) === kind ? Math.max(k, lineOf(s.id).level) : k), 0);
ground.factories = (n) => [...new Set(plantsOf(n).flatMap((s) => lineOf(s.id).study ?? []))];
ground.short = (n, bag) => (Object.entries(bag) as [StockId, number][]).find(([id, v]) => stockOf(n, id) < v)?.[0] ?? null;
ground.take = (n, bag) => { if (Object.keys(bag).length) spendBag(n, bag, 'Research'); };
ground.add = addStudy;
ground.income = (n) => (nationLedger(n)?.revenue.total ?? 0) / 52;
ground.pay = (n, money) => { if (n !== playerActor()) return aiPay(n, money); if (useSimStore.getState().treasury < money) return false; spendTreasury(money, 'study'); return true; };
labBills.next = labBill;
/** A base on the Moon counts and reckons for the whole country. */
makesComputing.of = (n) => (doneBy(n).space !== undefined ? COMPUTING.moon : 0);
