/**
 * The rest of a real war (P-036, config/warfare): missile and interceptor
 * stocks, overflight permission, sea mines, coastal batteries, satellites,
 * cyber attacks and civilian harm. The player and the AI go through the same
 * functions. Persisted ('aetherion-warfare').
 */
import { die } from '@/store/census';
import { peopleOf } from '@/store/provinceLife';
import { work } from '@/sim/buildingChannel';
import { skyClosed } from '@/store/tradeState';
import { hosts } from '@/sim/leaseChannel';
import { givesPassage } from '@/config/diplomacy';
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STOCKS, OVERFLIGHT, SEA_MINES, CYBER, HARM, EW } from '@/config/warfare';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { reachKm } from '@/sim/reach';
import { isActive, domainOfType, unitName, effectiveness, type Unit } from '@/sim/units';
import { fireOn, shareLost } from '@/sim/specFire';
import { dirKey, inDefencePact } from '@/sim/diplomacy';
import { statecraft } from '@/sim/statecraftChannel';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { losePrestige } from '@/store/prestige';
import { isSovereign } from '@/sim/sovereignty';
import { KM_PER_UNIT } from '@/config/units';
import { MAP } from '@/config/gameConfig';
import { bumpAnger } from '@/store/occupation';
import { useUnitStore, mapEnemies, coBelligerents, controllerOf } from '@/store/unitStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { hitBuilding, sitesCoded, useBuildingStore } from '@/store/buildings';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { pushUnrest } from '@/store/emblemStore';
import { computingOf, fieldedAtStart, knows } from '@/store/research';
import { COMPUTING } from '@/config/research';
import { MISSILES, MISSILE_IDS, START_MISSILES, type MissileId } from '@/config/armsDictionary';
import { isSea } from '@/sim/naval';
import type { SkyState } from '@/sim/airFight';
import type { SiloState } from '@/store/silos';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;

export interface Stock { cruise: number; ballistic: number; interceptor: number }
/** What a country holds, by type of missile, and its interceptors. */
export type Rounds = Record<MissileId | 'interceptor', number>;
const NO_ROUNDS = { ...Object.fromEntries(MISSILE_IDS.map((id) => [id, 0])), interceptor: 0 } as Rounds;
export interface Minefield { nation: string; strength: number }

interface State {
  stocks: Record<string, Rounds>;
  /** Sea mines by sea cell. */
  mines: Record<number, Minefield>;
  /** Civilians killed, by `attacker>victim`. */
  harm: Record<string, number>;
  /** gameHours of each nation's last cyber attack. */
  cyberAt: Record<string, number>;
  /** Missiles each site, battery and ship has shot at this turn (config/combatDictionary AIR_WAR.shotsPerTurn). */
  shots: { turn: number; used: Record<string, number> };
  /** Who held each sky the player's fighters patrol, yesterday. */
  skies: Record<number, SkyState>;
  /** What each silo has loaded, what it is aimed at, and when it can fire again (store/silos). */
  silos: Record<string, SiloState>;
  reset: () => void;
}

export const useWarfare = create<State>()(
  persist(
    (set) => ({ silos: {}, stocks: {}, mines: {}, harm: {}, cyberAt: {}, shots: { turn: -1, used: {} }, skies: {}, reset: () => set({ silos: {}, stocks: {}, mines: {}, harm: {}, cyberAt: {}, shots: { turn: -1, used: {} }, skies: {} }) }),
    { name: 'aetherion-warfare', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ silos: s.silos, stocks: s.stocks, mines: s.mines, harm: s.harm, cyberAt: s.cyberAt, shots: s.shots, skies: s.skies }) },
  ),
);

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail });
}
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? `#${pid}`;
/** A steady 0..1 draw from a string: the same campaign plays the same way. */
export function draw(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return ((Math.imul(h, 2246822507) >>> 0) % 100000) / 100000;
}

/* -- stocks ---------------------------------------------------------------- */

