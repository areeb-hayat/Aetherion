/**
 * The grids (docs/SPEC_CLEAR_PLAY.md 4): what every country's stations make this turn and who gets it. Its old stations follow its real electricity and stand with its people:
 * a province lost or struck takes its share of them along. New stations add to them, by the fuel there is. Clean Power is used first, then the atom, then the new stations that
 * burn Energy, then the old ones, so that whatever is built saves the fuel of what is dearer. All of it is worked out from saved state; only our choice, and what we were told, is kept.
 */
import { coolingOf } from '@/sim/seasons';
import { work } from '@/sim/buildingChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILD_RULES_OF } from '@/config/buildings';
import { ATOM_STATION, drawsGw, FIRES, GRID, groupOfWorks, makesGw, POWER_GROUPS, type Fire, type PowerGroup } from '@/config/grid';
import { STOCK_RULES, TURN_DAYS } from '@/config/stockpiles';
import { firedAtFirst, firstDay, livingFactor, oldRate, type Old } from '@/sim/oldGrid';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { DAM } from '@/config/dams';
import { lakeShare } from '@/sim/dams';
import { isKnockedOut, knockedOut } from '@/sim/damageChannel';
import { yearsElapsed } from '@/sim/growth';
import { ALWAYS } from '@/config/projects';
import { greatWorks } from '@/sim/greatWorks';
import { oreOf, stepGain } from '@/sim/oreChannel';
import { gridWork, NO_GRID, publishGrids, shareOut, type Grid } from '@/sim/powerChannel';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { isSovereign, sovereignOf } from '@/sim/sovereignty';
import { unmetOf } from '@/sim/stockChannel';
import { energyAtFirst } from '@/sim/stockpiles';
import { stateAt, useBuildingStore } from '@/store/buildings';
import { dealsNow } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { stockView } from '@/store/stockpiles';
import { mapSides, useUnitStore } from '@/store/unitStore';
import { earnerOf, takenShare } from '@/store/zoneHold';
import { useWorldStore } from '@/store/worldStore';

const TURN_H = TURN_DAYS * 24, SUN_AND_WIND = new Set(['PWR-03', 'PWR-04', 'SEA-02']);
interface State { /** What we cut first. */ cut: PowerGroup; /** 0: enough; 1: told that it runs short next turn; 2: told that it is short. */ told: 0 | 1 | 2; /** The stations that burn something, in the order we fire them up. */ order: Fire[] }
const fresh = (): State => ({ cut: 'civil', told: 0, order: [...FIRES] });
export const useGrid = create<State>()(persist(fresh, { name: 'aetherion-grid', version: 2, storage: deferredStorage<State>() }));
export const resetGrid = (): void => useGrid.setState(fresh(), true);

/* ---- the old stations ----------------------------------------------------------------------------------------------------- */

const none = (): Old => ({ need: 0, fuel: 0, atom: 0, clean: 0 });
const KEYS = ['need', 'fuel', 'atom', 'clean'] as const;
/** `burn`: the Energy the old stations of coal and gas take a turn when all of them run. */
let memo: { key: string; at: Map<number, Old>; of: Map<string, Old>; rate: Map<string, number> } | null = null;
/** What an old station of this country takes for a gigawatt: from the Energy it really used (sim/stockpiles). */
const rateOf = (home: string, o: Old): number => oldRate(o, energyAtFirst(home));
/** By province and by country, as the borders stand: people carry their need and their stations with them. */
function oldNow() {
  const w = useWorldStore.getState(), key = `${w.provinceCount}:${w.sovereigntyRev}`; if (memo?.key === key) return memo;
  const people = new Map<string, number>(), at = new Map<number, Old>(), of = new Map<string, Old>(), first = new Map<string, Old>();
  const land = [...w.provinces.values()].filter((p) => !p.isSea && p.nationId && p.data.population > 0), homeOf = (id: number, now: string) => w.home.get(id) ?? now;
  for (const p of land) { const h = homeOf(p.id, p.nationId!); people.set(h, (people.get(h) ?? 0) + p.data.population); }
  for (const p of land) {
    const h = homeOf(p.id, p.nationId!), all = first.get(h) ?? first.set(h, firstDay(h, people.get(h)!)).get(h)!, share = p.data.population / people.get(h)!, who = sovereignOf(p.nationId!);
    const mine = none(), sum = of.get(who) ?? of.set(who, none()).get(who)!; for (const k of KEYS) { mine[k] = all[k] * share; sum[k] += mine[k]; } at.set(p.id, mine);
  }
  const rate = new Map<string, number>(), sum = new Map<string, [number, number]>();
  for (const p of land) { const o = at.get(p.id)!, n = sovereignOf(p.nationId!), h = homeOf(p.id, p.nationId!), e = sum.get(n) ?? sum.set(n, [0, 0]).get(n)!, run = firedAtFirst(o); e[0] += run; e[1] += run * rateOf(h, first.get(h)!); }
  for (const [n, [gw, burnt]] of sum) rate.set(n, gw > 0 ? burnt / gw : GRID.oldBurn);
  return (memo = { key, at, of, rate });
}

