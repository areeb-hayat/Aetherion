/**
 * THE WAYS OF THE WORLD (spec 2 and 5): who lets whose warships through the straits and canals, whose rivers they may go up, what the ice shuts this month, how
 * long a ship has been away from any friendly port, and which tunnels and bridges stand. Publishes the law of the sea to sim/seaways and the crossings to sim/graph.
 * Saved: what a holder has shut, and which crossings are blown up ('aetherion-ways').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { CROSSINGS, REBUILD, type Crossing } from '@/config/crossings';
import { AT_SEA, BANK_FIRE, type SeaGate } from '@/config/seaways';
import { BLOCKADE } from '@/config/combatDictionary';
import { CANALS, STRAITS } from '@/config/straits';
import { isKnockedOut } from '@/sim/damageChannel';
import { neighbours, setCrossings } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { isSea } from '@/sim/naval';
import { setSeaLaw, summerWay, type SeaLaw } from '@/sim/seaways';
import { allWaterZones, isWaterZone, waterZone } from '@/sim/waterZones';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { jobKinds } from '@/sim/worksChannel';
import { startWork } from '@/store/works';
import { aiPay } from '@/store/aiTreasury';
import { SIM } from '@/config/gameConfig';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { canalRule } from '@/store/tradeLanes';
import { controllerOf, mapEnemies, mayPass, usableBases, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

const DAY = 24, WEEK = 168;
interface State {
  /** Canals and straits their holder has shut to every foreign warship: gate id to who shut it. */
  shut: Record<string, string>;
  /** Crossings blown up: by whom, and the hour one could stand again (0: not begun, it is fought over). */
  down: Record<string, { by: string; until: number }>;
  reset: () => void;
}
export const useWays = create<State>()(persist((set) => ({ shut: {}, down: {}, reset: () => { set({ shut: {}, down: {} }); publishCrossings(); } }), {
  name: 'aetherion-ways', version: 1, storage: deferredStorage(), partialize: (s) => ({ shut: s.shut, down: s.down }) as never, onRehydrateStorage: () => () => queueMicrotask(publishCrossings),
}));

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const now = () => useSimStore.getState().gameHours;

/* ---- the sea --------------------------------------------------------------------------------------------------------------------- */

/** The canals warships use. Cargo passes Suez and Panama by config/straits; Kiel is counted for warships only. */
export const SEA_GATES: readonly SeaGate[] = [
  { id: 'suez', ...CANALS[0], super: true, deep: true },
  { id: 'panama', ...CANALS[1], super: false, deep: true },
  { id: 'kiel', name: 'the Kiel Canal', ends: [20000, 20108], through: 6372, owner: 'DEU', super: false, deep: false },
];
/** Straits that need the leave of the country whose shores they run between, as the Turkish Straits do by treaty. */
const LEAVE = { id: 'turkish', cell: 20543, through: 13494, owner: 'TUR', name: 'the Turkish Straits' } as const;
/** Everything a holder may shut to foreign warships. */
export const DOORS = [...SEA_GATES.map((g) => ({ id: g.id, name: g.name, through: g.through, owner: g.owner })), { id: LEAVE.id, name: LEAVE.name, through: LEAVE.through, owner: LEAVE.owner }];
export const doorAt = (pid: number) => DOORS.find((d) => d.through === pid);
export const holderOf = (d: { through: number; owner: string }): string => controllerOf(d.through) || d.owner;
/** Its holder shuts it to every foreign warship, or opens it again. */
export function setDoor(id: string, shut: boolean, by: string): { ok: boolean; reason?: string } {
  const d = DOORS.find((x) => x.id === id);
  if (!d || holderOf(d) !== by) return { ok: false, reason: 'We do not hold it' };
  const next = { ...useWays.getState().shut };
  if (shut) next[id] = by; else delete next[id];
  useWays.setState({ shut: next });
  return { ok: true };
}
function doorWhy(d: { id: string; name: string; through: number; owner: string }, rule: (n: string) => string | null, n: string): string | null {
  const by = holderOf(d);
  if (n === by) return null;
  if (useWays.getState().shut[d.id] === by) return `${nm(by)} has shut ${d.name} to foreign warships`;
  const why = rule(n);
  return why ? `${d.name[0].toUpperCase()}${d.name.slice(1)}: ${why}` : null;
}

