/** What a development gives a turn, in plain words: money, raw resources, and what it does for the people. For a building not yet built
 *  (`zone` the one it would stand on, or the best free one) and for one standing. Numbers come from the same rules the sim runs. */
import { BUILDING_BY_CODE, type Effects } from '@/config/buildings';
import { STOCKS, STOCK_IDS, AMMO_RULES, type StockId } from '@/config/stockpiles';
import { DEV_BY_CODE } from '@/config/developments';
import { resourceById } from '@/config/resources';
import { depositsOf } from '@/store/deposits';
import { useBuildingStore, revenueOf, buildingUpkeepOf, previewAt } from '@/store/buildings';
import { stockFed, worksBurns, worksMakes, worksYield } from '@/sim/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';

import { WORKS, WORKS_BY_CODE } from '@/config/armsDictionary';
import { worksShare } from '@/store/arsenals';
import { drawsGw, makesGw } from '@/config/grid';
import { savesOf } from '@/store/groundHurt';
import { askOf } from '@/store/stockTrade';
import { compact } from '@/lib/format';

const WEEKS = 52.18;

export interface Earning { label: string; value: number; kind: 'money' | 'stock' | 'effect'; unit?: string; res?: StockId }
export interface Earnings {
  /** Treasury a turn, net of upkeep. */
  net: number;
  lines: Earning[];
  /** What the goods it gives are worth a turn at today's price, less those it burns: what we need not buy, or can sell. */
  worth: number;
  /** Raw resources a turn. */
  stock: { id: StockId; label: string; perTurn: number; from: string }[];
}

const EFFECT_WORDS: [keyof Effects, string, number][] = [
  ['living', 'Living standards', 1], ['legitimacy', 'Support for the government', 1], ['security', 'Security', 1],
  ['research', 'Research', 1], ['pollution', 'Pollution', 1], ['defence', 'Defence here (%)', 100],
];

export const RIG = 'SEA-01';
/** What stands at sea and brings something up from under it: rigs, and boats on the shoals. */
export const SEA_WORKS: readonly string[] = [RIG, 'SEA-03'];
/** What a rig in these waters brings up a turn of a good, by what lies under them. */
export const rigGives = (pid: number, id: StockId, code = RIG): number => (BUILDING_BY_CODE.get(code)!.needs ?? []).reduce((n, r) => n + (stockFed(r) === id ? worksYield(pid, r) : 0), 0);

/** Stock a turn from a works standing on `zone` (or the best free deposit zone): its zone's share of the deposit, plus WORKS_BONUS of it. */
function stockFrom(code: string, pid: number, zone?: number): Earnings['stock'] {
  const def = BUILDING_BY_CODE.get(code);
  const p = useWorldStore.getState().provinces.get(pid);
  if (SEA_WORKS.includes(code)) return (def!.needs ?? []).flatMap((r) => { const id = stockFed(r), perTurn = worksYield(pid, r); return id && perTurn > 0 ? [{ id, label: STOCKS[id].label, perTurn, from: `${resourceById.get(r)?.name ?? r} under the sea` }] : []; });
  if (!def || def.group !== 'Resources' || !def.needs || !p) return [];
  const mine = depositsOf(pid).filter((d) => def.needs!.includes(d.res));
  const used = new Set((useBuildingStore.getState().sites[pid] ?? []).map((s) => s.zone));
  const at = zone !== undefined ? mine.find((d) => d.zone === zone) : mine.find((d) => !used.has(d.zone)) ?? mine[0];
  if (!at) return [];
  const id = stockFed(at.res);
  if (!id) return [];
  const zones = mine.filter((d) => d.res === at.res).length;
  if (!(worksYield(pid, at.res) > 0)) return [];
  return [{ id, label: STOCKS[id].label, perTurn: worksYield(pid, at.res) / zones, from: resourceById.get(at.res)?.name ?? at.res }];
}

