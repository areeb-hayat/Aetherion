/** WASD / arrows pan while held; the cursor at the edge of the screen pushes the map (a setting); double click a province to fit it. No rendering. */
import { useEffect } from 'react';
import { mapControl } from '@/map/mapControl';
import { dialogOpen } from '@/features/hud/DialogPause';
import { useNav } from '@/store/nav';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';

const DIR: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [1, 0], ArrowLeft: [1, 0], KeyD: [-1, 0], ArrowRight: [-1, 0] };

export function NavKeys() {
  useEffect(() => {
    const held = new Set<string>();
    let mx = -1, my = -1, raf = 0;
    const typing = (e: Event) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    const down = (e: KeyboardEvent) => { if (DIR[e.code] && !typing(e) && !e.ctrlKey && !e.metaKey) held.add(e.code); };
    const up = (e: KeyboardEvent) => held.delete(e.code);
    const move = (e: PointerEvent) => { mx = e.clientX; my = e.clientY; };
    const tick = () => {
      let dx = 0, dy = 0;
      for (const k of held) { dx += DIR[k][0]; dy += DIR[k][1]; }
      const m = 4;
      if (mx >= 0 && (mx < m || my < m || mx > innerWidth - 1 - m || my > innerHeight - 1 - m) && useNav.getState().edge && document.hasFocus() && !dialogOpen()) { if (mx < m) dx += 1; if (mx > innerWidth - 1 - m) dx -= 1; if (my < m) dy += 1; if (my > innerHeight - 1 - m) dy -= 1; }
      if (dx || dy) mapControl.pan(dx * 14, dy * 14);
      raf = requestAnimationFrame(tick);
    };
    const dbl = () => {
      const pid = useUIStore.getState().hoveredProvinceId;
      const c = pid !== null ? useWorldStore.getState().provinces.get(pid)?.centroid : undefined;
      if (c) mapControl.focus(c[0], c[1]);
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('pointermove', move); window.addEventListener('dblclick', dbl);
    const blur = () => { held.clear(); mx = -1; }, out = () => { mx = -1; };
    window.addEventListener('blur', blur); document.documentElement.addEventListener('pointerleave', out);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('pointermove', move); window.removeEventListener('dblclick', dbl); window.removeEventListener('blur', blur); document.documentElement.removeEventListener('pointerleave', out); };
  }, []);
  return null;
}
