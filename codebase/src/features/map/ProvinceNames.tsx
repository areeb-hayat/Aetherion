/**
 * Province names, only when the camera is close: zoomed in you lose the sense of where you are, so each province in view is named in
 * quiet type (no chip), and a name gives way to a city's own label, to a panel, and to a name already placed. The province you have
 * picked is always named. Switched off with the "Province names" chip in the Show menu.
 */
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useLayers } from './layers';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useWorldStore } from '@/store/worldStore';
import { useLabelStore } from '@/store/labelStore';
import { useUIStore } from '@/store/uiStore';
import { declutter, type Box } from '@/store/lod';
import { equalEarth } from '@/map/data/sphere';
import { LOD } from '@/config/mapArt';
import { font, z } from '@/config/tokens';

/** Names appear below this camera altitude and are full strength by the near tier. */
const SHOW_BELOW = LOD.near * 2.2;
const CELL = 0.1; // map units: provinces are bucketed so only those near the screen are projected
const SIZE = 12;

/** Every place names itself, at any height, for as long as the key is held (S13). */
export const useNames = create<{ held: boolean }>(() => ({ held: false }));
/** With the whole world in view the nearest to the middle are enough: no more names than this fit anyway. */
const MOST = 900;
interface Named { id: number; name: string; x: number; y: number; w: number }
interface Cell { id: number; name: string; nation: string; x: number; y: number }
let buckets: Map<string, Cell[]> | null = null;
let builtFor = -1;

function bucketsOf() {
  const w = useWorldStore.getState();
  if (buckets && builtFor === w.provinces.size) return buckets;
  buckets = new Map();
  for (const p of w.provinces.values()) {
    if (p.isSea || !p.centroid || !p.name) continue;
    const k = `${Math.floor(p.centroid[0] / CELL)}|${Math.floor(p.centroid[1] / CELL)}`;
    const list = buckets.get(k) ?? [];
    list.push({ id: p.id, name: p.name, nation: p.nationId, x: p.centroid[0], y: p.centroid[1] });
    buckets.set(k, list);
  }
  builtFor = w.provinces.size;
  return buckets;
}

export function ProvinceNames() {
  const on = useLayers((s) => s.names);
  const picked = useUIStore((s) => s.selectedProvinceId);
  const labels = useLabelStore((s) => s.labels);
  const [, setTick] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    if (!on) return;
    return onMapFrame(() => {
      const now = performance.now();
      if (now - last.current < 160) return;
      last.current = now;
      if (mapControl.altitude() < SHOW_BELOW) setTick((n) => (n + 1) % 1e6);
    });
  }, [on]);

  const held = useNames((s) => s.held), alt = mapControl.altitude();
  if (!held && (!on || alt >= SHOW_BELOW)) return null;
  const alpha = held ? 1 : Math.min(1, (SHOW_BELOW - alt) / (SHOW_BELOW - LOD.near));

  const W = window.innerWidth, H = window.innerHeight;
  const out = { x: 0, y: 0 };
  const seen: Named[] = [];
  let under: Cell | null = null, underD = Infinity; // the province under the middle of the screen, named even when it is bigger than the screen
  const view = mapControl.view();
  if (!view) return null;
  // which buckets could be on screen: how many pixels a map unit is here, and so how far from the middle the window reaches
  const [mx, my] = equalEarth(view.lng, Math.max(-1.45, Math.min(1.45, view.lat)));
  const a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  if (!mapControl.project(mx, my, a) || !mapControl.project(mx + 0.01, my, b)) return null;
  const perUnit = Math.hypot(b.x - a.x, b.y - a.y) / 0.01 || 1;
  const reach = (Math.max(W, H) / 2 / perUnit) * 1.25 + CELL;
  const all = bucketsOf();
  for (let bx = Math.floor((mx - reach) / CELL); bx <= Math.floor((mx + reach) / CELL); bx++) {
    for (let by = Math.floor((my - reach) / CELL); by <= Math.floor((my + reach) / CELL); by++) {
      const list = all.get(`${bx}|${by}`);
      if (!list) continue;
      for (const p of list) {
        const d = (p.x - mx) ** 2 + (p.y - my) ** 2;
        if (d < underD) { underD = d; under = p; }
        if (!mapControl.project(p.x, p.y, out)) continue;
        if (out.x < 20 || out.x > W - 20 || out.y < 70 || out.y > H - 20) continue;
        seen.push({ id: p.id, name: p.name, x: out.x, y: out.y, w: p.name.length * SIZE * 0.6 + 8 });
      }
    }
  }

  const panels = Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
  const cities: Box[] = labels.map((l) => ({ x: l.x, y: l.y - 8, w: l.name.length * 10 * 0.62 + 12, h: 18 }));
  if (seen.length > MOST) { const d = (n: Named) => (n.x - W / 2) ** 2 + (n.y - H / 2) ** 2; seen.sort((p, q) => d(p) - d(q)); seen.length = MOST; }
  const boxes = seen
    .filter((n) => !panels.some((r) => n.x + n.w / 2 >= r.left - 2 && n.x - n.w / 2 <= r.right + 2 && n.y >= r.top - 8 && n.y <= r.bottom + 8))
    .map((n) => ({ n, x: n.x, y: n.y, w: n.w, h: SIZE + 4, priority: n.id === picked ? 0 : 1 }));
  const shown = declutter(boxes, cities).map((b) => b.n);

  const here = under as Cell | null;
  const country = here ? useWorldStore.getState().nations.get(here.nation)?.name : '';
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels - 1 }} data-testid="province-names">
      {here && (
        <div className="absolute left-1/2 -translate-x-1/2 border-th border-th-ink bg-th-panel px-2 py-0.5 shadow-th-card" style={{ top: 152, fontFamily: font.sans, fontSize: 12, fontWeight: 800, color: 'var(--th-ink)', letterSpacing: '0.03em' }} data-testid="province-here">
          {here.name}{country ? <span style={{ fontWeight: 600 }}> · {country}</span> : null}
        </div>
      )}
      {shown.map((n) => (
        <span
          key={n.id}
          className="absolute"
          style={{
            left: n.x, top: n.y, transform: 'translate(-50%, -50%)', fontFamily: font.sans, fontSize: SIZE, fontWeight: n.id === picked ? 800 : 600,
            letterSpacing: '0.04em', color: 'var(--th-ink)', opacity: alpha * (n.id === picked ? 1 : 0.8), whiteSpace: 'nowrap', lineHeight: 1,
            textShadow: '-1px -1px 0 var(--th-panel), 1px -1px 0 var(--th-panel), -1px 1px 0 var(--th-panel), 1px 1px 0 var(--th-panel)',
          }}
        >
          {n.name}
        </span>
      ))}
    </div>
  );
}
