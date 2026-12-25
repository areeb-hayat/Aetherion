/** Photographs for the papers: the places a paper speaks of, taken on our own map. While a paper covers the screen the map's camera goes to each of them, takes the picture and comes back. A picture is kept
 *  for the turn it was taken in: the next turn the place may look different. */
import { create } from 'zustand';
import { mapControl } from '@/map/mapControl';
import { capitalProvinceOf } from '@/sim/territory';
import { useSettingsStore } from '@/store/settingsStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export interface Photo { pid: number; /** A whole country, from high up, in place of the one spot. */ land?: string; /** Taken from this high, in globe radii, for what lies around it. */ alt?: number; /** What is written under it. */ name: string; under?: string }
/** Dots of a print: twice what it measures on the largest screens is not needed, the map is soft by nature. */
export const PRINT = { w: 760, h: 507 };
/** How high the camera stands for a photograph, in globe radii: close enough to see the streets and the works. */
const ALT = 0.0135, KEEP = 24;

export const usePhotos = create<{ got: Record<string, string> }>(() => ({ got: {} }));
export const photoKey = (p: Photo) => `${p.land ?? p.pid}:${p.alt ?? ''}:${Math.floor(useSimStore.getState().gameHours / 168)}:${useSettingsStore.getState().light}`;

/** A place by its number, with the country it lies in. */
export function photoOf(pid: number | null | undefined): Photo | null {
  const w = useWorldStore.getState(), p = pid === null || pid === undefined ? undefined : w.provinces.get(pid);
  return p?.centroid ? { pid: p.id, name: p.name, under: w.nations.get(p.nationId)?.name } : null;
}
/** The capital of a country, said as such. */
export function capitalPhoto(nation: string): Photo | null {
  const p = photoOf(capitalProvinceOf(nation)), name = useWorldStore.getState().nations.get(nation)?.name;
  // the city's own name, not that of the district it lies in: Naypyidaw, not Oke Ta Ra
  const city = p && useWorldStore.getState().cities.find((c) => c.cap && c.province === p.pid)?.name;
  return p && { ...p, name: city ?? p.name, under: name ? `The capital of ${name}` : p.under };
}

/** The same place from higher up, with what lies around it. */
export const aroundPhoto = (p: Photo): Photo => ({ ...p, name: `Around ${p.name}`, under: undefined, alt: 0.042 });
/** A country seen whole: where its people live, from as high as it takes. */
export function landPhoto(nation: string): Photo | null {
  const pid = capitalProvinceOf(nation), name = useWorldStore.getState().nations.get(nation)?.name;
  return pid === null || pid === undefined || !name ? null : { pid, land: nation, name, under: 'From above' };
}
function whole(nation: string): { x: number; y: number; alt: number } {
  const w = useWorldStore.getState(), at = provincesOf(nation).flatMap((p) => { const q = w.provinces.get(p); return q && !q.isSea && q.centroid ? [q.centroid] : []; });
  // the few far ones (islands across an ocean) do not widen the picture
  const span = (k: 0 | 1) => { const v = at.map((c) => c[k]).sort((a, b) => a - b), n = Math.floor(v.length * 0.02); return [v[n], v[v.length - 1 - n]]; }, [x0, x1] = span(0), [y0, y1] = span(1);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, alt: Math.min(1.4, Math.max(0.09, Math.max((x1 - x0) / 1.4, y1 - y0) * 1.7)) };
}

let turn = 0;
/** Takes those that are not there yet. The answer stops it (the paper was put away): the camera is back before the map is seen again. */
export function takePhotos(list: readonly Photo[]): () => void {
  const mine = ++turn, want = list.filter((p) => !usePhotos.getState().got[photoKey(p)]); let over = false;
  const run = async () => {
    const at = want.flatMap((p) => { const c = useWorldStore.getState().provinces.get(p.pid)?.centroid; return p.land ? [{ p, ...whole(p.land) }] : c ? [{ p, x: c[0], y: c[1], alt: p.alt ?? ALT }] : []; });
    if (!at.length || over || mine !== turn) return;
    // a photograph shows the land as it is, whatever the map is coloured by just now
    const ui = useUIStore.getState(), was = ui.activeOverlay; if (was !== 'sovereignty') ui.setOverlay('sovereignty');
    try { await mapControl.photograph(at, PRINT.w, PRINT.h, (i, url) => {
      const all = Object.entries(usePhotos.getState().got).slice(-(KEEP - 1)); usePhotos.setState({ got: { ...Object.fromEntries(all), [photoKey(at[i].p)]: url } });
    }, () => over || mine !== turn); } finally { if (was !== 'sovereignty' && useUIStore.getState().activeOverlay === 'sovereignty') useUIStore.getState().setOverlay(was); }
  };
  // the paper comes in first; the camera moves once nothing else does
  const wait = window.setTimeout(() => void run(), want.length ? 620 : 0);
  return () => { over = true; window.clearTimeout(wait); };
}