/* ---- one turn's Power ----------------------------------------------------------------------------------------------------- */

interface Ask { /** The hour it is worked out for. */ at: number; /** Only this country (left out: all). */ only?: string; /** Share of full work its fuel allows; left out: what went short last turn. */ energy?: number; oil?: number; atom?: number; cut?: PowerGroup; order?: readonly Fire[] }
/** What every new station and works adds: capacity by kind, and draw by group. */
interface Added { atom: number; clean: number; gas: number; coal: number; oil: number; need: Record<PowerGroup, number> }
const nothing = (): Added => ({ atom: 0, clean: 0, gas: 0, coal: 0, oil: 0, need: { towns: 0, civil: 0, arms: 0 } });

/** Every line of Power between two countries that runs today (store/powerLines ends the ones that cannot). */
const linesOf = () => dealsNow().power ?? [];

export function reckon(q: Ask): Map<string, Grid> {
  const { at: t } = q, old = oldNow(), U = useUnitStore.getState(), years = yearsElapsed(t), me = playerActor(), out = new Map<string, Grid>();
  const add = new Map<string, Added>(), of = (n: string) => add.get(n) ?? add.set(n, nothing()).get(n)!, move = new Map<string, Old>(), shift = (n: string) => move.get(n) ?? move.set(n, none()).get(n)!;
  const want = (n: string) => !q.only || n === q.only;
  // ground another country holds, and stations that were struck
  for (const [p, holder] of Object.entries(U.control)) {
    const pid = Number(p), o = old.at.get(pid), owner = useWorldStore.getState().provinces.get(pid)?.nationId; if (!o || !owner || sovereignOf(owner) === sovereignOf(holder)) continue;
    const from = shift(sovereignOf(owner)), to = shift(sovereignOf(holder)), part = takenShare(pid, holder); for (const k of KEYS) { from[k] -= o[k]; to[k] += o[k] * (k === 'need' ? 1 : part); }
  }
  for (const pid of knockedOut('POWER')) { const o = old.at.get(pid), who = U.control[pid] ?? useWorldStore.getState().provinces.get(pid)?.nationId; if (!o || !who) continue; const m = shift(sovereignOf(who)); for (const k of ['fuel', 'atom', 'clean'] as const) m[k] -= o[k]; }
  // what was built since
  for (const [p, list] of Object.entries(useBuildingStore.getState().sites)) for (const x of list) {
    // a great old dam is in its country's own stations: what is lost of it is taken from them, and whoever holds it now has it
    if (x.seed && x.code === DAM.code && x.zone !== undefined) {
      const pid = Number(p), holder = earnerOf(pid, x.zone) || x.nation, from = sovereignOf(x.nation), to = sovereignOf(holder), v = stateAt(x, t), left = isKnockedOut(pid, 'POWER') ? 0 : v.output * lakeShare(x.zone), gw = makesGw(x.code, x.zone);
      if (from === to) { if (left < 1) shift(from).clean -= gw * (1 - left); } else { shift(from).clean -= gw; shift(to).clean += gw * left * takenShare(pid, holder); }
      continue;
    }
    if (t < x.doneAt || x.seed) continue; const gw = makesGw(x.code, x.zone) * (x.code === DAM.code && x.zone !== undefined ? lakeShare(x.zone) : 1), draw = drawsGw(x.code); if (!gw && !draw) continue;
    const pid = Number(p), who = earnerOf(pid, x.zone) || x.nation, n = sovereignOf(who); if (!n || !want(n)) continue;
    const v = stateAt(x, t), a = of(n);
    if (draw) { a.need[groupOfWorks(x.code)] += draw * (v.state === 'intact' ? 1 : 0.5); continue; }
    if (stoppedBySiege(pid, x.zone) || isKnockedOut(pid, 'POWER')) continue;
    const works = gw * v.output * Math.min(1, (t - x.doneAt) / (BUILD_RULES_OF.rampDays * 24)) * (who === x.nation ? 1 : takenShare(pid, who)) * (1 + (SUN_AND_WIND.has(x.code) ? oreOf(n, 'lithium') + work.duty(n, 'sun') : x.code === ATOM_STATION ? stepGain(n, 'atom') : 0));
    a[x.code === ATOM_STATION ? 'atom' : x.code === 'PWR-07' ? 'gas' : x.code === 'PWR-01' ? 'coal' : x.code === 'PWR-08' ? 'oil' : 'clean'] += works;
  }
  for (const i of U.installations) if ((i.added ?? 0) > 0 && want(sovereignOf(i.nation))) of(sovereignOf(i.nation)).need.arms += (GRID.base[i.kind] ?? 0) * i.added!;
  const lines = linesOf(), fights = new Set(Object.values(useDiplomacyStore.getState().wars).flatMap((w) => { const s = mapSides(w); return [...s.attackers, ...s.defenders]; }));
  for (const [n, o] of old.of) {
    if (!want(n) || !isSovereign(n)) continue;
    const m = move.get(n), a = add.get(n) ?? nothing(), had = (k: keyof Old) => Math.max(0, o[k] + (m?.[k] ?? 0));
    const g = livingFactor(n, years, GRID.lives), root = Math.sqrt(Math.max(1e-6, o.need));
    // the power companies follow the towns, but for the part that is the state's
    const kept = o.need < GRID.companies.least ? Math.max(1, g) : 1 + Math.max(0, g - 1 - (GRID.companies.gap * years) / root);
    const town = had('need') * g * coolingOf(n, t), need: Record<PowerGroup, number> = { towns: 0, civil: 0, arms: 0 }; for (const k of POWER_GROUPS) need[k] = town * GRID.share[k] + a.need[k];
    const asked = need.towns + need.civil + need.arms, energy = q.energy ?? 1 - unmetOf(n, 'POWER'), oil = q.oil ?? 1 - unmetOf(n, 'OIL'), atom = q.atom ?? 1 - unmetOf(n, 'URANIUM');
    const cap = { old: had('fuel') * kept, clean: had('clean') * kept + a.clean, atom: had('atom') * kept }, from = { old: cap.old * energy, atom: cap.atom + a.atom * atom, clean: cap.clean, gas: a.gas * energy, coal: a.coal * energy, oil: a.oil * oil };
    let bought = 0, sold = 0; for (const l of lines) { if (l.buyer === n) bought += l.gw; else if (l.seller === n) sold += l.gw; }
    const own = from.old + from.atom + from.clean + from.gas + from.coal + from.oil; sold = Math.min(sold, own);
    const can = own + bought - sold, fed = shareOut(need, can, q.cut ?? (n === me ? useGrid.getState().cut : fights.has(n) ? 'civil' : 'arms'));
    // the fuel it asks for: as if there were enough of it, clean Power first, then whatever burns, in the order its owner likes
    let rest = Math.max(0, asked + sold - bought - cap.clean - cap.atom - a.atom); const burn = { POWER: 0, OIL: 0 }, fires = {} as Grid['fires'], thrift = (1 - stepGain(n, 'burn')) * (greatWorks.done(n, 'energy') ? 1 - ALWAYS.fusion : 1);
    for (const f of q.order ?? (n === me ? useGrid.getState().order : FIRES)) { const all = f === 'old' ? cap.old : a[f], used = Math.min(rest, all), F = f === 'old' ? { id: 'POWER' as const, per: old.rate.get(n) ?? GRID.oldBurn } : GRID.fires[f === 'gas' ? 'PWR-07' : f === 'coal' ? 'PWR-01' : 'PWR-08']; rest -= used; burn[F.id] += used * F.per * thrift; fires[f] = { cap: all, used, id: F.id, per: F.per * thrift }; }
    out.set(n, { need, asked, can, bought, sold, used: Math.min(asked, can), fed, from, fires, still: cap.old + a.gas + a.coal + a.oil + a.atom - from.old - from.gas - from.coal - from.oil - a.atom * atom, burn, energy, oil, atom });
  }
  return out;
}
gridWork.run = (t) => publishGrids(reckon({ at: t }));
gridWork.again = () => gridWork.run(useSimStore.getState().gameHours);

