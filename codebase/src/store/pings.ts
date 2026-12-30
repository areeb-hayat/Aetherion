/** Notifications with a place (SPEC 3.8). Most emitters say the province's name in the headline ("Battle for Pune"); this finds it, so every
 *  notice about a place carries `pid` and shows on the map as a ping. Names shared by two provinces are left without a place. */
import { allZones, namesRev, zoneName } from '@/sim/zones';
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

/** Towns and villages by name, those that are not provinces' names too. Names borne by two are left out. */
let towns: Map<string, number | null> | null = null, townsAt = '';
function townNames(): Map<string, number | null> {
  const key = `${useWorldStore.getState().provinces.size}|${namesRev()}`; if (towns && townsAt === key) return towns; towns = new Map(); townsAt = key;
  const lands = new Set([...useWorldStore.getState().nations.values()].map((x) => x.name));
  for (const z of allZones()) { const n = zoneName(z); if (!n || n.length < 4 || names().has(n) || lands.has(n)) continue; const had = towns.get(n); towns.set(n, had === undefined || had === z.p ? z.p : null); }
  return towns;
}
/** A town's name is a town only where the sentence says so: "in Nice", not "Nice". */
const WHERE = new Set(['in', 'at', 'near', 'from', 'of', 'for', 'to', 'over', 'on', 'around', 'under']);
interface Piece { text: string; pid?: number }
/** A text, cut where it names a place: the names carry their province. */
export function piecesOf(text: string): Piece[] {
  const idx = names(), more = townNames(), w = [...text.matchAll(/[^\s.,:;!?()"“”]+/g)], out: Piece[] = []; let from = 0; if (!idx.size) return [{ text }];
  for (let i = 0; i < w.length; i++) for (let len = 3; len >= 1; len--) {
    const last = w[i + len - 1]; if (!last) continue; const a = w[i].index, b = last.index + last[0].length, raw = text.slice(a, b), name = raw.replace(/[’']s$/, ''), pid = idx.get(name) ?? (i > 0 && WHERE.has(w[i - 1][0].toLowerCase()) ? more.get(name) : undefined);
    if (pid) { if (a > from) out.push({ text: text.slice(from, a) }); out.push({ text: name, pid }); from = a + name.length; i += len - 1; break; }
  }
  if (from < text.length) out.push({ text: text.slice(from) }); return out;
}
/** Where a report happened: the place its headline names, else the one its text names, else where the unit it speaks of stands. */
export function placeOf(headline: string, detail = ''): number | undefined {
  for (const t of [headline, detail]) { const p = t && piecesOf(t).find((x) => x.pid !== undefined); if (p) return p.pid; }
  return whereUnit.of(`${headline} ${detail}`);
}
/** The province of a unit a text names (store/needs knows the units; this file is read before them). */
export const whereUnit = { of: (_text: string): number | undefined => undefined };

/** Toast text: at most `n` words (the detail stays in the log). */
export const toastLine = (headline: string, n = 8): string => { const w = headline.split(/\s+/); return w.length <= n ? headline : w.slice(0, n).join(' ') + '…'; };
