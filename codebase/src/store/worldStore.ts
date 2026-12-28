/** Static world data (nations + provinces + cities), loaded once at boot.
 *
 *  "Static" was true until a war could end in an annexation. The GEOMETRY is
 *  still fixed — the same 56,034 provinces, the same coastlines, the same
 *  terrain — but WHO OWNS a province is now a campaign variable, so this store
 *  also carries the one counter that says so.
 *
 *  `sovereigntyRev` is that counter, and it is the contract for every cache in
 *  the simulation that answers a question about ownership: the nation stats,
 *  the AI scheduler's player-province index, the map's palette. Each of them
 *  keys on `provinceCount` AND this. Miss it and the cache is simply wrong
 *  after a peace — a nation whose stats still count provinces it has lost.
 */
import { create } from 'zustand';
import { placesOf } from '@/config/unitNames';
import type { Nation, Province, WorldData } from '@/types';
import type { City } from '@/map/data/mapLoader';
import { NOBODY as NO_COLOUR } from '@/config/countryColours';
import { SPARE_COUNTRIES } from '@/sim/sovereignty';

interface WorldState {
  loaded: boolean;
  nations: Map<string, Nation>;
  provinces: Map<number, Province>;
  cities: City[];
  provinceCount: number;
  /** Bumped whenever any province changes hands. See the header. */
  sovereigntyRev: number;
  /** Province-population sum per nation AS THE WORLD SHIPPED, captured in the
   *  same pass that builds the province map.
   *
   *  `nationStats` takes a nation's population from its own authoritative
   *  figure rather than from its provinces, because the two disagree and the
   *  national figure is the real one. Which means an annexation would move no
   *  people at all and no GDP with them. Comparing today's province sum
   *  against this one gives the shift to apply — and capturing the baseline
   *  HERE, rather than on the first stats build, is what keeps it independent
   *  of when anything else happens to run. */
  basePopulation: Map<string, number>;
  setWorld: (data: WorldData, cities?: City[]) => void;
  /** Put `provinceId` under `nationId`. Called for a whole settlement at once
   *  — `transfer` bumps the revision one time, not once per province. */
  transfer: (provinceIds: Iterable<number>, nationId: string) => void;
  /** Who owned each province when the world was loaded: the borders a new campaign begins with. */
  home: Map<number, string>;
  restoreBorders: () => void;
  /** Give a country its name, colour or flag (one that is founded, or one that flies a new flag). */
  dress: (id: string, as: Partial<Pick<Nation, 'name' | 'color' | 'flag'>>) => void;
}

/** Flags we carry that the map data leaves out. */
/** What people call them, where the map data gives the full name of the state. */
const NAME_OF: Record<string, string> = { USA: 'United States', TZA: 'Tanzania', SRB: 'Serbia', COD: 'DR Congo', COG: 'Congo', FSM: 'Micronesia' };
const FLAG_OF: Record<string, string> = { XKX: 'xk', SOL: 'sol', CYN: 'cyn' };
/** Western Sahara and South Sudan stand in the map data twice, the second time without people: one country each. */
const TWIN: Record<string, string> = { ESH: 'SAH', SSD: 'SDS' };