const classOf = (id: MissileId): 'cruise' | 'ballistic' => (MISSILES[id].as === 'CRUISE' ? 'cruise' : 'ballistic');
/** What a country opens with, by type: its budget says how many of each class, what it knew before the campaign says of which types. */
export function openingRounds(nation: string): Rounds {
  const bn = forcesOf(nation, 0).budget / 1e9;
  const out = { ...NO_ROUNDS, CRUISE: Math.round(bn * STOCKS.cruisePerBn), SRBM: Math.round(bn * STOCKS.ballisticPerBn), interceptor: Math.round(bn * STOCKS.interceptorPerBn) };
  const all = { cruise: out.CRUISE, ballistic: out.SRBM };
  for (const [id, share] of Object.entries(START_MISSILES.split) as [MissileId, number][]) {
    if (!fieldedAtStart(nation, MISSILES[id].tech!)) continue;
    const n = Math.round(all[classOf(id)] * share);
    out[id] = n; out[classOf(id) === 'cruise' ? 'CRUISE' : 'SRBM'] -= n;
  }
  return out;
}
export const roundsOf = (nation: string): Rounds => useWarfare.getState().stocks[nation] ?? openingRounds(nation);
/** The same by class: what the air war counts. */
export function stockOf(nation: string): Stock {
  const r = roundsOf(nation), out: Stock = { cruise: 0, ballistic: 0, interceptor: r.interceptor };
  for (const id of MISSILE_IDS) out[classOf(id)] += r[id];
  return out;
}
/** Take up to `n` rounds of a type, or of a class (the plain type first); how many were there. */
export function spendStock(nation: string, kind: keyof Stock | MissileId, n: number): number {
  const next = { ...roundsOf(nation) };
  let left = n;
  for (const id of kind === 'cruise' || kind === 'ballistic' ? MISSILE_IDS.filter((m) => classOf(m) === kind) : [kind]) {
    const got = Math.min(left, next[id]);
    next[id] -= got; left -= got;
  }
  if (left < n) useWarfare.setState((s) => ({ stocks: { ...s.stocks, [nation]: next } }));
  return n - left;
}
/** Missiles off a line, or bought: into the stock. */
export function addMissiles(nation: string, id: MissileId | 'interceptor', n: number): void {
  const cur = roundsOf(nation);
  useWarfare.setState((s) => ({ stocks: { ...s.stocks, [nation]: { ...cur, [id]: cur[id] + n } } }));
}

/** Shots this site, battery or ship has already fired at missiles this turn, and the record of more. */
export const shotsUsed = (id: string, turn: number): number => { const s = useWarfare.getState().shots; return s.turn === turn ? s.used[id] ?? 0 : 0; };
export function useShots(turn: number, spent: ReadonlyMap<string, number>): void {
  if (!spent.size) return;
  const cur = useWarfare.getState().shots;
  const used = cur.turn === turn ? { ...cur.used } : {};
  for (const [id, n] of spent) used[id] = (used[id] ?? 0) + n;
  useWarfare.setState({ shots: { turn, used } });
}

/* -- overflight ------------------------------------------------------------ */

const CELL = OVERFLIGHT.nearKm / KM_PER_UNIT;
let grid: Map<string, number[]> | null = null;
let gridOf: unknown = null;
/** The land province nearest a map point, within `nearKm`. */
function provinceAt(x: number, y: number): number | undefined {
  const provinces = useWorldStore.getState().provinces;
  if (!grid || gridOf !== provinces) {
    grid = new Map();
    gridOf = provinces;
    for (const p of provinces.values()) {
      if (p.isSea) continue;
      const k = `${Math.floor(p.centroid[0] / CELL)},${Math.floor(p.centroid[1] / CELL)}`;
      const list = grid.get(k);
      if (list) list.push(p.id);
      else grid.set(k, [p.id]);
    }
  }
  let best: number | undefined;
  let bestD = CELL * CELL;
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) {
    for (const id of grid.get(`${i},${j}`) ?? []) {
      const c = provinces.get(id)!.centroid;
      const d = (c[0] - x) ** 2 + (c[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = id; }
    }
  }
  return best;
}

/** The first neutral that refuses `nation` the air between two provinces, or null. */
export function overflightBlocker(nation: string, from: number, to: number): string | null {
  const provinces = useWorldStore.getState().provinces;
  const a = provinces.get(from)?.centroid, b = provinces.get(to)?.centroid;
  if (!a || !b) return null;
  let dx = b[0] - a[0];
  if (Math.abs(dx) > MAP.worldPeriod / 2) dx -= Math.sign(dx) * MAP.worldPeriod;
  const dy = b[1] - a[1];
  const steps = Math.ceil((Math.hypot(dx, dy) * KM_PER_UNIT) / OVERFLIGHT.stepKm);
  const d = useDiplomacyStore.getState();
  const target = controllerOf(to);
  for (let i = 1; i < steps; i++) {
    let x = a[0] + (dx * i) / steps;
    if (Math.abs(x) > MAP.worldPeriod / 2) x -= Math.sign(x) * MAP.worldPeriod;
    const pid = provinceAt(x, a[1] + (dy * i) / steps);
    if (pid === undefined) continue;
    const n = controllerOf(pid);
    if (!n || n === nation || n === target || !isSovereign(n)) continue;
    if (mapEnemies(n, nation) || coBelligerents(n, nation) || inDefencePact(n, nation)) continue;
    if (skyClosed(n, nation) && !hosts(n, nation)) return n;
    if (givesPassage(d.pairMods(n, nation).treaties) || d.opinionOf(n, nation) >= OVERFLIGHT.friendly || hosts(n, nation)) continue; // (a host lets its guests come and go)
    return n;
  }
  return null;
}

