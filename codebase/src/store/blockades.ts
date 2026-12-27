/**
 * ============================================================================
 *  AETHERION — BLOCKADES  (slice S6; war spec 5 and 12.2; rules in sim/blockade)
 * ============================================================================
 *  Warships at sea and not under way are on station. At war they stop the shipping of everyone they are at war with; a ship may also be told to blockade
 *  one country (`blockadeOrder`), at war with it or not. Once a day the war at sea asks what every port loses (`blockadeDay`) and publishes it
 *  (sim/damageChannel); the economy, the stocks, the sieges and the trade screens read that. Once a turn neutral ships try to run it, and a blockade of a
 *  country we are not at war with gives that country its grounds for war.
 *  Orders and the running tally are saved ('aetherion-blockades'); what a port loses is read off the ships, so a reloaded game says it again.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { BLOCKADE, WAR_SCORE, WEATHER } from '@/config/combatDictionary';
import { NAVAL } from '@/config/naval';
import { STRAITS, straitAt } from '@/config/straits';
import { cutBySea, forceNeeded, harbourTier, holdOf, neutralRun, stationForce, type OnStation } from '@/sim/blockade';
import { fireFactor, skillOf } from '@/sim/competence';
import { publishBlockade, type SeaCut, type StraitHeld } from '@/sim/damageChannel';
import { seaNeighbours, seaCells } from '@/sim/graph';
import { distanceKm, latitudeOf } from '@/sim/movement';
import { isSea, portCell } from '@/sim/naval';
import { reachKm } from '@/sim/reach';
import { topGoods, tradeOf } from '@/sim/trade';
import { SECTORS } from '@/config/tradeRules';
import { sectorOfCategory } from '@/store/tradeState';
import { tradeView } from '@/sim/tradeView';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { seasonOf } from '@/sim/zoneMove';
import { mapFoesOf, score } from '@/store/landWar';
import { useEconomyStore } from '@/store/economyStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { losePrestige } from '@/store/prestige';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { skyReader } from '@/store/sky';
import { coBelligerents, mapEnemies, usableBases, useUnitStore } from '@/store/unitStore';
import { useWarfare } from '@/store/warfare';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { Tale } from '@/sim/battleReport';
import type { Severity } from '@/types';

/** One country's blockade of another, while it lasts. */
export interface Running {
  by: string;
  target: string;
  since: number;
  /** The last hour it held anything back: it is over only when that is BLOCKADE.lapse days ago. */
  last: number;
  /** The last turn its neutral ships and its price were settled. */
  turn: number;
  /** Neutral ships turned back, seized and sunk so far. */
  turned: number;
  seized: number;
  sunk: number;
}
interface State {
  /** Ships told to blockade one country, or everyone (EVERYONE): unit id to that country. */
  orders: Record<string, string>;
  running: Record<string, Running>;
  /** Battles at sea still going on (place and both sides), and since when: the first day is the one where one side sees the other first. */
  battles: Record<string, number>;
  /** What the report of each battle at sea of ours will tell (S10). */
  tales: Record<string, Tale>;
  reset: () => void;
}
export const useBlockades = create<State>()(
  persist((set) => ({ orders: {}, running: {}, battles: {}, tales: {}, reset: () => set({ orders: {}, running: {}, battles: {}, tales: {} }) }), {
    name: 'aetherion-blockades', version: 1, storage: deferredStorage(), partialize: (s) => ({ orders: s.orders, running: s.running, battles: s.battles, tales: s.tales }) as never,
  }),
);

/** The target of ships that close a strait to all shipping. */
export const EVERYONE = '*';

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const placeName = (pid: number) => straitAt(pid)?.name ?? useWorldStore.getState().provinces.get(pid)?.name ?? 'the open sea';
const pct = (x: number) => `${Math.round(x * 100)}%`;
const notify = (severity: Severity, headline: string, detail?: string) => useNotificationStore.getState().push({
  id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail,
});

/* ---- the coast ------------------------------------------------------------------------------------------------------ */

