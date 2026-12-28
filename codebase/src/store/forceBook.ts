/** What we can fight with, counted for the top bar and lit on the map (owner, 2026-12-27: "a separate count for how many land, air and naval units i have and then upon click i get to see the highlighted bases or factories"; and missiles). It reads and changes nothing. */
import { DESIGNS, loadOf, MISSILES, MISSILE_IDS, type PlantKind } from '@/config/armsDictionary';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import type { PaintedName } from '@/ui/icons/Painted';
import { playerActor } from '@/store/diplomacyStore';
import { lineOf, plantsOf, plantView } from '@/store/plants';
import { loadable, siloUnits } from '@/store/silos';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { roundsOf } from '@/store/warfare';

export type ForceId = 'LAND' | 'AIR' | 'NAVAL' | 'MISSILES';
export const FORCE_IDS: readonly ForceId[] = ['LAND', 'AIR', 'NAVAL', 'MISSILES'];
export const FORCES: Record<ForceId, { label: string; icon: PaintedName; one: string; many: string; base?: InstallationKind; plants: readonly PlantKind[]; why: string }> = {
  LAND: { label: 'Army', icon: 'infantry', one: 'brigade', many: 'brigades', base: 'ACADEMY', plants: ['VEHICLE', 'ARMS'], why: 'Our brigades. The small figure is how many are forming.' },
  AIR: { label: 'Air force', icon: 'jet', one: 'squadron', many: 'squadrons', base: 'AIR_BASE', plants: ['AIRCRAFT'], why: 'Our squadrons and drones. The small figure is how many are forming.' },
  NAVAL: { label: 'Navy', icon: 'ship', one: 'ship', many: 'ships', base: 'NAVAL_YARD', plants: ['SHIP'], why: 'Our ships and submarines. The small figure is how many are forming.' },
  MISSILES: { label: 'Missiles', icon: 'missile', one: 'missile', many: 'missiles', plants: ['MISSILE'], why: 'Missiles ready to fire, of every type. The small figure is what our factories add next turn.' },
};
/** Which arm a unit counts with: drones and scouts with the air force, batteries on the ground (air defence, launchers) with the missiles they fire. */
const armOf = (u: Unit): ForceId => { const d = domainOfType(u.type); return d === 'land' ? 'LAND' : d === 'naval' ? 'NAVAL' : UNIT_TYPES[u.type].domain === 'missile' ? 'MISSILES' : 'AIR'; };
const all = (me: string): Unit[] => useUnitStore.getState().units.filter((u) => u.nation === me && (u.strength > 0 || !isActive(u)));
export const unitsIn = (id: ForceId, me = playerActor() ?? ''): Unit[] => all(me).filter((u) => armOf(u) === id);

/** What our missile factories hand over next turn, by type: they leave by the salvo. */
export function missilesComing(me = playerActor() ?? ''): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of plantsOf(me)) { const v = plantView(s.id); if (v?.kind !== 'MISSILE' || !v.perTurn || v.study || v.bomb?.on) continue; const load = loadOf(v.design), n = Math.floor(Math.min(v.perTurn + lineOf(s.id).part, v.order?.n != null ? v.order.n - v.order.done : Infinity) / load + 1e-6) * load; if (n > 0) out.set(v.design, (out.get(v.design) ?? 0) + n); }
  return out;
}
export interface ForceCount { id: ForceId; n: number; coming: number; says: string }
export function forceCounts(me = playerActor() ?? ''): ForceCount[] {
  const n = { LAND: 0, AIR: 0, NAVAL: 0, MISSILES: 0 }, soon = { ...n };
  for (const u of all(me)) if (isActive(u)) n[armOf(u)]++; else soon[armOf(u)]++;
  return FORCE_IDS.map((id) => {
    if (id !== 'MISSILES') return { id, n: n[id], coming: soon[id], says: FORCES[id].why };
    const r = roundsOf(me), made = missilesComing(me), held = MISSILE_IDS.filter((m) => r[m] > 0 || made.get(m)).map((m) => `${MISSILES[m].name}: ${r[m]}${made.get(m) ? `, +${made.get(m)} next turn` : ''}`);
    return { id, n: MISSILE_IDS.reduce((s, m) => s + r[m], 0), coming: MISSILE_IDS.reduce((s, m) => s + (made.get(m) ?? 0), 0), says: `${held.join('. ') || 'We have no missiles. Build a missile factory, and order some there'}. Interceptors for our air defence: ${r.interceptor}.` };
  });
}

export interface ForcePlace { pid: number; text: string; kind: 'base' | 'factory' | 'launcher'; says: string }
/** The bases of this arm and the factories that make for it; for missiles, the factories and whatever can fire them. */
export function forcePlaces(id: ForceId, me = playerActor() ?? ''): ForcePlace[] {
  const S = useUnitStore.getState(), F = FORCES[id], by = new Map<number, ForcePlace>(), out: ForcePlace[] = [];
  if (F.base) for (const i of S.installations) if (i.nation === me && i.kind === F.base) {
    const here = S.units.filter((u) => u.nation === me && u.location === i.province && !u.carrier && u.strength > 0 && armOf(u) === id).length;
    if (controllerOf(i.province) !== me) { out.push({ pid: i.province, kind: 'base', text: 'taken', says: `${INSTALLATION_LABEL[i.kind]}: in enemy hands. Take the province back to use it` }); continue; }
    out.push({ pid: i.province, kind: 'base', text: String(here), says: `${INSTALLATION_LABEL[i.kind]}: ${here ? `${here} ${here === 1 ? F.one : F.many} here` : 'empty'}` });
  }
  for (const s of plantsOf(me)) {
    const v = plantView(s.id); if (!v || !F.plants.includes(v.kind)) continue;
    out.push({ pid: s.pid, kind: 'factory', text: v.perTurn > 0 ? `+${v.perTurn >= 1 ? Math.round(v.perTurn) : v.perTurn.toFixed(1)}` : 'rests', says: `${DESIGNS[v.design] ? v.name : 'Factory'}: ${v.says}` });
  }
  if (id === 'MISSILES') {
    const held = roundsOf(me);
    for (const u of [...all(me).filter((u) => isActive(u) && loadable(u).length), ...siloUnits(me)]) {
      const n = loadable(u).reduce((s, m) => s + held[m], 0), had = by.get(u.location);
      if (had) { had.text = String(Number(had.text) + 1); had.says = `${had.text} launchers`; } else by.set(u.location, { pid: u.location, kind: 'launcher', text: '1', says: n ? 'A launcher, with missiles to fire' : 'A launcher, and nothing for it to fire' });
    }
    out.push(...by.values());
  }
  return out;
}
/** How many of each type, the most first. */
export function forceTypes(id: ForceId, me = playerActor() ?? ''): { type: UnitType; label: string; n: number; coming: number; pids: number[] }[] {
  const by = new Map<UnitType, { n: number; coming: number; pids: Set<number> }>();
  for (const u of unitsIn(id, me)) { let r = by.get(u.type); if (!r) by.set(u.type, (r = { n: 0, coming: 0, pids: new Set() })); if (isActive(u)) r.n++; else r.coming++; r.pids.add(u.location); }
  return [...by].map(([type, r]) => ({ type, label: UNIT_TYPES[type].label, n: r.n, coming: r.coming, pids: [...r.pids] })).sort((a, b) => b.n + b.coming - a.n - a.coming || (a.label < b.label ? -1 : 1));
}