let laws: { key: unknown[]; of: Map<string, SeaLaw> } = { key: [], of: new Map() };
/** A strait is a wall where every shore of it is held by a country at war with us. */
function heldAgainst(shores: readonly number[], n: string): string | null {
  let by = '';
  for (const p of shores) { const c = controllerOf(p); if (!c || !mapEnemies(c, n)) return null; by = c; }
  return by;
}
function lawFor(n: string): SeaLaw {
  const d = useDiplomacyStore.getState(), w = useWorldStore.getState(), month = new Date(Date.UTC(SIM.epoch.year, SIM.epoch.month - 1, SIM.epoch.day) + now() * 3.6e6).getUTCMonth();
  const fights = Object.values(d.wars).map((x) => `${x.attacker}>${x.defender}:${x.attackerAllies.join()}/${x.defenderAllies.join()}`).join(';');
  const key: unknown[] = [fights, d.sanctions, d.severed, d.treaties, w.sovereigntyRev, w.provinceCount, useWays.getState().shut, month, useUnitStore.getState().control];
  if (laws.key.length !== key.length || key.some((x, i) => x !== laws.key[i])) laws = { key, of: new Map() };
  let law = laws.of.get(n);
  if (law) return law;
  const shut = new Map<number, string>();
  for (const s of STRAITS) if (s.shores) { const by = heldAgainst(s.shores, n); if (by) shut.set(s.cell, `${nm(by)} holds ${s.name} and is at war with us: take a shore of it first`); }
  const turk = doorWhy(LEAVE, canalRule(LEAVE.through, LEAVE.owner), n);
  if (turk && !shut.has(LEAVE.cell)) shut.set(LEAVE.cell, turk);
  const gates = SEA_GATES.map((gate) => ({ gate, why: doorWhy(gate, canalRule(gate.through, gate.owner), n) }));
  // whose river water it may enter: its own, a partner's that gives passage, an enemy's in war
  const pass = mayPass(n), barred = new Map<string, boolean>(), no = new Set<string>();
  for (const [, z] of allWaterZones()) if (z.w) { const c = controllerOf(z.p); if (c && c !== n && !barred.has(c)) { const b = !pass(z.p); barred.set(c, b); if (b) no.add(c); } }
  const sign = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  law = {
    key: `${summerWay(month) ? 's' : 'w'}${[...shut.keys()].join()}|${gates.map((g) => (g.why ? 0 : 1)).join('')}|${sign([...no].sort().join())}`, month, shut, gates,
    river: (zone) => { const c = controllerOf(waterZone(zone)?.p ?? -1); return c && barred.get(c) ? `That river is ${nm(c)}'s: agree a right of passage first` : null; },
  };
  laws.of.set(n, law);
  return law;
}
setSeaLaw(lawFor);

