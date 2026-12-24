/** The open market's arithmetic (docs/SPEC_MARKET.md). Pure: no stores, no randomness, so a reloaded game trades the same way. */
import { MARKET_RULES as R, type Markup } from '@/config/stockMarket';

/** The going price of a unit this turn, or null when nobody sells. `p0` is the price on day one. */
export function standardPrice(p0: number, basket: number, wanted: number, offered: number, sellers: number, sellers0: number): number | null {
  if (offered <= 0) return null;
  const demand = wanted > 0 ? (wanted / offered) ** R.demandExp : 1;
  const crowd = sellers0 > 0 ? (sellers0 / Math.max(1, sellers)) ** R.sellerExp : 1;
  return p0 * Math.min(R.hi, Math.max(R.lo, basket * demand * crowd));
}

/** What a nation wants to take in this turn: its gap, plus a slice of whatever its depot is under the reserve. */
export const wantedOf = (use: number, made: number, contractsIn: number, stock: number): number =>
  Math.max(0, use - made - contractsIn + Math.max(0, R.reserveTurns * use - stock) / R.rebuildTurns);

/** What it can sell: its own goods (never imported ones) beyond this turn's use, its contracts and the reserve. */
export const spareOf = (own: number, made: number, use: number, contractsOut: number, reserve = R.reserveTurns * use): number =>
  Math.max(0, own + made - use - contractsOut - reserve);

/** The highest step over standard an AI pays with this many turns of cover. */
export const aiCeiling = (cover: number): number => R.aiCeiling.find((r) => cover < r.under)?.step ?? 0; // nothing burnt = cover without end = the standard price

/** The step an AI asks. */
export function aiMarkup(sellers: number, sellers0: number, offered: number, wanted: number): Markup {
  if (sellers <= sellers0 / 2) return 0.3;
  if (sellers < sellers0) return 0.15;
  return offered > 1.25 * wanted ? -0.15 : 0;
}

/** Burn a turn's need: this turn's own making first, then imports, then own stock; then the depot's cap, imports lost first. */
export function burn(own: number, imported: number, made: number, need: number, cap: number): { own: number; imported: number; unmet: number } {
  let left = need;
  const take = (have: number) => { const t = Math.min(have, left); left -= t; return have - t; };
  const fresh = take(made);
  let imp = take(imported);
  let mine = take(own) + fresh;
  const over = Math.max(0, mine + imp - cap);
  const cut = Math.min(imp, over);
  imp -= cut;
  mine -= over - cut;
  return { own: mine, imported: imp, unmet: left };
}

/** How two nations stand for trade. `blocked` is the plain reason, or null. */
/** `smuggled`: what smuggling adds to the price of what comes (0.1 = a tenth). `duty`: what the buyer's own customs take, which it pays to itself, so it
 *  changes who it buys from and how much it is willing to pay, never what it ends up paying. */
export interface Link { blocked: string | null; distance: number; bloc: boolean; sanctioned: boolean; arrives: number; smuggled?: number; duty?: number }

export const deliveredPrice = (ask: number, l: Link): number => ask * (l.bloc ? 1 : 1 + R.freight * l.distance) * (l.sanctioned ? 1 + R.sanction : 1) * (1 + (l.smuggled ?? 0));

/** `all`, `slipped`: what it put up at first, and what of it has gone by ways that are partly shut (match keeps them). */
export interface Seller { id: string; units: number; markup: Markup; all?: number; slipped?: number }
export interface Buyer { id: string; want: number; ceiling: number; money: number; cover: number }
/** `ask`: the seller's price a unit; `paid`: what the buyer pays a unit, freight and surcharge in. */
export interface Fill { seller: string; buyer: string; units: number; markup: Markup; ask: number; paid: number }

