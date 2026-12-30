/**
 * ============================================================================
 *  AETHERION — THE TRADE VIEW  (what `sim/trade` is told about the world)
 * ============================================================================
 *  `sim/trade` is pure and takes its readers as arguments. This is the module
 *  that fills them in, and it lives apart from both the model and the stores
 *  for the usual reason: `economyStore` needs the answer, so it cannot be
 *  something the model reaches back into.
 *
 *  Everything here is already computed elsewhere. That is the point — a gravity
 *  model needs what a nation sells, what it needs, and how far apart the two
 *  are, and this game has held all three since the commodity market shipped.
 */
import { warmTrade } from '@/sim/coldChannel';
import { bindsToFight } from '@/config/diplomacy';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';
import { supplyByCategory, demandByCategory } from '@/sim/market';
import { reachBetween } from '@/sim/war';
import { yearsElapsed } from '@/sim/growth';
import { growthMultiplier } from '@/sim/nationLedger';
import { sharesAnyBloc, pairKey, dirKey, pactPartnersOf } from '@/sim/diplomacy';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { TRADE_MODEL, MANUFACTURES } from '@/config/trade';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { holdOn, dependencyOn, TRADE_CATEGORIES, type TradeView } from '@/sim/trade';
import { SECTOR_ORDER, type Sector } from '@/config/tradeRules';
import { sanctionedSectors, sectorOfCategory, weightOfSectors } from '@/store/tradeState';
import { arriving, ways, type Ways } from '@/store/tradeLanes';

const G = TRADE_MODEL.gravity;

/** What REDIRECTS trade between two nations: the institutions that make one
 *  market easier to reach than another. A seller shut out of one sends its
 *  goods elsewhere, so none of this changes how much trade there is. */
function frictionBetween(a: string, b: string): number {
  let m = 1;
  // (A bilateral TRADE treaty is the other institution; it changes during a
  // campaign, so it is applied per rebuild from `tradeTreaties` rather than
  // folded into the pull that is kept across rebuilds.)
  // A shared bloc of any kind: the economic ones are the point, but a political
  // union that does not move goods is not one anybody has built.
  if (sharesAnyBloc(a, b)) m *= G.blocPull;
  return m;
}

/** What DESTROYS it. Sanctions run in one direction and bite in both — a state
 *  that has sanctioned you is not buying from you either — and a war ends
 *  commerce outright. Applied after the flows are balanced, so an embargoed
 *  state actually goes short. */
function barrierBetween(a: string, b: string, today: Ways): number | readonly number[] {
  const d = useDiplomacyStore.getState();
  let m = 1;
  const pk = pairKey(a, b);
  const aimed: (readonly Sector[])[] = [];
  for (const [x, y] of [[a, b], [b, a]] as const) {
    for (const kind of d.sanctions[dirKey(x, y)] ?? []) {
      if (kind === 'EMBARGO') m *= G.embargoBarrier;
      else { const l = sanctionedSectors(x, y); if (l.length === SECTOR_ORDER.length) m *= G.sanctionBarrier; else aimed.push(l); }
    }
  }
  if (d.severed[pk]) m *= G.severedBarrier;
  if (d.wars[pk]) m *= G.warBarrier;
  m *= warmTrade(a, b); // a friend of our enemy (12.4b)
  // ...times what the way itself lets through (blockades, straits, closed borders: slice S8), and nobody smuggles for an enemy
  const w = today.calm(a) && today.calm(b) && !d.sanctions[dirKey(a, b)] && !d.sanctions[dirKey(b, a)] ? null : today.way(a, b);
  const moves = (legal: number) => (!w ? legal : d.wars[pk] ? arriving(legal * w.legal, { leak: 0, longer: w.longer }) : arriving(legal * w.legal, w));
  if (!aimed.length) return moves(m);
  return TRADE_CATEGORIES.map((c) => moves(aimed.reduce((x, l) => (l.includes(sectorOfCategory(c)) ? x * G.sanctionBarrier : x), m)));
}

/** The set that trades: everyone with a foreign policy, plus whoever is being
 *  PLAYED — which is not the same set. `ACTING_POWERS` comes from `blocs.json`,
 *  and a nation in no bloc at all is absent from it; Nigeria is playable and had
 *  no trade whatsoever until the player was added here explicitly.
 *
 *  ponytail: everyone else is outside it — dependencies follow their sovereign's
 *  policy anyway, and no micro-state appears in a top-ten partner list. Widening
 *  it to all 195 sovereigns is O(N²): the rebuild goes from ~40ms to ~150ms, in
 *  one game-day, to move numbers nothing reads. */
function powers(): string[] {
  const world = useWorldStore.getState();
  const player = useSessionStore.getState().playerNation;
  const ids = ACTING_POWERS.filter((id) => world.nations.has(id));
  if (player && world.nations.has(player) && !ids.includes(player)) ids.push(player);
  return ids;
}

