/** The first minute (S13, SPEC_HUD 6): what we play for, one lit place and one sentence. After that the advisor's bar leads. Also the few lines "How to play" shows in the main menu. */
import { useEffect, useRef } from 'react';
import { GOALS } from '@/config/govern';
import { KEYS, keyFace } from '@/config/keybindings';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { capitalProvinceOf } from '@/sim/territory';
import { goalNow } from '@/store/goals';
import { useSessionStore } from '@/store/sessionStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';
import { z } from '@/config/tokens';

export const steps = () => [
  { t: 'Our country', b: 'We lead the country we pick. Click any place, unit or country on the map: its card on the right says what it is and what we can do there.' },
  { t: 'Orders', b: 'Pick the thing, pick a gold place, read what will happen, confirm. The last order can be taken back until the turn ends.' },
  { t: 'Turns', b: `One turn is one week. Nothing happens until End turn, or ${keyFace(KEYS.endTurn)}. The button says what will finish.` },
  { t: 'Four lenses', b: 'Overview, Economy, Military and Diplomacy on the left change the colours of the map and what the right side offers. Search finds the rest.' },
  { t: 'The advisor', b: 'The gold bar under the top strip says what to do next, and why. Do it opens the right card.' },
  { t: 'Winning', b: 'Hold every province on earth, at peace. The reign ends early if we are overthrown, voted out or conquered. The game saves itself as we play.' },
];

export function Welcome() {
  const open = useUIStore((s) => s.welcomeOpen), picked = useUIStore((s) => s.selectedProvinceId !== null), me = useSessionStore((s) => s.playerNation), loaded = useWorldStore((s) => s.loaded);
  const ring = useRef<HTMLDivElement>(null), at = open && me && loaded ? capitalProvinceOf(me) : null;
  const close = () => useUIStore.getState().setFrontOverlay({ welcomeOpen: false });
  useEffect(() => { if (open && picked) close(); }, [open, picked]);
  useEffect(() => {
    const c = at === null ? undefined : useWorldStore.getState().provinces.get(at)?.centroid;
    if (!c) return;
    mapControl.focus(c[0], c[1]);
    const p = { x: 0, y: 0 };
    return onMapFrame(() => { const el = ring.current; if (!el) return; const on = mapControl.project(c[0], c[1], p); el.style.visibility = on ? '' : 'hidden'; el.style.left = `${p.x}px`; el.style.top = `${p.y}px`; });
  }, [at]);
  if (!open || !me) return null;
  const name = useWorldStore.getState().nations.get(me)?.name ?? '';
  return (
    <>
      <div ref={ring} aria-hidden className="hud-pulse pointer-events-none fixed h-28 w-28 -translate-x-1/2 -translate-y-1/2 border-4 border-th-action" style={{ zIndex: z.mapLabels + 1, visibility: 'hidden', borderRadius: '50%' }} />
      <div data-hud data-testid="welcome" role="status" className="pointer-events-auto w-full max-w-md border-th border-th-ink bg-th-panel p-3 text-th-ink shadow-th-card">
        <b className="block text-th-title">This is {name}, our country.</b>
        <p className="text-th-row">Click any place inside the gold ring: its card opens on the right.</p>
        <p className="mt-1 text-th-row">Keep the people fed and safe, grow, and take every province. {goalNow() === 'free' ? '' : `First goal: ${GOALS[goalNow()].label.toLowerCase()}.`}</p>
        <p className="mt-1 text-th-row">A turn is one week. Press End turn when ready.</p>
        <Button data-testid="welcome-close" data-noorder kind="primary" className="mt-2 min-h-10" onClick={close}>Start</Button>
      </div>
    </>
  );
}
