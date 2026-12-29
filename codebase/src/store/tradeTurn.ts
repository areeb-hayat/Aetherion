/**
 * The turn of trade (slice S8; war spec 7 and 24.3). The war at sea has said what every port loses and who holds the straits; once a turn this puts the
 * picture together (what each country's ships still carry, who hunts them, what smugglers bring), re-forms the pattern of trade if anything that touches it
 * has changed, and tells every nation's books what share of its trade still moves. It decides nothing about who is blockaded.
 */
import { work } from '@/sim/buildingChannel';
import { RAIDS, SMUGGLE } from '@/config/tradeRules';
import { WAR_SCORE } from '@/config/combatDictionary';
import { TURN_DAYS } from '@/config/stockpiles';
import { gameDate } from '@/lib/format';
import { seaCutOf, seaCuts, straitsHeld } from '@/sim/damageChannel';
import { fearOf } from '@/sim/fearChannel';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { isSea } from '@/sim/naval';
import { h32, unit } from '@/sim/people';
import { raidLoss, type Hunter } from '@/sim/raids';
import { caughtChance, leakShare, willing } from '@/sim/smuggle';
import { isSovereign } from '@/sim/sovereignty';
import { publishTradeView, tradeKept } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { domainOfType, isActive } from '@/sim/units';
import { reachBetween } from '@/sim/war';
import { getNationStat } from '@/features/menu/nationStats';
import { borderNations } from '@/store/borders';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { mapFoesOf, score } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { ALL, coastOf, GATES, ways, arriving } from '@/store/tradeLanes';
import { borderClosed, sanctionedSectors, setTrade, T, useTradeState, weightOfSectors, type HeldGate, type Picture } from '@/store/tradeState';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

const D = () => useDiplomacyStore.getState();
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const TURN_H = TURN_DAYS * 24;
const turnOf = (h: number) => Math.floor(h / TURN_H);
const say = (h: number, severity: Severity, headline: string, detail: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'ECONOMIC', severity, headline, detail });
const step = (x: number) => Math.round(x * 20) / 20;

/* ---- smugglers --------------------------------------------------------------------------------------------------------------- */

/** Who is trying to stop a country's trade, and how much of its sea trade they hold: whoever blockades it, else the biggest country with sanctions on it. */
export function hunterOf(n: string): { id: string; strength: number } | null {
  const cut = seaCutOf(n);
  if (cut && cut.share > 0) return { id: cut.by, strength: cut.share };
  let best: string | null = null, most = -1;
  for (const [k, l] of Object.entries(D().sanctions)) {
    if (!l.length || !k.endsWith(`>${n}`)) continue;
    const from = k.slice(0, k.indexOf('>')), size = getNationStat(from)?.gdp ?? 0;
    if (size > most || (size === most && best !== null && from < best)) { best = from; most = size; }
  }
  return best ? { id: best, strength: 0 } : null;
}
/** The nearest shores a country without neighbours can be reached from in small boats (the map does not move). */
const shores = new Map<string, readonly string[]>();
function shoresOf(n: string): readonly string[] {
  let l = shores.get(n);
  if (!l) {
    const far = [...useWorldStore.getState().nations.keys()].filter((x) => x !== n && isSovereign(x) && coastOf(x).length).map((x) => [x, reachBetween(n, x)] as const);
    shores.set(n, (l = far.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, SMUGGLE.shores).map(([x]) => x)));
  }
  return l;
}
export interface Door { id: string; willing: number; boats: boolean }
/** The countries goods for `n` could slip through while `hunter` tries to stop them, the most willing first. */
export function doorsOf(n: string, hunter: string, h: number): Door[] {
  const d = D(), foes = new Set(mapFoesOf(n)), land = [...borderNations(n)].filter(isSovereign), boats = land.length === 0, shut = T().doors;
  return (boats ? shoresOf(n) : land)
    .filter((x) => x !== hunter && !foes.has(x) && !borderClosed(n, x) && !d.severed[pairKey(n, x)] && !(d.sanctions[dirKey(x, n)] ?? []).length && !((shut[dirKey(n, x)] ?? 0) > h))
    .map((id) => ({ id, boats, willing: willing(d.opinionOf(id, n), d.opinionOf(id, hunter), fearOf(id, hunter)) }))
    .filter((x) => x.willing > 0).sort((a, b) => b.willing - a.willing || (a.id < b.id ? -1 : 1));
}
/** Share of what is stopped that smugglers bring to `n` today. */
export function leakNow(n: string, h: number): number {
  const by = T().honest[n] ? null : hunterOf(n);
  return by ? step(leakShare(doorsOf(n, by.id, h), by.strength) * (1 - work.duty(by.id, 'smugglers'))) : 0;
}
/** Share of a country's trade that is stopped before smugglers do their part, as the last turn left it. */
export const stoppedOf = (n: string): number => { const p = T().picture; return Math.max(1 - (p.open[n] ?? 1), 1 - (p.kept[n] ?? 1)); };

