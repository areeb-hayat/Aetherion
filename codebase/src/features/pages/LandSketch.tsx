/** A piece of land drawn by its provinces, with what lies around it: the chosen ones in colour. */
import { useEffect, useRef } from 'react';
import { mapControl } from '@/map/mapControl';
import { placesNear } from '@/map/nearby';
import { useWorldStore } from '@/store/worldStore';

export function LandSketch({ pids, w = 340, h = 280, tint = '#c8862a', label }: { pids: readonly number[]; w?: number; h?: number; tint?: string; label: string }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = at.current, k = window.devicePixelRatio || 1, P = useWorldStore.getState().provinces, all = new Set(pids), loops = pids.flatMap((p) => mapControl.outline(p)); if (!c || !loops.length) return;
    c.width = w * k; c.height = h * k; const x = c.getContext('2d')!; x.scale(k, k);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const l of loops) for (const [a, b] of l) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
    const s = Math.min((w * 0.8) / Math.max(1e-4, x1 - x0), (h * 0.8) / Math.max(1e-4, y1 - y0)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, X = (a: number) => w / 2 + (a - mx) * s, Y = (b: number) => h / 2 - (b - my) * s;
    x.fillStyle = '#9fbfc0'; x.fillRect(0, 0, w, h); const own = P.get(pids[0])?.nationId;
    const put = (id: number, fill: string, line: string) => { const path = new Path2D(); for (const l of mapControl.outline(id)) { l.forEach(([a, b], i) => (i ? path.lineTo(X(a), Y(b)) : path.moveTo(X(a), Y(b)))); path.closePath(); } x.fillStyle = fill; x.fill(path); x.strokeStyle = line; x.lineWidth = 1; x.stroke(path); };
    for (const p of placesNear(mx, my, Math.hypot(w, h) / 2 / s + 0.02)) if (!p.isSea && !all.has(p.id)) put(p.id, p.nationId === own ? '#e8dcbc' : '#cfc6ae', '#a89c7f');
    for (const p of pids) put(p, tint, '#231d18');
  }, [pids, w, h, tint]);
  return <canvas ref={at} role="img" aria-label={label} className="border-2 border-th-ink" style={{ width: w, height: h }} />;
}