const coasts = new Map<string, { rev: string; list: [number, number][] }>();
/** `nation`'s coastal provinces and the stretch of sea off each. The coast only changes when the map does. */
export function portsOf(nation: string): [number, number][] {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = coasts.get(nation);
  if (hit?.rev === rev) return hit.list;
  const list: [number, number][] = [];
  for (const pid of provincesOf(nation)) { const cell = portCell(pid); if (cell !== null) list.push([pid, cell]); }
  coasts.set(nation, { rev, list });
  return list;
}
/** The best harbour on each stretch of `nation`'s coast (0 = a bare coast): what it takes to close it. */
const harbours = new Map<string, { list: [number, number][]; built: unknown; best: Map<number, number> }>();
function harbourAt(nation: string): Map<number, number> {
  const list = portsOf(nation), built = useEconomyStore.getState().built;
  const hit = harbours.get(nation);
  if (hit?.list === list && hit.built === built) return hit.best;
  const w = useWorldStore.getState(), best = new Map<number, number>();
  for (const [pid, cell] of list) best.set(cell, Math.max(best.get(cell) ?? 0, harbourTier(w.provinces.get(pid)!.data.population ?? 0, built[pid]?.port ?? 0)));
  harbours.set(nation, { list, built, best });
  return best;
}

/* ---- the sea -------------------------------------------------------------------------------------------------------- */

let ocean: { cell: number; linked: Uint8Array } | null = null;
/** A cell of the open ocean, and every stretch of sea that reaches it (an inland sea does not). */
export function openOcean(): { cell: number; linked: Uint8Array } {
  if (ocean?.linked.length === seaCells()) return ocean; // (the sea never changes)
  // the middle of the Pacific
  let cell = -1, best = Infinity;
  for (const p of useWorldStore.getState().provinces.values()) if (p.isSea) { const d = Math.hypot(p.centroid[0] + 2.6, p.centroid[1]); if (d < best) { best = d; cell = p.id; } }
  const linked = new Uint8Array(seaCells()), stack = [cell];
  linked[cell] = 1;
  while (stack.length) for (const n of seaNeighbours(stack.pop()!)) if (!linked[n]) { linked[n] = 1; stack.push(n); }
  return (ocean = { cell, linked });
}

/* ---- who holds what ------------------------------------------------------------------------------------------------- */

/** In steps of a twentieth: a scratch on a hull does not move the world's prices. */
const step = (x: number) => Math.round(x * 20) / 20;
const warship = (u: Unit) => domainOfType(u.type) === 'naval' && isActive(u) && u.strength >= NAVAL.damagedAt && isSea(u.location);
/** At sea and not under way. */
export const onStation = (u: Unit) => warship(u) && u.order?.kind !== 'SAIL';
/** How well supplied a ship is where it stands: by the nearest naval base it may use, or by a supply ship beside it. */
const yards = new Map<string, number>();
function supplyAt(units: readonly Unit[], u: Unit): number {
  const k = `${u.nation}|${u.location}`;
  let v = yards.get(k);
  if (v === undefined) {
    const { full, none, least } = BLOCKADE.supply;
    const km = Math.min(...usableBases(u.nation, 'NAVAL_YARD').map((i) => distanceKm(i.province, u.location)), Infinity);
    v = km <= full ? 1 : Math.max(least, 1 - ((km - full) / (none - full)) * (1 - least));
    if (yards.size > 4000) yards.clear();
    yards.set(k, v);
  }
  return v < 1 && units.some((x) => x.type === 'AUXILIARY' && x.nation === u.nation && x.location === u.location && isActive(x) && x.strength >= NAVAL.damagedAt) ? 1 : v;
}
const asForce = (units: readonly Unit[], u: Unit, gameHours: number): OnStation => ({ type: u.type, strength: u.strength, supply: supplyAt(units, u), skill: fireFactor(skillOf(u, u.type === 'SUBMARINE' ? 'antiSub' : 'antiShip', gameHours)) });

