/** How long this campaign is meant to be (docs/SPEC_SHIP.md 10): chosen at the start, read by everything that has a speed. */
import { DEFAULT_PACE, PACES, type Pace, type PaceId } from '@/config/victories';
import { setGrowthPace } from '@/sim/growth';
import { useSessionStore } from '@/store/sessionStore';

export const paceId = (): PaceId => useSessionStore.getState().options.pace ?? DEFAULT_PACE;
export const paceNow = (): Pace => PACES[paceId()];

// growth is worked out from the date alone, so it is told how fast this campaign runs
const tell = () => setGrowthPace(paceNow().speed);
tell(); useSessionStore.subscribe(tell);
