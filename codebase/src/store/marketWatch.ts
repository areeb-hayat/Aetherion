/**
 * ============================================================================
 *  AETHERION — THE MARKET WATCHES THE WARS  (GDD 14.2)
 * ============================================================================
 *  Once a game-day, after the wars have been fought: every province whose
 *  output cannot reach the market — occupied, its grid, rail or port knocked
 *  out, or its coast blockaded — goes to sim/shock, and the price that comes
 *  back is published to sim/market for every ledger in the world. The
 *  player's books are rebuilt every day on that day's prices, and the world
 *  desk reports a shock as it crosses `SHOCK.newsAt` and as it passes.
 *
 *  Then the factories (GDD 14.1, sim/industry): idle provinces (occupied, or
 *  the grid down), ports shut by blockade and embargoes go into the
 *  industrial cascade — recomputed only when one of them has changed — and
 *  the player hears when one of its industries drops below
 *  `INDUSTRY.alertBelow`, the world when a good's output falls by `newsAt`.
 */
import { SHOCK } from '@/config/market';
import { resourceById } from '@/config/resources';
import { publishGround, type Points } from '@/sim/heldGround';
import { takenDeposits } from '@/store/stockpiles';
import { takenShare } from '@/store/zoneHold';
import { computeShock, NO_SHOCK, type Shock } from '@/sim/shock';
import { computeIndustry, publishIndustry, industryNow, makerShare, manufacturingShare, FULL_INDUSTRY } from '@/sim/industry';
import { GOODS, GOOD_ORDER, INDUSTRY, type Good } from '@/config/industry';
import { portCell } from '@/sim/naval';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSessionStore } from '@/store/sessionStore';
import { provincesOf } from '@/store/worldStore';
import { publishShock, currentShock } from '@/sim/market';
import { blockadeCuts, knockedOutNow, isKnockedOut, seaCutOf } from '@/sim/damageChannel';
import { T } from '@/store/tradeState';
import { controllerOf, useUnitStore, mapEnemies } from '@/store/unitStore';
import { BLOCS, PARTNERSHIPS, DEFENCE_PACTS } from '@/config/diplomacy';
import { neighbours } from '@/sim/graph';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';

const DAY = 24;
let lastDay = -1;

export function resetMarketWatch() {
  lastDay = -1;
  publishShock(NO_SHOCK);
  publishGround(new Map());
  publishIndustry(FULL_INDUSTRY);
  industryKey = '';
  closedAi = new Set();
}

/** Provinces whose output does not reach the market today, and the share of it that does not. */
export function disruptedProvinces(): Map<number, number> {
  const world = useWorldStore.getState().provinces;
  const out = new Map<number, number>();
  for (const [pid, cut] of blockadeCuts()) out.set(pid, cut);
  for (const [pidS, occ] of Object.entries(useUnitStore.getState().control)) {
    const pid = Number(pidS);
    if (world.get(pid)?.nationId !== occ) out.set(pid, 1);
  }
  for (const pid of knockedOutNow()) out.set(pid, 1);
  return new Map([...out].sort((a, b) => a[0] - b[0]));
}

/** What ground in other hands than its owner's yields today, by whoever works it: the part an occupier gets, and none where the works are knocked out. */
export function groundInOtherHands(): Map<string, Points> {
  const world = useWorldStore.getState().provinces, out = new Map<string, Points>(), cuts = blockadeCuts(), knocked = new Set(knockedOutNow());
  const add = (n: string, res: string, v: number) => { if (!v) return; let row = out.get(n); if (!row) out.set(n, (row = {})); row[res] = (row[res] ?? 0) + v; };
  const sells = (pid: number) => (knocked.has(pid) ? 0 : 1 - (cuts.get(pid) ?? 0));
  for (const [pidS, holder] of Object.entries(useUnitStore.getState().control)) {
    const pid = Number(pidS), p = world.get(pid);
    if (!p?.data.resources || p.isSea || p.nationId === holder) continue;
    for (const [res, pts] of Object.entries(p.data.resources)) if (pts > 0) add(holder, res, pts * takenShare(pid, holder) * sells(pid));
  }
  for (const x of takenDeposits()) {
    const pts = (world.get(x.pid)?.data.resources?.[x.res] ?? 0) * x.share * sells(x.pid), from = controllerOf(x.pid);
    add(from, x.res, -pts * takenShare(x.pid, from)); add(x.holder, x.res, pts * takenShare(x.pid, x.holder));
  }
  return out;
}