/** What the season's storms leave of a blockade. Trade is settled by the turn, so it is the season's share of bad days, not today's sky. */
const weatherAt = (cell: number, gameHours: number): number => 1 - WEATHER.badDayChance[seasonOf(latitudeOf(cell), gameHours)] * (1 - BLOCKADE.badWeather);

export interface Blockade {
  target: string;
  /** The countries whose ships do it, the one with most there first. */
  by: string[];
  /** Share of the passage each stretch of sea they hold stops. */
  held: Map<number, number>;
  /** Share each port loses, by province. */
  cut: Map<number, number>;
}

/** Every blockade there is, read off the ships. `harmless`: also those that hold water but cut no port. */
export function blockadesNow(units: readonly Unit[], gameHours: number, harmless = false): Blockade[] {
  const orders = useBlockades.getState().orders;
  const ships = units.filter(onStation);
  const fields = useWarfare.getState().mines;
  const mined = Object.keys(fields).map(Number);
  if (!ships.length && !mined.length) return [];
  yards.clear(); // yards are built and lost
  const targets = new Set<string>();
  const foes = new Map<string, string[]>();
  for (const n of new Set([...ships.map((u) => u.nation), ...mined.map((c) => fields[c].nation)])) { const f = mapFoesOf(n); foes.set(n, f); for (const t of f) targets.add(t); }
  for (const u of ships) if (orders[u.id] && orders[u.id] !== EVERYONE) targets.add(orders[u.id]);
  // closed to everyone: whoever has a port behind it
  const toAll = ships.filter((u) => orders[u.id] === EVERYONE);
  if (toAll.length) {
    const o = openOcean(), shut = cutBySea(new Map(toAll.map((u) => [u.location, 1])), o.linked.length, seaNeighbours, o.cell, (c) => o.linked[c] === 1);
    for (const n of useWorldStore.getState().nations.keys()) if (!toAll.some((u) => u.nation === n || coBelligerents(u.nation, n)) && portsOf(n).some(([, c]) => shut.has(c))) targets.add(n);
  }
  if (!targets.size) return [];
  const at = new Map<number, Unit[]>();
  for (const u of units) if (warship(u)) { const l = at.get(u.location); if (l) l.push(u); else at.set(u.location, [u]); }
  const guns = units.filter((u) => u.type === 'COASTAL' && isActive(u) && u.strength > 0);
  const sky = skyReader(units);
  const { cell: open, linked } = openOcean();
  const out: Blockade[] = [];
  // a ship or a gun is the same whoever it stands against: weighed once a day, not once for every country
  const forces = new Map<string, ReturnType<typeof asForce>>(), forceOf = (u: Unit) => { let f = forces.get(u.id); if (!f) forces.set(u.id, (f = asForce(units, u, gameHours))); return f; };
  const reaches = new Map<string, number>(), gunReach = (g: Unit) => { let r = reaches.get(g.id); if (r === undefined) reaches.set(g.id, (r = reachKm(units, g))); return r; };
  for (const target of [...targets].sort()) {
    const ports = portsOf(target);
    if (!ports.length) continue;
    const theirs = (n: string) => n === target || coBelligerents(n, target);
    const against = (u: Unit) => orders[u.id] === target || (orders[u.id] === EVERYONE && !theirs(u.nation)) || (!theirs(u.nation) && (foes.get(u.nation)?.includes(target) ?? false) && !orders[u.id]);
    const held = new Map<number, number>();
    const share = new Map<string, number>();
    const best = harbourAt(target);
    for (const cell of new Set(ships.filter(against).map((u) => u.location))) {
      const here = at.get(cell)!;
      const ours = here.filter((u) => onStation(u) && against(u));
      const force = stationForce(ours.map(forceOf));
      let resist = stationForce(here.filter((u) => theirs(u.nation)).map(forceOf));
      for (const g of guns) if (theirs(g.nation) && distanceKm(g.location, cell) <= gunReach(g)) resist += BLOCKADE.shoreGuns * g.strength;
      // whoever holds the sky over it sees and strikes the ships below
      const up = sky(cell, theirs), down = sky(cell, (n) => ours.some((u) => u.nation === n));
      if (up > down) resist += force * BLOCKADE.enemySky * (1 - down / up);
      const h = holdOf(force, resist, forceNeeded(best.get(cell) ?? 0), weatherAt(cell, gameHours));
      if (h <= 0) continue;
      held.set(cell, h);
      for (const u of ours) share.set(u.nation, (share.get(u.nation) ?? 0) + (BLOCKADE.worth[u.type] ?? 0) * u.strength);
    }
    // a minefield stops ships like ships do
    for (const c of mined) if (mapEnemies(fields[c].nation, target)) { held.set(c, Math.max(held.get(c) ?? 0, Math.min(1, fields[c].strength))); share.set(fields[c].nation, share.get(fields[c].nation) ?? 0); }
    if (!held.size) continue;
    const through = cutBySea(held, linked.length, seaNeighbours, open, (c) => linked[c] === 1);
    const cut = new Map<number, number>();
    for (const [pid, cell] of ports) { const c = step(through.get(cell) ?? 0); if (c >= BLOCKADE.noticed) cut.set(pid, c); }
    if (cut.size || harmless) out.push({ target, by: [...share].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([n]) => n), held, cut });
  }
  return out;
}