/* -- electronic warfare ----------------------------------------------------- */

/** A radar station of `nation`'s side near `pid`. */
export const radarNear = (nation: string, pid: number): boolean => work.warned(nation, pid);

/** What a package meets from `defender`'s air defence around `pid`, as a factor: a radar station cues it. */
export const airDefenceFactor = (defender: string, pid: number): number => (radarNear(defender, pid) ? EW.radar : 1);

/* -- sea mines ---------------------------------------------------------------- */

/** Lay a field where a ship or submarine of ours is at sea. */
export function laySeaMines(unitId: string): { ok: boolean; reason?: string } {
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  if (!u || !SEA_MINES.layers.includes(u.type)) return { ok: false, reason: 'Only a submarine, frigate or destroyer lays mines' };
  if (!isActive(u) || u.order) return { ok: false, reason: 'It is under other orders' };
  if (!isSea(u.location)) return { ok: false, reason: 'It must be at sea' };
  const cur = useWarfare.getState().mines[u.location];
  if (cur && cur.nation === u.nation && cur.strength > 0.9) return { ok: false, reason: 'The field there is already full' };
  useWarfare.setState((s) => ({ mines: { ...s.mines, [u.location]: { nation: u.nation, strength: 1 } } }));
  if (u.nation === playerActor()) notify('INFO', `${unitName(u)} lays mines`, placeName(u.location));
  return { ok: true };
}

/** A day of mines and coastal batteries against ships: share lost by unit id.
 *  Also sweeps and ages the fields. */
export function seaHazardsDay(units: readonly Unit[]): Map<string, number> {
  const losses = new Map<string, number>();
  const hit = (id: string, l: number) => losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - Math.min(1, l)));
  const mines = { ...useWarfare.getState().mines };
  const ships = units.filter((u) => domainOfType(u.type) === 'naval' && isActive(u) && u.strength > 0);
  for (const [k, field] of Object.entries(mines)) {
    const cell = Number(k);
    let strength = field.strength - SEA_MINES.decay;
    for (const u of ships) {
      if (u.location !== cell) continue;
      if (mapEnemies(u.nation, field.nation)) hit(u.id, SEA_MINES.damage * field.strength);
      // Its own side does not sweep its own field.
      if ((u.type === 'FRIGATE' || u.type === 'DESTROYER') && mapEnemies(u.nation, field.nation)) strength -= SEA_MINES.sweep;
    }
    if (strength <= 0) delete mines[cell];
    else mines[cell] = { ...field, strength };
  }
  useWarfare.setState({ mines });
  for (const b of units) {
    if (b.type !== 'COASTAL' || !isActive(b) || b.strength <= 0) continue;
    const km = reachKm(b);
    const prey = ships.filter((s) => s.type !== 'SUBMARINE' && isSea(s.location) && mapEnemies(s.nation, b.nation) && distanceKm(b.location, s.location) <= km).sort((x, y) => (x.id < y.id ? -1 : 1))[0];
    // A salvo is a dozen missiles from the national stock.
    // what the salvo does is the dictionary's: the battery's damage on a ship, on that hull
    if (prey && spendStock(b.nation, 'cruise', 2) > 0) hit(prey.id, shareLost(fireOn(b, 'ship', effectiveness(b)), prey));
  }
  return losses;
}

/* -- cyber ------------------------------------------------------------------- */