/** Is a ship within reach of a port that would take it in: docked, or in water near a naval base it may use? */
export function nearPort(u: Unit): boolean {
  return !isSea(u.location) || usableBases(u.nation, 'NAVAL_YARD').some((i) => distanceKm(i.province, u.location) <= BLOCKADE.supply.full);
}
/** Weeks a ship has been out, and how many it can bear where it is. */
export function weeksOut(u: Unit, units: readonly Unit[] = useUnitStore.getState().units): { out: number; most: number } {
  const helped = units.some((x) => x.type === 'AUXILIARY' && x.id !== u.id && x.nation === u.nation && x.location === u.location && isActive(x));
  return { out: u.awaySince === undefined ? 0 : (now() - u.awaySince) / WEEK, most: helped ? AT_SEA.withSupport : AT_SEA.weeks };
}
/** A day of the sea: ships far from port count their weeks and wear down past the most they can bear, and ships in a river are shot at from its banks. */
export function seaDay(units: Unit[], gameHours: number): Unit[] {
  if (!units.some((u) => domainOfType(u.type) === 'naval')) return units;
  const at = new Map<number, Unit[]>(), me = playerActor(), help = new Set<string>();
  for (const u of units) {
    const dom = domainOfType(u.type);
    if (dom === 'land') { const l = at.get(u.location); if (l) l.push(u); else at.set(u.location, [u]); } else if (u.type === 'AUXILIARY' && isActive(u)) help.add(`${u.nation}|${u.location}`);
  }
  // the bases of each country, looked up once
  const ports = new Map<string, number[]>(), portsOf = (n: string) => { let l = ports.get(n); if (!l) ports.set(n, (l = usableBases(n, 'NAVAL_YARD').map((i) => i.province))); return l; };
  const near = new Map<string, boolean>();
  const inReach = (u: Unit) => { if (!isSea(u.location)) return true; const k = `${u.nation}|${u.location}`; let v = near.get(k); if (v === undefined) near.set(k, (v = portsOf(u.nation).some((p) => distanceKm(p, u.location) <= BLOCKADE.supply.full))); return v; };
  let any = false;
  const next = units.map((u) => {
    if (domainOfType(u.type) !== 'naval') return u;
    let v = u;
    if (inReach(u)) { if (u.awaySince !== undefined) v = { ...u, awaySince: undefined }; }
    else if (u.awaySince === undefined) v = { ...u, awaySince: gameHours };
    else {
      const most = help.has(`${u.nation}|${u.location}`) ? AT_SEA.withSupport : AT_SEA.weeks, out = (gameHours - u.awaySince) / WEEK;
      if (out > most && u.strength > AT_SEA.least) {
        v = { ...u, strength: Math.max(AT_SEA.least, u.strength - AT_SEA.perWeek / 7) };
        if (u.nation === me && (gameHours - u.awaySince) % WEEK < DAY && Math.floor(out) === most) tell('MEDIUM', `${most} weeks at sea wear on our ships`, 'Ships far from any friendly port now lose strength each week. A naval base makes them good again; a support ship beside them doubles the time.');
      }
    }
    const z = isWaterZone(u.location) ? waterZone(u.location) : undefined;
    if (z) {
      const foes = [z.p, ...z.links].flatMap((p) => at.get(p) ?? []).filter((x) => mapEnemies(x.nation, u.nation) && isActive(x));
      if (foes.length) {
        const loss = Math.min(BANK_FIRE.most, foes.reduce((n, x) => n + x.strength * (x.type === 'ARTILLERY' ? BANK_FIRE.guns : BANK_FIRE.brigade), 0));
        v = { ...v, strength: v.strength * (1 - loss) };
        if (u.nation === me) tell('HIGH', 'Our ships are fired on from the river bank', `${foes.length} enemy ${foes.length === 1 ? 'brigade stands' : 'brigades stand'} on the banks. A ship there lost ${Math.round(loss * 100)}% of its strength today.`);
      }
    }
    if (v !== u) any = true;
    return v;
  });
  return any ? next : units;
}
const told = new Map<string, number>();
function tell(severity: 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'INFO', headline: string, detail?: string) {
  if (told.get(headline) !== undefined && now() - told.get(headline)! < WEEK && now() >= told.get(headline)!) return; // the same thing is said once a week
  told.set(headline, now());
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail });
}

/* ---- tunnels and bridges ----------------------------------------------------------------------------------------------------------- */