/** Share of a country's sea trade a blockade stops: its ports by the size of their harbours. */
export function tradeCut(b: Blockade): number {
  let all = 0, lost = 0;
  const best = harbourAt(b.target), { linked } = openOcean();
  // (a port on a sea with no way out, as Iran's on the Caspian, ships little of a country's trade)
  for (const [pid, cell] of portsOf(b.target)) { const w = (1 + (best.get(cell) ?? 0)) * (linked[cell] === 1 ? 1 : 0.2); all += w; lost += w * (b.cut.get(pid) ?? 0); }
  return all > 0 ? lost / all : 0;
}

const publish = (list: readonly Blockade[], units: readonly Unit[], gameHours: number) => {
  const m = new Map<number, number>(), sea = new Map<string, SeaCut>();
  for (const b of list) {
    for (const [pid, c] of b.cut) m.set(pid, Math.max(m.get(pid) ?? 0, c));
    if (b.cut.size) sea.set(b.target, { share: step(tradeCut(b)), by: b.by[0] });
  }
  publishBlockade(m, sea, heldStraits(list, units, gameHours));
};
/** The straits that are held, against whom, and the share stopped. Ships told to close one to everyone hold it against the world, not only against those behind it. */
function heldStraits(list: readonly Blockade[], units: readonly Unit[], gameHours: number): StraitHeld[] {
  const out: StraitHeld[] = list.flatMap((b) => STRAITS.filter((s) => b.held.has(s.cell)).map((s) => ({ cell: s.cell, by: b.by[0], against: b.target, share: step(b.held.get(s.cell)!) })));
  const orders = useBlockades.getState().orders;
  for (const s of STRAITS) {
    const here = units.filter((u) => u.location === s.cell && onStation(u)), closers = here.filter((u) => orders[u.id] === EVERYONE);
    if (!closers.length) continue;
    const by = closers[0].nation, side = (us: readonly Unit[]) => stationForce(us.map((u) => asForce(units, u, gameHours)));
    const share = step(holdOf(side(closers), side(here.filter((u) => mapEnemies(u.nation, by))), forceNeeded(0), weatherAt(s.cell, gameHours)));
    if (share > 0) out.push({ cell: s.cell, by, against: EVERYONE, share });
  }
  return out;
}
/** What a port loses is read off the ships, not saved: say it again after a load (the first day does too). */
export const republishBlockade = () => { const units = useUnitStore.getState().units, h = useSimStore.getState().gameHours; publish(blockadesNow(units, h, true), units, h); };

/* ---- the day and the turn ------------------------------------------------------------------------------------------- */

