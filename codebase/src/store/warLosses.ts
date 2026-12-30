/**
 * What every war has cost (docs/SPEC_DOMINATION.md 12.3): men, machines by design, civilians, towns and money, for both sides, for every war of the world.
 * Once a day it compares what stands now with what stood yesterday, so no fight, strike, siege or bomb has to report here. Only missiles fired and works broken are told to it, because nothing
 * else remembers whose they were. Saved with the campaign ('aetherion-war-losses').
 */
import { fallen } from '@/store/census';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { batchOf, DESIGNS, MISSILES, type MissileId } from '@/config/armsDictionary';
import { PLAIN } from '@/config/models';
import { TIMELINE } from '@/config/timeline';
import { TURN_DAYS } from '@/config/stockpiles';
import { neighbours } from '@/sim/graph';
import { roll as draw } from '@/sim/luck';
import { domainOfType, type Unit } from '@/sim/units';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useTimeline, type BattleRecord, type TimelineEntry } from '@/store/timeline';
import { controllerOf, mapSides, useUnitStore } from '@/store/unitStore';
import { useWarfare } from '@/store/warfare';
import { useWarLedger } from '@/store/warLedger';
import { useWorldStore } from '@/store/worldStore';

/** Of the men a unit loses, the share killed (the others come home wounded); and who sits in a squadron's aircraft and in a warship. Our picks. */
export const LOSS = { killed: 0.3, crew: { land: TIMELINE.menPerBrigade, air: 36, naval: 220 }, /** Points kept of the line over time. */ points: 100, /** How far off a guess at the enemy's losses can be. */ blur: 0.2 };

export interface Tally { killed: number; wounded: number; prisoners: number; civilians: number; /** Pieces by design, and missiles fired by type. */ gear: Record<string, number>; missiles: Record<string, number>; /** Provinces that fell to the other side. */ towns: number[]; /** Works broken, in dollars. */ works: number }
export interface WarLoss { pk: string; attacker: string; defender: string; since: number; end?: number; a: Tally; d: Tally; /** Men killed so far on each side, by turn. */ line: [turn: number, a: number, d: number][] }
const none = (): Tally => ({ killed: 0, wounded: 0, prisoners: 0, civilians: 0, gear: {}, missiles: {}, towns: [], works: 0 });
interface State { wars: Record<string, WarLoss>; rev: number }
export const useWarLosses = create<State>()(persist((): State => ({ wars: {}, rev: 0 }), { name: 'aetherion-war-losses', version: 1, storage: deferredStorage<State>() }));

/** What stood yesterday. Not saved: the first day after a load only looks. */
interface Seen { s: number; r: number; u: Unit }
let units: Map<string, Seen> | null = null, control: Readonly<Record<number, string>> = {}, harm: Readonly<Record<string, number>> = {}, held: Readonly<Record<string, number>> = {};
export const resetWarLosses = () => { useWarLosses.setState({ wars: {}, rev: 0 }); units = null; pending.length = 0; };
const pending: ((side: (victim: string, foe: string) => Tally | null) => void)[] = [];

export const idOf = (pk: string, since: number) => `${pk}#${Math.round(since)}`;
/** Missiles sent off, whose and at whom. */
export const firedAt = (by: string, at: string, id: MissileId, n: number): void => { if (n > 0) pending.push((side) => { const t = side(by, at); if (t) t.missiles[id] = (t.missiles[id] ?? 0) + n; }); };
/** Works of `victim` broken by `by`, in dollars. */
export const worksLost = (victim: string, by: string, dollars: number): void => { if (dollars > 0) pending.push((side) => { const t = side(victim, by); if (t) t.works += dollars; }); };

