/** How the others come to a nuclear weapon and keep it (docs/SPEC_DOMINATION.md 6A), by the player's rules: they learn the steps, build the enrichment plant and the warhead plant, order warheads, and load them. Why one begins, and how the world answers, is store/nuclearStore. */
import { ENRICH, KINDS, NUCLEAR_TECHS, START_ARSENAL, TECH_OF, WARHEAD_PLANT, type StrikeKind } from '@/config/nuclear';
import { SILO } from '@/config/armsDictionary';
import { PROJECTS } from '@/config/research';
import { sitesCoded, type Site } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { asRun, stopped } from '@/store/plants';
import { raise } from '@/store/aiArms';
import { resting, setRest } from '@/store/statecraft';
import { cannotStudy, goingOn, ground, knows, startResearch, stopResearch, underWay } from '@/store/research';
import { arsenalOf, carriersOf, enrichers, fuelOf, inStore, loadAll, orderOf, orderWarheads, resting as plantRests, setResting, warheadPlants, warheadsOf } from '@/store/warheads';

export const STATION = 'PWR-02';
/** Our nuclear power stations that work today. */
export const stationsOf = (nation: string): Site[] => { const t = useSimStore.getState().gameHours; return sitesCoded(STATION).map(asRun).filter((s) => s.nation === nation && t >= s.doneAt && !stopped(s)); };
/** The step of research that comes next, or null when it knows all four. */
export const nextStep = (nation: string): string | null => NUCLEAR_TECHS.find((id) => !knows(nation, id)) ?? null;

/** How many it wants: a little more than it began with, or enough to be left alone. */
const wanted = (nation: string): number => Math.max(6, Math.round(1.2 * KINDS.reduce((n, k) => n + (START_ARSENAL[nation]?.[k] ?? 0), 0)));
/** Which kind it orders next: mostly atomic bombs, a few small ones for the field, the great ones where it can. */
function kindNext(nation: string): StrikeKind | null {
  const a = arsenalOf(nation), all = Math.max(1, warheadsOf(nation)), can = KINDS.filter((k) => knows(nation, TECH_OF[k])); if (!can.length) return null;
  if (can.includes('HYDROGEN') && a.HYDROGEN / all < 0.25) return 'HYDROGEN';
  return can.includes('ATOMIC') && (a.TACTICAL / all >= 0.25 || all < 3) ? 'ATOMIC' : 'TACTICAL';
}
/** What a country does for its next step, a week at a time. `learns`: it is on its way and still has steps to learn. */
export function aiAtom(nation: string, learns: boolean): void {
  const step = learns ? nextStep(nation) : null;
  // it stops at the atomic bomb unless it is rich: the great one is for great powers
  if (step && (step !== 'hydrogenBomb' || ground.built(nation, 'CIV-02') >= 3) && !goingOn(nation, step)) {
    const why = cannotStudy(nation, step);
    if (!why) { const busy = underWay(nation); if (!startResearch(step, nation).ok && busy.length) { stopResearch(busy[busy.length - 1].id, nation); startResearch(step, nation); } }
    else if (!resting(`atom:${nation}`)) { const lacks = (PROJECTS[step]?.demands ?? []).find((d) => d.built && d.built.reduce((k, c) => k + ground.built(nation, c), 0) < d.n); if (lacks?.built && raise(nation, lacks.built[0])) setRest(`atom:${nation}`, 12); }
  }
  if (!resting(`atomworks:${nation}`)) {
    const lacks = knows(nation, 'enrichment') && !enrichers(nation, true).length ? ENRICH.code : knows(nation, 'tacticalBomb') && !warheadPlants(nation, true).length ? WARHEAD_PLANT : warheadsOf(nation) > 0 && !carriersOf(nation).length ? SILO.code : null;
    if (lacks && raise(nation, lacks)) setRest(`atomworks:${nation}`, 20);
  }
  for (const s of enrichers(nation)) { const full = fuelOf(nation) > 150; if (full !== plantRests(s.id)) setResting(s.id, full); }
  if (warheadsOf(nation) < wanted(nation)) for (const s of warheadPlants(nation)) { const o = orderOf(s.id); if (!o || o.n === 0) { const k = kindNext(nation); if (k) orderWarheads(s.id, k, 1, nation); } }
  if (KINDS.some((k) => (inStore(nation)[k] ?? 0) >= 1)) loadAll(nation);
}