/** Once a day, after the fighting at sea. */
export function blockadeDay(gameHours: number): void {
  const units = useUnitStore.getState().units;
  const st = useBlockades.getState();
  yards.clear(); // yards are built and lost
  // orders end with the ship, and when it sails home
  const alive = new Map(units.map((u) => [u.id, u]));
  const kept = Object.entries(st.orders).filter(([id]) => { const u = alive.get(id); return !!u && (isSea(u.location) || u.order?.kind === 'SAIL'); });
  if (kept.length !== Object.keys(st.orders).length) useBlockades.setState({ orders: Object.fromEntries(kept) });
  const all = blockadesNow(units, gameHours, true), list = all.filter((b) => b.cut.size > 0);
  publish(all, units, gameHours);
  const me = playerActor(), turn = Math.floor(gameHours / 168);
  const running: Record<string, Running> = {};
  for (const b of list) {
    const by = b.by[0], key = `${by}>${b.target}`, was = st.running[key];
    let r: Running = was ?? { by, target: b.target, since: gameHours, last: gameHours, turn: -1, turned: 0, seized: 0, sunk: 0 };
    const atWar = mapEnemies(by, b.target), lost = tradeCut(b);
    if (!was) began(by, b, atWar, lost, me);
    if (r.turn !== turn) r = { ...settle(r, atWar, lost, turn, me), turn };
    running[key] = { ...r, last: gameHours };
  }
  for (const [key, r] of Object.entries(st.running)) {
    if (running[key]) continue;
    if (gameHours - r.last <= BLOCKADE.lapse * 24) { running[key] = r; continue; } // a storm or a fight can open it for a day or two
    if (r.by !== me && r.target !== me) continue;
    notify('MEDIUM', r.by === me ? `Our blockade of ${nationName(r.target)} is over` : `${nationName(r.by)} no longer blockades us`, tally(r) || undefined);
  }
  if (Object.keys(running).length || Object.keys(st.running).length) useBlockades.setState({ running });
}

const tally = (r: Running): string => {
  const parts = [r.turned ? `${r.turned} turned back` : '', r.seized ? `${r.seized} seized` : '', r.sunk ? `${r.sunk} sunk` : ''].filter(Boolean);
  return parts.length ? `Neutral ships: ${parts.join(', ')}.` : '';
};

function began(by: string, b: Blockade, atWar: boolean, lost: number, me: string | null) {
  const shut = `${b.cut.size} port${b.cut.size === 1 ? '' : 's'}, ${pct(lost)} of its sea trade`;
  if (by === me) notify('MEDIUM', `We blockade ${nationName(b.target)}`, `Our ships hold back ${shut}.`);
  else if (b.target === me) notify(lost >= BLOCKADE.grave ? 'CRITICAL' : 'MEDIUM', `${nationName(by)} blockades us`, `Its ships hold back ${shut.replace('its', 'our')}.${atWar ? '' : ' This is grounds for war.'}`);
  if (atWar) return;
  // spec 5: blockading a country we are not at war with is grounds for war, and costs standing everywhere
  const d = useDiplomacyStore.getState();
  d.addCasusBelli(b.target, by, 'a blockade of its ports', 'blockade');
  d.applyDelta(b.target, by, -BLOCKADE.peace.regard);
  d.worldReaction(by, -BLOCKADE.peace.world);
  if (by === me) losePrestige(BLOCKADE.peace.prestige, `blockaded ${nationName(b.target)} without a war`);
}