export function lossesDay(h: number): void {
  const now = useUnitStore.getState(), wars = useDiplomacyStore.getState().wars, old = useWarLosses.getState().wars, live = Object.entries(wars), next: Record<string, WarLoss> = {};
  const nowHarm = useWarfare.getState().harm, nowHeld = useWarLedger.getState().captives;
  const sides = live.map(([pk, w]) => { const id = idOf(pk, w.since), was = old[id]; const m = mapSides(w);
    const rec: WarLoss = was ? { ...was, a: copy(was.a), d: copy(was.d) } : { pk, attacker: w.attacker, defender: w.defender, since: w.since, a: none(), d: none(), line: [] }; next[id] = rec; return { rec, at: new Set(m.attackers), de: new Set(m.defenders) }; });
  const side = (victim: string, foe: string): Tally | null => { for (const x of sides) { if (x.at.has(victim) && x.de.has(foe)) return x.rec.a; if (x.de.has(victim) && x.at.has(foe)) return x.rec.d; } return null; };
  const foes = new Map<string, string[]>(); for (const x of sides) for (const [us, them] of [[x.at, x.de], [x.de, x.at]] as const) for (const n of us) foes.set(n, [...(foes.get(n) ?? []), ...them]);

  if (units && live.length) {
    let near: Map<number, Set<string>> | null = null;
    /** Who did it: the only enemy; else whoever holds the ground, else whoever stands closest. */
    const foeAt = (n: string, pid: number): string => {
      const all = foes.get(n)!; if (all.length === 1) return all[0];
      const c = controllerOf(pid); if (all.includes(c)) return c;
      if (!near) { near = new Map(); for (const u of now.units) { const s = near.get(u.location); if (s) s.add(u.nation); else near.set(u.location, new Set([u.nation])); } }
      for (const p of [pid, ...neighbours(pid)]) { const s = near.get(p), f = s && all.find((x) => s.has(x)); if (f) return f; }
      return all[0];
    };
    const still = new Map<string, Unit>(), died = new Map<string, number>(); for (const u of now.units) still.set(u.id, u);
    for (const [id, was] of units) {
      if (!foes.has(was.u.nation)) continue;
      const u = still.get(id), lost = u ? was.s - u.strength + (u.record.replaced - was.r) : gone(was.u, h) ? was.s : 0;
      if (lost < 1e-4 || (u && u.strength <= 0 && u.order?.kind === 'FORMING')) continue; // (sent to be refitted, not lost)
      const t = side(was.u.nation, foeAt(was.u.nation, was.u.location)); if (!t) continue;
      const dom = domainOfType(was.u.type), men = lost * (LOSS.crew[dom as 'land'] ?? 0), code = was.u.model ?? PLAIN[was.u.type] ?? '', size = batchOf(code)?.size;
      t.killed += men * LOSS.killed; died.set(was.u.nation, (died.get(was.u.nation) ?? 0) + men * LOSS.killed); t.wounded += men * (1 - LOSS.killed);
      // a ship that is hit is not a ship lost: only one that goes down is counted
      if (size && DESIGNS[code]?.kind !== 'ARMS') { if (size > 1) t.gear[code] = (t.gear[code] ?? 0) + size * lost; else if (!u || u.strength <= 0) t.gear[code] = (t.gear[code] ?? 0) + 1; }
    }
    for (const [n, k] of died) fallen(n, k, h / 24);
    for (const [k, n] of Object.entries(nowHarm)) { const d = n - (harm[k] ?? 0); if (d > 0) { const [by, victim] = k.split('>'), t = side(victim, by); if (t) t.civilians += d; } }
    for (const [k, n] of Object.entries(nowHeld)) { const d = n - (held[k] ?? 0); if (d > 0) { const [by, owner] = k.split('>'), t = side(owner, by); if (t) t.prisoners += d; } }
    if (now.control !== control) for (const [k, by] of Object.entries(now.control)) if (control[Number(k)] !== by) { const pid = Number(k), from = control[pid] ?? ownerOf(pid), t = from && side(from, by); if (t && !t.towns.includes(pid)) t.towns.push(pid); }
    // won back: it is not lost any more
    if (now.control !== control) for (const [k, by] of Object.entries(control)) if (now.control[Number(k)] === undefined) { const pid = Number(k), t = side(ownerOf(pid), by); if (t) t.towns = t.towns.filter((x) => x !== pid); }
  }
  for (const f of pending) f(side); pending.length = 0;
  const turn = Math.floor(h / (TURN_DAYS * 24));
  for (const { rec } of sides) {
    const last = rec.line[rec.line.length - 1], p: [number, number, number] = [turn, Math.round(rec.a.killed), Math.round(rec.d.killed)];
    rec.line = last?.[0] === turn ? [...rec.line.slice(0, -1), p] : [...rec.line, p]; if (rec.line.length > LOSS.points) rec.line = rec.line.filter((_, i, l) => i % 2 === 0 || i === l.length - 1);
  }
  for (const [id, r] of Object.entries(old)) if (!next[id]) next[id] = r.end === undefined ? { ...r, end: h } : r;
  if (live.length || Object.values(old).some((r) => r.end === undefined)) useWarLosses.setState((s) => ({ wars: next, rev: s.rev + 1 }));
  units = new Map(now.units.map((u) => [u.id, { s: u.strength, r: u.record.replaced, u }])); control = now.control; harm = nowHarm; held = nowHeld;
}
const copy = (t: Tally): Tally => ({ ...t, gear: { ...t.gear }, missiles: { ...t.missiles }, towns: [...t.towns] });
/** It is not there any more, and it fought lately: it was lost, and not let go. */
const gone = (u: Unit, h: number): boolean => h - (u.record.lastCombat ?? -Infinity) < 10 * 24 || (u.cutDays ?? 0) > 0 || u.strength < 0.35;
const ownerOf = (pid: number): string => useWorldStore.getState().provinces.get(pid)?.nationId ?? '';