/** Black out a province's grid by network attack. */
export const hasCommand = (n: string): boolean => sitesCoded(CYBER.command.code).some((s) => s.nation === n && s.doneAt <= useSimStore.getState().gameHours);
/** The chance that an attack of `by` on `on` works. */
export const cyberOdds = (by: string, on: string): number => ((knows(on, 'cyber') ? CYBER.defendedOdds : CYBER.odds) + (hasCommand(by) ? CYBER.command.adds : 0)) * (hasCommand(on) ? CYBER.command.guards : 1);
/** The factories that stand in a province: what a cyber attack can wreck. */
export const worksThere = (pid: number) => (useBuildingStore.getState().sites[pid] ?? []).filter((s) => s.code.startsWith('IND-') && s.doneAt <= useSimStore.getState().gameHours);
export function cyberAttack(pid: number, nation = playerActor() ?? '', what: 'grid' | 'works' = 'grid'): { ok: boolean; reason?: string; worked?: boolean; traced?: boolean } {
  const t = useSimStore.getState().gameHours;
  if (!knows(nation, 'cyber')) return { ok: false, reason: 'Needs research: Cyber warfare' };
  const owner = controllerOf(pid);
  if (!owner || owner === nation) return { ok: false, reason: 'Pick a province of another nation' };
  if (what === 'works' && !hasCommand(nation)) return { ok: false, reason: 'Only a cyber command reaches into factories' };
  if (what === 'works' && !worksThere(pid).length) return { ok: false, reason: 'No factory stands there' };
  const c = computingOf(nation); if (c.made - c.used < COMPUTING.attack) return { ok: false, reason: c.made ? 'Our data centres are busy with research' : 'Needs Computing: build a data centre' };
  const last = useWarfare.getState().cyberAt[nation];
  if (last !== undefined && t - last < CYBER.cooldownDays * DAY) return { ok: false, reason: `Our access takes time to rebuild (${turnWord(Math.ceil(CYBER.cooldownDays - (t - last) / DAY))})` };
  useWarfare.setState((s) => ({ cyberAt: { ...s.cyberAt, [nation]: t } }));
  const key = `cyber:${nation}:${pid}:${Math.floor(t / DAY)}`;
  const worked = draw(key) < cyberOdds(nation, owner);
  const traced = draw(`${key}:trace`) < CYBER.traced;
  if (worked && what === 'works') for (const s of worksThere(pid)) hitBuilding(s.id, 'sabotage', t, CYBER.wrecks); else if (worked) useUnitStore.getState().knockOut(pid, 'POWER', CYBER.days);
  if (traced) useDiplomacyStore.getState().applyDelta(owner, nation, CYBER.opinion);
  const me = playerActor();
  if (nation === me) notify('MEDIUM', worked ? what === 'works' ? `The machines of ${placeName(pid)} run wild` : `${placeName(pid)} goes dark` : `The attack on ${placeName(pid)} fails`, traced ? `${nationName(owner)} has traced it to us.` : 'Nobody can prove it was us.');
  else if (owner === me && worked) notify('HIGH', what === 'works' ? `Cyber attack wrecks the factories of ${placeName(pid)}` : `Cyber attack blacks out ${placeName(pid)}`, traced ? `Traced to ${nationName(nation)}.` : 'We cannot tell who did it.');
  return { ok: true, worked, traced };
}

/* -- civilian harm ------------------------------------------------------------ */

/** Record the civilians a strike killed, and what the world makes of it. */
export const harmOf = (pid: number, how: 'air' | 'missile' | 'infra', targetLoss: number): number => Math.round(peopleOf(pid) * HARM[how] * Math.min(1, targetLoss) * (1 - work.duty(controllerOf(pid), 'dead', pid)));
export function civilianHarm(by: string, victim: string, pid: number, how: 'air' | 'missile' | 'infra', targetLoss: number, zone?: number): number {
  const dead = die(pid, harmOf(pid, how, targetLoss), 'war', zone); if (dead > 0) bumpAnger(pid, by, Math.min(12, 1 + dead / 100));
  return civiliansKilled(by, victim, dead);
}