/** The market as it stands, made again for a campaign that was just opened: nobody is told what they knew before. */
export function wakeMarket(gameHours: number): void { quiet = true; try { resetMarketWatch(); marketWatchDay(gameHours); } finally { quiet = false; } }
let quiet = false;

export function marketWatchDay(gameHours: number) {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  publishGround(groundInOtherHands());
  const before = currentShock();
  const next = computeShock(disruptedProvinces());
  if (next !== before && !(next.price.size === 0 && before.price.size === 0)) {
    publishShock(next);
    for (const id of new Set([...before.price.keys(), ...next.price.keys()])) {
      const was = before.price.get(id) ?? 0;
      const now = next.price.get(id) ?? 0;
      const name = resourceById.get(id)?.name ?? id;
      const lost = (next.lost.get(id) ?? 0) * 100;
      if (was < SHOCK.newsAt && now >= SHOCK.newsAt) {
        news('HIGH', `${name} up ${Math.round(now * 100)}% on the war`, `${lost.toFixed(1)}% of the world's supply is behind the lines, blockaded or knocked out.`);
      } else if (was >= SHOCK.newsAt && now < SHOCK.newsAt) {
        news('LOW', `${name} eases as supply returns`, `The war premium is down to ${Math.round(now * 100)}%.`);
      }
    }
  }
  industryDay(next);
  // Every day, however small the change (it takes a fraction of a millisecond): books that skip small moves are not the ones a reload would build.
  if (useEconomyStore.getState().ledger) useEconomyStore.getState().recompute();
}

/* ---- GDD 14.1: the factories (sim/industry) -------------------------------- */

let industryKey = '';

/** Provinces whose factories are idle today: occupied, or the grid down. */
function idleProvinces(): number[] {
  const world = useWorldStore.getState().provinces;
  const out: number[] = [];
  for (const [pidS, occ] of Object.entries(useUnitStore.getState().control)) {
    const pid = Number(pidS);
    if (world.get(pid)?.nationId !== occ) out.push(pid);
  }
  for (const pid of knockedOutNow()) if (isKnockedOut(pid, 'POWER')) out.push(pid);
  return [...new Set(out)].sort((a, b) => a - b);
}

/** AI states in autarky at the last computation — for the news. */
let closedAi = new Set<string>();
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

let treatiesSeen: unknown = null;
let treatiesVer = 0;

/** GDD 14.2's trade priority queue: a producer serves first its FTA partners
 *  and allies, then the states it is aligned with (a shared bloc), then its
 *  neighbours — never an enemy, nor a state it embargoes. */
/** The ties that do not change in a campaign — blocs, partnerships, pacts
 *  on the record, and land borders (one pass over the province graph) —
 *  symmetric, built once per map. */
let staticTies: { rev: string; map: Map<string, Set<string>> } | null = null;
function staticFavour(): Map<string, Set<string>> {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (staticTies?.rev === rev) return staticTies.map;
  const map = new Map<string, Set<string>>();
  const tie = (a: string, b: string) => {
    if (!a || !b || a === b) return;
    (map.get(a) ?? map.set(a, new Set()).get(a)!).add(b);
    (map.get(b) ?? map.set(b, new Set()).get(b)!).add(a);
  };
  for (const bloc of Object.values(BLOCS)) for (const a of bloc.members) for (const b of bloc.members) tie(a, b);
  for (const p of PARTNERSHIPS) tie(p.a, p.b);
  for (const p of DEFENCE_PACTS) tie(p.a, p.b);
  w.provinces.forEach((p) => {
    if (p.isSea || !p.nationId) return;
    for (const nb of neighbours(p.id)) {
      const o = w.provinces.get(nb)?.nationId;
      if (o && o !== p.nationId) tie(p.nationId, o);
    }
  });
  staticTies = { rev, map };
  return map;
}

/** GDD 14.2's trade priority queue: buyer -> the producers that serve it
 *  first — its FTA partners and allies (treaties), the states aligned with
 *  it (pacts, partnerships, blocs) and its neighbours; never an enemy, nor a
 *  state that sanctions it. Rebuilt only when a treaty, a sanction or the
 *  line-up of a war changes. */