/** Now and then a route is found: the door shuts for a while, and three countries think worse of each other. */
function hunt(needy: readonly string[], h: number, me: string | null): void {
  const R = SMUGGLE.regard;
  for (const n of needy) {
    const by = hunterOf(n)!;
    if (unit('smugglers', n, turnOf(h)) >= caughtChance(stoppedOf(n))) continue;
    const door = doorsOf(n, by.id, h)[0];
    if (!door) continue;
    setTrade((s) => ({ doors: { ...s.doors, [dirKey(n, door.id)]: h + SMUGGLE.shut * TURN_H } }));
    const d = D();
    d.applyDelta(door.id, n, R.door); d.applyDelta(by.id, n, R.runner); d.applyDelta(by.id, door.id, R.hunter);
    if (n === me) say(h, 'MEDIUM', `Our smugglers are caught in ${nm(door.id)}`, `That way in is shut for ${SMUGGLE.shut} turns. ${nm(door.id)} and ${nm(by.id)} think less of us for it.`);
    else if (by.id === me) say(h, 'LOW', `We catch smugglers bringing goods to ${nm(n)}`, `They came through ${nm(door.id)}, which shuts that way for ${SMUGGLE.shut} turns.`);
    else if (door.id === me) say(h, 'MEDIUM', `Smugglers for ${nm(n)} are caught on our soil`, `We shut that way for ${SMUGGLE.shut} turns. ${nm(by.id)} is angry that it came through us.`);
  }
}

/* ---- raiders ------------------------------------------------------------------------------------------------------------------ */

/** Share of its sea trade each country at war loses to enemy ships on the open sea, and to whom most. Those that hold its ports shut are counted there. */
export function raidsNow(): Map<string, { share: number; by: string }> {
  const at = new Map<string, Hunter[]>(), out = new Map<string, { share: number; by: string }>();
  for (const u of useUnitStore.getState().units) {
    if (domainOfType(u.type) !== 'naval' || !isActive(u) || !isSea(u.location)) continue;
    const l = at.get(u.nation);
    if (l) l.push(u); else at.set(u.nation, [u]);
  }
  if (!at.size) return out;
  const hunted = new Set([...at.keys()].flatMap((n) => mapFoesOf(n)));
  for (const n of [...hunted].sort()) {
    if (!coastOf(n).length) continue;
    const by = mapFoesOf(n).filter((f) => at.has(f) && seaCutOf(n)?.by !== f).sort();
    const share = step(raidLoss(by.flatMap((f) => at.get(f)!), at.get(n) ?? []));
    if (share > 0) out.set(n, { share, by: by.reduce((a, b) => (raidLoss(at.get(b)!, []) > raidLoss(at.get(a)!, []) ? b : a)) });
  }
  return out;
}

/* ---- the books ------------------------------------------------------------------------------------------------------------------ */

/** Share of its trade each nation still has, from the pattern of trade as it stands. Those too small to be in the model lose what their own ships cannot carry. */
function keptNow(p: Picture): Record<string, number> {
  const view = tradeView(), out: Record<string, number> = {}, seen = new Set(view.powers);
  for (const n of view.powers) { const k = tradeKept(n, view); if (k !== undefined && k < 0.9995) out[n] = Math.round(k * 1000) / 1000; }
  for (const n of Object.keys(p.open)) if (!seen.has(n)) out[n] = Math.round(arriving(p.open[n], { leak: p.leak[n] ?? 0, longer: 1 }) * 1000) / 1000;
  return out;
}
/** Read the pattern of trade again and tell every nation's books (the monthly pass, and this turn if anything changed). */
export function tradeBooks(): void {
  const s = T(), kept = keptNow(s.picture), was = s.picture.kept, me = playerActor();
  const keys = Object.keys(kept);
  if (keys.length === Object.keys(was).length && keys.every((k) => was[k] === kept[k])) return;
  setTrade((x) => ({ picture: { ...x.picture, kept } }));
  if (me && was[me] !== kept[me]) useEconomyStore.getState().recompute();
}

/** What would make us re-form the pattern before the month is out: ships and borders anywhere, and whatever concerns us. */
function signOf(p: Picture, me: string | null): number {
  const d = D(), s = T(), mine = (r: Record<string, unknown>) => Object.entries(r).filter(([k]) => k.split(/[>|]/).includes(me ?? '')).map(([k, v]) => `${k}=${typeof v === 'object' && !Array.isArray(v) ? '' : String(v)}`).sort().join();
  // (what is smuggled past sanctions between others shifts a little nearly every turn: that waits for the month)
  const w = ways(), leak = Object.entries(p.leak).filter(([n]) => n === me || (p.open[n] ?? 1) < 1);
  return h32(JSON.stringify([p.open, leak, p.gates]), Object.keys(s.borders).sort().join(), mine(d.sanctions), mine(s.sectors), mine(d.tariffs), mine(d.severed), mine(d.wars), me && w.calm(me) ? '' : 'held');
}

