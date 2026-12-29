/** A small map round one place: the land in the colours of who holds it, and how far something reaches from there. */
import { useEffect, useRef } from 'react';
import { KM_PER_UNIT } from '@/config/units';
import { MAP_LIGHT } from '@/config/mapLook';
import { mapControl } from '@/map/mapControl';
import { hasNoGovernment } from '@/sim/sovereignty';
import { landPaint } from '@/lib/color';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useWorldStore } from '@/store/worldStore';

export function ReachMap({ at, km, w = 380, h = 300 }: { at: readonly [number, number]; km: number; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), light = useSettingsStore((s) => s.light);
  useEffect(() => {
    const g = ref.current?.getContext('2d'); if (!g) return;
    const L = MAP_LIGHT[light], r = Math.max(km, 150) / KM_PER_UNIT, k = (Math.min(w, h) / 2 - 12) / r, me = playerActor() ?? '', { provinces, nations } = useWorldStore.getState();
    g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = L.sea; g.fillRect(0, 0, w, h); g.lineJoin = 'round';
    const by = new Map<string, Path2D>(), X = (x: number) => w / 2 + (x - at[0]) * k, Y = (y: number) => h / 2 - (y - at[1]) * k, across = Math.hypot(w, h) / 2 / k + 0.05, names = new Map<string, [number, number, number]>();
    for (const p of provinces.values()) {
      if (p.isSea || !p.centroid || Math.abs(p.centroid[0] - at[0]) > across || Math.abs(p.centroid[1] - at[1]) > across) continue;
      const who = controllerOf(p.id), colour = who === me ? '#d9a23b' : mapEnemies(who, me) ? '#b5402f' : landPaint(p.color || '#cccccc', L.fill), path = by.get(colour) ?? by.set(colour, new Path2D()).get(colour)!;
      for (const loop of mapControl.outline(p.id)) { loop.forEach(([x, y], i) => { if (i) path.lineTo(X(x), Y(y)); else path.moveTo(X(x), Y(y)); }); path.closePath(); }
      const x = X(p.centroid[0]), y = Y(p.centroid[1]); if (x > 0 && y > 0 && x < w && y < h) { const n = names.get(who) ?? names.set(who, [0, 0, 0]).get(who)!; n[0] += x; n[1] += y; n[2]++; }
    }
    for (const [c, path] of by) { g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.8; g.fill(path); g.stroke(path); }
    // beyond its reach the land lies in shade
    g.fillStyle = 'rgba(20,14,8,.45)'; g.beginPath(); g.rect(0, 0, w, h); g.arc(w / 2, h / 2, (km / KM_PER_UNIT) * k, 0, 2 * Math.PI, true); g.fill('evenodd');
    g.strokeStyle = '#231d18'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, (km / KM_PER_UNIT) * k, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = '#c2452f'; g.fillRect(w / 2 - 5, h / 2 - 5, 10, 10); g.strokeRect(w / 2 - 5, h / 2 - 5, 10, 10);
    g.font = '600 13px Inter, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#fff6dc'; g.fillStyle = '#231d18';
    for (const [id, [x, y, n]] of [...names].sort((a, b) => b[1][2] - a[1][2]).slice(0, 6)) { const name = nations.get(id)?.name; if (!name || n < 3 || hasNoGovernment(id)) continue; g.strokeText(name, x / n, y / n + (Math.hypot(x / n - w / 2, y / n - h / 2) < 16 ? 26 : 0)); g.fillText(name, x / n, y / n + (Math.hypot(x / n - w / 2, y / n - h / 2) < 16 ? 26 : 0)); }
  }, [at, km, w, h, light]);
  return <canvas ref={ref} width={w * 2} height={h * 2} style={{ width: w, height: h }} className="reach-map" role="img" aria-label={`It reaches ${Math.round(km).toLocaleString('en-US')} km`} />;
}