let favour: { key: unknown[]; sig: string; map: Map<string, Set<string>> } | null = null;
function favouredBy(): Map<string, Set<string>> {
  const d = useDiplomacyStore.getState();
  const sig = Object.values(d.wars).map((w) => `${w.attacker}${w.attackerAllies.join('')}>${w.defender}${w.defenderAllies.join('')}`).join(',');
  const key = [d.treaties, d.sanctions, staticFavour()];
  if (favour && favour.sig === sig && favour.key.every((v, i) => v === key[i])) return favour.map;
  const map = new Map<string, Set<string>>();
  for (const [n, set] of staticFavour()) map.set(n, new Set(set));
  for (const [pk, list] of Object.entries(d.treaties)) {
    if (!list.includes('TRADE') && !list.includes('ALLIANCE')) continue;
    const [a, b] = pk.split('|');
    (map.get(a) ?? map.set(a, new Set()).get(a)!).add(b);
    (map.get(b) ?? map.set(b, new Set()).get(b)!).add(a);
  }
  for (const [k, list] of Object.entries(d.sanctions)) {
    if (!list.length) continue;
    const [from, to] = k.split('>');
    map.get(to)?.delete(from);
  }
  for (const [n, set] of map) for (const p of [...set]) if (mapEnemies(n, p)) set.delete(p);
  favour = { key, sig, map };
  return map;
}

/** Each nation's coastal provinces — what a blockade can shut. */
const coasts = new Map<string, { rev: string; n: number }>();
function portCount(n: string): number {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = coasts.get(n);
  if (hit?.rev === rev) return hit.n;
  const count = provincesOf(n).filter((pid) => portCell(pid) !== null).length;
  coasts.set(n, { rev, n: count });
  return count;
}

/** The share of `n`'s sea trade an enemy fleet holds back today, 0..1: its ports by the size of their harbours (store/blockades). */
export function blockadeShareOf(n: string): number {
  const told = seaCutOf(n);
  if (told) return told.share;
  const world = useWorldStore.getState().provinces;
  let k = 0;
  for (const [pid, cut] of blockadeCuts()) if (world.get(pid)?.nationId === n) k += cut;
  return k ? Math.min(1, k / Math.max(1, portCount(n))) : 0;
}

