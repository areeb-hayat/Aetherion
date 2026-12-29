/** What each unit, missile and kit is FOR, in one plain line (owner, 2026-12-24): told when recruiting it, when a factory is set to make it, when it is researched and on its own card.
 *  What it is best against is never written here: it is read from what it really does (config/unitSpecs `dmg`), so the words cannot drift from the fight. */
import { SPEC_BY_CODE, type Hits } from '@/config/unitSpecs';

export const PURPOSE: Readonly<Record<string, string>> = {
  'INF-01': 'Holds ground and towns. Digs in well.',
  'INF-05': 'Fills a gap fast and cheaply. Weak in attack.',
  'INF-03': 'Jumps from the air to take a place behind the front.',
  'INF-02': 'Raids depots and guns behind the front, hard to spot.',
  'INF-04': 'Shells the ground right in front of it, cheaply.',
  'FUT-04': 'Storms ground that costs others too many lives.',
  'ARM-01': 'Breaks through open ground. Old and cheap.',
  'ARM-02': 'Destroys tanks and breaks through open ground.',
  'ARM-03': 'Beats older tanks head on.',
  'FUT-01': 'Destroys tanks from far behind the front.',
  'VEH-02': 'Brings soldiers forward fast, with light guns.',
  'FUT-03': 'Fights beside the infantry without a crew.',
  'FIR-01': 'Shells soldiers and buildings from a safe distance.',
  'FIR-02': 'Shells from further back and keeps up with the tanks.',
  'ADA-01': 'Shells hardest and furthest of all guns.',
  'ADA-04': 'Fires ballistic missiles deep into their land.',
  'ADA-02': 'Shoots down aircraft and cruise missiles over the ground around it, and drives where it is needed.',
  'ADA-03': 'Covers a whole region against aircraft, cruise and ballistic missiles.',
  'FIR-03': 'Fires cruise missiles deep into their land.',
  'ADA-05': 'Sinks ships that come near our coast.',
  'AIR-02': 'Wins the sky, and can strike the ground too.',
  'AIR-03': 'Wins the sky before radar sees it.',
  'ATK-02': 'Beats every other aircraft in the sky.',
  'DRN-02': 'Fights in the sky at our pilots\' side. Cheap to lose.',
  'ATK-01': 'Strikes tanks and soldiers on the ground. No match for fighters.',
  'BMB-02': 'Destroys buildings and bases far away.',
  'BMB-04': 'Destroys buildings far away and slips past defences.',
  'HEL-01': 'Hunts tanks close to the front.',
  'NAV-02': 'Guards a fleet against aircraft, missiles and ships.',
  'NAV-09': 'A flat deck for one squadron of helicopters or drones.',
  'NAV-10': 'An air base that sails, for two squadrons.',
  'NAV-03': 'An air base that sails: brings three squadrons to any sea.',
  'NAV-11': 'The largest warship there is, with four squadrons. Too wide for Panama.',
  'NAV-04': 'Guards our own coast. Small and cheap.',
  'NAV-05': 'Hunts submarines and guards convoys.',
  'NAV-06': 'Lands a brigade on a hostile beach. It cannot fight.',
  'SUB-01': 'Sinks ships and submarines from hiding.',
  'SUB-02': 'Hides at sea with our longest missiles.',
  'FUT-05': 'Fights ships with nobody on board.',
  'FUT-06': 'Sinks ships from hiding, with nobody on board.',
  INTERCEPTOR: 'What our air defences shoot with. With none left they stop far less.',
  SRBM: 'Hits close targets on land. Hard to stop.',
  CRUISE: 'Hits land and ships far away. Shields can stop it.',
  ANTI_SHIP: 'Finds and sinks ships near the coast.',
  MRBM: 'Hits land targets deep in their country.',
  FAST_CRUISE: 'Hits land and ships so fast that many shields miss it.',
  IRBM: 'Hits land targets half a continent away.',
  GLIDER: 'Steers as it falls: most shields miss it.',
  RIFLES: 'A brigade hits a little harder.',
  SMART_RIFLES: 'A brigade hits much harder.',
  ANTI_TANK: 'A brigade can stop tanks.',
  BODY_ARMOUR: 'A brigade loses fewer soldiers.',
  SQUAD_DRONES: 'A brigade hits harder, tanks above all.',
};
const WORDS: Record<Hits, string> = { soft: 'soldiers', armour: 'tanks', air: 'aircraft', ship: 'ships', sub: 'submarines', structure: 'buildings', missile: 'missiles' };
/** What it hurts most, the hardest hit first: everything within a quarter of its best. */
export function bestAgainst(code: string): string[] {
  const d = Object.entries(SPEC_BY_CODE.get(code)?.dmg ?? {}) as [Hits, number][], top = Math.max(0, ...d.map((x) => x[1]));
  return d.filter((x) => x[1] >= top * 0.75).sort((a, b) => b[1] - a[1]).map((x) => WORDS[x[0]]);
}
/** "Hunts tanks close to the front. Best against tanks." */
export const purposeOf = (code: string): string => { const b = bestAgainst(code), p = PURPOSE[code] ?? ''; return b.length ? `${p} Best against ${b.join(' and ')}.` : p; };
