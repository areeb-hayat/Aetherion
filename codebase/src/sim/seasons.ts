/** The season of a place (config/seasons): pure sums over latitude, longitude, ground and date. Reads the world only for where things lie. */
import { COLDER, COMFORT, HARVEST, ICE, SNOW, WARMTH } from '@/config/seasons';
import { yearDay } from '@/sim/zoneMove';
import type { TerrainId } from '@/config/terrain';
import { invEqualEarth } from '@/map/data/sphere';
import { useWorldStore } from '@/store/worldStore';

const YEAR = 360, DEG = 180 / Math.PI, TAU = Math.PI * 2, clamp = (v: number) => Math.max(0, Math.min(1, v));
/** The day of the year of the calendar, counted in 360: the seasons keep to the date for as long as the game goes. */
export const dayOf = yearDay;
/** 1 on day `best` of the year, -1 half a year away. */
const wave = (day: number, best: number) => Math.cos(((day - best) / YEAR) * TAU);
const spots = new WeakMap<object, { lat: number; lon: number }>();
/** Latitude and longitude, in degrees, of a point of the flat map. */
export function spotOf(c: readonly [number, number] | readonly number[]): { lat: number; lon: number } {
  let s = spots.get(c); if (!s) { const [lon, lat] = invEqualEarth(c[0], c[1]); spots.set(c, (s = { lat: lat * DEG, lon: lon * DEG })); } return s;
}
/** Degrees at sea level. */
export function warmthAt(lat: number, lon: number, h: number): number {
  const a = Math.abs(lat), W = WARMTH, g = W.gulf, mild = lat > g.south && lat < g.north && lon > g.west && lon < g.east ? 1 : 0;
  return W.equator - W.perLat2 * a * a - W.swing * a * wave(dayOf(h), lat >= 0 ? W.coldest : W.coldest + YEAR / 2) * (mild ? g.calm : 1) + mild * g.more;
}
/** How much of this kind of land lies under snow, 0 to 1, when the plain beside it has this warmth. */
export const snowOn = (t: string, plain: number): number => { const x = clamp((SNOW.from - (plain - (COLDER[t as TerrainId] ?? 0))) / (SNOW.from - SNOW.full)); return x * x * (3 - 2 * x) * (SNOW.dry[t as TerrainId] ?? 1); };
const place = (pid: number) => useWorldStore.getState().provinces.get(pid);
export const warmthOf = (pid: number, h: number): number => { const p = place(pid); if (!p?.centroid) return 20; const s = spotOf(p.centroid); return warmthAt(s.lat, s.lon, h); };
export const snowIn = (pid: number, h: number, t: string = place(pid)?.data.terrain ?? ''): number => (place(pid)?.isSea ? 0 : snowOn(t, warmthOf(pid, h)));

/** Is this piece of sea frozen over? */
export const iceOn = (cell: number, h: number): boolean => { const c = place(cell)?.centroid; if (!c) return false; const s = spotOf(c); return Math.abs(s.lat) > ICE.lat && warmthAt(s.lat, s.lon, h) < ICE.from; };

/* ---- what they call it ------------------------------------------------------------------------------------------------------------------------ */

export type SeasonWord = 'Winter' | 'Spring' | 'Summer' | 'Autumn' | 'Dry season' | 'Rainy season';
/** The rains: summer of the half of the earth a place lies in, down to the equator; the Mediterranean and the like have theirs in winter. */
export function rainy(lat: number, h: number): boolean { const d = dayOf(h), n = lat >= 0 ? d : (d + YEAR / 2) % YEAR; return Math.abs(lat) < 32 ? n >= 150 && n < 285 : n >= 60 && n < 150; }
export function seasonWord(lat: number, h: number): SeasonWord {
  if (Math.abs(lat) < 23.5) return rainy(lat, h) ? 'Rainy season' : 'Dry season';
  const d = (dayOf(h) + (lat >= 0 ? 0 : YEAR / 2) + 30) % YEAR; return d < 90 ? 'Winter' : d < 180 ? 'Spring' : d < 270 ? 'Summer' : 'Autumn';
}

/* ---- a country's fields, fires and fans ------------------------------------------------------------------------------------------------------ */

/** Where a country's people live, from south to north, on average. */
const middles = new Map<string, number>(); let of: unknown = null;
export function latOfNation(nation: string): number {
  const w = useWorldStore.getState(); if (of !== w.provinceCount) { of = w.provinceCount; middles.clear(); }
  let v = middles.get(nation); if (v === undefined) {
    let sum = 0, n = 0; for (const p of w.provinces.values()) if (p.nationId === nation && !p.isSea && p.centroid) { const k = p.data.population || 1; sum += spotOf(p.centroid).lat * k; n += k; }
    middles.set(nation, (v = n ? sum / n : 0));
  }
  return v;
}
const ramp = (a: number, from: number, full: number) => clamp((a - from) / (full - from));
/** What the fields of a country give now, over what they give in the middle of the year: one, summed over the year. */
export const harvestOf = (nation: string, h: number): number => { const lat = latOfNation(nation); return 1 + HARVEST.swing * ramp(Math.abs(lat), HARVEST.from, HARVEST.full) * wave(dayOf(h), lat >= 0 ? HARVEST.best : HARVEST.best + YEAR / 2); };
/** Turns of its harvest that are still to come short before the fields give again, when a campaign opens. */
export function barnsAtStart(nation: string): number { let short = 0, worst = 0; for (let w = 0; w < 52; w++) { short += harvestOf(nation, w * 168) - 1; worst = Math.min(worst, short); } return -worst * HARVEST.barns; }
/** Fuel people burn at home, over the year's middle: more in the cold. */
export const heatingOf = (nation: string, h: number): number => { const lat = latOfNation(nation), W = COMFORT.warm; return 1 + W.swing * ramp(Math.abs(lat), W.from, W.full) * wave(dayOf(h), lat >= 0 ? WARMTH.coldest : WARMTH.coldest + YEAR / 2); };
/** Power towns ask for, over the year's middle: more in the heat. */
export const coolingOf = (nation: string, h: number): number => { const lat = latOfNation(nation), C = COMFORT.cool; return 1 + C.swing * ramp(-Math.abs(lat), -C.from, -C.full) * wave(dayOf(h), lat >= 0 ? C.best : C.best + YEAR / 2); };
