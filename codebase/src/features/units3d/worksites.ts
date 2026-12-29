/** What stands in a province and on which of its zones: read by the paper drawings (WorksLayer) and by the living map (features/living/world/stands). */
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { developmentsAt, freeZone, type DevelopmentView } from '@/store/buildings';
import { useRiverPorts, naturalTier } from '@/store/riverPorts';
import { basesIn } from '@/store/worldBases';
import { baseZones } from '@/store/baseZones';
import { depositsOf } from '@/store/deposits';
import { groundOf } from '@/sim/terrain';
import { isLake, zoneById, zonesOf, type Zone } from '@/sim/zones';
import { allowed } from '@/config/buildings';
import { LAKES } from '@/config/zones';
import type { Province } from '@/types';
import { LOOKS_LIKE } from '@/config/ores';
import { NAMED } from '@/features/living/siteNames';
import { MORE } from './more';
import { CIVIC } from './civic';
import { WORK } from './works';

const BASE_ART = { ACADEMY: 'Barracks', AIR_BASE: 'Airfield', NAVAL_YARD: 'Naval base' } as const;
/** Developments that are part of the city itself: no drawing of their own. */
const CITY_KINDS = ['City district', 'City skyline'];
const EXTRA = new Set([...MORE, ...CIVIC].map((a) => a.name));
const SLOT_SITE: Record<string, string> = { industry: 'Industry', port: 'Port', airfield: 'Airfield', fortification: 'Fortification', special: 'City district', infrastructure: 'Rail hub' };


export interface Site { kind: string; zone: Zone | null }

const stageOf = (d: DevelopmentView) => (d.state === 'pillaged' ? '|X' : d.state === 'repairing' ? '|R' : d.state === 'building' ? (d.progress < 0.4 ? '|1' : '|2') : '');
/** Low tiers of these are not worth a drawing of their own. */
const SHOW_FROM: Record<string, number> = { Industry: 2, 'Rail hub': 3 };
// drawn from the catalogue's nearest picture (features/paper/paper PlaceArt)
const drawable = (name: string) => WORK.has(name) || EXTRA.has(name) || name === 'Ammunition factory' || name in NAMED || name in LOOKS_LIKE;

/** What to draw in a province and on which zone: one thing per zone. `all`: also what a unit standing there hides. */
export function sitesOf(p: Province, all = false): Site[] {
  const lv = useEconomyStore.getState().levels(p.id);
  const now = useSimStore.getState().gameHours;
  const terrain = groundOf(p.id).terrain;
  const out: Site[] = [];
  const taken = new Set<number>();
  const add = (kind: string, zone: Zone | null) => {
    const name = kind.split('|')[0];
    // without a zone file the province is one place and the ground is the province's
    const free = zone ?? (zonesOf(p.id).length ? zonesOf(p.id).filter((z) => !taken.has(z.id)).find((z) => (isLake(z) ? LAKES.builds.includes(name) : allowed(name, z.t))) ?? null : null);
    if (!drawable(name) || (zonesOf(p.id).length ? !free : !allowed(name, terrain))) return;
    if (free) taken.add(free.id);
    const look = free && isLake(free) ? LAKES.looks[name] : undefined; // a rig stands on the water, not a field
    out.push({ kind: look && drawable(look) ? kind.replace(name, look) : kind, zone: free });
  };
  const devs = developmentsAt(p.id);
  for (const d of devs) if (d.zone !== null) taken.add(d.zone);
  // what is being built comes first, at the stage it has reached
  for (const j of useEconomyStore.getState().projects.filter((q) => q.provinceId === p.id)) {
    const name = SLOT_SITE[j.slotId];
    if (name && !CITY_KINDS.includes(name)) add(`${name}|${(now - j.startedAt) / (j.completesAt - j.startedAt) < 0.4 ? 1 : 2}`, devs.find((d) => d.kind === name)?.zone != null ? zoneById(devs.find((d) => d.kind === name)!.zone!) ?? null : freeZone(name, p.id).zone);
  }
  // a military base being built shows on its zone, like any development, at the stage it has reached
  const bu = useUnitStore.getState();
  if (bu.building[p.id] !== undefined) {
    const kind = bu.makes[p.id] ?? 'ACADEMY';
    const zone = (bu.baseAt[p.id] !== undefined ? zoneById(bu.baseAt[p.id]) : undefined) ?? zonesOf(p.id).find((z) => !taken.has(z.id)) ?? null;
    add(`${BASE_ART[kind]}|${bu.building[p.id] - now > 14 * 24 ? 1 : 2}`, zone);
  }
  // air defence and bunkers share their zone: the building there comes first, they stand small beside it
  for (const d of [...devs].sort((a, b) => Number(!!a.level) - Number(!!b.level))) {
    if (CITY_KINDS.includes(d.kind) && d.state !== 'building') continue; // the province's one cluster shows these
    if ((d.hiddenBy && !all) || (d.code === null && d.state === 'intact' && (slotTier(lv, d.kind) < (SHOW_FROM[d.kind] ?? 1) || out.some((s) => s.kind.startsWith(d.kind))))) continue;
    add(`${d.kind}${stageOf(d)}`, d.zone === null ? null : zoneById(d.zone) ?? null);
  }
  if (useRiverPorts.getState().built[p.id] || naturalTier(p.id)) add('River port', zoneById(useRiverPorts.getState().built[p.id]?.zone ?? -1) ?? zonesOf(p.id).find((z) => z.g.includes('river') && !taken.has(z.id)) ?? null);
  // the military bases, each on its own zone (click it to recruit); an airfield already drawn there is not drawn twice
  for (const b of baseZones(p.id, basesIn(p.id))) if (!out.some((s) => s.zone?.id === b.zone)) { taken.delete(b.zone); add(BASE_ART[b.kind], zoneById(b.zone) ?? null); }
  // raw resources lie on their own zones, and show there until something stands on them
  for (const d of depositsOf(p.id)) if (!taken.has(d.zone) && !out.some((s) => s.zone?.id === d.zone)) out.push({ kind: `RAW|${d.res}`, zone: zoneById(d.zone) ?? null });
  return out;
}

const slotTier = (lv: ReturnType<ReturnType<typeof useEconomyStore.getState>['levels']>, kind: string): number => {
  const slot = Object.entries(SLOT_SITE).find(([, v]) => v === kind)?.[0];
  return slot ? lv[slot as keyof typeof lv] : 0;
};

