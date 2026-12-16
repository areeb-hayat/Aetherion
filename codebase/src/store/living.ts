/** Standard of living and pollution, 0..100, with plain-words drivers (P-036 /
 *  H3-H4). Read from what the game already simulates: income, what we built,
 *  food, war and refugees, damaged works and fallout. */
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { liveFoodShock } from '@/sim/trade';
import { buildingEffectsView } from '@/store/buildings';
import { refugeesOf } from '@/store/refugees';
import { contaminationView } from '@/sim/nuclearChannel';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';

export interface LivingView {
  living: number; pollution: number;
  /** What pushes the standard of living, in points. */
  drivers: { label: string; points: number }[];
  says: string;
}
const c100 = (x: number) => Math.round(Math.max(0, Math.min(100, Number.isFinite(x) ? x : 0)));

export function livingView(nation: string): LivingView {
  const dev = devIndex(perCapitaFor(nation));
  const built = buildingEffectsView(nation);
  const wars = Object.keys(useDiplomacyStore.getState().wars).filter((k) => k.split('|').includes(nation)).length;
  const fallout = contaminationView(useSimStore.getState().gameHours).filter((c) => useWorldStore.getState().provinces.get(c.pid)?.nationId === nation).length;
  const pollution = c100(20 + dev * 20 + built.pollution + wars * 6 + fallout * 8);
  const drivers = [
    { label: 'Incomes', points: dev * 80 + 20 },
    { label: 'What we have built', points: built.living },
    { label: 'Damaged works', points: -Math.min(15, built.damaged * 1.5) },
    { label: 'Food shortage', points: -liveFoodShock(nation) * 200 },
    { label: 'War', points: -wars * 8 },
    { label: 'Refugees and the displaced', points: -refugeesOf(nation).suffering * 0.4 },
    { label: 'Dirty air and water', points: -Math.max(0, pollution - 40) * 0.25 },
  ].map((d) => ({ ...d, points: Math.round(d.points) })).filter((d) => d.points !== 0);
  const living = c100(drivers.reduce((t, d) => t + d.points, 0));
  const worst = drivers.filter((d) => d.points < 0).sort((a, b) => a.points - b.points)[0];
  return { living, pollution, drivers, says: worst ? `Held back most by: ${worst.label.toLowerCase()}.` : 'People are fed and civil life holds.' };
}