export function earningsOf(code: string, pid: number, zone?: number, nation = playerActor() ?? ''): Earnings {
  const def = BUILDING_BY_CODE.get(code);
  if (!def) return { net: 0, lines: [], stock: [], worth: 0 };
  const { gdp, revenue } = revenueOf(code, pid, nation);
  const upkeep = buildingUpkeepOf(code, pid) / WEEKS;
  const lines: Earning[] = [];
  if (revenue > 0) lines.push({ label: 'Adds to the treasury', value: revenue / WEEKS, kind: 'money' });
  if (gdp > 0) lines.push({ label: 'Adds to national output (a year)', value: gdp, kind: 'money' });
  if (upkeep > 0) lines.push({ label: 'Upkeep', value: -upkeep, kind: 'money' });
  const stock = stockFrom(code, pid, zone);
  if (code === 'MIL-06') stock.push({ id: 'AMMO', label: STOCKS.AMMO.label, perTurn: AMMO_RULES.perFactory, from: 'factory' });
  const makes = WORKS_BY_CODE.get(code);
  if (makes) stock.push({ id: makes, label: STOCKS[makes].label, perTurn: worksMakes(makes, nation) * worksShare(makes, nation), from: 'factory' });
  const saves = savesOf(code).map((s) => ({ id: STOCK_IDS[s.k], label: STOCKS[STOCK_IDS[s.k]].label, perTurn: s.amount, from: 'saved' }));
  stock.push(...saves);
  for (const s of stock) lines.push({ label: s.from === 'saved' ? `${s.label} saved` : s.from === 'factory' ? `${s.label} made` : `${s.label} from the ${s.from.toLowerCase()}`, value: s.perTurn, kind: 'stock', unit: s.label.toLowerCase(), res: s.id });
  if (makes) for (const id of Object.keys(WORKS[makes].burns) as StockId[]) lines.push({ label: `Uses ${STOCKS[id].label.toLowerCase()}`, value: -worksBurns(makes, id, nation), kind: 'stock', unit: STOCKS[id].label.toLowerCase(), res: id });
  const burns = DEV_BY_CODE.get(code)?.run; // a power station or a works burns something to give that
  if (!makes && burns) for (const [id, n] of Object.entries(burns) as [StockId, number][]) lines.push({ label: `Uses ${STOCKS[id].label.toLowerCase()}`, value: -n, kind: 'stock', unit: STOCKS[id].label.toLowerCase(), res: id });
  if (makesGw(code) > 0) lines.push({ label: 'Power it makes, GW', value: makesGw(code), kind: 'effect' });
  if (drawsGw(code) > 0) lines.push({ label: 'Power it needs, GW', value: -drawsGw(code), kind: 'effect' });
  for (const [k, label, scale] of EFFECT_WORDS) { const v = def.eff[k]; if (v) lines.push({ label: k === 'living' || k === 'legitimacy' || k === 'security' ? `${label}, for ${compact(def.covers ?? 1e6)} people` : label, value: v * scale, kind: 'effect' }); }
  // what it does to this province's people: jobs, mood, growth (config/developments), as it would stand beside what is already built here
  const d = previewAt(code, pid, 1);
  if (d.jobs >= 1) lines.push({ label: 'Jobs', value: Math.round(d.jobs), kind: 'effect', unit: 'people' });
  if (Math.abs(d.unrest) >= 0.05) lines.push({ label: 'Unrest here', value: Math.round(d.unrest * 10) / 10, kind: 'effect', unit: 'points' });
  if (Math.abs(d.growth) >= 0.005) lines.push({ label: 'Growth here', value: Math.round(d.growth * 100) / 100, kind: 'effect', unit: 'points a year' });
  if (d.migrants >= 1) lines.push({ label: 'People drawn in', value: Math.round(d.migrants), kind: 'effect', unit: 'people' });
  const worth = lines.reduce((n, l) => n + (l.kind === 'stock' && l.res ? l.value * askOf(l.res, 0) : 0), 0);
  return { net: revenue / WEEKS - upkeep, lines, stock, worth };
}
