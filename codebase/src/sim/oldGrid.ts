/** What a country's stations made on the first day, and the Energy they burnt for it: read by the grids (store/grid) and by the goods (sim/stockpiles). A leaf. */
import { GRID, REAL_GRID, type RealGrid } from '@/config/grid';
import { nationStatsMap } from '@/features/menu/nationStats';
import { growthFactor, populationFactor } from '@/sim/growth';

/** GW needed, and what the old stations can make out of coal and gas, the atom, and rivers, wind and sun. */
export interface Old { need: number; fuel: number; atom: number; clean: number }
/** One without a row in the table: by its people and what they earn. */
export function firstDay(home: string, people: number): Old {
  const s = nationStatsMap().get(home), head = s && s.population > 0 ? s.gdp / s.population / 1000 : 2;
  const r: RealGrid = REAL_GRID.get(home) ?? { gw: (people * GRID.head.at * Math.pow(Math.max(0.3, head), GRID.head.power)) / 1e6, ...GRID.mix, slack: 'usual' };
  const clean = Math.max(0, 1 - r.fuel - r.atom), over = Math.min(GRID.slackMost * r.gw, GRID.slack[r.slack] * Math.sqrt(r.gw));
  // what there is to spare stands idle where something is burnt; a country of dams has it in its dams
  return { need: r.gw, fuel: r.gw * r.fuel + (r.fuel > 0.05 ? over : 0), atom: r.gw * r.atom, clean: r.gw * clean + (r.fuel > 0.05 ? 0 : over) };
}
/** GW of it that came out of coal and gas. */
export const firedAtFirst = (o: Old): number => Math.min(o.fuel, Math.max(0, o.need - o.clean - o.atom));
/** Energy a turn for a gigawatt in the old stations: what the country really had for them, at most as much as an old coal station takes. */
export const oldRate = (o: Old, energy: number): number => { const run = firedAtFirst(o); return run > 0 ? Math.min(GRID.oldBurn, (GRID.oldMost * energy) / run) : GRID.oldBurn; };

/** How much more a country's people use after so many years: more of them, and each living better, by `lives` (0: only the heads count; 1: as much as they earn). */
export function livingFactor(id: string, years: number, lives: number): number {
  const p = populationFactor(id, years);
  return p * Math.pow(Math.max(0.2, growthFactor(id, years, 1) / p), lives);
}