/** Our grid a turn from now: what opens or closes by then, and the fuel that will be there. */
export function gridNext(nation: string, cut?: PowerGroup): Grid {
  const lack = (id: 'POWER' | 'OIL' | 'URANIUM') => { const r = stockView(nation).find((x) => x.id === id); if (!r || r.used <= 0) return 0; const u = Math.max(0, 1 - (r.stock + r.made) / r.used); return u < 1 - STOCK_RULES.shortBelow ? 0 : u; };
  return reckon({ at: useSimStore.getState().gameHours + TURN_H, only: nation, energy: 1 - lack('POWER'), oil: 1 - lack('OIL'), atom: 1 - lack('URANIUM'), cut }).get(nation) ?? NO_GRID;
}
/** What we cut first: it counts at once. */
export function setCut(cut: PowerGroup): void { if (useGrid.getState().cut === cut) return; useGrid.setState({ cut }); gridWork.again(); }

/** Fires these up one place sooner: what stands first runs first, and what stands last rests first. */
export function fireSooner(f: Fire): void { const o = [...useGrid.getState().order], i = o.indexOf(f); if (i < 1) return; [o[i - 1], o[i]] = [o[i], o[i - 1]]; useGrid.setState({ order: o }); gridWork.again(); }

export const gwText = (gw: number): string => (gw >= 100 ? Math.round(gw).toLocaleString('en-US') : gw >= 10 ? String(Math.round(gw * 10) / 10) : String(Math.round(gw * 100) / 100));
/** Two figures side by side, never written alike when they are not: "17.2 GW and make 16.9". */
export function pairText(a: number, b: number): [string, string] { const x = gwText(a), y = gwText(b); return x !== y || Math.abs(a - b) < 1e-9 ? [x, y] : [a.toFixed(2), b.toFixed(2)]; }

/** Once a turn, for us: a word before it runs short, one when it does, and one when it is over. */
export function gridNotices(): void {
  const me = playerActor(); if (!me) return;
  const g = gridWork.of(me), next = gridNext(me), was = useGrid.getState().told, short = (x: Grid) => x.can < x.asked * GRID.says, is = short(g) ? 2 : short(next) ? 1 : 0;
  if (is === was) return; useGrid.setState({ told: is });
  const say = (severity: 'HIGH' | 'INFO', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'ECONOMIC', kind: 'power', severity, headline, detail });
  if (is === 1 && was === 0) { const [a, b] = pairText(next.asked, next.can); say('HIGH', `Next turn we need ${a} GW and make ${b}`, 'Choose who goes without first, build a station, or buy Power from a neighbour.'); }
  if (is === 2) { const [a, b] = pairText(g.asked, g.can); say('HIGH', `We need ${a} GW and make ${b}`, 'What is cut works more slowly until there is Power again.'); }
  if (is === 0 && was === 2) say('INFO', 'There is Power for everybody again', 'Everything works at full speed.');
}