/** A turn of it: neutral ships try to run it, and the war score counts it. */
function settle(r: Running, atWar: boolean, lost: number, turn: number, me: string | null): Running {
  const out = { ...r };
  if (atWar) score(r.by, r.target, 'blockade', lost * WAR_SCORE.blockadeTurn);
  const d = useDiplomacyStore.getState();
  // the countries that trade most with it by sea, and are in none of this
  const partners = [...tradeOf(r.target, tradeView()).partners].sort((x, y) => y.exports + y.imports - x.exports - x.imports || (x.id < y.id ? -1 : 1))
    .filter((p) => p.id !== r.by && !mapEnemies(p.id, r.by) && !coBelligerents(p.id, r.by) && portsOf(p.id).length > 0).slice(0, BLOCKADE.neutral.ships);
  const angry: string[] = [], view = tradeView();
  for (const p of partners) {
    const what = neutralRun(`${turn}|${r.by}|${r.target}|${p.id}`, lost, atWar);
    if (what === 'none') continue;
    if (what === 'turned back') out.turned++; else if (what === 'seized') out.seized++; else out.sunk++;
    d.applyDelta(p.id, r.by, -BLOCKADE.neutral.regard[what]);
    if (what === 'sunk') { d.addCasusBelli(p.id, r.by, 'sinking one of its merchant ships', 'shipSunk'); angry.push(p.id); }
    // the cargo belongs to whoever sold it: here the ship's own country, and its best trade with them is what it carries
    const cargo = topGoods(p.id, r.target, view), load = cargo ? `It carried ${SECTORS[sectorOfCategory(cargo)].label.toLowerCase()} sold by ${p.id === me ? 'us' : nationName(p.id)} to ${nationName(r.target)}.` : `It was bound for ${nationName(r.target)}.`;
    if (r.by === me && what !== 'turned back') notify('HIGH', `We ${what === 'sunk' ? 'sank' : 'seized'} a ship of ${nationName(p.id)}`, `${load}${what === 'sunk' ? ' They now have grounds for war.' : ''}`);
    else if (p.id === me) notify(what === 'turned back' ? 'LOW' : 'HIGH', `${nationName(r.by)} ${what === 'turned back' ? 'turned back' : what} one of our ships`, `${load}${what === 'sunk' ? ' We have grounds for war.' : ''}`);
  }
  return out;
}

/* ---- the order ------------------------------------------------------------------------------------------------------ */

export type Answer = { ok: true; says: string } | { ok: false; reason: string };

/** What `target` would lose if `ids` stood at `cells`, before anything is ordered: ports, and the share of its sea trade. */
export function previewBlockade(ids: readonly string[], cells: readonly number[], target: string): { ports: number; share: number } {
  const hours = useSimStore.getState().gameHours;
  const ships = useUnitStore.getState().units.filter((u) => ids.includes(u.id));
  const best = harbourAt(target), held = new Map<number, number>();
  cells.forEach((cell, i) => {
    const here = ships.filter((_, k) => k % cells.length === i);
    const h = holdOf(stationForce(here.map((u) => asForce(ships, { ...u, location: cell }, hours))), 0, forceNeeded(best.get(cell) ?? 0), weatherAt(cell, hours));
    if (h > 0) held.set(cell, h);
  });
  const { cell: open, linked } = openOcean();
  const through = cutBySea(held, linked.length, seaNeighbours, open, (c) => linked[c] === 1);
  const cut = new Map<number, number>();
  for (const [pid, cell] of portsOf(target)) { const c = step(through.get(cell) ?? 0); if (c >= BLOCKADE.noticed) cut.set(pid, c); }
  return { ports: cut.size, share: tradeCut({ target, by: [], held, cut }) };
}

/** Straits held today: whose ships, and the share of the passage they stop (the trade routes of slice S8 read it). */
export function straitsNow(units: readonly Unit[] = useUnitStore.getState().units, gameHours = useSimStore.getState().gameHours): { name: string; cell: number; by: string; against: string; share: number }[] {
  return blockadesNow(units, gameHours, true).flatMap((b) => STRAITS.filter((s) => b.held.has(s.cell)).map((s) => ({ name: s.name, cell: s.cell, by: b.by[0], against: b.target, share: b.held.get(s.cell)! })));
}

