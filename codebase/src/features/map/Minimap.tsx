/** Minimap (M): every province as a dot in its owner's colour, our idle units in gold, enemy ground in red. Click to jump. */
import { useEffect, useRef } from 'react';
import { useNav } from '@/store/nav';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { idleUnits } from '@/store/idle';
import { mapControl } from '@/map/mapControl';
import { z } from '@/config/tokens';

const W = 200, H = 100;
export function Minimap() {
  const on = useNav((s) => s.minimap);
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const loaded = useWorldStore((s) => s.provinces.size);
  useUnitStore((s) => s.rev);
  const cv = useRef<HTMLCanvasElement>(null);
  const box = useRef({ x0: 0, y0: 0, kx: 1, ky: 1 });
  useEffect(() => {
    const c = cv.current; if (!c || !on) return;
    const g = c.getContext('2d'); if (!g) return;
    const provs = [...useWorldStore.getState().provinces.values()].filter((p) => p.centroid);
    if (!provs.length) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of provs) { x0 = Math.min(x0, p.centroid[0]); x1 = Math.max(x1, p.centroid[0]); y0 = Math.min(y0, p.centroid[1]); y1 = Math.max(y1, p.centroid[1]); }
    const kx = (W - 8) / (x1 - x0 || 1), ky = (H - 8) / (y1 - y0 || 1);
    box.current = { x0, y0, kx, ky };
    const at = (p: [number, number]) => [4 + (p[0] - x0) * kx, H - 4 - (p[1] - y0) * ky];
    g.fillStyle = '#a8cad6'; g.fillRect(0, 0, W, H);
    const me = playerActor() ?? '';
    for (const p of provs) {
      if (p.isSea) continue;
      const [x, y] = at(p.centroid);
      g.fillStyle = mapEnemies(controllerOf(p.id), me) ? '#b91c1c' : p.color || '#ccc';
      g.fillRect(x - 1, y - 1, 2.4, 2.4);
    }
    g.fillStyle = '#e8b800';
    const prov = useWorldStore.getState().provinces;
    for (const u of idleUnits(useUnitStore.getState().units, me)) { const c2 = prov.get(u.location)?.centroid; if (c2) { const [x, y] = at(c2); g.fillRect(x - 2, y - 2, 4, 4); g.strokeRect(x - 2, y - 2, 4, 4); } }
  }, [on, day, loaded]);
  if (!on) return null;
  return (
    <canvas ref={cv} width={W} height={H} data-hud data-testid="minimap" title="Minimap (M): click to jump" className="pointer-events-auto absolute bottom-16 left-3 border-th border-th-ink shadow-th-card"
      style={{ zIndex: z.hud, width: W, height: H }}
      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); const b = box.current; mapControl.focus(b.x0 + (e.clientX - r.left - 4) / b.kx, b.y0 + (H - 4 - (e.clientY - r.top)) / b.ky); }} />
  );
}