/** What a nation makes rather than digs. See `MANUFACTURES` in config/trade. */
function manufacturingSupply(id: string, gdp: number): number {
  const dev = devIndex(perCapitaFor(id));
  if (dev <= MANUFACTURES.supplyFloor) return 0;
  const above = (dev - MANUFACTURES.supplyFloor) / (1 - MANUFACTURES.supplyFloor);
  return gdp * MANUFACTURES.supplyShare * above;
}

/** The directed pairs `barrierBetween` or a tariff has anything to say about —
 *  both directions of an undirected tie, since a sanction bites both ways. */
function* obstructedPairs(d: ReturnType<typeof useDiplomacyStore.getState>, today: Ways): Generator<readonly [string, string]> {
  // whose trade is held up on its way: all of its pairs, and if a strait is shut to the world, everyone's
  const ids = powers();
  for (const a of ids) if (today.everyone || !today.calm(a)) for (const b of ids) if (a !== b) { yield [a, b]; yield [b, a]; }
  for (const dk of [...Object.keys(d.sanctions), ...Object.keys(d.tariffs)]) {
    const [a, b] = dk.split('>');
    yield [a, b];
    yield [b, a];
  }
  for (const pk of [...Object.keys(d.severed), ...Object.keys(d.wars)]) {
    const [a, b] = pk.split('|');
    yield [a, b];
    yield [b, a];
  }
}

export function tradeView(): TradeView {
  const d = useDiplomacyStore.getState();
  const years = yearsElapsed(useSimStore.getState().gameHours);
  let today: Ways | null = null;
  const now = () => (today ??= ways());

  return {
    powers: powers(),
    supplyOf: (id, category) => {
      const stat = getNationStat(id);
      if (!stat) return 0;
      if (category === 'MANUFACTURES') {
        return manufacturingSupply(id, stat.population * stat.gdpPerCapita * growthMultiplier(id));
      }
      return supplyByCategory(stat.resourceTotals, category, years);
    },
    demandOf: (id, category) => {
      const stat = getNationStat(id);
      if (!stat) return 0;
      const gdp = stat.population * stat.gdpPerCapita * growthMultiplier(id);
      if (category === 'MANUFACTURES') return gdp * MANUFACTURES.demandShare;
      return demandByCategory(id, gdp, category, years);
    },
    reach: reachBetween,
    friction: frictionBetween,
    barrier: (buyer, seller) => barrierBetween(buyer, seller, now()),
    tariffOn: (buyer, seller) => d.tariffs[dirKey(buyer, seller)] ?? 0,
    obstructed: () => obstructedPairs(d, now()),
    // The whole cost of this model is how often this string changes. See
    // `diplomacyStore.tradeRev`: the monthly pass and a tariff, nothing else.
    key: `${useWorldStore.getState().provinceCount}:${d.tradeRev}:${useSessionStore.getState().playerNation ?? ''}`,
    pullKey: powers().join(','),
    tradeTreaties: () =>
      Object.entries(d.treaties)
        .filter(([, list]) => list.includes('TRADE'))
        .map(([pk]) => pk.split('|') as [string, string]),
  };
}

/** An issuer's camp: itself, its defence-pact partners and its treaty allies —
 *  the states whose pressure counts as its own. */
export function campOf(issuer: string): Set<string> {
  const camp = new Set([issuer, ...pactPartnersOf(issuer)]);
  for (const [pk, list] of Object.entries(useDiplomacyStore.getState().treaties)) {
    if (!bindsToFight(list)) continue;
    const [a, b] = pk.split('|');
    if (a === issuer) camp.add(b);
    else if (b === issuer) camp.add(a);
  }
  return camp;
}

/** GDD 6.2's missing term: what complying would BUY BACK — the issuer's
 *  hold on `target` once its camp's sanctions are counted (`sim/trade.holdOn`),
 *  less the dependency already counted. The camp is the issuer, its
 *  defence-pact partners and its treaty allies.
 *
 *  Why it is needed at all: a sanction shrinks the very trade `dependencyOn`
 *  measures, so before this the harder a state was sanctioned, the less
 *  leverage the formula said its sanctioner held — the opposite of Libya,
 *  2003. Measured: an American embargo moved Iran from "negotiate" to "defy". */
export function withheldBy(target: string, issuer: string): number {
  const d = useDiplomacyStore.getState();
  const G = TRADE_MODEL.gravity;
  const view = tradeView();
  const camp = campOf(issuer);
  const barrierOf = (s: string) => {
    if (!camp.has(s)) return 1;
    let barrier = 1;
    for (const [x, y] of [[target, s], [s, target]] as const) {
      for (const kind of d.sanctions[dirKey(x, y)] ?? []) barrier *= kind === 'EMBARGO' ? G.embargoBarrier : 1 - weightOfSectors(sanctionedSectors(x, y)) * (1 - G.sanctionBarrier);
    }
    return barrier;
  };
  return Math.max(0, holdOn(target, issuer, barrierOf, view) - dependencyOn(target, issuer, view));
}