const cut = (c: Crossing) => !!useWays.getState().down[c.id] || isKnockedOut(c.a, 'RAIL') || isKnockedOut(c.b, 'RAIL');
let standing = '';
/** Tell the map which crossings stand. Costs nothing on a day nothing changed. */
export function publishCrossings(): void {
  const up = CROSSINGS.filter((c) => !cut(c)), key = up.map((c) => c.id).join();
  if (key === standing && neighbours(CROSSINGS[0].a).includes(CROSSINGS[0].b) === up.includes(CROSSINGS[0])) return;
  standing = key;
  setCrossings(up.map((c) => [c.a, c.b] as const));
  if (useUnitStore.getState()) useUnitStore.setState((s) => ({ rev: s.rev + 1 }));
}
export const crossingsAt = (pid: number): Crossing[] => CROSSINGS.filter((c) => c.a === pid || c.b === pid);
export const crossingState = (c: Crossing): 'stands' | 'down' | 'struck' => (useWays.getState().down[c.id] ? 'down' : cut(c) ? 'struck' : 'stands');
/** Whoever holds an end may blow it up. Null: it may. */
export function blowWhyNot(id: string, by: string): string | null {
  const c = CROSSINGS.find((x) => x.id === id);
  if (!c) return 'No such crossing';
  if (useWays.getState().down[id]) return 'It is down already';
  return controllerOf(c.a) === by || controllerOf(c.b) === by ? null : 'We hold neither end of it';
}
export function blowUp(id: string, by: string): { ok: boolean; reason?: string } {
  const why = blowWhyNot(id, by), c = CROSSINGS.find((x) => x.id === id);
  if (why || !c) return { ok: false, reason: why ?? '' };
  useWays.setState((s) => ({ down: { ...s.down, [id]: { by, until: 0 } } }));
  publishCrossings();
  const me = playerActor(), name = `${c.name[0].toUpperCase()}${c.name.slice(1)}`;
  if (me && [controllerOf(c.a), controllerOf(c.b), by].includes(me)) tell('HIGH', `${name} is blown up`, by === me ? 'No army crosses there until it is built again.' : `${nm(by)} brought it down. No army crosses there until it is built again.`);
  return { ok: true };
}
/** A new campaign: every canal is open and every crossing stands. After the map's damage is cleared: a struck railway keeps a crossing shut. */
export const resetWays = (): void => useWays.getState().reset();
/** Once a day: a computer whose enemy holds the far end brings the crossing down; one that nobody fights over any more is built again. */
export function crossingsDay(gameHours: number): void {
  const me = playerActor(), { down } = useWays.getState();
  for (const c of CROSSINGS) {
    const a = controllerOf(c.a), b = controllerOf(c.b), hostile = !!a && !!b && a !== b && mapEnemies(a, b), d = down[c.id];
    if (!d) {
      if (!hostile || cut(c)) continue;
      // the side that was attacked does it, if it is not the player: the player decides for itself
      const w = Object.values(useDiplomacyStore.getState().wars).find((x) => [x.attacker, x.defender, ...x.attackerAllies, ...x.defenderAllies].includes(a) && [x.attacker, x.defender, ...x.attackerAllies, ...x.defenderAllies].includes(b));
      const attacked = w && (w.defender === a || w.defenderAllies.includes(a)) ? a : b;
      if (attacked !== me) blowUp(c.id, attacked);
      continue;
    }
    if (hostile) { if (d.until) useWays.setState((s) => ({ down: { ...s.down, [c.id]: { ...d, until: 0 } } })); continue; }
    if (!d.until) {
      const share = REBUILD.cost / (a === b ? 1 : 2);
      if (me && (a === me || b === me) && !startWork({ id: `way:${c.id}`, kind: 'way', nation: me, cost: share, days: REBUILD.weeks * 7 }).ok) continue; // it begins when we can pay the first turn
      useWays.setState((s) => ({ down: { ...s.down, [c.id]: { ...d, until: gameHours + REBUILD.weeks * WEEK } } }));
      for (const n of new Set([a, b])) if (n && n !== me) aiPay(n, share);
    } else if (gameHours >= d.until) {
      useWays.setState((s) => { const next = { ...s.down }; delete next[c.id]; return { down: next }; });
      if (me && (a === me || b === me)) tell('INFO', `${c.name[0].toUpperCase()}${c.name.slice(1)} is open again`);
    }
  }
  publishCrossings();
}
queueMicrotask(publishCrossings); // (once every store stands)
const crossingOf = (id: string) => CROSSINGS.find((c) => c.id === id.slice(4));
jobKinds.way = {
  until: (id) => useWays.getState().down[id.slice(4)]?.until || null, pid: () => undefined,
  shift: (ids, h) => useWays.setState((s) => { const down = { ...s.down }; for (const id of ids) { const k = id.slice(4); if (down[k]?.until) down[k] = { ...down[k], until: down[k].until + h }; } return { down }; }),
  name: (id) => { const c = crossingOf(id); return c ? `Building again: ${c.name}` : 'A bridge'; },
};