/* ---- what the page shows ------------------------------------------------------------------------------------------------------------------ */

export const warLoss = (pk: string): WarLoss | undefined => { const all = Object.values(useWarLosses.getState().wars).filter((w) => w.pk === pk); return all.sort((x, y) => y.since - x.since)[0]; };
/** Ours are counted; theirs, and those of a war between others, are guesses: a steady error and two figures. */
export function guessed(w: WarLoss, side: 'a' | 'd', key: string, n: number): number {
  if (n < 1 || knownSide(w, side)) return Math.round(n);
  const v = n * (1 + (draw(`${w.pk}|${side}|${key}`) - 0.5) * 2 * LOSS.blur), k = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.max(1, Math.round(v / k) * k);
}
export const knownSide = (w: WarLoss, side: 'a' | 'd'): boolean => { const me = playerActor(), n = side === 'a' ? w.attacker : w.defender; if (!me) return false; if (n === me) return true;
  const live = useDiplomacyStore.getState().wars[w.pk]; return !!live && (side === 'a' ? live.attackerAllies : live.defenderAllies).includes(me); };

export type GearKind = 'tanks' | 'vehicles' | 'guns' | 'defence' | 'fighters' | 'strike' | 'helicopters' | 'drones' | 'ships' | 'submarines';
export const GEAR_KINDS: { id: GearKind; label: string; show: string; has: (type: string) => boolean }[] = [
  { id: 'tanks', label: 'Tanks', show: 'ARM-02', has: (t) => t === 'ARMOURED' },
  { id: 'vehicles', label: 'Fighting vehicles and carriers', show: 'VEH-02', has: (t) => t === 'MECHANISED' || t === 'INFANTRY' },
  { id: 'guns', label: 'Guns and rockets', show: 'FIR-01', has: (t) => t === 'ARTILLERY' },
  { id: 'defence', label: 'Air defence and missile launchers', show: 'ADA-02', has: (t) => /^SAM|BALLISTIC|CRUISE|COASTAL|AIR_DEFENCE/.test(t) },
  { id: 'fighters', label: 'Fighters', show: 'AIR-02', has: (t) => t === 'FIGHTER' },
  { id: 'strike', label: 'Attack jets and bombers', show: 'ATK-01', has: (t) => t === 'STRIKE' || t === 'BOMBER' },
  { id: 'helicopters', label: 'Helicopters', show: 'HEL-01', has: (t) => t === 'HELICOPTER' },
  { id: 'drones', label: 'Drones', show: 'DRN-01', has: (t) => /DRONE/.test(t) },
  { id: 'ships', label: 'Warships', show: 'NAV-05', has: (t) => ['FRIGATE', 'DESTROYER', 'CARRIER', 'AMPHIBIOUS'].includes(t) },
  { id: 'submarines', label: 'Submarines', show: 'SUB-01', has: (t) => /SUBMARINE/.test(t) },
];
/** What its lost machines and broken works were worth. */
export const costOf = (t: Tally): number => t.works + Object.entries(t.gear).reduce((n, [c, k]) => n + (DESIGNS[c]?.cost ?? 0) * k, 0) + Object.entries(t.missiles).reduce((n, [c, k]) => n + (MISSILES[c as MissileId]?.cost ?? 0) * k, 0);
/** The battles that cost the most, by the names they have in the history. */
export const worstBattles = (w: WarLoss, n = 5): (TimelineEntry & { record: BattleRecord })[] => useTimeline.getState().entries.filter((e): e is TimelineEntry & { record: BattleRecord } => e.record?.kind === 'battle' && e.at >= w.since && e.at <= (w.end ?? Infinity)
  && [w.attacker, w.defender].includes(e.record.attacker) && [w.attacker, w.defender].includes(e.record.defender)).sort((x, y) => dead(y.record) - dead(x.record)).slice(0, n);
const dead = (b: BattleRecord) => b.casualties.attackerMilitary + b.casualties.defenderMilitary;
