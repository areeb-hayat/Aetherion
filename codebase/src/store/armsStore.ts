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
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CATEGORIES, EXPORTERS, type ArmsCategory } from '@/config/arms';
import { MILITARY } from '@/config/military';
import {
  sellerVerdict,
  deliveryMonths,
  contractPower,
  readinessAfter,
  domainOf,
  type Contract,
  type SellerView,
} from '@/sim/arms';
import { publishArms, type Imported } from '@/sim/armsChannel';
import { forcesOf, invalidateForces } from '@/sim/military';
import { stance, pairKey, dirKey, inDefencePact, isRival, pactPartnersOf } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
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
  rev: number;
  /** Every exporter's answer to an order, best first. */
  offers: (category: ArmsCategory, value: number) => Offer[];
  /** Sign with `seller`, paying now. */
  buy: (seller: string, category: ArmsCategory, value: number) => { ok: boolean; reason?: string };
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
 *  sale stop the parts — and so does coming to regard it as hostile. */
function partsCut(seller: string, buyer: string): boolean {
  const v = sellerView(seller, buyer);
  return v.hostileActs || v.stance === 'HOSTILE';
}

let lastDay = -1;
let lastMonth = -1;

export const useArmsStore = create<ArmsState>()(
  persist(
    (set, get) => ({
      contracts: [],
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

      tickArms: (gameHours) => {
        const s = get();
        if (s.contracts.length === 0) return;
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
        invalidateForces();
      },

      reset: () => {
        set({ contracts: [], rev: 0 });
        lastDay = -1;
        lastMonth = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-arms',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ contracts: s.contracts }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
