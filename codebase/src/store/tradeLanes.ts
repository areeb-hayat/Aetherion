/**
 * How goods get from one country to another today (slice S8; war spec 7): over the border, across the sea, or through a neighbour's ports, round whatever is
 * closed. It reads the picture the last turn left (store/tradeState) and answers for a pair: the share that arrives, how much longer the way is, and why.
 */
import { CANALS, STRAITS } from '@/config/straits';
import { LANES } from '@/config/tradeRules';
import { TRADE_MODEL } from '@/config/trade';
import { seaCells, seaNeighbours } from '@/sim/graph';
import { iceKind } from '@/sim/seaways';
import { lanesOf, type Gate, type Lanes, type Voyage } from '@/sim/lanes';
import { distanceKm } from '@/sim/movement';
import { isKnockedOut } from '@/sim/damageChannel';
import { baselineOpinion, dirKey, pairKey } from '@/sim/diplomacy';
import { portCell } from '@/sim/naval';
import { isSovereign } from '@/sim/sovereignty';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { borderNations } from '@/store/borders';
import { borderClosed, useTradeState, T, type HeldGate, type Picture } from '@/store/tradeState';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export const GATES: readonly Gate[] = [...STRAITS.map((s): Gate => ({ name: s.name, cells: [s.cell] })), ...CANALS.map((c): Gate => ({ name: c.name, cells: c.ends }))];
const FIRST_CANAL = STRAITS.length;
/** Ships that hold a gate against everyone. */
export const ALL = '*';
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

/* ---- coasts and the sea between them ------------------------------------------------------------------------------------ */

let coastRev = '';
const coast = new Map<string, readonly number[]>();
let sea: Lanes | null = null;
const usual = new Map<string, Voyage | null>();
const cellsOf = (n: string): readonly number[] => [...new Set(provincesOf(n).map(portCell).filter((c): c is number => c !== null))].sort((a, b) => a - b);
/** The stretches of sea off a country's ports. */
export function coastOf(n: string): readonly number[] {
  const w = useWorldStore.getState(), rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (rev !== coastRev) {
    // land has changed hands: only where a coast really moved do its voyages have to be found again
    coastRev = rev;
    for (const [k, l] of [...coast]) { const c = cellsOf(k); if (c.length !== l.length || c.some((x, i) => x !== l[i])) { coast.set(k, c); sea?.forget(k); for (const p of usual.keys()) if (p.startsWith(`${k}|`) || p.endsWith(`|${k}`)) usual.delete(p); } }
  }
  let hit = coast.get(n);
  if (!hit) coast.set(n, (hit = cellsOf(n)));
  return hit;
}
/** Goods keep out of the ice that lies all year; a port inside it still has its own way out. */
const openWater = (c: number): readonly number[] => (iceKind(c) === 1 ? [...seaNeighbours(c)] : [...seaNeighbours(c)].filter((n) => iceKind(n) !== 1));
function lanes(): Lanes {
  return (sea ??= lanesOf({ size: seaCells(), next: openWater, km: distanceKm }, GATES, coastOf));
}
/** A coast that moved, or a country new to the great trade, is charted in the days before the trade is counted: at most `many` a day, so no single moment carries them all. */
export function chartCoasts(nations: readonly string[], many: number): void {
  for (const n of nations) if (many > 0 && coastOf(n).length && lanes().chart(n)) many--;
}
/** The voyage with everything open. */
export function usualVoyage(a: string, b: string): Voyage | null {
  coastOf(a); coastOf(b);
  const l = lanes(), k = pairKey(a, b);
  let v = usual.get(k);
  if (v === undefined) usual.set(k, (v = l.voyage(a, b, () => false)));
  return v;
}

/* ---- a pair ------------------------------------------------------------------------------------------------------------------ */

export interface Way {
  mode: 'land' | 'sea' | 'overland';
  /** Share of the trade that openly gets there. */
  legal: number;
  /** Share of what is stopped that smugglers bring all the same. */
  leak: number;
  /** How many times as long as the usual way, and the narrow waters and canals it goes through. */
  longer: number; through: readonly string[];
  /** Plain words, worst first. */
  why: readonly string[];
}
export interface Ways {
  way: (a: string, b: string) => Way;
  /** Nothing touches this country's trade with anyone: its ways need not be asked for. */
  calm: (n: string) => boolean;
  /** Whose ports it ships through: its own, or a neighbour's if it has none (null: nobody lets it through). */
  outlet: (n: string) => string | null;
  /** Share of its sea trade its ships still carry, through whoever's ports it uses. */
  open: (n: string) => number;
  everyone: boolean;
}
const LAND: Way = { mode: 'land', legal: 1, leak: 0, longer: 1, through: [], why: [] };
const SEA: Way = { mode: 'sea', legal: 1, leak: 0, longer: 1, through: [], why: [] };
const pct = (x: number) => `${Math.round(x * 100)}%`;