/** Once a turn, after the day's fighting at sea and before the market and the depots. */
export function tradeDay(h: number): void {
  const turn = turnOf(h);
  if (T().turn >= turn) return;
  const me = playerActor(), raids = raidsNow(), open: Record<string, number> = {}, raid: Record<string, number> = {}, leak: Record<string, number> = {};
  tidy(h);
  const past = T().picture;
  for (const [n, c] of [...seaCuts()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (c.share > 0) open[n] = 1 - c.share;
  for (const [n, r] of raids) {
    raid[n] = r.share; open[n] = Math.round((open[n] ?? 1) * (1 - r.share) * 1000) / 1000;
    score(r.by, n, 'blockade', r.share * WAR_SCORE.blockadeTurn);
  }
  const needy = [...new Set([...Object.keys(open), ...Object.entries(D().sanctions).filter(([, l]) => l.length).map(([k]) => k.slice(k.indexOf('>') + 1))])].sort().filter((n) => isSovereign(n) && !T().honest[n] && hunterOf(n));
  // what slips past sanctions alone moves slowly: it is looked at again every fourth turn
  for (const n of needy) { const l = turn % 4 && n !== me && open[n] === undefined && past.leak[n] ? past.leak[n] : leakNow(n, h); if (l > 0) leak[n] = l; }
  const gates: HeldGate[] = straitsHeld().map((s) => ({ gate: GATES.findIndex((g) => g.cells[0] === s.cell), against: s.against, by: s.by, share: s.share }));
  const was = past, next: Picture = { open, raid, leak, gates, kept: was.kept };
  const same = JSON.stringify({ ...was, kept: 0 }) === JSON.stringify({ ...next, kept: 0 });
  setTrade(() => ({ turn, ...(same ? {} : { picture: next }) }));
  const sign = signOf(next, me);
  if (sign !== T().sign) {
    setTrade(() => ({ sign }));
    D().refreshTrade();
    publishTradeView(tradeView());
    tradeBooks();
  }
  hunt(needy.filter((n) => (leak[n] ?? 0) > 0), h, me);
  if (me) tellUs(me, h, was, next, raids);
}

/** What has run out: shut doors, promises about duties, and what sanctions that are gone were aimed at. Duties under a trade agreement are dropped. */
function tidy(h: number): void {
  const s = T(), d = D();
  const live = <V,>(r: Record<string, V>, keep: (k: string, v: V) => boolean) => { const l = Object.entries(r); const k = l.filter(([a, b]) => keep(a, b)); return k.length === l.length ? r : Object.fromEntries(k); };
  const doors = live(s.doors, (_k, v) => v > h), pledges = live(s.pledges, (_k, v) => v > h), sectors = live(s.sectors, (k) => (d.sanctions[k] ?? []).includes('SANCTIONS'));
  const told = live(s.told, (_k, v) => v > h - 26 * TURN_H);
  if (doors !== s.doors || pledges !== s.pledges || sectors !== s.sectors || told !== s.told) setTrade(() => ({ doors, pledges, sectors, told }));
  for (const k of Object.keys(d.tariffs)) { const [a, b] = k.split('>'); if ((d.treaties[pairKey(a, b)] ?? []).includes('TRADE')) d.setTariff(a, b, 0); }
}

function tellUs(me: string, h: number, was: Picture, next: Picture, raids: ReadonlyMap<string, { share: number; by: string }>): void {
  const once = (k: string, f: () => void) => { if (T().told[k] !== undefined) return; setTrade((s) => ({ told: { ...s.told, [k]: h } })); f(); };
  const r = raids.get(me);
  if (r && r.share >= RAIDS.noticed) once('raids', () => say(h, 'HIGH', `${nm(r.by)} hunts our merchant ships`, `We lose ${pct(r.share)} of our sea trade on the open sea. Warships of ours at sea keep raiders off.`));
  for (const [n, x] of raids) if (x.by === me && x.share >= RAIDS.noticed) once(`raid:${n}`, () => say(h, 'LOW', `Our ships hunt the trade of ${nm(n)}`, `It loses ${pct(x.share)} of its sea trade on the open sea.`));
  const held = (p: Picture) => new Set(p.gates.filter((g) => g.by !== me && (g.against === me || g.against === ALL)).map((g) => g.gate));
  const before = held(was);
  for (const g of held(next)) {
    const x = next.gates.find((y) => y.gate === g && y.by !== me)!;
    if (!before.has(g)) once(`gate:${g}`, () => say(h, 'HIGH', `${nm(x.by)} holds ${GATES[g].name}`, `Our trade that went that way goes round where it can, and costs more for it. Where there is no way round, ${pct(x.share)} of it is lost.`));
  }
}

/* ---- for the screens -------------------------------------------------------------------------------------------------------------- */

/** How heavily sanctions sit on a pair, for the words: the share of full sanctions A has on B. */
export const aimedShare = (a: string, b: string): number => weightOfSectors(sanctionedSectors(a, b));
export { useTradeState };
