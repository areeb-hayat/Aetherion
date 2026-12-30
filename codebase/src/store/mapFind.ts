/** FIND ON THE MAP (owner, 2026-12-27: "a filters menu that shows me all and i can tick untick"): every kind of raw ground, works, base and defence, ticked on or off, for our country, our enemies or the whole world. The places light up as they do for a good. */
import { create } from 'zustand';
import { BUILDING_BY_CODE } from '@/config/buildings';
import type { InstallationKind } from '@/config/installations';
import { landmarksIn } from '@/config/landmarks';
import { zoneProvince } from '@/config/zones';
import { damPlaces } from '@/sim/dams';
import { useDams } from '@/store/damState';
import { supplyWays } from '@/store/supplyLines';
import { RESOURCES } from '@/config/resources';
import { depositsOf, worksFor } from '@/store/deposits';
import { mapEnemies, controllerOf, useUnitStore } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { groundHurt } from '@/store/groundHurt';
import { sitesCoded, useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import type { PaintedName } from '@/ui/icons/Painted';

export interface FindItem { id: string; label: string; /** A raw resource's own sign, or a painted one. */ raw?: string; icon?: PaintedName; codes?: readonly string[]; base?: InstallationKind; special?: 'hurt' | 'landmark' | 'dam' | 'supply' }
export const FIND_GROUPS: readonly { name: string; items: readonly FindItem[] }[] = [
  { name: 'Fuel and power', items: [...RESOURCES.filter((r) => r.category === 'FUEL').map((r) => ({ id: r.id, label: r.name, raw: r.id })), { id: 'dams', label: 'Dams, and places for them', icon: 'b_PWR05', special: 'dam' }, { id: 'power', label: 'Power stations', icon: 'b_PWR01', codes: ['PWR-07', 'PWR-01', 'PWR-02', 'PWR-03', 'PWR-04', 'PWR-05', 'SEA-02', 'NXT-01'] }, { id: 'refinery', label: 'Refineries', icon: 'b_PWR06', codes: ['PWR-06'] }] },
  { name: 'Food and crops', items: RESOURCES.filter((r) => r.category === 'AGRICULTURE').map((r) => ({ id: r.id, label: r.name, raw: r.id })) },
  { name: 'Metals and wood', items: RESOURCES.filter((r) => r.category !== 'FUEL' && r.category !== 'AGRICULTURE').map((r) => ({ id: r.id, label: r.name, raw: r.id })) },
  { name: 'Factories', items: [
    { id: 'steel', label: 'Steelworks', icon: 'b_IND01', codes: ['IND-01'] }, { id: 'smelter', label: 'Recycling plants', icon: 'b_IND02', codes: ['IND-02'] }, { id: 'chips', label: 'Electronics plants', icon: 'b_IND03', codes: ['IND-03'] }, { id: 'blast', label: 'Explosives works', icon: 'b_IND04', codes: ['IND-04'] },
    { id: 'ammo', label: 'Ammunition factories', icon: 'b_MIL06', codes: ['MIL-06'] }, { id: 'missiles', label: 'Missile factories', icon: 'b_IND05', codes: ['IND-05'] }, { id: 'aircraft', label: 'Aircraft factories', icon: 'b_IND06', codes: ['IND-06'] }, { id: 'yards', label: 'Shipyards', icon: 'b_IND07', codes: ['IND-07'] }, { id: 'tanks', label: 'Tank and gun factories', icon: 'b_IND08', codes: ['IND-08'] },
  ] },
  { name: 'Bases and defence', items: [
    { id: 'army', label: 'Army bases', icon: 'b_ACADEMY', base: 'ACADEMY' }, { id: 'air', label: 'Air bases', icon: 'b_AIR_BASE', base: 'AIR_BASE' }, { id: 'navy', label: 'Naval bases', icon: 'b_NAVAL_YARD', base: 'NAVAL_YARD' },
    { id: 'supply', label: 'Supply lines of our troops', icon: 'supply', special: 'supply' }, { id: 'airdef', label: 'Air defence', icon: 'b_MIL04', codes: ['MIL-04', 'MIL-07', 'MIL-08', 'MIL-16'] }, { id: 'bunkers', label: 'Trenches and bunkers', icon: 'b_MIL10', codes: ['MIL-09', 'MIL-10', 'MIL-11'] }, { id: 'silos', label: 'Missile silos', icon: 'b_MIL03', codes: ['MIL-03'] }, { id: 'radar', label: 'Radar stations', icon: 'b_MIL05', codes: ['MIL-05'] }, { id: 'depots', label: 'Depots and reserves', icon: 'b_TRN06', codes: ['TRN-06', 'TRN-07', 'TRN-08'] },
    { id: 'garrison', label: 'Garrisons and command bunkers', icon: 'b_MIL12', codes: ['MIL-12', 'MIL-13'] }, { id: 'atom', label: 'Nuclear works and silos', icon: 'b_MIL19', codes: ['MIL-18', 'MIL-19', 'MIL-03'] }, { id: 'grounds', label: 'Academies, training, recruiting', icon: 'b_MIL17', codes: ['MIL-14', 'MIL-15', 'MIL-17'] },
  ] },
  { name: 'Other', items: [{ id: 'hurt', label: 'Knocked out, to be repaired', icon: 'siren', special: 'hurt' }, { id: 'landmarks', label: 'Landmarks', icon: 'prestige', special: 'landmark' }, { id: 'health', label: 'Hospitals', icon: 'b_CIV01', codes: ['CIV-01'] }, { id: 'study', label: 'Universities and colleges', icon: 'b_CIV02', codes: ['CIV-02', 'CIV-07', 'NXT-12'] }] },
  { name: 'In the towns', items: [
    { id: 'schools', label: 'Schools', icon: 'b_LIF01', codes: ['LIF-01'] }, { id: 'fire', label: 'Fire stations and shelters', icon: 'b_CIV04', codes: ['CIV-04', 'CIV-05'] }, { id: 'water', label: 'Waterworks', icon: 'b_CIV06', codes: ['CIV-06', 'CIV-09'] }, { id: 'walls', label: 'River walls', icon: 'b_CIV10', codes: ['CIV-10'] }, { id: 'police', label: 'Police and courts', icon: 'b_GOV03', codes: ['GOV-03', 'GOV-07'] },
    { id: 'offices', label: 'Institutes and agents', icon: 'b_GOV12', codes: ['GOV-09', 'GOV-12', 'GOV-08'] }, { id: 'banks', label: 'Banks, exchanges, markets', icon: 'b_GOV05', codes: ['GOV-05', 'GOV-10', 'LIF-02', 'GOV-11'] }, { id: 'ours', label: 'Our monuments', icon: 'b_LIF08', codes: ['LIF-08', 'LIF-07'] },
  ] },
];
export const FIND_ITEMS = new Map(FIND_GROUPS.flatMap((g) => g.items).map((i) => [i.id, i]));

export type FindWhose = 'ours' | 'enemies' | 'all';
interface Find { ticks: readonly string[]; whose: FindWhose }
export const useFind = create<Find>(() => ({ ticks: [], whose: 'ours' }));
export const tick = (id: string, on: boolean): void => useFind.setState((s) => ({ ticks: on ? [...s.ticks.filter((x) => x !== id), id] : s.ticks.filter((x) => x !== id) }));
export const tickAll = (ids: readonly string[], on: boolean): void => useFind.setState((s) => ({ ticks: on ? [...new Set([...s.ticks, ...ids])] : s.ticks.filter((x) => !ids.includes(x)) }));

export interface Found { pid: number; /** What of it is there; `works`: it is worked, built or stands. */ items: { id: string; works: boolean }[] }
/** Every place that has something ticked, for whoever is asked about. */
export function foundPlaces(ticks = useFind.getState().ticks, whose = useFind.getState().whose): Found[] {
  const me = playerActor() ?? '', W = useWorldStore.getState().provinces, t = useSimStore.getState().gameHours, { sites, hurt } = useBuildingStore.getState(), by = new Map<number, Found>();
  const holder = (pid: number) => { const p = W.get(pid); return p?.isSea ? p.nationId : controllerOf(pid) ?? p?.nationId ?? ''; };
  const foe = new Map<string, boolean>(), counts = (pid: number) => { if (whose === 'all') return true; const h = holder(pid); if (whose === 'ours') return h === me; let f = foe.get(h); if (f === undefined) foe.set(h, (f = mapEnemies(me, h))); return f; };
  const add = (pid: number, id: string, works: boolean) => { let f = by.get(pid); if (!f) by.set(pid, (f = { pid, items: [] })); const had = f.items.find((x) => x.id === id); if (had) had.works ||= works; else f.items.push({ id, works }); };
  const raw = ticks.filter((id) => FIND_ITEMS.get(id)?.raw);
  if (raw.length) for (const p of W.values()) {
    const r = p.data.resources as Record<string, number> | undefined; if (!r) continue;
    for (const id of raw) if ((r[id] ?? 0) > 0 && counts(p.id)) add(p.id, id, (sites[p.id] ?? []).some((s) => t >= s.doneAt && !hurt[s.id] && (p.isSea ? BUILDING_BY_CODE.get(s.code)?.needs?.includes(id) : BUILDING_BY_CODE.get(s.code)?.name === worksFor(id))));
  }
  for (const id of ticks) {
    const it = FIND_ITEMS.get(id); if (!it) continue;
    for (const code of it.codes ?? []) for (const s of sitesCoded(code)) if (counts(s.pid)) add(s.pid, id, t >= s.doneAt && !hurt[s.id]);
    if (it.base) for (const i of useUnitStore.getState().installations) if (i.kind === it.base && counts(i.province)) add(i.province, id, true);
    if (it.special === 'hurt') { for (const k of Object.keys(hurt)) { const pid = Number(k.split(':')[0]); if (counts(pid)) add(pid, id, false); } for (const p of W.values()) if (!p.isSea && counts(p.id) && whose !== 'all' && depositsOf(p.id).some((d) => groundHurt(d.zone))) add(p.id, id, false); }
    if (it.special === 'dam') { const { dams } = useDams.getState(); for (const d of damPlaces()) { const pid = zoneProvince(d.wall); if (counts(pid)) add(pid, id, dams[d.id]?.phase === 'full' || dams[d.id]?.phase === 'filling'); } }
    if (it.special === 'supply') for (const w of supplyWays(me)) add(w.pid, id, !w.cut);
    if (it.special === 'landmark') for (const p of W.values()) if (landmarksIn(p.id).length && counts(p.id)) add(p.id, id, true);
  }
  return [...by.values()].sort((a, b) => b.items.length - a.items.length || Number(b.items.some((x) => x.works)) - Number(a.items.some((x) => x.works)) || (W.get(b.pid)?.data.population ?? 0) - (W.get(a.pid)?.data.population ?? 0));
}
