/**
 * Province names, only when the camera is close: zoomed in you lose the sense of where you are, so each province in view is named in
 * quiet type (no chip), and a name gives way to a city's own label, to a panel, and to a name already placed. The province you have
 * picked is always named. Switched off with the "Province names" chip in the Show menu.
 */
import { heldWords } from '@/store/heldWords';
import { isLake, landZones, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useLayers } from './layers';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useWorldStore } from '@/store/worldStore';
import { useLabelStore } from '@/store/labelStore';
import { useUIStore } from '@/store/uiStore';
import { declutter, type Box } from '@/store/lod';
import { MapSheet, Pinned } from '@/map/Pinned';
import { placeAt, placesNear, windowOnMap } from '@/map/nearby';
import { DRAWINGS, LOD } from '@/config/mapArt';
import { mainZone } from '@/store/zonePlace';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { markBoxes, workBoxes } from '@/store/warMap';
import { ON_MAP } from '@/config/mapLook';
import { font, z } from '@/config/tokens';

/** Names appear below this camera altitude and are full strength by the near tier. */
const SHOW_BELOW = LOD.near * 2.2;
const SIZE = 12;

/** Every place names itself, at any height, for as long as the key is held (S13). */
export const useNames = create<{ held: boolean }>(() => ({ held: false }));
/** With the whole world in view the nearest to the middle are enough: no more names than this fit anyway. */
const MOST = 900;
interface Named { dy: number; id: number; name: string; at: [number, number]; x: number; y: number; w: number }

