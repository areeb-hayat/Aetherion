/**
 * The four kinds of aircraft carrier (docs/SPEC_REALISM.md 3.8). A ship keeps its kind for life; none grows into another.
 * Places and prices are the spec's; what each needs is our reading of who has built one in life.
 */
import type { UnitType } from '@/config/units';

export interface CarrierClass {
  /** Squadrons its deck and hangar hold. */
  places: number;
  /** What can land on it. */
  takes: readonly UnitType[];
  /** The lines a shipyard needs: two slips or more is a large one. */
  yard: number;
  /** Warships its navy must have already: the crews come from them. */
  navy: number;
  /** Its own word for a card. */
  says: string;
}
const ROTORS: UnitType[] = ['HELICOPTER', 'DRONE_ISR', 'DRONE_STRIKE'], JETS: UnitType[] = ['FIGHTER', 'STRIKE', 'AEW', ...ROTORS];
export const CARRIERS: Readonly<Record<string, CarrierClass>> = {
  'NAV-09': { places: 1, takes: ROTORS, yard: 1, navy: 2, says: 'Helicopters and drones only.' },
  'NAV-10': { places: 2, takes: JETS, yard: 1, navy: 4, says: 'A short deck with a ramp for its jets.' },
  'NAV-03': { places: 3, takes: JETS, yard: 2, navy: 6, says: 'A whole air base that sails.' },
  'NAV-11': { places: 4, takes: JETS, yard: 2, navy: 10, says: 'The largest warship there is. It does not fit through Panama.' },
};
export const FLEET_CARRIER = 'NAV-03', SUPERCARRIER = 'NAV-11';
export const carrierClass = (model: string | undefined): CarrierClass => CARRIERS[model ?? FLEET_CARRIER] ?? CARRIERS[FLEET_CARRIER];

/** Who has which in life (IISS, The Military Balance 2024, and launches since): the ships each navy starts with. */
export const CARRIER_FLEETS: Readonly<Record<string, readonly (readonly [string, number])[]>> = {
  USA: [['NAV-11', 11]], CHN: [['NAV-03', 3]], GBR: [['NAV-03', 2]], FRA: [['NAV-03', 1]], RUS: [['NAV-03', 1]],
  IND: [['NAV-10', 2]], ITA: [['NAV-10', 2]], JPN: [['NAV-10', 2]], ESP: [['NAV-10', 1]],
  KOR: [['NAV-09', 2]], EGY: [['NAV-09', 2]], AUS: [['NAV-09', 2]], TUR: [['NAV-09', 1]], BRA: [['NAV-09', 1]], THA: [['NAV-09', 1]],
};
export const carriersOf = (nation: string): number => (CARRIER_FLEETS[nation] ?? []).reduce((n, [, k]) => n + k, 0);
