/**
 * ============================================================================
 *  AETHERION — ARMS CONTRACTS  (GDD Ch.09)
 * ============================================================================
 *  The player's contracts with foreign arms industries: signed, paid for at
 *  signing (9.2 step 4), delivered when the seller's industry gets to them, and
 *  kept running for as long as the seller keeps sending parts (9.3).
 *
 *  Daily: deliveries land. Monthly: each delivered contract's seller decides
 *  whether it still supplies the buyer — and if it has turned on it, readiness
 *  falls at the category's GDD rate until the parts come back.
 *
 *  Slice 2, the world's supply web (config/arms IMPORTERS): the same monthly
 *  rule over every state's seeded suppliers, the player's and the AI's alike.
 *  An AI buyer whose supplier turns on it takes its custom elsewhere — the
 *  best seller that will still sell to it — and rebuilds from there.
 *
 *  Slice 3, the five levers (config/arms EULA): a seller at war with its
 *  customer pulls all of them; one that sanctions, severs or turns hostile
 *  stops the parts; the player as a seller pulls whichever it chooses. The
 *  levers in force are reconciled whenever diplomacy changes, so a war's
 *  software kill lands the day the war does.
 *
 *  Ch.10, reverse engineering (sim/reverse): a buyer copies a seller's
 *  hardware and with it ends the seller's hold. An AI state starts one when a
 *  supplier has turned on it and nobody else will sell; the seller learns of
 *  it on the nuclear programme's evidence clock and, if it does, cuts the
 *  buyer off for good and accuses it before every arms exporter.
 */
import { bindsToFight } from '@/config/diplomacy';
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { outputOf } from '@/sim/industry';
import { INDUSTRY } from '@/config/industry';
import { deferredStorage } from '@/lib/deferredStorage';
import { CATEGORIES, EXPORTERS, IMPORTERS, SUPPLY_CATEGORY, EULA, LEVER_ORDER, LEVER_LABEL, type ArmsCategory, type Lever } from '@/config/arms';
import { MILITARY } from '@/config/military';
import {
  sellerVerdict,
  deliveryMonths,
  contractPower,
  readinessStep,
  decayRate,
  leverFactor,
  domainOf,
  linkAfter,
  lostShare,
  mergeLinks,
  type Link,
  type LeverSet,
  type Contract,
  type SellerView,
} from '@/sim/arms';
import { publishArms, publishSupply, type Imported } from '@/sim/armsChannel';
import { forcesOf, invalidateForces, importedFraction } from '@/sim/military';
import { stance, pairKey, dirKey, inDefencePact, isRival, pactPartnersOf } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
import { campOf } from '@/sim/tradeView';
import { canReverseEngineer, detectionAt, phaseAt, type ReProgramme } from '@/sim/reverse';
import { REVERSE, RE_PHASES } from '@/config/reverse';
import { tiesFrom, coverage } from '@/sim/intelligence';
import { yearsElapsed } from '@/sim/growth';
import { isSovereign } from '@/sim/sovereignty';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { armsBanned } from '@/store/tradeState';
import type { Severity } from '@/types';

export interface Offer {
  seller: string;
  ok: boolean;
  reason?: string;
  /** Months to delivery, and the generation delivered. */
  months: number;
  generation: number;
}

