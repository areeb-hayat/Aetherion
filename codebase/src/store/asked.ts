/**
 * A stock or a figure of the country, asked for on the top bar, shown on the map: every place that makes it stands in full colour, every
 * place that has it in the ground and is not worked yet stands a shade paler, and all the rest of the world is grey (the map paints it:
 * map/core/OverlayController). It reads and changes nothing.
 */
import { create } from 'zustand';
import { stockFed } from '@/sim/stockpiles';
import { isNatural } from '@/store/barFacts';
import { depositsOf } from '@/store/deposits';
import { forcePlaces } from '@/store/forceBook';
import { foundPlaces } from '@/store/mapFind';
import { playerActor } from '@/store/diplomacyStore';
import { ourStations } from '@/store/gridWays';
import { placesOf, sourcesOf } from '@/store/sources';
import type { Subject } from '@/store/uiStore';
import { provincesOf } from '@/store/worldStore';

export interface Asked { made: ReadonlySet<number>; could: ReadonlySet<number> }
export const useAsked = create<{ asked: Asked | null; rev: number }>(() => ({ asked: null, rev: 0 }));
export const showAsked = (asked: Asked | null): void => { if (asked || useAsked.getState().asked) useAsked.setState((s) => ({ asked, rev: s.rev + 1 })); };

export function askedOf(s: Subject, me = playerActor() ?? ''): Asked {
  if (s.kind === 'force') { const l = forcePlaces(s.id, me); return { made: new Set(l.filter((x) => x.kind !== 'launcher').map((x) => x.pid)), could: new Set(l.filter((x) => x.kind === 'launcher').map((x) => x.pid)) }; }
  if (s.kind === 'find') { const l = foundPlaces(); return { made: new Set(l.filter((x) => x.items.some((i) => i.works)).map((x) => x.pid)), could: new Set(l.filter((x) => !x.items.some((i) => i.works)).map((x) => x.pid)) }; }
  if (s.kind === 'grid') { const l = ourStations(me); return { made: new Set(l.filter((x) => !x.soon).map((x) => x.pid)), could: new Set(l.filter((x) => x.soon).map((x) => x.pid)) }; }
  if (s.kind === 'value') return { made: new Set(placesOf(s.id, me, 400).map((x) => x.pid)), could: new Set() };
  const sources = sourcesOf(s.id, me);
  if (!isNatural(s.id)) return { made: new Set(sources.map((x) => x.pid)), could: new Set() };
  const made = new Set(sources.filter((x) => x.works).map((x) => x.pid)), could = new Set<number>();
  for (const pid of new Set([...sources.map((x) => x.pid), ...provincesOf(me)])) if (!made.has(pid) && (sources.some((x) => x.pid === pid) || depositsOf(pid).some((d) => stockFed(d.res) === s.id))) could.add(pid);
  return { made, could };
}
