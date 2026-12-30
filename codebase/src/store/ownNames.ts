/**
 * New names for cities on our land (docs/SPEC_REALISM.md 8). The names given are kept in store/marks; here is what they do: the city, its province when that is
 * named after it, and the stretch of river there are called so on the map, in news and in letters. A city that is lost keeps the name until its new owner changes
 * it: a country that has its own city back calls it by the old name again.
 */
import { setGivenNames, zoneById, zoneName, zonesOf } from '@/sim/zones';
import { gameDate } from '@/lib/format';
import type { City } from '@/map/data/mapLoader';
import { waterNameOf, waterZoneOf } from '@/sim/waterZones';
import { playerActor } from '@/store/diplomacyStore';
import { useMarks } from '@/store/marks';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const W = () => useWorldStore.getState();
/** The names of the maps, of whatever bears another one now. */
const cityWas = new Map<City, string>(), placeWas = new Map<number, string>();
let zonesNamed = false;
const oldName = (c: City) => cityWas.get(c) ?? c.name, keyOf = (c: City) => `${c.province}:${oldName(c)}`;
export const CITY_NAME_LENGTH = 24;

let byPlace: { of: readonly City[]; at: Map<number, City[]> } | null = null;
/** The towns of a province, the largest first. */
export function citiesIn(pid: number): readonly City[] {
  const all = W().cities;
  if (byPlace?.of !== all) { const at = new Map<number, City[]>(); for (const c of all) at.set(c.province, [...(at.get(c.province) ?? []), c]); for (const l of at.values()) l.sort((a, b) => b.pop - a.pop); byPlace = { of: all, at }; }
  return byPlace.at.get(pid) ?? [];
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** What is left of a name when spelling is not held against it: "El Mansura" and "Al Mansurah" are one town. */
const bones = (s: string) => plain(s).replace(/^(al|el|as|ash|ad|at|an|ar)[- ]/, '').replace(/[aeiou'’\- ]/g, '').replace(/h$/, '');
/** The province's name with the new name in place of the city's, or null when it is not named after the city. */
function follow(place: string, city: string, now: string): string | null {
  const [head, ...rest] = place.split(/(?=, )|(?= (?:North|South|East|West|Northeast|Northwest|Southeast|Southwest)$)/);
  return plain(head) === plain(city) || (bones(head).length >= 3 && bones(head) === bones(city)) ? [now, ...rest].join('') : null;
}

/** Put every name where it belongs: the old ones back, the given ones on. */
export function applyNames(): void {
  const { cities: given, zones } = useMarks.getState(), w = W(), byZone = new Map(Object.entries(zones).map(([z, n]): [number, string] => [Number(z), n]));
  if (!w.loaded || (!Object.keys(given).length && !cityWas.size && !byZone.size && !zonesNamed)) return;
  for (const [c, name] of cityWas) c.name = name;
  for (const [pid, name] of placeWas) { const p = w.provinces.get(pid); if (p) p.name = name; }
  const touched = new Set(placeWas.keys()); cityWas.clear(); placeWas.clear();
  for (const [key, name] of Object.entries(given)) {
    const pid = Number(key.slice(0, key.indexOf(':'))), city = citiesIn(pid).find((c) => c.name === key.slice(key.indexOf(':') + 1)), p = w.provinces.get(pid);
    if (!city || !p) continue;
    const place = follow(p.name, city.name, name);
    const zone = zonesOf(pid).find((z) => z.n === city.name); if (zone) byZone.set(zone.id, name);
    cityWas.set(city, city.name); city.name = name;
    if (place) { placeWas.set(pid, p.name); p.name = place; touched.add(pid); }
  }
  setGivenNames(byZone); zonesNamed = byZone.size > 0;
  for (const pid of touched) { const z = waterZoneOf(pid), river = z === undefined ? undefined : w.provinces.get(z); if (river) river.name = waterNameOf(z!, w.provinces.get(pid)!.name); }
  useWorldStore.setState((s) => ({ sovereigntyRev: s.sovereigntyRev + 1 }));
}
useMarks.subscribe((s, was) => { if (s.cities !== was.cities || s.zones !== was.zones) applyNames(); });
useWorldStore.subscribe((s, was) => { if (s.loaded && !was.loaded) queueMicrotask(applyNames); });

const say = (headline: string, detail: string, pid: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'GLOBAL', severity: 'INFO', headline, detail, pid });

export function renameCity(city: City, name: string): { ok: boolean; reason?: string } {
  const me = playerActor(), clean = name.replace(/\s+/g, ' ').trim().slice(0, CITY_NAME_LENGTH), old = oldName(city), before = city.name, p = W().provinces.get(city.province);
  if (!me || p?.nationId !== me || controllerOf(city.province) !== me) return { ok: false, reason: 'Only a city on land that is ours' };
  if (clean === before) return { ok: true };
  if (clean && clean !== old && W().cities.some((c) => c !== city && W().provinces.get(c.province)?.nationId === me && plain(c.name) === plain(clean))) return { ok: false, reason: 'We have a city of that name' };
  const key = keyOf(city);
  useMarks.setState((s) => { const cities = { ...s.cities }; if (!clean || clean === old) delete cities[key]; else cities[key] = clean; return { cities }; });
  say(`${before} is now ${city.name}`, city.name === old ? 'The city has its old name again.' : `The maps, the road signs and the letters say ${city.name}.`, city.province);
  return { ok: true };
}

/** A place gets a new name from whoever holds it: its city, or the zone itself where the maps know none (store/raze). */
export function nameZone(zone: number, name: string, tell = false): void {
  const z = zoneById(zone), clean = name.replace(/\s+/g, ' ').trim().slice(0, CITY_NAME_LENGTH); if (!z || !clean) return;
  const city = z.n ? citiesIn(z.p).find((c) => oldName(c) === z.n) : undefined, before = zoneName(z);
  if (city) { const key = keyOf(city); useMarks.setState((s) => ({ cities: { ...s.cities, [key]: clean } })); } else useMarks.setState((s) => ({ zones: { ...s.zones, [zone]: clean } }));
  if (tell && before && before !== clean) say(`${before} is now ${clean}`, `${W().nations.get(W().provinces.get(z.p)?.nationId ?? '')?.name ?? 'Its new owner'} has given it a name of its own.`, z.p);
}

/** Once a turn: a country that has its own city back drops the name we gave it. */
export function namesTurn(): void {
  const given = useMarks.getState().cities, me = playerActor(), back: string[] = [];
  for (const key of Object.keys(given)) { const pid = Number(key.slice(0, key.indexOf(':'))), p = W().provinces.get(pid); if (p?.nationId && p.nationId !== me && W().home.get(pid) === p.nationId && controllerOf(pid) === p.nationId) back.push(key); }
  if (!back.length) return;
  const said = back.map((k) => ({ pid: Number(k.slice(0, k.indexOf(':'))), old: k.slice(k.indexOf(':') + 1), had: given[k] }));
  useMarks.setState((s) => { const cities = { ...s.cities }; for (const k of back) delete cities[k]; return { cities }; });
  for (const x of said) say(`${x.had} is ${x.old} again`, `${W().nations.get(W().provinces.get(x.pid)!.nationId!)?.name ?? 'Its owner'} has given the city its old name back.`, x.pid);
}
