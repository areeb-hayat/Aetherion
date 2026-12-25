/** Notifications with a place (SPEC 3.8). Most emitters say the province's name in the headline ("Battle for Pune"); this finds it, so every
 *  notice about a place carries `pid` and shows on the map as a ping. Names shared by two provinces are left without a place. */
import { useWorldStore } from '@/store/worldStore';

let index: Map<string, number | null> | null = null;
let built = 0;
function names(): Map<string, number | null> {
  const n = useWorldStore.getState().provinces.size;
  if (index && built === n) return index;
  index = new Map(); built = n;
  // a country's name means the country: there is a town called China in Mexico
  const lands = new Map([...useWorldStore.getState().nations.values()].map((x) => [x.name, x.id]));
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea || !p.name || p.name.length < 4 || (lands.has(p.name) && lands.get(p.name) !== p.nationId)) continue;
    index.set(p.name, index.has(p.name) ? null : p.id);
  }
  return index;
}

/** Every province a text names, in the order it names them, `most` at most. */
export function placesIn(text: string, most = 3): number[] {
  const idx = names(), out: number[] = []; if (!idx.size) return out;
  const w = text.replace(/[.,:;!?()]/g, '').split(/\s+/);
  for (let i = 0; i < w.length && out.length < most; i++) for (let len = 3; len >= 1; len--) {
    const pid = i + len <= w.length ? idx.get(w.slice(i, i + len).join(' ')) : undefined;
    if (pid) { if (!out.includes(pid)) out.push(pid); i += len - 1; break; }
  }
  return out;
}

/** The province a headline is about, if it names exactly one. */
export function placeOf(headline: string): number | undefined {
  const idx = names();
  if (!idx.size) return undefined;
  const w = headline.replace(/[.,:;!?()]/g, '').split(/\s+/);
  for (let len = 3; len >= 1; len--) for (let i = 0; i + len <= w.length; i++) {
    const pid = idx.get(w.slice(i, i + len).join(' '));
    if (pid) return pid;
  }
  return undefined;
}

/** Toast text: at most `n` words (the detail stays in the log). */
export const toastLine = (headline: string, n = 8): string => { const w = headline.split(/\s+/); return w.length <= n ? headline : w.slice(0, n).join(' ') + '…'; };
