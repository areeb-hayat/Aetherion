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
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CATEGORIES, EXPORTERS, IMPORTERS, SUPPLY_CATEGORY, type ArmsCategory } from '@/config/arms';
import { MILITARY } from '@/config/military';
import {
  sellerVerdict,
  deliveryMonths,
  contractPower,
  readinessAfter,
  domainOf,
  linkAfter,
  lostShare,
  mergeLinks,
  type Link,
  type Contract,
  type SellerView,
} from '@/sim/arms';
import { publishArms, publishSupply, type Imported } from '@/sim/armsChannel';
import { forcesOf, invalidateForces, importedFraction } from '@/sim/military';
import { stance, pairKey, dirKey, inDefencePact, isRival, pactPartnersOf } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
import { campOf } from '@/sim/tradeView';
import { isSovereign } from '@/sim/sovereignty';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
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
  /** Supply a seller has withdrawn of its own accord — `seller>buyer`. Only
   *  the player does this; an AI seller cuts by sanctioning or turning
   *  hostile, as it always could. */
  withheld: Record<string, true>;
  rev: number;
  /** Every exporter's answer to an order, best first. */
  offers: (category: ArmsCategory, value: number) => Offer[];
  /** Sign with `seller`, paying now. */
  buy: (seller: string, category: ArmsCategory, value: number) => { ok: boolean; reason?: string };
  /** The states the player's industry keeps armed: share of their imports. */
  customers: () => Link[];
  /** GDD 9.3, from the seller's side: stop (or resume) the parts. */
  withholdParts: (buyer: string, on: boolean) => { ok: boolean; reason?: string };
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
    category: 'MILITARY',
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
    hostileActs: sanctioning || !!d.severed[pairKey(seller, buyer)] || !!d.wars[pairKey(seller, buyer)],
    buyerAtWar,
    allied: inDefencePact(seller, buyer) || d.pairMods(seller, buyer).treaties.includes('ALLIANCE'),
    rivalOfCamp: [seller, ...pactPartnersOf(seller)].some((x) => isRival(x, buyer)),
    capacity: forcesOf(seller).budget * MILITARY.equipShare,
  };
}

/** GDD 9.3: has the seller turned on the buyer? The same acts that stop a
 *  sale stop the parts — and so does coming to regard it as hostile, or simply
 *  deciding to. */