/** Does (`s`, `l`, `cost`) come before the other? Asked for every pair in the world, so nothing is built to ask it. */
const before = (s: Seller, l: Link, cost: number, s2: Seller, l2: Link, cost2: number): boolean => (l.bloc !== l2.bloc ? l.bloc : cost !== cost2 ? cost < cost2 : l.distance !== l2.distance ? l.distance < l2.distance : s.id < s2.id);

/**
 * Who buys what, one resource: the buyer with the least cover first; trade-bloc partners before the world; the cheapest
 * delivered, then the nearest. `sellerMoney` caps what a buyer can pay a seller who is to be paid (the player).
 * Takes the units sold out of `sellers`.
 */
export function match(buyers: Buyer[], sellers: Seller[], price: number, link: (buyer: string, seller: string) => Link, paid?: { seller: string; limit: (buyer: string) => number }): Fill[] {
  const out: Fill[] = [];
  const order = [...buyers].sort((a, b) => a.cover - b.cover || (a.id < b.id ? -1 : 1));
  // those who still have something, and what each costs the buyer in hand: priced once a buyer, however many it buys from. (The order they stand in does not matter: `before` never calls two equal.)
  const live = sellers.filter((s) => s.units > 1e-9), who: (Seller | null)[] = [], ways: Link[] = [], costs: number[] = [];
  for (const b of order) {
    if (!live.length) break;
    let want = b.want, money = b.money, slipped = 0;
    if (want <= 1e-9) continue;
    if (money <= 0) continue;
    // A seller whose own step is over the ceiling can never qualify (a surcharge only adds to it), so it is passed over without a look at the link.
    let n = 0;
    for (let i = 0; i < live.length; i++) {
      const s = live[i];
      if (s.units <= 1e-9) { live[i] = live[live.length - 1]; live.pop(); i--; continue; }
      if (s.id === b.id || s.markup > b.ceiling + 1e-9) continue;
      const l = link(b.id, s.id);
      if (l.blocked || l.arrives <= 0 || s.markup + (l.sanctioned ? R.sanction : 0) + (l.duty ?? 0) > b.ceiling + 1e-9) continue;
      who[n] = s; ways[n] = l; costs[n++] = deliveredPrice(price * (1 + s.markup), l) * (1 + (l.duty ?? 0));
    }
    // a buyer is usually filled by one or two sellers: look for the best each time
    while (want > 1e-9 && money > 0) {
      let at = -1;
      for (let i = 0; i < n; i++) { const s = who[i]; if (s && (at < 0 || before(s, ways[i], costs[i], who[at]!, ways[at], costs[at]))) at = i; }
      if (at < 0) break;
      const s = who[at]!, l = ways[at], ask = price * (1 + s.markup), o = { s, l, ask, paid: deliveredPrice(ask, l) };
      who[at] = null;
      let units = Math.min(want, o.s.units, money / o.paid);
      // a way that is partly shut passes its share of what the buyer wants and of what the seller has, however many there are to buy from or sell to
      if (o.l.arrives < 1) units = Math.min(units, o.l.arrives * b.want - slipped, o.l.arrives * (o.s.all ??= o.s.units) - (o.s.slipped ?? 0));
      if (paid && o.s.id === paid.seller) units = Math.min(units, paid.limit(b.id) / o.ask);
      if (units <= 1e-9) continue;
      o.s.units -= units;
      if (o.l.arrives < 1) { slipped += units; o.s.slipped = (o.s.slipped ?? 0) + units; }
      want -= units;
      money -= units * o.paid;
      out.push({ seller: o.s.id, buyer: b.id, units, markup: o.s.markup, ask: o.ask, paid: o.paid });
    }
  }
  return out;
}

/** The premium a partner asks for a contract at this opinion (bloc partners: one band kinder); null = it will not deal. */
export function premiumFor(opinion: number, bloc: boolean): number | null {
  const rows = R.premium;
  const i = rows.findIndex((r) => opinion >= r.from);
  if (i < 0) return bloc ? rows[rows.length - 1].add : null;
  return rows[Math.max(0, i - (bloc ? 1 : 0))].add;
}
