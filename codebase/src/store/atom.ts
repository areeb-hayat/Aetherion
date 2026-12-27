/** Where a nuclear weapon is worked out and made (owner, 2026-12-24): the fuel and the warhead at our nuclear power stations, the missile that carries it and every warhead after it at a missile factory that makes no missiles meanwhile.
 *  Three places at it are three times as fast; one that is hit, held or besieged does nothing. The programme itself, and how the world answers, is store/nuclearStore. */
import { NUCLEAR, type NuclearStage } from '@/config/nuclear';
import { PLANTS } from '@/config/armsDictionary';
import type { Programme } from '@/sim/nuclear';
import { unmetOf } from '@/sim/stockChannel';
import { holdsGround } from '@/store/zoneHold';
import { sitesCoded, useBuildingStore, type Site } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { asRun, lineOf, plantsOf, setBomb, stopped } from '@/store/plants';
import { raise } from '@/store/aiArms';

export const STATION = 'PWR-02';
const allStations = (nation: string): Site[] => sitesCoded(STATION).map(asRun).filter((s) => s.nation === nation);
/** Our nuclear power stations that work today. */
export const stationsOf = (nation: string): Site[] => { const t = useSimStore.getState().gameHours; return allStations(nation).filter((s) => t >= s.doneAt && !stopped(s)); };
const missileFactories = (nation: string): Site[] => plantsOf(nation).filter((s) => s.code === PLANTS.MISSILE.code);
export const bombFactories = (nation: string): Site[] => missileFactories(nation).filter((s) => lineOf(s.id).bomb && !stopped(s));

/** How many places work on this stage, at most three. */
export const atomPlaces = (nation: string, stage: NuclearStage): number => Math.min(NUCLEAR.mostPlaces, (stage <= 2 ? stationsOf(nation) : bombFactories(nation)).length);
/** Whether the fuel is made of uranium bought abroad: our own ground gives none. */
export const buysFuel = (nation: string): boolean => !holdsGround(nation, NUCLEAR.needsUranium);
/** Tonnes of bought uranium the stations take a turn while the fuel is made. */
export const fuelNeed = (nation: string): number => (buysFuel(nation) ? NUCLEAR.fuel.perTurn * atomPlaces(nation, 1) : 0);
/** How fast this stage goes, in places at work: 0 = it stands still. Short of the uranium it buys, the fuel goes that much slower. */
export const atomPace = (nation: string, stage: NuclearStage): number => atomPlaces(nation, stage) * (stage === 1 && buysFuel(nation) ? 1 - unmetOf(nation, 'URANIUM') : 1);
/** What the work waits for, in plain words, or null. */
export function atomWaits(nation: string, stage: NuclearStage): string | null {
  if (atomPace(nation, stage) > 0) return null;
  if (stage === 1 && atomPlaces(nation, 1) > 0) return 'It waits for uranium: our ground gives none and the depot is empty.';
  if (stage <= 2) return 'It waits for a working nuclear power station.';
  return missileFactories(nation).length ? 'Set a missile factory to work on it.' : 'Build a missile factory first.';
}

/** The others keep the same rules: no station, they build one; the warhead needs one of their missile factories, and once they hold enough it goes back to missiles unless they have another. */
export function aiAtom(nation: string, p: Programme): void {
  if (p.stage <= 2) { if (!allStations(nation).length) raise(nation, STATION); return; }
  const all = missileFactories(nation), on = all.filter((s) => lineOf(s.id).bomb);
  if (!all.length) { if (!Object.values(useBuildingStore.getState().sites).flat().some((s) => s.nation === nation && s.code === PLANTS.MISSILE.code)) raise(nation, PLANTS.MISSILE.code); return; }
  const enough = p.warheads >= NUCLEAR.minimumDeterrent && all.length < 2;
  if (enough) for (const s of on) setBomb(s.id, false, nation);
  else if (!on.length) setBomb(all[all.length - 1].id, true, nation);
}