/** Send ships to blockade `target` along `cells`: one stretch off a port, a strait, or several in a line. The ships are shared out evenly. */
export function blockadeOrder(ids: readonly string[], cells: readonly number[], target: string): Answer {
  if (target === EVERYONE) return closeStrait(ids, cells);
  const units = useUnitStore.getState().units;
  const ships = ids.map((id) => units.find((u) => u.id === id)).filter((u): u is Unit => !!u);
  if (!ships.length || ships.some((u) => domainOfType(u.type) !== 'naval' || !BLOCKADE.worth[u.type])) return { ok: false, reason: 'Only warships can blockade.' };
  const by = ships[0].nation;
  if (ships.some((u) => u.nation !== by)) return { ok: false, reason: 'These ships serve different countries.' };
  if (target === by || coBelligerents(target, by)) return { ok: false, reason: `${nationName(target)} is on our side.` };
  const ports = portsOf(target);
  if (!ports.length) return { ok: false, reason: `${nationName(target)} has no coast.` };
  if (!cells.length || cells.some((c) => !isSea(c))) return { ok: false, reason: 'Ships blockade from the sea. Pick the water off a port, or a strait.' };
  if (ships.length < cells.length) return { ok: false, reason: `That line is ${cells.length} stretches of sea long and we picked ${ships.length} ship${ships.length === 1 ? '' : 's'}: one for each at least.` };
  if (ships.some((u) => u.strength < NAVAL.damagedAt)) return { ok: false, reason: 'A ship that badly damaged cannot hold a station. Send it to port first.' };
  const would = previewBlockade(ids, cells, target);
  if (!would.ports) {
    const near = ports.reduce((a, b) => (distanceKm(b[1], cells[0]) < distanceKm(a[1], cells[0]) ? b : a));
    return { ok: false, reason: `Ships there would stop nothing: ${nationName(target)} has another way out. The nearest of its ports is ${placeName(near[0])}.` };
  }
  let sent = 0, why = '';
  const orders = { ...useBlockades.getState().orders };
  ships.forEach((u, k) => {
    const cell = cells[k % cells.length];
    const r = u.location === cell && !u.order ? { ok: true as const } : useUnitStore.getState().sail(u.id, cell);
    if (r.ok) { orders[u.id] = target; sent++; } else why ||= ('reason' in r && r.reason) || '';
  });
  if (!sent) return { ok: false, reason: why || 'None of them can get there.' };
  useBlockades.setState({ orders });
  return { ok: true, says: `${sent} ship${sent === 1 ? '' : 's'} on the way. In place they hold back ${pct(would.share)} of ${nationName(target)}'s sea trade.${mapEnemies(by, target) ? '' : ' We are not at war: it gives them grounds for one.'}` };
}

/** Close a strait to all shipping. Every country behind it is blockaded, and gets its grounds for war if we are at peace with it. */
function closeStrait(ids: readonly string[], cells: readonly number[]): Answer {
  const units = useUnitStore.getState().units;
  const ships = units.filter((u) => ids.includes(u.id));
  const strait = cells.length === 1 ? straitAt(cells[0]) : undefined;
  if (!strait) return { ok: false, reason: 'Only a strait can be closed to everyone. Pick one, or pick a country to blockade.' };
  if (!ships.length || ships.some((u) => domainOfType(u.type) !== 'naval' || !BLOCKADE.worth[u.type] || u.nation !== ships[0].nation)) return { ok: false, reason: 'Only warships of one country can close a strait.' };
  if (ships.some((u) => u.strength < NAVAL.damagedAt)) return { ok: false, reason: 'A ship that badly damaged cannot hold a station. Send it to port first.' };
  const orders = { ...useBlockades.getState().orders };
  let sent = 0, why = '';
  for (const u of ships) {
    const r = u.location === strait.cell && !u.order ? { ok: true as const } : useUnitStore.getState().sail(u.id, strait.cell);
    if (r.ok) { orders[u.id] = EVERYONE; sent++; } else why ||= ('reason' in r && r.reason) || '';
  }
  if (!sent) return { ok: false, reason: why || 'None of them can get there.' };
  useBlockades.setState({ orders });
  return { ok: true, says: `${sent} ship${sent === 1 ? '' : 's'} on the way to close ${strait.name}. ${strait.behind ? `Every country on ${strait.behind} loses its way out, and those at peace with us get grounds for war.` : 'Shipping will have to go round.'}` };
}

/** Stand down: the ships stay where they are and let everyone through (at war they go on stopping the enemy). */
export function endBlockade(ids: readonly string[]): void {
  const orders = { ...useBlockades.getState().orders };
  for (const id of ids) delete orders[id];
  useBlockades.setState({ orders });
}