export const useWorldStore = create<WorldState>((set, get) => ({
  loaded: false,
  nations: new Map(),
  provinces: new Map(),
  cities: [],
  provinceCount: 0,
  sovereigntyRev: 0,
  basePopulation: new Map(),
  home: new Map(),
  setWorld: (data, cities = []) => {
    // places for countries founded during a campaign: the painter of the map counts them in from the start
    if (!data.nations.some((n) => n.id === SPARE_COUNTRIES[0])) data.nations.push(...SPARE_COUNTRIES.map((id): Nation => ({ id, name: '', color: NO_COLOUR, flag: null, data: { population: 0, government: '', creditRating: 'BBB' } })));
    const basePopulation = new Map<string, number>(), colour = new Map(data.nations.map((n) => [n.id, n.color]));
    // in place: the painter of the map holds the same objects
    for (const p of data.provinces) { const one = p.nationId ? TWIN[p.nationId] : undefined; if (one) { p.nationId = one; p.color = colour.get(one) ?? p.color; } }
    for (const p of data.provinces) {
      if (p.isSea || !p.nationId) continue;
      basePopulation.set(p.nationId, (basePopulation.get(p.nationId) ?? 0) + (p.data.population || 0));
    }
    set({
      loaded: true,
      nations: new Map(data.nations.filter((n) => !TWIN[n.id]).map((n) => [n.id, SPARE_COUNTRIES.includes(n.id) ? n : { ...n, name: NAME_OF[n.id] ?? n.name, flag: n.flag || FLAG_OF[n.id] || n.flag }])),
      provinces: new Map(data.provinces.map((p) => [p.id, p])),
      cities,
      provinceCount: data.provinces.length,
      sovereigntyRev: 0,
      basePopulation,
      home: new Map(data.provinces.filter((p) => p.nationId).map((p) => [p.id, p.nationId!])),
    });
    // where a country's own list of names ends, its units are called after its towns (config/unitNames)
    const towns = new Map<string, string[]>();
    for (const p of [...data.provinces].sort((a, b) => (b.data.population ?? 0) - (a.data.population ?? 0) || a.id - b.id)) if (p.nationId && !p.isSea && !p.name.includes(',')) { const l = towns.get(p.nationId); if (!l) towns.set(p.nationId, [p.name]); else if (l.length < 900) l.push(p.name); }
    const none: readonly string[] = []; placesOf.of = (n) => towns.get(n) ?? none; for (const [n, l] of towns) towns.set(n, [...new Set(l)]);
  },

  dress: (id, as) => {
    const n = get().nations.get(id);
    if (!n || Object.entries(as).every(([k, v]) => n[k as 'name'] === v)) return;
    Object.assign(n, as); // in place: the painter of the map holds the same object
    if (as.color) for (const p of get().provinces.values()) if (p.nationId === id) p.color = as.color;
    set((s) => ({ nations: new Map(s.nations), sovereigntyRev: s.sovereigntyRev + 1 }));
  },

  restoreBorders: () => {
    const { provinces, home, transfer } = get(), byOwner = new Map<string, number[]>();
    for (const [pid, owner] of home) if (provinces.get(pid)?.nationId !== owner) byOwner.set(owner, [...(byOwner.get(owner) ?? []), pid]);
    for (const [owner, ids] of byOwner) transfer(ids, owner);
  },

  transfer: (provinceIds, to) => {
    const nationId = TWIN[to] ?? to; // a save from before the two were one
    const { provinces, nations } = get();
    const color = nations.get(nationId)?.color;
    let changed = 0;
    for (const id of provinceIds) {
      const p = provinces.get(id);
      if (!p || p.nationId === nationId) continue;
      // Mutated IN PLACE, deliberately. `setWorld` hands the same Province
      // objects to this map and to the renderer's palette builder, and that
      // shared identity is what lets a conquest recolour 200 districts without
      // rebuilding a byte of the 268 MB of geometry. The revision below is the
      // signal every consumer actually watches; the objects are the storage.
      p.nationId = nationId;
      if (color) p.color = color;
      changed++;
    }
    if (changed > 0) set((s) => ({ sovereigntyRev: s.sovereigntyRev + 1 }));
  },
}));

/** Non-reactive accessors for hot paths (picker, renderer) — avoid hook churn. */
export const getProvince = (id: number) => useWorldStore.getState().provinces.get(id);
export const getNation = (id: string) => useWorldStore.getState().nations.get(id);

/* ---- the nation → provinces index ----------------------------------------
 * Every territorial question starts with "which provinces does this nation
 * hold?", and answering it by walking 56,034 provinces is what the campaign's
 * first game-day already costs. Built once per sovereignty revision, for the
 * whole world at once, because a peace asks about two nations and a check asks
 * about all of them. */
let index: Map<string, number[]> | null = null;
let indexKey = '';

const NOBODY: readonly number[] = Object.freeze([]);
export function provincesOf(nationId: string): readonly number[] {
  const { provinces, provinceCount, sovereigntyRev } = useWorldStore.getState();
  const key = `${provinceCount}:${sovereigntyRev}`;
  if (!index || indexKey !== key) {
    index = new Map();
    provinces.forEach((p) => {
      if (p.isSea || !p.nationId) return;
      const list = index!.get(p.nationId);
      if (list) list.push(p.id);
      else index!.set(p.nationId, [p.id]);
    });
    // everybody is handed the same lists: one who sorted them in place would change who comes first for all the others
    index.forEach((l) => Object.freeze(l));
    indexKey = key;
  }
  return index.get(nationId) ?? NOBODY;
}