let today: { key: unknown[]; ways: Ways } | null = null;
/** The state of things today, looked up once and asked as often as wanted. */
export function ways(): Ways {
  const d = useDiplomacyStore.getState(), t = useTradeState.getState(), w = useWorldStore.getState();
  // who is fighting whom, without the war records themselves (those are new objects every day of a war)
  const fights = Object.values(d.wars).map((x) => `${x.attacker}>${x.defender}:${x.attackerAllies.join()}/${x.defenderAllies.join()}`).join(';');
  const key: unknown[] = [t.picture, t.borders, d.sanctions, d.severed, fights, w.sovereigntyRev, w.provinceCount, ...CANALS.map((c) => `${controllerOf(c.through)}${wrecked(c.through)}`)];
  if (today && today.key.every((x, i) => x === key[i])) return today.ways;
  today = { key, ways: waysFrom(t.picture) };
  return today.ways;
}
const wrecked = (pid: number) => isKnockedOut(pid, 'PORT') || isKnockedOut(pid, 'RAIL');

/** Whoever holds the ground a canal runs through lets nobody pass it is at war with, embargoes, is embargoed by, or has cut ties with. */
export function canalRule(through: number, owner: string): (n: string) => string | null {
  const d = useDiplomacyStore.getState(), by = controllerOf(through) || owner;
  if (wrecked(through)) return () => 'strikes have wrecked it';
  const embargo = (a: string, b: string) => (d.sanctions[dirKey(a, b)] ?? []).includes('EMBARGO');
  return (n) => (n === by ? null
    : mapEnemies(by, n) || d.wars[pairKey(by, n)] ? `${nm(by)} holds it and is at war with ${nm(n)}`
      : embargo(by, n) || embargo(n, by) ? `${nm(by)} lets no ship of ${nm(n)} through while an embargo stands`
        : d.severed[pairKey(by, n)] ? `${nm(by)} has cut its ties with ${nm(n)}` : null);
}