interface ArmsState {
  contracts: Contract[];
  /** Who arms whom (slice 2): every state's seeded suppliers, as they stand. */
  web: Link[];
  /** The levers in force, `seller>buyer` -> lever -> gameHours pulled: the
   *  player's choices and every seller's automatic ones (`autoLevers`). */
  levers: Record<string, LeverSet>;
  /** The levers the player has chosen to pull, `seller>buyer`. An AI seller
   *  pulls them by going to war, sanctioning or turning hostile. */
  chosen: Record<string, Lever[]>;
  /** Reverse-engineering programmes (Ch.10), running and finished. */
  re: ReProgramme[];
  /** Sellers that caught a buyer copying them: `seller>buyer`, cut off for
   *  good (10.4, "all imports of that hardware type cut off permanently"). */
  revoked: Record<string, true>;
  rev: number;
  /** Every exporter's answer to an order, best first. */
  offers: (category: ArmsCategory, value: number) => Offer[];
  /** Sign with `seller`, paying now. */
  buy: (seller: string, category: ArmsCategory, value: number) => { ok: boolean; reason?: string };
  /** The states the player's industry keeps armed: share of their imports. */
  customers: () => Link[];
  /** GDD 9.3, from the seller's side: pull (or release) one lever on a state
   *  we arm. */
  pullLever: (buyer: string, lever: Lever, on: boolean) => { ok: boolean; reason?: string };
  /** The parts embargo alone — `pullLever(buyer, 'PARTS', on)`. */
  withholdParts: (buyer: string, on: boolean) => { ok: boolean; reason?: string };
  /** The levers `seller` has in force on `buyer`. */
  leversOn: (seller: string, buyer: string) => LeverSet;
  /** Ch.10: begin copying `seller`'s hardware we hold. */
  reverseEngineer: (seller: string) => { ok: boolean; reason?: string };
  tickArms: (gameHours: number) => void;
  publish: () => void;
  reset: () => void;
}

const DAY = 24;
const MONTH = 30 * DAY;
const now = () => useSimStore.getState().gameHours;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(now()),
    category: 'MILITARY', kind: 'trade',
    severity,
    headline,
    detail,
  });
}

/** What `seller`'s evaluation reads about `buyer`, from the live world. */
function sellerView(seller: string, buyer: string): SellerView {
  const d = useDiplomacyStore.getState();
  const sanctioning = (d.sanctions[dirKey(seller, buyer)] ?? []).length > 0;
  const buyerAtWar = Object.keys(d.wars).some((k) => k.split('|').includes(buyer));
  return {
    stance: stance(d.opinionOf(seller, buyer)).id,
    hostileActs: sanctioning || armsBanned(seller, buyer) || !!d.severed[pairKey(seller, buyer)] || !!d.wars[pairKey(seller, buyer)],
    buyerAtWar,
    allied: inDefencePact(seller, buyer) || bindsToFight(d.pairMods(seller, buyer).treaties),
    rivalOfCamp: [seller, ...pactPartnersOf(seller)].some((x) => isRival(x, buyer)),
    // A defence industry short of chips or steel ships slower (GDD 14.1).
    capacity: forcesOf(seller).budget * MILITARY.equipShare * Math.max(INDUSTRY.defenceFloor, outputOf(seller, 'DEFENCE')),
  };
}

/** GDD 9.3: which levers a seller pulls of its own accord. At war with its
 *  customer, every one — nobody leaves a kill switch unused on an enemy's
 *  air force. Sanctioning it, cut off from it or hostile to it, the parts:
 *  the same acts that stop a sale. */
function autoLevers(seller: string, buyer: string): readonly Lever[] {
  // Read directly rather than through `sellerView`: this runs on every pair
  // that trades arms whenever diplomacy moves, and needs none of the rest.
  const d = useDiplomacyStore.getState();
  if (d.wars[pairKey(seller, buyer)] || useArmsStore.getState().revoked[dirKey(seller, buyer)]) return LEVER_ORDER;
  const hostile = armsBanned(seller, buyer) || (d.sanctions[dirKey(seller, buyer)] ?? []).length > 0 || !!d.severed[pairKey(seller, buyer)]
    || stance(d.opinionOf(seller, buyer)).id === 'HOSTILE';
  return hostile ? ['PARTS'] : [];
}

/** Has the seller turned on the buyer at all? */
function turned(seller: string, buyer: string): boolean {
  const s = useArmsStore.getState();
  const k = dirKey(seller, buyer);
  return Object.keys(s.levers[k] ?? {}).length > 0 || (s.chosen[k]?.length ?? 0) > 0 || autoLevers(seller, buyer).length > 0;
}

/** The levers that should be in force on every pair that trades arms, kept
 *  from when each was first pulled. Returns the same object if none moved. */
