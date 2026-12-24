/**
 * The others' arms industry (A6, docs/SPEC_ARMS.md): who keeps wanting what it has no plant for builds one, a plant that cannot keep up gets another line, and works follow when the plants go short.
 * They pay for it like anybody. Numbers: config/armsDictionary AI_ARMS.
 */
import { AI_ARMS, DESIGNS, MADE, PLANTS, START_WORKS, WORKS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { nationLedger } from '@/sim/nationLedger';
import { unmetOf } from '@/sim/stockChannel';
import { aiMoney } from '@/store/aiTreasury';
import { build, useBuildingStore } from '@/store/buildings';
import { addLine, growCost, lineOf, plantsOf } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { resting, setRest } from '@/store/statecraft';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

/** How many plants of a kind an economy of its size carries: none below the first step (config/armsDictionary START_WORKS). */
const roomFor = (nation: string): number => { const gdp = nationLedger(nation)?.gdp ?? 0; return START_WORKS.filter((x) => gdp >= x).length; };
const ownSites = (nation: string, code: string) => Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === nation && s.code === code);

/** In the first of its bigger provinces that takes it (a shipyard: beside a naval base). */
export function raise(nation: string, code: string): boolean {
  if (aiMoney(nation) < BUILDING_BY_CODE.get(code)!.cost * AI_ARMS.purse) return false;
  const w = useWorldStore.getState().provinces, yards = code === PLANTS.SHIP.code ? new Set(useUnitStore.getState().installations.filter((i) => i.nation === nation && i.kind === 'NAVAL_YARD').map((i) => i.province)) : null;
  const at = provincesOf(nation).filter((p) => !w.get(p)!.isSea && controllerOf(p) === nation && (!yards || yards.has(p))).sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population || a - b);
  return at.slice(0, AI_ARMS.tries).some((p) => build(code, p, nation).ok);
}

/** It is short of this and has none in store (store/recruit): is its industry big enough for it? An arms plant grows out of the ammunition factory by itself (store/plants wantMade). */
export function growArms(nation: string, design: string): void {
  const kind = DESIGNS[design].kind, code = PLANTS[kind].code, key = `plant:${nation}`, room = roomFor(nation);
  if (kind === 'ARMS' || !room || resting(key)) return;
  const all = ownSites(nation, code), mine = plantsOf(nation).filter((s) => s.code === code), t = useSimStore.getState().gameHours;
  if (all.some((s) => t < s.doneAt)) return; // one is going up
  const on = mine.filter((s) => lineOf(s.id).design === design).find((s) => { const l = lineOf(s.id); return l.growUntil === undefined && l.toolUntil === undefined && l.level < PLANTS[kind].most; });
  if (on ? aiMoney(nation) >= growCost(on) * AI_ARMS.purse && addLine(on.id, nation).ok : mine.length < room && raise(nation, code)) setRest(key, AI_ARMS.every);
}

/** Once a month: whoever has plants and goes short of a made stock builds a works for it. */
export function aiWorksMonth(me: string | null): void {
  for (const nation of [...new Set(plantsOf().map((s) => s.nation))].sort()) {
    if (nation === me || !roomFor(nation) || resting(`works:${nation}`)) continue;
    const t = useSimStore.getState().gameHours, id = [...MADE].sort((a, b) => unmetOf(nation, b) - unmetOf(nation, a))[0];
    if (unmetOf(nation, id) < AI_ARMS.short || ownSites(nation, WORKS[id].code).some((s) => t < s.doneAt)) continue;
    if (raise(nation, WORKS[id].code)) setRest(`works:${nation}`, AI_ARMS.every);
  }
}