/** Where a province's name stands: its middle, or, where part of it is a lake, the dry zone nearest to the middle. */
const spots = new Map<number, [number, number] | null>();
function nameSpot(pid: number, middle: [number, number]): [number, number] | null {
  let s = spots.get(pid);
  if (s === undefined) {
    const all = zonesOf(pid);
    s = middle;
    const off = (q: { c: readonly number[] }) => Math.hypot(q.c[0] - middle[0], q.c[1] - middle[1]);
    if (all.some(isLake)) s = (landZones(pid).reduce<Zone | null>((a, b) => (a && off(a) <= off(b) ? a : b), null)?.c as [number, number] | undefined) ?? null;
    if (all.length) spots.set(pid, s);
  }
  return s;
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
      if (now - last.current < 240) return;
      last.current = now;
      if (mapControl.altitude() < SHOW_BELOW) setTick((n) => (n + 1) % 1e6);
    });
  }, [on]);

  const held = useNames((s) => s.held), alt = mapControl.altitude();
  if (!held && (!on || alt >= SHOW_BELOW)) return null;
  const shade = Math.min(1, (SHOW_BELOW - alt) / (SHOW_BELOW - LOD.near)), alpha = held ? 1 : shade < 0.4 ? 0 : shade; // half faded in it is a smudge

  const W = window.innerWidth, H = window.innerHeight;
  const out = { x: 0, y: 0 };
  const seen: Named[] = [];
  const win = windowOnMap();
  if (!win) return null;
  for (const q of placesNear(win.x, win.y, win.reach)) {
    const spot = nameSpot(q.id, q.centroid as [number, number]);
    if (!q.name || !spot || !mapControl.project(spot[0], spot[1], out) || out.x < 20 || out.x > W - 20 || out.y < 60 || out.y > H - 20) continue;
    seen.push({ dy: 0, id: q.id, name: q.name, at: spot, x: out.x, y: out.y, w: q.name.length * SIZE * 0.6 + 8 });
  }
  const here = placeAt(win.x, win.y, 0.2); // the place under the middle of the screen, named even when it is bigger than the screen

  const panels = Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
  const cities: Box[] = labels.map((l) => { const w = l.name.length * 7.4 + 16; return { x: l.side === 'right' ? l.x + w / 2 : l.side === 'left' ? l.x - w / 2 : l.x, y: l.y, w, h: l.side === 'right' || l.side === 'left' ? 18 : 46 }; });
  if (seen.length > MOST) { const d = (n: Named) => (n.x - W / 2) ** 2 + (n.y - H / 2) ** 2; seen.sort((p, q) => d(p) - d(q)); seen.length = MOST; }
  // a name stands clear of the units and of what is drawn on the ground: under it, or over it
  const taken = [...markBoxes, ...workBoxes], clear = (n: Named, dy: number) => !taken.some((b) => n.x + n.w / 2 > b.l && n.x - n.w / 2 < b.r && n.y + dy + 8 > b.t && n.y + dy - 8 < b.b);
  // a province called after its city is named by the city: the same word twice, side by side, says nothing
  const byCity = (n: Named) => n.id !== picked && labels.some((l) => l.name === n.name && Math.abs(l.x - n.x) < 300 && Math.abs(l.y - n.y) < 300);
  const boxes = seen
    .filter((n) => !byCity(n))
    .filter((n) => { const dy = [0, 28, -28, 46, -46].find((d) => clear(n, d)); if (dy === undefined) return false; n.y += dy; n.dy = dy; return true; })
    .filter((n) => !panels.some((r) => n.x + n.w / 2 >= r.left - 2 && n.x - n.w / 2 <= r.right + 2 && n.y >= r.top - 8 && n.y <= r.bottom + 8))
    .map((n) => ({ n, x: n.x, y: n.y, w: n.w, h: SIZE + 4, priority: n.id === picked ? 0 : 1 }));
  const shown = declutter(boxes, cities).map((b) => b.n);

  // the zone that takes the whole province wears a small star: in the place we picked, and wherever an enemy holds the ground
  const me = playerActor() ?? '';
  const stars = alt < DRAWINGS.zones ? [...placesNear(win.x, win.y, win.reach)].filter((p) => (p.id === picked || mapEnemies(me, controllerOf(p.id) ?? '')) && landZones(p.id).length > 1).flatMap((p) => { const c = zoneById(mainZone(p.id))?.c as [number, number] | undefined; return c && mapControl.project(c[0], c[1], out) && !markBoxes.some((b) => out.x > b.l - 7 && out.x < b.r + 7 && out.y > b.t - 7 && out.y < b.b + 7) ? [{ id: p.id, at: c }] : []; }) : [];
  const whose = here ? heldWords(here.id) : null, country = here ? whose?.text ?? useWorldStore.getState().nations.get(here.nationId)?.name : '';
  return (
    <>
      {here && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 border border-th-hair bg-th-panel px-2 py-1 shadow-th-card" style={{ zIndex: z.mapLabels + 1, top: 152, fontFamily: font.sans, fontSize: 12, fontWeight: 800, color: 'var(--th-ink)', letterSpacing: '0.03em' }} data-testid="province-here">
          {here.name}{country ? <span style={{ fontWeight: 600, color: whose?.lost ? 'var(--th-war)' : undefined }}> · {country}</span> : null}
        </div>
      )}
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels - 1 }} data-testid="province-names">
      <MapSheet>{shown.map((n) => (
        <Pinned
          key={n.id}
          at={n.at}
          dy={n.dy}
          tail=" translate(-50%,-50%)"
          style={{
            fontFamily: font.sans, fontSize: SIZE, fontWeight: n.id === picked ? 600 : 500,
            letterSpacing: '0.02em', color: ON_MAP.text, opacity: Math.round(alpha * 10) / 10 * (n.id === picked ? 1 : 0.8), whiteSpace: 'nowrap', lineHeight: 1,
            textShadow: ON_MAP.halo,
          }}
        >
          {n.name}
        </Pinned>
      ))}
        {stars.map((x) => <Pinned key={`s${x.id}`} at={x.at} tail=" translate(-50%,-50%)"><svg viewBox="-8 -8 16 16" width={14} height={14} data-testid="main-zone" aria-hidden className="block"><path d="M0-7 2-2.2 7-2 3.2 1.4 4.4 6.4 0 3.6-4.4 6.4-3.2 1.4-7-2-2-2.2Z" fill={ON_MAP.text} stroke={ON_MAP.edge} strokeWidth={1.4} /></svg></Pinned>)}</MapSheet>
    </div>
    </>
  );
}