function reconcile(levers: Record<string, LeverSet>, chosen: Record<string, Lever[]>, web: Link[], contracts: Contract[], at: number): Record<string, LeverSet> {
  const me = playerActor();
  const pairs = new Map<string, [string, string]>();
  for (const l of web) pairs.set(dirKey(l.seller, l.buyer), [l.seller, l.buyer]);
  for (const c of contracts) if (!c.indigenous) pairs.set(dirKey(c.seller, c.buyer), [c.seller, c.buyer]);
  let changed = false;
  const next: Record<string, LeverSet> = {};
  for (const [k, [seller, buyer]] of pairs) {
    const want = new Set<Lever>([...autoLevers(seller, buyer), ...(chosen[k] ?? [])]);
    if (want.size === 0) {
      if (levers[k]) changed = true;
      continue;
    }
    const had = levers[k] ?? {};
    const set: LeverSet = {};
    for (const lever of LEVER_ORDER) {
      if (!want.has(lever)) {
        if (had[lever] !== undefined) changed = true;
        continue;
      }
      if (had[lever] !== undefined) {
        set[lever] = had[lever];
        continue;
      }
      set[lever] = at;
      changed = true;
      if (buyer === me) {
        notify(lever === 'SOFTWARE' || lever === 'PARTS' ? 'HIGH' : 'MEDIUM', `${nationName(seller)}: ${LEVER_LABEL[lever].toLowerCase()} against our forces`, LEVER_NEWS[lever]);
      }
    }
    next[k] = set;
  }
  // A pair that no longer trades arms (copied, or moved away) has nothing
  // left to pull levers on.
  if (!changed) for (const k of Object.keys(levers)) if (!next[k]) { changed = true; break; }
  return changed ? next : levers;
}

const LEVER_NEWS: Record<Lever, string> = {
  PARTS: 'The hardware they sold us loses readiness turn after turn until the parts come back.',
  SOFTWARE: `Every Gen ${EULA.softwareMinGen}+ system they sold us is locked and will not fight until they unlock it.`,
  AMMO: `We fight on the munitions we hold; in about ${turnWord(EULA.ammoStockMonths * 30)} what they sold us falls to basic capability.`,
  INTEL: `Targeting data and threat libraries stop: our air arm's precision on their systems falls by ${Math.round(EULA.intelLoss * 100)}%.`,
  PERSONNEL: 'Their technicians go home: the aircraft and ships they sold us start to degrade.',
};

/** The share of a link's hardware that still fights under `levers`, across
 *  the domains a seeded supply relationship carries. */
function linkFights(levers: LeverSet, seller: string, at: number): number {
  const d = MILITARY.domains;
  const gen = forcesOf(seller).generation;
  return d.land * leverFactor(levers, 'land', gen, at) + d.air * leverFactor(levers, 'air', gen, at) + d.naval * leverFactor(levers, 'naval', gen, at);
}

/** The world's supply web as SIPRI records it. */
export function seedWeb(): Link[] {
  const out: Link[] = [];
  for (const [buyer, imp] of Object.entries(IMPORTERS)) {
    for (const [seller, share] of Object.entries(imp.from)) out.push({ buyer, seller, share, readiness: 1 });
  }
  return out;
}

/** Where an AI buyer cut by `from` takes its custom: the exporter with the
 *  newest hardware that will sell it major platforms and is not itself
 *  cutting it. Ties by id. None — it makes do with what still flies. */
function replacementFor(buyer: string, from: string): string | null {
  let best: string | null = null;
  let bestGen = -Infinity;
  for (const seller of Object.keys(EXPORTERS).sort()) {
    if (seller === buyer || seller === from || !isSovereign(seller)) continue;
    if (!sellerVerdict(SUPPLY_CATEGORY, sellerView(seller, buyer)).ok || turned(seller, buyer)) continue;
    const g = forcesOf(seller).generation;
    if (g > bestGen) { best = seller; bestGen = g; }
  }
  return best;
}