/** Lay `dead` civilians at a country's door, without a word from the world (nuclear weapons are judged on their own). */
export const blame = (by: string, victim: string, dead: number): void => { if (dead > 0 && by !== victim) useWarfare.setState((s) => ({ harm: { ...s.harm, [`${by}>${victim}`]: (s.harm[`${by}>${victim}`] ?? 0) + dead } })); };
/** `dead` civilians of `victim` laid at `by`'s door (strikes and sieges alike), and the condemnation each round number of them brings. */
export function civiliansKilled(by: string, victim: string, dead: number): number {
  if (dead <= 0) return 0;
  const k = `${by}>${victim}`;
  const before = useWarfare.getState().harm[k] ?? 0;
  useWarfare.setState((s) => ({ harm: { ...s.harm, [k]: before + dead } }));
  if (Math.floor((before + dead) / HARM.condemnEvery) > Math.floor(before / HARM.condemnEvery)) {
    const d = useDiplomacyStore.getState();
    const friends = [...useWorldStore.getState().nations.keys()].filter((n) => n !== by && n !== victim && isSovereign(n) && d.opinionAbove(n, victim, 20));
    d.applyDeltas(friends, by, HARM.opinion);
    d.applyDelta(victim, by, HARM.opinion * 2);
    // the first outcry is the loudest: without this a few weeks of bombing put nearly every province of the attacker in revolt
    pushUnrest(by, HARM.unrest / (1 + Math.floor(before / HARM.condemnEvery)));
    const me = playerActor(), crime = before + dead >= HARM.crimeAt;
    statecraft().shame(by, HARM.infamy);
    if (by === me) losePrestige(HARM.prestige, 'killed civilians');
    const angry = !crime ? [] : friends.filter((n) => n !== me && ACTING_POWERS.includes(n) && !(d.sanctions[dirKey(n, by)] ?? []).includes('SANCTIONS')).map((n) => ({ n, o: d.opinionOf(n, by) }))
      .filter((x) => x.o < HARM.dislike).sort((a, b) => a.o - b.o || (a.n < b.n ? -1 : 1)).slice(0, HARM.sanctions).map((x) => x.n);
    for (const n of angry) d.aiAct(n, by, 'sanctions', by === me ? 'answering our crimes against civilians' : `answering crimes against the people of ${nationName(victim)}`);
    if (by === me || victim === me) notify('HIGH', by === me ? 'The world condemns the civilians we have killed' : `${nationName(by)} is condemned for killing our civilians`,
      `${(before + dead).toLocaleString('en-US')} civilians dead so far.${crime ? ' The world calls it a crime.' : ''}${angry.length ? ` Sanctions come from ${angry.map(nationName).join(', ')}.` : ''}`);
  }
  return dead;
}

/** What a battle's report says of it, once the world calls it a crime. */
export function crimeWords(us: string, them: string): string[] {
  const line = (n: number, whose: string, dead: string) => (n >= HARM.crimeAt ? [`The world calls it a crime: ${whose} strikes and sieges have killed ${n.toLocaleString('en-US')} ${dead}.`] : []);
  return [...line(civilianDead(us, them), 'our', 'of their civilians'), ...line(civilianDead(them, us), 'their', 'of our civilians')];
}
export const civilianDead = (by: string, victim: string): number => useWarfare.getState().harm[`${by}>${victim}`] ?? 0;

/* -- the month and the AI ------------------------------------------------------ */

let lastDay = -1;
/** Daily: stocks refill monthly; anti-satellite kills; the AI's mines and cyber. */
export function tickWarfare(t: number): void {
  const day = Math.floor(t / DAY);
  if (day === lastDay) return;
  const newMonth = lastDay >= 0 && Math.floor(day / 30) !== Math.floor(lastDay / 30);
  lastDay = day;
  if (!newMonth) return;
  const month = Math.floor(day / 30);
  const me = playerActor();

  const stocks = { ...useWarfare.getState().stocks };
  // interceptors come with the air defences; missiles come from plants (store/plants)
  for (const [n, s] of Object.entries(stocks)) {
    const full = openingRounds(n).interceptor;
    stocks[n] = { ...s, interceptor: Math.max(s.interceptor, Math.min(full, s.interceptor + Math.ceil(full * STOCKS.monthly))) };
  }
  useWarfare.setState({ stocks });


  // The AI: ships off an enemy port mine it; a cyber power blacks out an enemy's best province.
  const wars = Object.values(useDiplomacyStore.getState().wars);
  const sides = [...new Set(wars.flatMap((w) => [w.attacker, w.defender]))].filter((n) => n !== me);
  for (const n of sides) {
    const ship = useUnitStore.getState().units.find((u) => u.nation === n && SEA_MINES.layers.includes(u.type) && !u.order && isActive(u) && isSea(u.location)
      && !useWarfare.getState().mines[u.location]);
    if (ship && draw(`mine:${n}:${month}`) < 0.3) laySeaMines(ship.id);
    if (!knows(n, 'cyber')) continue;
    const foe = wars.map((w) => (w.attacker === n ? w.defender : w.defender === n ? w.attacker : null)).find(Boolean);
    if (!foe) continue;
    const world = useWorldStore.getState().provinces;
    const best = [...provincesOf(foe)].sort((a, b) => (world.get(b)?.data.value ?? 0) - (world.get(a)?.data.value ?? 0) || a - b)[0];
    if (best !== undefined) cyberAttack(best, n);
  }
}

export const resetWarfare = () => {
  lastDay = -1;
  useWarfare.getState().reset();
};