function partsCut(seller: string, buyer: string): boolean {
  if (useArmsStore.getState().withheld[dirKey(seller, buyer)]) return true;
  const v = sellerView(seller, buyer);
  return v.hostileActs || v.stance === 'HOSTILE';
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
    if (!sellerVerdict(SUPPLY_CATEGORY, sellerView(seller, buyer)).ok || partsCut(seller, buyer)) continue;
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

/** config/diplomacy `sanctions`' opinionThem. */
const WITHHOLD_OPINION = -15;

/** A month (or more) of the supply web: each link's seller keeps the parts
 *  coming or does not; an AI buyer that is cut moves its custom. Returns the
 *  same array if nothing changed. */
function tickWeb(web: Link[], months: number): Link[] {
  const me = playerActor();
  let changed = false;
  let moved = false;
  const next = web.map((l) => {
    const cut = partsCut(l.seller, l.buyer);
    if (cut && l.buyer !== me && isSovereign(l.buyer)) {
      const to = replacementFor(l.buyer, l.seller);
      if (to) {
        changed = moved = true;
        if (l.seller === me) {
          notify('MEDIUM', `${nationName(l.buyer)} takes its arms custom to ${nationName(to)}`,
            `${Math.round(l.share * 100)}% of what it imports was ours; it now buys it from ${nationName(to)}, and our hold on it goes with it.`);
        }
        // The hardware in service is the old seller's and keeps wearing out;
        // what replaces it comes in at the rate the parts would have restored it.
        return { ...l, seller: to, readiness: linkAfter(l, months, true) };
      }
    }
    const readiness = linkAfter(l, months, cut);
    if (readiness === l.readiness) return l;
    if (cut && l.readiness === 1 && l.buyer === me) {
      notify('HIGH', `${nationName(l.seller)} stops servicing our forces`,
        `${Math.round(l.share * importedFraction(me) * 100)}% of our equipment runs on its parts; it loses readiness every month until they come back.`);
    }
    changed = true;
    return { ...l, readiness };
  });
  if (!changed) return web;
  return moved ? mergeLinks(next) : next;
}

let lastDay = -1;
let lastMonth = -1;

export const useArmsStore = create<ArmsState>()(
  persist(
    (set, get) => ({
      contracts: [],
      web: seedWeb(),
      withheld: {},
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
        spendTreasury(value);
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
          `${money(value)} of ${CATEGORIES[category].label.toLowerCase()}, due in about ${Math.round(offer.months)} months.`);
        return { ok: true };
      },

      customers: () => {
        const me = playerActor();
        return me ? get().web.filter((l) => l.seller === me) : [];
      },

      withholdParts: (buyer, on) => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No government to act' };
        if (!get().web.some((l) => l.seller === me && l.buyer === buyer)) return { ok: false, reason: 'We do not arm them' };
        const k = dirKey(me, buyer);
        if (!!get().withheld[k] === on) return { ok: true };
        set((s) => {
          const w = { ...s.withheld };
          if (on) w[k] = true;
          else delete w[k];
          return { withheld: w, rev: s.rev + 1 };
        });
        // What a sanction costs with the buyer (config/diplomacy `sanctions`):
        // it is one, aimed at the army.
        if (on) useDiplomacyStore.getState().applyDelta(buyer, me, WITHHOLD_OPINION);
        notify(on ? 'MEDIUM' : 'INFO', on ? `We stop the parts to ${nationName(buyer)}` : `Parts to ${nationName(buyer)} resume`);
        return { ok: true };
      },

      tickArms: (gameHours) => {
        const s = get();
        const day = Math.floor(gameHours / DAY);
        if (day === lastDay) return;
        lastDay = day;
        let changed = false;
        let contracts = s.contracts;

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
        const month = Math.floor(gameHours / MONTH);
        // Hardware wears out over its service life: what it is worth is
        // re-published monthly whether or not anything else changed.
        const turned = month !== lastMonth;
        if (turned) {
          const months = lastMonth < 0 ? 0 : month - lastMonth;
          lastMonth = month;
          if (months > 0) {
            const web = tickWeb(s.web, months);
            if (web !== s.web) {
              set({ web });
              changed = true;
            }
            contracts = contracts.map((c) => {
              if (!c.delivered) return c;
              const cut = partsCut(c.seller, c.buyer);
              const readiness = readinessAfter(c, months, cut);
              if (readiness === c.readiness) return c;
              // Said once, the month it starts.
              if (cut && c.readiness === 1 && c.buyer === playerActor()) {
                notify('HIGH', `${nationName(c.seller)} stops sending parts`,
                  `Our ${CATEGORIES[c.category].label.toLowerCase()} from ${nationName(c.seller)} will lose ${Math.round(CATEGORIES[c.category].partsDecayPerMonth * 100)}% of their readiness every month until the parts come back.`);
              }
              changed = true;
              return { ...c, readiness };
            });
          }
        }

        if (changed) set((st) => ({ contracts, rev: st.rev + 1 }));
        if (changed || turned) get().publish();
      },

      publish: () => {
        const at = now();
        const m = new Map<string, Imported>();
        for (const c of get().contracts) {
          const p = contractPower(c, at);
          if (p <= 0) continue;
          const cur = m.get(c.buyer) ?? { land: 0, air: 0, naval: 0 };
          cur[domainOf(c.category)] += p;
          m.set(c.buyer, cur);
        }
        publishArms(m);
        const byBuyer = new Map<string, Link[]>();
        for (const l of get().web) {
          if (l.readiness >= 1) continue;
          const list = byBuyer.get(l.buyer) ?? [];
          list.push(l);
          byBuyer.set(l.buyer, list);
        }
        const lost = new Map<string, number>();
        for (const [b, list] of byBuyer) lost.set(b, lostShare(list));
        publishSupply(lost);
        invalidateForces();
      },

      reset: () => {
        set({ contracts: [], web: seedWeb(), withheld: {}, rev: 0 });
        lastDay = -1;
        lastMonth = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-arms',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ contracts: s.contracts, web: s.web, withheld: s.withheld }),
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<ArmsState>;
        return from < 2 ? { ...p, web: seedWeb(), withheld: {} } : p;
      },
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