function waysFrom(picture: Picture): Ways {
  const d = useDiplomacyStore.getState();
  const held = new Map<string, Map<number, HeldGate>>();
  for (const g of picture.gates) { let m = held.get(g.against); if (!m) held.set(g.against, (m = new Map())); if ((m.get(g.gate)?.share ?? 0) < g.share) m.set(g.gate, g); }
  const canals = CANALS.map((c) => canalRule(c.through, c.owner)), everyone = held.has(ALL);
  const shutBy = new Set(Object.keys(T().borders).flatMap((k) => k.split('>')));
  const outlets = new Map<string, string | null>(), calms = new Map<string, boolean>(), free = new Map<string, boolean>(), memo = new Map<string, Way>();
  const openAt = (port: string) => picture.open[port] ?? 1, leakOf = (n: string) => picture.leak[n] ?? 0;
  const embargo = (a: string, b: string) => (d.sanctions[dirKey(a, b)] ?? []).includes('EMBARGO') || (d.sanctions[dirKey(b, a)] ?? []).includes('EMBARGO');

  /** May goods of `n` cross from one country into the next? */
  const passes = (from: string, to: string, n: string) => isSovereign(to) && !borderClosed(from, to) && !mapEnemies(from, to) && !mapEnemies(n, to) && !embargo(n, to) && !d.severed[pairKey(n, to)];
  const outlet = (n: string): string | null => {
    let out = outlets.get(n);
    if (out !== undefined) return out;
    // (an island too small for the map to give it a port still has a landing of its own)
    out = coastOf(n).length || !borderNations(n).size ? n : null;
    const seen = new Set([n]);
    for (let k = 0, ring = [n]; k < LANES.overland && !out && ring.length; k++) {
      const next: string[] = [];
      for (const at of ring) for (const q of [...borderNations(at)].sort()) if (!seen.has(q) && passes(at, q, n)) { seen.add(q); next.push(q); }
      // of the nearest coasts the freest, then the friendliest
      // (friendliest by the regard that lasts: who fears whom changes by the week, and ports do not)
      const score = (q: string) => 1000 * openAt(q) + baselineOpinion(q, n) + (d.deltas[dirKey(q, n)] ?? 0), ports = next.filter((q) => coastOf(q).length);
      if (ports.length) out = ports.reduce((a, b) => (score(b) > score(a) ? b : a));
      ring = next;
    }
    outlets.set(n, out);
    return out;
  };
  const open = (n: string) => { const o = outlet(n); return o === null ? 0 : openAt(o); };
  /** No strait is held against this country and no canal is shut to it. */
  const passable = (n: string) => {
    let v = free.get(n);
    if (v === undefined) free.set(n, (v = !everyone && !held.has(n) && canals.every((c) => !c(n))));
    return v;
  };
  const calm = (n: string) => {
    let v = calms.get(n);
    if (v === undefined) calms.set(n, (v = passable(n) && !shutBy.has(n) && open(n) >= 1));
    return v;
  };
  /** What stands in a gate for cargo between two countries: the share stopped, and why. */
  const stopAt = (gate: number, a: string, b: string): { share: number; why: string } | null => {
    if (gate >= FIRST_CANAL) for (const n of [a, b]) { const why = canals[gate - FIRST_CANAL](n); if (why) return { share: 1, why: `${GATES[gate].name[0].toUpperCase()}${GATES[gate].name.slice(1)} is shut to this trade: ${why}` }; }
    let worst: HeldGate | undefined;
    for (const n of [a, b, ALL]) { const g = held.get(n)?.get(gate); if (g && g.by !== a && g.by !== b && g.share > (worst?.share ?? 0)) worst = g; }
    return worst ? { share: worst.share, why: `${nm(worst.by)} holds ${GATES[gate].name}` } : null;
  };
  const bySea = (a: string, b: string, shut: boolean): Way => {
    const pa = outlet(a), pb = outlet(b), why: string[] = [], leak = Math.max(leakOf(a), leakOf(b));
    const over = (legal: number, ...w: string[]): Way => ({ mode: 'overland', legal, leak, longer: 1, through: [], why: [...why, ...w] });
    if (shut) why.push(`The border between ${nm(a)} and ${nm(b)} is closed`);
    if (pa === null || pb === null) return over(shut ? LANES.closed.none : 0, `No neighbour lets the goods of ${nm(pa === null ? a : b)} through`);
    if (shut && (pa !== a || pb !== b)) return over(LANES.closed.none);
    if (pa === pb || pa === b || pb === a) return over(1, `Through the ports and roads of ${nm(pa === a ? pb : pa)}`);
    let legal = 1;
    for (const [n, p] of [[a, pa], [b, pb]] as const) {
      const o = openAt(p);
      if (o >= 1) continue;
      legal *= o;
      why.push(p === n ? `The ships of ${nm(n)} carry only ${pct(o)} of its sea trade` : `${nm(n)} ships through ${nm(p)}, whose ports pass only ${pct(o)}`);
    }
    if (passable(a) && passable(b)) return { mode: 'sea', legal: legal * (shut ? LANES.closed.bySea : 1), leak, longer: 1, through: [], why };
    const v = usualVoyage(pa, pb);
    if (!v) return over(shut ? LANES.closed.none : legal);
    const stops = new Map<number, { share: number; why: string }>();
    for (let g = 0; g < GATES.length; g++) { const s = stopAt(g, a, b); if (s) stops.set(g, s); }
    let longer = 1, way: Voyage = v, pass = 1;
    if (v.gates.some((g) => stops.has(g))) {
      for (const g of new Set(v.gates)) { const s = stops.get(g); if (s) why.push(s.why); }
      const round = lanes().voyage(pa, pb, (g) => (stops.get(g)?.share ?? 0) >= LANES.avoid);
      if (round) { way = round; longer = Math.max(1, round.length / v.length); if (longer > 1.005) why.push(`Ships go round: the way is ${longer < 1.95 ? `${pct(longer - 1)} longer` : `${longer.toFixed(1)} times as long`}`); }
      for (const g of way.gates) pass = Math.min(pass, 1 - (stops.get(g)?.share ?? 0));
    }
    // a port behind a held strait already counts it: the tightest place on the way decides, it is not paid for twice
    return { mode: 'sea', legal: Math.min(legal, pass) * (shut ? LANES.closed.bySea : 1), leak, longer, through: way.gates.map((g) => GATES[g].name), why };
  };
  const way = (a: string, b: string): Way => {
    const k = pairKey(a, b);
    let hit = memo.get(k);
    if (hit) return hit;
    const near = borderNations(a).has(b), shut = near && borderClosed(a, b);
    // over a border goods simply cross; what sanctions stop there, smugglers may still bring
    if (near && !shut) { const leak = Math.max(leakOf(a), leakOf(b)); hit = leak ? { ...LAND, leak } : LAND; }
    else if (!shut && calm(a) && calm(b)) { const leak = Math.max(leakOf(a), leakOf(b)); hit = leak ? { ...SEA, leak } : SEA; }
    else hit = bySea(a, b, shut);
    memo.set(k, hit);
    return hit;
  };
  return { way, calm, outlet, open, everyone };
}

/** What of a trade still moves when `legal` of it is let through: the rest is smuggled in part, and a longer way costs what distance costs. */
export const arriving = (legal: number, w: Pick<Way, 'leak' | 'longer'>): number =>
  (legal + (1 - legal) * w.leak) * Math.max(1 - LANES.detourMost, w.longer ** -TRADE_MODEL.gravity.distanceDecay);