/** GDD 6.2's leverage, from the arms side: how much of `target`'s force runs
 *  on parts from `issuer` or the states bound to it — complying keeps them
 *  flowing. A share of the force, 0..1. */
export function armsHeldBy(target: string, issuer: string): number {
  const frac = importedFraction(target);
  if (frac === 0) return 0;
  const camp = campOf(issuer);
  let held = 0;
  for (const l of useArmsStore.getState().web) {
    if (l.buyer === target && (l.seller === issuer || camp.has(l.seller))) held += l.share;
  }
  return Math.min(1, frac * held);
}

/** A month (or more) of the supply web: each link's seller keeps the parts
 *  coming or does not; an AI buyer that is cut moves its custom. Returns the
 *  same array if nothing changed. */
function tickWeb(web: Link[], months: number, levers: Record<string, LeverSet>, at: number): Link[] {
  const me = playerActor();
  let changed = false;
  let moved = false;
  const next = web.map((l) => {
    const on = levers[dirKey(l.seller, l.buyer)] ?? {};
    const cut = Object.keys(on).length > 0;
    if (cut && l.buyer !== me && isSovereign(l.buyer)) {
      const to = replacementFor(l.buyer, l.seller);
      if (to) {
        changed = moved = true;
        if (l.seller === me) {
          notify('MEDIUM', `${nationName(l.buyer)} takes its arms custom to ${nationName(to)}`,
            `${Math.round(l.share * 100)}% of what it imports was ours; it now buys it from ${nationName(to)}, and our hold on it goes with it.`);
        }
        // The hardware in service is the old seller's — worn, and whatever of
        // it is locked or unarmed is scrap to the new one. What replaces it
        // comes in at the rate the parts would have restored it.
        return { ...l, seller: to, readiness: linkAfter(l, months, on) * linkFights(on, l.seller, at) };
      }
    }
    const readiness = linkAfter(l, months, on);
    if (readiness === l.readiness) return l;
    changed = true;
    return { ...l, readiness };
  });
  if (!changed) return web;
  return moved ? mergeLinks(next) : next;
}

/** A month of reverse engineering: stuck AI buyers begin, sellers find out,
 *  programmes finish. Returns what changed, or null. */
function tickReverse(s: { re: ReProgramme[]; revoked: Record<string, true>; web: Link[]; contracts: Contract[]; levers: Record<string, LeverSet> }, at: number) {
  const me = playerActor();
  let re = s.re;
  let revoked = s.revoked;
  let web = s.web;
  let contracts = s.contracts;
  let changed = false;
  const running = (b: string, sl: string) => re.some((p) => p.buyer === b && p.seller === sl);

  // Begin: a supplier has turned on an AI buyer that had nowhere else to go
  // (tickWeb moved every buyer that had), and its industry can try.
  for (const l of web) {
    if (l.buyer === me || !isSovereign(l.buyer) || !canReverseEngineer(l.buyer)) continue;
    if (Object.keys(s.levers[dirKey(l.seller, l.buyer)] ?? {}).length === 0 || running(l.buyer, l.seller)) continue;
    re = [...re, { id: `${l.buyer}>${l.seller}@${at}`, buyer: l.buyer, seller: l.seller, began: at, done: false }];
    changed = true;
    if (l.seller === me) {
      notify('MEDIUM', `Intelligence: ${nationName(l.buyer)} may try to copy our hardware`,
        'Cut off and with nowhere else to buy, it has every reason to — our services will be watching for it.');
    }
  }

  // Found out, and finished.
  const ties = tiesFrom(useDiplomacyStore.getState());
  const years = yearsElapsed(at);
  const next: ReProgramme[] = [];
  for (const p of re) {
    if (p.done) { next.push(p); continue; }
    let q = p;
    if (q.detected === undefined) {
      const when = detectionAt(q, at, (d) => coverage(q.seller, q.buyer, d, years, ties));
      if (when !== null) {
        q = { ...q, detected: when };
        changed = true;
        revoked = { ...revoked, [dirKey(q.seller, q.buyer)]: true };
        const dip = useDiplomacyStore.getState();
        for (const x of Object.keys(EXPORTERS)) if (x !== q.buyer) dip.applyDelta(x, q.buyer, REVERSE.accusationOpinion);
        if (q.buyer === me || q.seller === me) {
          const caught = RE_PHASES[phaseAt(q, when) as 1].label.toLowerCase();
          notify('HIGH', q.buyer === me
            ? `${nationName(q.seller)} has caught us copying its hardware`
            : `We have caught ${nationName(q.buyer)} copying our hardware`,
            `Found in ${caught}. ${nationName(q.seller)} cuts off every system it sold for good and accuses ${nationName(q.buyer)} before every arms exporter; the work done so far is kept.`);
        }
      }
    }
    if (phaseAt(q, at) === 'DONE') {
      q = { ...q, done: true };
      changed = true;
      // The share it copied is its own now: no seller to cut it off.
      web = web.filter((l) => !(l.buyer === q.buyer && l.seller === q.seller));
      contracts = contracts.map((c) => (c.buyer === q.buyer && c.seller === q.seller && !c.indigenous ? { ...c, indigenous: true, readiness: 1 } : c));
      if (q.buyer === me || q.seller === me) {
        notify('HIGH', q.buyer === me
          ? `We now build ${nationName(q.seller)}'s hardware ourselves`
          : `${nationName(q.buyer)} now builds our hardware itself`,
          'Reverse engineering is complete: that dependency, and the hold that came with it, is over.');
      }
    }
    next.push(q);
  }
  return changed ? { re: next, revoked, web, contracts } : null;
}

