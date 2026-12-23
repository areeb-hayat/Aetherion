/** What needs us, glowing on the map (S13, SPEC_HUD 6.2): unrest, sieges, finished works, new units. Hover says why; a click opens the card. Battles have their own marker. */
import { useEffect, useRef } from 'react';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { needs, type Need } from '@/store/needs';
import { showBattle, showPlace, showUnit } from '@/store/askOrder';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { z } from '@/config/tokens';

export const goNeed = (n: Need): void => (n.battle ? showBattle(n.pid) : n.unit ? showUnit(n.unit) : showPlace(n.pid));
let at = -1;
/** Tab: the next of them, and the hand on its card. */
export function nextNeed(dir: 1 | -1): boolean {
  const list = needs();
  if (!list.length) return false;
  at = (at + dir + list.length) % list.length;
  goNeed(list[at]);
  requestAnimationFrame(() => (document.querySelector('[data-testid="card"] button') as HTMLElement | null)?.focus());
  return true;
}

export function Pulses() {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useUnitStore((s) => s.rev);
  const els = useRef(new Map<number, HTMLElement>());
  useEffect(() => onMapFrame(() => {
    const p = { x: 0, y: 0 };
    for (const [pid, el] of els.current) {
      const c = useWorldStore.getState().provinces.get(pid)?.centroid;
      if (!c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = ''; el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    }
  }), []);
  const byPlace = new Map<number, Need[]>();
  for (const n of needs()) byPlace.set(n.pid, [...(byPlace.get(n.pid) ?? []), n]);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres + 1 }}>
      {[...byPlace].map(([pid, list]) => {
        const bad = list.some((n) => n.bad), fight = list.some((n) => n.battle);
        return (
          <button key={pid} data-hud data-testid={fight ? 'battle-marker' : 'pulse'} title={list.map((n) => n.why).join('. ')} aria-label={list[0].why} onClick={() => goNeed(list[0])} style={{ visibility: 'hidden' }}
            ref={(el) => { if (el) els.current.set(pid, el); else els.current.delete(pid); }}
            className={`map-mark pointer-events-auto absolute grid h-8 w-8 -translate-x-1/2 -translate-y-[150%] place-items-center border-th border-th-ink shadow-th-card ${bad ? 'bg-th-war text-th-page' : 'hud-pulse bg-th-action text-th-onAction'}`}>
            <Icon name={fight ? 'war' : bad ? 'alert' : 'check'} size={16} />
          </button>
        );
      })}
    </div>
  );
}