/** Recompute the industrial picture if anything it reads has changed. */
function industryDay(shock: Shock): void {
  const idle = idleProvinces();
  const world = useWorldStore.getState().provinces;
  const blockaded = new Map<string, number>();
  for (const n of new Set([...blockadeCuts().keys()].map((pid) => world.get(pid)?.nationId ?? ''))) if (n) blockaded.set(n, Math.round(blockadeShareOf(n) * 100) / 100); // (to a hundredth: the picture is rebuilt when it moves)
  const embargoedBy = new Map<string, string[]>();
  for (const [k, list] of Object.entries(useDiplomacyStore.getState().sanctions)) {
    if (!list.includes('EMBARGO')) continue;
    const [from, to] = k.split('>');
    const l = embargoedBy.get(to);
    if (l) l.push(from);
    else embargoedBy.set(to, [from]);
  }
  // a ban on technology sales stops the same goods
  for (const k of Object.keys(T().controls)) {
    const [from, to] = k.split('>'), l = embargoedBy.get(to) ?? [];
    if (!l.includes(from)) embargoedBy.set(to, [...l, from]);
  }
  for (const l of embargoedBy.values()) l.sort();
  // The priority queue reads the treaties: a new trade deal or alliance can
  // move who is served first.
  const d = useDiplomacyStore.getState();
  if (d.treaties !== treatiesSeen) {
    treatiesSeen = d.treaties;
    treatiesVer++;
  }
  const me0 = useSessionStore.getState().playerNation;
  const autarkic = new Set<string>(me0 && useEconomyStore.getState().autarky ? [me0] : []);
  const fav = favouredBy(); // (enemies are not served: a war that begins or ends moves the queue too)
  const key = `${[...autarkic].join('+')}|${treatiesVer}|${favour?.sig}|${idle.join(',')}|${[...blockaded].sort().join(',')}|${[...embargoedBy].sort().map(([n, l]) => `${n}<${l.join('+')}`).join(',')}|${[...shock.lost].join(',')}|${[...shock.nationLost].join(',')}`;
  if (key === industryKey) return;
  industryKey = key;

  const was = industryNow();
  const inputs = { shock, idle, blockaded, embargoedBy, favouredBy: fav, autarkic };
  let now = computeIndustry(inputs);
  // AI autarky (GDD 14.2): a state the AI runs closes its economy exactly
  // when its factories would lose more open than closed — a choice, not a
  // threshold — and opens again when that stops being true. Stateless: it is
  // decided afresh from today's picture each time it changes.
  const closing: string[] = [];
  for (const [n, m] of now.gdpMult) {
    if (n === me0 || autarkic.has(n)) continue;
    // Autarky answers imports cut off: only a state embargoed or blockaded is
    // weighing it (a world shortage alone is a price to ride out).
    if (!embargoedBy.has(n) && !blockaded.has(n)) continue;
    if (m < 1 - manufacturingShare(n) * INDUSTRY.autarkyPenalty) closing.push(n);
  }
  if (closing.length) {
    // Closed, compared with open: autarky cannot restart a factory behind the
    // lines, so a state losing output to occupation gains nothing from it.
    const open = now;
    const tried = computeIndustry({ ...inputs, autarkic: new Set([...autarkic, ...closing]) });
    const keep = closing.filter((n) => (tried.gdpMult.get(n) ?? 1) > (open.gdpMult.get(n) ?? 1));
    if (keep.length === 0) now = open;
    else if (keep.length === closing.length) now = tried;
    else now = computeIndustry({ ...inputs, autarkic: new Set([...autarkic, ...keep]) });
    closing.length = 0;
    closing.push(...keep);
  }
  for (const n of closing) if (!closedAi.has(n)) news('LOW', `${nationName(n)} turns to autarky`, 'Cut off from what it buys abroad, it will make its own, and less well.');
  for (const n of closedAi) if (!closing.includes(n)) news('LOW', `${nationName(n)} reopens its economy`, 'What it was cut off from is reaching it again.');
  closedAi = new Set(closing);
  publishIndustry(now);

  for (const g of GOOD_ORDER) {
    const a = was.worldLost.get(g) ?? 0;
    const b = now.worldLost.get(g) ?? 0;
    if (a < INDUSTRY.newsAt && b >= INDUSTRY.newsAt) {
      news('HIGH', `World ${GOODS[g].label.toLowerCase()} output down ${Math.round(b * 100)}%`, 'Factories idle behind the lines, short of inputs, or cut off by embargo and blockade.');
    } else if (a >= INDUSTRY.newsAt && b < INDUSTRY.newsAt) {
      news('LOW', `World ${GOODS[g].label.toLowerCase()} output recovers`, `Down ${Math.round(b * 100)}% from where it stood before the disruption.`);
    }
  }
  const me = useSessionStore.getState().playerNation;
  if (me) {
    for (const g of GOOD_ORDER) {
      if (makerShare(me, g) <= 0) continue;
      const a = was.output.get(`${me}|${g}`) ?? 1;
      const b = now.output.get(`${me}|${g}`) ?? 1;
      if (a >= INDUSTRY.alertBelow && b < INDUSTRY.alertBelow) {
        news('HIGH', `Our ${GOODS[g].label.toLowerCase()} output is down to ${Math.round(b * 100)}%`, `${shortOf(me, g, now)} This costs the economy; the stocks along the top are not touched.`, true);
      } else if (a < INDUSTRY.alertBelow && b >= INDUSTRY.alertBelow) {
        news('LOW', `Our ${GOODS[g].label.toLowerCase()} output is back to ${Math.round(b * 100)}%`, 'Its inputs are reaching it again.', true);
      }
    }
  }
}

/** Why a good is short: the inputs that fell furthest, by name. */
function shortOf(me: string, g: Good, now: ReturnType<typeof industryNow>): string {
  const parts = Object.keys(GOODS[g].inputs).map((i) => {
    const lost = i in GOODS ? now.worldLost.get(i as Good) ?? 0 : currentShock().lost.get(i) ?? 0;
    const own = i in GOODS ? 1 - (now.output.get(`${me}|${i}`) ?? 1) : currentShock().nationLost.get(`${me}|${i}`) ?? 0;
    return { name: i in GOODS ? GOODS[i as Good].label.toLowerCase() : resourceById.get(i)?.name.toLowerCase() ?? i, hit: Math.max(lost, own) };
  }).filter((x) => x.hit > 0.005).sort((a, b) => b.hit - a.hit);
  return parts.length ? `What it needs comes short on the world market: ${parts.slice(0, 3).map((x) => x.name).join(', ')}.` : 'Works stand idle behind the lines, power is down, or trade is cut off.';
}

/** `ours`: our own factories. The rest is the world's business: it goes to the log. */
function news(severity: 'HIGH' | 'LOW', headline: string, detail: string, ours = false) {
  if (quiet) return;
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'ECONOMIC', kind: 'supplies', ...(ours ? {} : { about: [] }),
    severity,
    headline,
    detail,
  });
}