let lastDay = -1;
let lastMonth = -1;
let lastDipRev = -1;

export const useArmsStore = create<ArmsState>()(
  persist(
    (set, get) => ({
      contracts: [],
      web: seedWeb(),
      levers: {},
      chosen: {},
      re: [],
      revoked: {},
      rev: 0,

      offers: (category, value) => {
        const me = playerActor();
        if (!me) return [];
        const out: Offer[] = [];
        for (const seller of Object.keys(EXPORTERS)) {
          if (seller === me) continue;
          const v = sellerView(seller, me);
          let verdict = sellerVerdict(category, v);
          if (verdict.ok && domainOf(category) === 'naval' && !nationCoastal(me)) {
            verdict = { ok: false, reason: 'We have no coast to put a warship on' };
          }
          out.push({
            seller,
            ok: verdict.ok,
            reason: verdict.reason,
            months: deliveryMonths(category, value, v.capacity),
            generation: forcesOf(seller).generation,
          });
        }
        // Who would sell first, then the newest hardware, then the quickest.
        return out.sort((a, b) => Number(b.ok) - Number(a.ok) || b.generation - a.generation || a.months - b.months);
      },

      buy: (seller, category, value) => {
        const me = playerActor();
        if (!me || !isSovereign(me)) return { ok: false, reason: 'Only a sovereign state can' };
        const offer = get().offers(category, value).find((o) => o.seller === seller);
        if (!offer) return { ok: false, reason: 'They do not sell arms' };
        if (!offer.ok) return { ok: false, reason: offer.reason };
        if (useSimStore.getState().treasury < value) return { ok: false, reason: `Needs ${money(value)} — treasury short` };
        spendTreasury(value, 'arms');
        const at = now();
        const c: Contract = {
          id: crypto.randomUUID(),
          buyer: me,
          seller,
          category,
          value,
          generation: offer.generation,
          signed: at,
          due: at + offer.months * MONTH,
          delivered: false,
          readiness: 1,
        };
        set((s) => ({ contracts: [...s.contracts, c], rev: s.rev + 1 }));
        notify('INFO', `Contract signed with ${nationName(seller)}`,
          `${money(value)} of ${CATEGORIES[category].label.toLowerCase()}, due in about ${turnWord(offer.months * 30)}.`);
        return { ok: true };
      },

      customers: () => {
        const me = playerActor();
        return me ? get().web.filter((l) => l.seller === me) : [];
      },

      leversOn: (seller, buyer) => get().levers[dirKey(seller, buyer)] ?? {},

      pullLever: (buyer, lever, on) => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No government to act' };
        const s = get();
        const ours = s.web.some((l) => l.seller === me && l.buyer === buyer) || s.contracts.some((c) => c.seller === me && c.buyer === buyer);
        if (!ours) return { ok: false, reason: 'We do not arm them' };
        const k = dirKey(me, buyer);
        const cur = s.chosen[k] ?? [];
        if (cur.includes(lever) === on) return { ok: true };
        const chosen = { ...s.chosen };
        const list = on ? [...cur, lever] : cur.filter((x) => x !== lever);
        if (list.length) chosen[k] = list;
        else delete chosen[k];
        const levers = reconcile(s.levers, chosen, s.web, s.contracts, now());
        set({ chosen, levers, rev: s.rev + 1 });
        // Each is a sanction aimed at the army, and costs what one does.
        if (on) useDiplomacyStore.getState().applyDelta(buyer, me, EULA.opinion);
        notify(on ? 'MEDIUM' : 'INFO', on ? `${LEVER_LABEL[lever]}: ${nationName(buyer)}` : `${LEVER_LABEL[lever]} lifted: ${nationName(buyer)}`);
        get().publish();
        return { ok: true };
      },

      withholdParts: (buyer, on) => get().pullLever(buyer, 'PARTS', on),

      reverseEngineer: (seller) => {
        const me = playerActor();
        if (!me || !isSovereign(me)) return { ok: false, reason: 'Only a sovereign state can' };
        if (!canReverseEngineer(me)) return { ok: false, reason: 'Our defence industry cannot copy a combat platform' };
        const s = get();
        const holds = s.web.some((l) => l.buyer === me && l.seller === seller)
          || s.contracts.some((c) => c.buyer === me && c.seller === seller && c.delivered && !c.indigenous);
        if (!holds) return { ok: false, reason: 'We hold none of their hardware to copy' };
        if (s.re.some((p) => p.buyer === me && p.seller === seller)) return { ok: false, reason: 'We are already copying it' };
        const at = now();
        set({ re: [...s.re, { id: `${me}>${seller}@${at}`, buyer: me, seller, began: at, done: false }], rev: s.rev + 1 });
        notify('MEDIUM', `We begin copying ${nationName(seller)}'s hardware`,
          `Agents first, for a sample. If ${nationName(seller)}'s services find out, it cuts us off for good.`);
        return { ok: true };
      },

      tickArms: (gameHours) => {
        const s = get();
        const day = Math.floor(gameHours / DAY);
        if (day === lastDay) return;
        lastDay = day;
        let changed = false;
        let contracts = s.contracts;

        /* -- the levers: whenever diplomacy moved, and monthly (stances drift) */
        const dipRev = useDiplomacyStore.getState().rev;
        const month = Math.floor(gameHours / MONTH);
        let levers = s.levers;
        if (dipRev !== lastDipRev || month !== lastMonth) {
          lastDipRev = dipRev;
          levers = reconcile(s.levers, s.chosen, s.web, s.contracts, gameHours);
          if (levers !== s.levers) {
            set({ levers });
            changed = true;
          }
        }

        /* -- deliveries ------------------------------------------------------ */
        for (const c of contracts) {
          if (c.delivered || gameHours < c.due) continue;
          contracts = contracts.map((x) => (x.id === c.id ? { ...x, delivered: true } : x));
          changed = true;
          if (c.buyer === playerActor()) {
            notify('MEDIUM', `${CATEGORIES[c.category].label} delivered from ${nationName(c.seller)}`,
              `${money(c.value)} of Gen ${c.generation.toFixed(1)} hardware enters service.`);
          }
        }

        /* -- the parts, monthly --------------------------------------------- */
        // Hardware wears out over its service life: what it is worth is
        // re-published monthly whether or not anything else changed.
        const monthTurned = month !== lastMonth;
        if (monthTurned) {
          const months = lastMonth < 0 ? 0 : month - lastMonth;
          lastMonth = month;
          if (months > 0) {
            const web = tickWeb(s.web, months, levers, gameHours);
            if (web !== s.web) {
              set({ web });
              changed = true;
            }
            const r = tickReverse({ ...get(), levers, contracts }, gameHours);
            if (r) {
              set({ re: r.re, revoked: r.revoked, web: r.web });
              contracts = r.contracts;
              changed = true;
              // A copy finished or a theft caught changes what can be pulled.
              const st = get();
              levers = reconcile(st.levers, st.chosen, st.web, contracts, gameHours);
              if (levers !== st.levers) set({ levers });
            }
            contracts = contracts.map((c) => {
              if (!c.delivered) return c;
              const on = c.indigenous ? {} : levers[dirKey(c.seller, c.buyer)] ?? {};
              const readiness = readinessStep(c.readiness, decayRate(c.category, on), CATEGORIES[c.category].partsDecayPerMonth, months);
              if (readiness === c.readiness) return c;
              changed = true;
              return { ...c, readiness };
            });
          }
        }

        if (changed) set((st) => ({ contracts, rev: st.rev + 1 }));
        // An ammunition cutoff bites the day the stocks run out, not at the
        // next month's turn.
        const stock = EULA.ammoStockMonths * MONTH;
        const dry = Object.values(levers).some((l) => l.AMMO !== undefined && gameHours - l.AMMO >= stock && gameHours - l.AMMO < stock + DAY);
        if (changed || monthTurned || dry) get().publish();
      },

      publish: () => {
        const at = now();
        const m = new Map<string, Imported>();
        const levers = get().levers;
        for (const c of get().contracts) {
          const p = contractPower(c, at, c.indigenous ? {} : levers[dirKey(c.seller, c.buyer)]);
          if (p <= 0) continue;
          const cur = m.get(c.buyer) ?? { land: 0, air: 0, naval: 0 };
          cur[domainOf(c.category)] += p;
          m.set(c.buyer, cur);
        }
        publishArms(m);
        const byBuyer = new Map<string, Link[]>();
        for (const l of get().web) {
          if (l.readiness >= 1 && !levers[dirKey(l.seller, l.buyer)]) continue;
          const list = byBuyer.get(l.buyer) ?? [];
          list.push(l);
          byBuyer.set(l.buyer, list);
        }
        const lost = new Map<string, Imported>();
        for (const [b, list] of byBuyer) {
          const by = (domain: 'land' | 'air' | 'naval') =>
            lostShare(list, (l) => leverFactor(levers[dirKey(l.seller, l.buyer)] ?? {}, domain, forcesOf(l.seller).generation, at));
          lost.set(b, { land: by('land'), air: by('air'), naval: by('naval') });
        }
        publishSupply(lost);
        invalidateForces();
      },

      reset: () => {
        set({ contracts: [], web: seedWeb(), levers: {}, chosen: {}, re: [], revoked: {}, rev: 0 });
        lastDay = -1;
        lastDipRev = -1;
        lastMonth = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-arms',
      version: 4,
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      partialize: (s) => ({ contracts: s.contracts, web: s.web, levers: s.levers, chosen: s.chosen, re: s.re, revoked: s.revoked }),
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<ArmsState> & { withheld?: Record<string, true> };
        if (from < 2) return { ...p, web: seedWeb(), levers: {}, chosen: {}, re: [], revoked: {} };
        if (from < 3) {
          // Slice 2's withheld parts are slice 3's chosen PARTS lever.
          const chosen: Record<string, Lever[]> = {};
          for (const k of Object.keys(p.withheld ?? {})) chosen[k] = ['PARTS'];
          const { withheld: _gone, ...rest } = p;
          return { ...rest, levers: {}, chosen, re: [], revoked: {} };
        }
        if (from < 4) return { ...p, re: [], revoked: {} };
        return p;
      },
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
