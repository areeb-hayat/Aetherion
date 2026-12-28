/**
 * ============================================================================
 *  AETHERION — FOREIGN INVESTMENT AND MILITARY BASES  (pin P-021 E)
 * ============================================================================
 *  INVESTMENT: put money into another country. It pays a yearly return (more in
 *  a poorer host), buys influence (a friendlier host, proportional to the share
 *  of its economy we own) and is exposed: a nationalist host, a bad relationship,
 *  war or sanctions put it at risk (nationalised: stake lost; sanctioned: frozen).
 *  BASES (S7b, war spec 14): a zone of the host's land, leased for a yearly rent
 *  and a term through the deal desk (store/dealItems). It is an installation only
 *  its tenant uses. It breeds local resentment (more with units stationed there)
 *  and alarms rival neighbours. This file keeps the records and opens and closes
 *  them; what a lease asks and what each turn does to it is store/leases.
 *  Opinion effects reach the diplomacy model through the shared channel
 *  (sim/fearChannel terms): pure of stored state per game day.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { INVEST, BASES } from '@/config/overseas';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { nationLedger } from '@/sim/nationLedger';
import { baselineOpinion, pactPartnersOf, pairKey } from '@/sim/diplomacy';
import { addOpinionTerm } from '@/sim/fearChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { unit } from '@/sim/people';
import { setLeaseSource, type LeasePost } from '@/sim/leaseChannel';
import { hasZones } from '@/sim/zones';
import { nationalismOf } from '@/store/emblemStore';
import { moneyBarred } from '@/store/tradeState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { aiPay } from '@/store/aiTreasury';
import { useUnitStore, landBorder, controllerOf } from '@/store/unitStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate } from '@/lib/format';

const MONTH_H = 30 * 24;
export type BaseKind = keyof typeof BASES.kinds;

export interface Stake { id: string; investor: string; host: string; amount: number; since: number; frozen?: boolean }
/** `seed`: one of the opening postings (already inside every figure): no rent, no term. The ones we ask for have both. */
export interface Base {
  id: string; owner: string; host: string; province: number; kind: BaseKind; tier: 1 | 2 | 3; since: number; seed?: true;
  /** The zone of the province it stands on. */ zone?: number;
  /** Rent, dollars a year; the hour the lease runs out; what the zone earned the host a year. */ rent?: number; until?: number; land?: number;
  /** Turns of rent not paid; the hour by which we were told to be gone, and that we stayed; that the end was announced. */
  missed?: number; leaveBy?: number; defied?: true; warned?: true;
}

interface State {
  stakes: Stake[];
  bases: Base[];
  /** Bases struck on neutral ground since the last turn: what that does between countries waits for the next turn (war results never reach back into the same day). */
  struck: { by: string; host: string; pid: number }[];
  seq: number;
  lastMonth: number;
  seeded: boolean;
  tick: (gameHours: number) => void;
  reset: () => void;
}

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}bn` : `$${Math.round(n / 1e6)}m`);
const hostGdp = (host: string) => nationLedger(host)?.gdp ?? 0;
const note = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'GLOBAL', kind: 'abroad', severity, headline, detail });

/** Influence (0..100) an investor holds in a host: its stakes as a share of the host's economy. */
export function influenceIn(host: string, investor: string): number {
  const total = useOverseasStore.getState().stakes.filter((s) => s.host === host && s.investor === investor && !s.frozen).reduce((t, s) => t + s.amount, 0);
  const gdp = hostGdp(host);
  return gdp > 0 ? Math.min(INVEST.influenceCap, (total / gdp) * 100 * INVEST.influencePerPctGdp) : 0;
}

/** What our stakes abroad pay between two hours of the campaign: once a month, so most turns nothing. */
export function nextStakes(nation: string, from: number, to: number): number {
  const s = useOverseasStore.getState(), months = Math.max(0, Math.floor(to / MONTH_H) - Math.max(s.lastMonth, Math.floor(from / MONTH_H)));
  return months ? months * s.stakes.reduce((n, x) => n + (x.investor === nation && !x.frozen ? (x.amount * (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(x.host))))) / 12 : 0), 0) : 0;
}

export const useOverseasStore = create<State>()(
  persist(
    (set, get) => ({
      stakes: [], bases: [], struck: [], seq: 0, lastMonth: 0, seeded: false,

      tick: (gameHours) => {
        const s0 = get();
        if (!s0.seeded) {
          const seeded: Base[] = [];
          const nations = useWorldStore.getState().nations;
          for (const [owner, host, kind, tier] of BASES.seeds) {
            const cap = capitalProvinceOf(host);
            if (cap !== null && nations.has(owner) && nations.has(host)) seeded.push({ id: `B:${owner}>${host}:${kind}`, owner, host, province: cap, kind, tier, since: gameHours, seed: true });
          }
          set({ bases: [...s0.bases, ...seeded], seeded: true });
        }
        const now = Math.floor(gameHours / MONTH_H);
        if (now <= get().lastMonth) return;
        const months = Math.min(12, now - get().lastMonth);
        set({ lastMonth: now });
        const me = playerActor();
        const D = useDiplomacyStore.getState();
        let stakes = get().stakes;
        for (let m = 0; m < months; m++) {
          const at = (now - months + m + 1) * MONTH_H;
          const keep: Stake[] = [];
          for (const st of stakes) {
            const sanctioned = moneyBarred(st.host, st.investor);
            const atWar = Object.values(D.wars).some((w) => (w.attacker === st.host && w.defender === st.investor) || (w.attacker === st.investor && w.defender === st.host));
            const frozen = INVEST.frozenBySanction && (sanctioned || atWar);
            const op = D.opinionOf(st.host, st.investor);
            const hazard = INVEST.riskBase + INVEST.riskNationalism * nationalismOf(st.host) + INVEST.riskBadOpinion * Math.max(0, -op) / 100 + (atWar ? INVEST.riskWar : 0);
            if (unit(st.id, 'nationalise', Math.floor(at / MONTH_H)) < 1 - Math.pow(1 - Math.min(0.9, hazard), 1 / 12)) {
              D.applyDelta(st.host, st.investor, INVEST.nationalisedOpinion);
              if (st.investor === me) note('HIGH', `${nationName(st.host)} nationalises our holdings`, `Our ${money(st.amount)} stake is seized. Relations with ${nationName(st.host)} sour.`);
              continue;
            }
            if (!frozen && st.investor === me) spendTreasury(-(st.amount * (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(st.host)))) / 12), 'invest');
            keep.push(frozen === !!st.frozen ? st : { ...st, frozen });
          }
          stakes = keep;
        }
        opMemo.clear();
        set({ stakes });
      },

      reset: () => {
        opMemo.clear();
        set({ stakes: [], bases: [], struck: [], seq: 0, lastMonth: Math.floor(useSimStore.getState().gameHours / MONTH_H), seeded: false });
      },
    }),
    {
      name: 'aetherion-overseas', version: 1, storage: deferredStorage(),
      partialize: (s) => ({ stakes: s.stakes, bases: s.bases, struck: s.struck, seq: s.seq, lastMonth: s.lastMonth, seeded: s.seeded }),
    },
  ),
);

/** The bases as the lower layers read them (sim/leaseChannel). One whose zone is still to be found is on no map yet. */
let posted: { bases: unknown; rev: string; zones: boolean; list: LeasePost[] } | null = null;
setLeaseSource(() => {
  const w = useWorldStore.getState(), bases = useOverseasStore.getState().bases, rev = `${w.provinceCount}:${w.sovereigntyRev}`, zones = hasZones();
  if (posted && posted.bases === bases && posted.rev === rev && posted.zones === zones) return posted.list;
  const total = (n: string) => provincesOf(n).reduce((t, pid) => t + (w.provinces.get(pid)?.data.economy.gdp ?? 0), 0);
  const list = bases.filter((b) => b.zone !== undefined || !zones).map((b): LeasePost => ({
    id: b.id, owner: b.owner, host: b.host, province: b.province, zone: b.zone, kind: BASES.kinds[b.kind].installation, tier: b.tier,
    rent: b.rent ?? 0, upkeep: b.seed ? 0 : baseUpkeep(b.kind, b.tier), lost: b.land ? b.land / Math.max(1, total(b.host)) : 0,
  }));
  if (!list.length && posted && !posted.list.length) { posted = { ...posted, bases, rev, zones }; return posted.list; }
  posted = { bases, rev, zones, list };
  return list;
});
/** Put the bases on the map as installations, and take off the ones that are gone. */
export function placeBases(): void {
  const { bases } = useOverseasStore.getState(), zones = hasZones(), s = useUnitStore.getState();
  const want = bases.filter((b) => b.zone !== undefined || !zones).map((b) => ({ id: b.id, nation: b.owner, province: b.province, kind: BASES.kinds[b.kind].installation, level: b.tier, zone: b.zone, lease: b.host }));
  const have = s.installations.filter((i) => i.id.startsWith('B:')), key = (i: { id: string; province: number; level: number; zone?: number; lease?: string }) => `${i.id}|${i.province}|${i.level}|${i.zone}|${i.lease}`;
  if (have.length === want.length && have.every((i, k) => key(i) === key(want[k]))) return;
  useUnitStore.setState({ installations: [...s.installations.filter((i) => !i.id.startsWith('B:')), ...want], rev: s.rev + 1 });
}
/** Change the list of bases, and everything that shows it. */
export function setBases(f: (b: Base[]) => Base[]): void {
  opMemo.clear();
  useOverseasStore.setState((s) => ({ bases: f(s.bases) }));
  placeBases();
}

/* -- opinion terms (state-free per game day) ----------------------------------------------------- */

let opDay = -1;
const opMemo = new Map<string, number>();
export function overseasOpinion(a: string, b: string): number {
  const d = Math.floor(useSimStore.getState().gameHours / 24);
  if (d !== opDay) { opDay = d; opMemo.clear(); }
  const k = a + '>' + b;
  const hit = opMemo.get(k);
  if (hit !== undefined) return hit;
  const { stakes, bases } = useOverseasStore.getState();
  let v = 0;
  if (stakes.length && stakes.some((s) => s.host === a && s.investor === b)) v += Math.min(INVEST.opinionCap, influenceIn(a, b) * INVEST.opinionPerInfluence);
  if (bases.length) {
    const here = bases.filter((x) => x.host === a && x.owner === b);
    if (here.length) {
      const troops = unitsIn(b, a), allied = pactPartnersOf(a).includes(b);
      v -= Math.min(BASES.protestMax, here.reduce((t, x) => t + BASES.protestPerTier * x.tier, 0) + BASES.protestPerBrigade * troops) * (allied ? BASES.alliedRelief : 1);
      if (here.some((x) => x.defied)) v += BASES.lease.defied.regard; // they told us to go, and we stayed
    } else if (bases.some((x) => x.defied && x.owner === b && (pactPartnersOf(x.host).includes(a) || useDiplomacyStore.getState().treaties[pairKey(a, x.host)]?.some((t) => t === 'DEFENCE' || t === 'ALLIANCE')))) v += BASES.lease.defied.friends; // their friends call it an occupation
    // rivals next door
    const owned = bases.filter((x) => x.owner === b && x.host !== a);
    if (owned.length && baselineOpinion(a, b) < BASES.rivalBelow) {
      const near = owned.filter((x) => landBorder(a, x.host));
      if (near.length) v -= Math.min(BASES.threatMax, near.reduce((t, x) => t + BASES.threatPerTier * x.tier + BASES.threatPerUnit * unitsAt(b, x.province), 0));
    }
  }
  opMemo.set(k, v);
  return v;
}
/** Units of `n` standing in `host`'s country, and in one province. */
const unitsIn = (n: string, host: string) => useUnitStore.getState().units.filter((u) => u.nation === n && u.strength > 0 && useWorldStore.getState().provinces.get(u.location)?.nationId === host).length;
const unitsAt = (n: string, pid: number) => useUnitStore.getState().units.filter((u) => u.nation === n && u.strength > 0 && u.location === pid).length;
addOpinionTerm(overseasOpinion, 'Bases and holdings abroad');

/* -- views ----------------------------------------------------------------------------------------- */

export interface InvestOption { host: string; name: string; min: number; max: number; yieldPct: number; influenceNow: number; risk: 'low' | 'moderate' | 'high'; risks: string[]; ok: boolean; reason?: string }

export function investOptions(host: string): InvestOption {
  const me = playerActor();
  const gdp = hostGdp(host);
  const op = me ? useDiplomacyStore.getState().opinionOf(host, me) : 0;
  const nat = nationalismOf(host);
  const hazard = INVEST.riskBase + INVEST.riskNationalism * nat + INVEST.riskBadOpinion * Math.max(0, -op) / 100;
  const current = me ? useOverseasStore.getState().stakes.filter((s) => s.host === host && s.investor === me).reduce((t, s) => t + s.amount, 0) : 0;
  const max = Math.max(0, gdp * INVEST.maxShareOfGdp - current);
  const risks: string[] = [];
  if (nat > 0.6) risks.push('A proud, nationalist people: nationalisation is a live risk');
  if (op < -20) risks.push('They do not like us: a stake is a hostage');
  risks.push('War or sanctions between us freeze the returns');
  const reason = !me ? 'No nation is ours' : host === me ? 'That is our own economy' : max < INVEST.min ? 'We already hold as much of their economy as they allow' : useSimStore.getState().treasury < INVEST.min ? 'Treasury short' : undefined;
  return { host, name: nationName(host), min: INVEST.min, max, yieldPct: (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(host)))) * 100, influenceNow: me ? influenceIn(host, me) : 0, risk: hazard > 0.03 ? 'high' : hazard > 0.012 ? 'moderate' : 'low', risks, ok: !reason, reason };
}

export function invest(host: string, amount: number): { ok: boolean; reason?: string; id?: string } {
  const me = playerActor();
  const o = investOptions(host);
  if (!o.ok || !me) return { ok: false, reason: o.reason };
  if (amount < INVEST.min) return { ok: false, reason: `At least ${money(INVEST.min)}` };
  if (amount > o.max) return { ok: false, reason: `They allow at most ${money(o.max)} more` };
  if (useSimStore.getState().treasury < amount) return { ok: false, reason: `It costs ${money(amount)}, more than we have` };
  spendTreasury(amount, 'invest');
  const s = useOverseasStore.getState();
  const id = `S:${me}>${host}#${s.seq + 1}`;
  opMemo.clear();
  useOverseasStore.setState({ seq: s.seq + 1, stakes: [...s.stakes, { id, investor: me, host, amount, since: useSimStore.getState().gameHours }] });
  return { ok: true, id };
}

/** Sell a stake: back at 90 cents on the dollar (a seller's discount), none when frozen. */
export function divest(id: string): { ok: boolean; reason?: string; received?: number } {
  const s = useOverseasStore.getState();
  const st = s.stakes.find((x) => x.id === id);
  if (!st || st.investor !== playerActor()) return { ok: false, reason: 'Not one of ours' };
  if (st.frozen) return { ok: false, reason: 'Frozen by sanctions or war: nobody will buy it' };
  const got = st.amount * 0.9;
  spendTreasury(-got, 'invest');
  opMemo.clear();
  useOverseasStore.setState({ stakes: s.stakes.filter((x) => x.id !== id) });
  return { ok: true, received: got };
}

export const investmentsOf = (nation: string) => useOverseasStore.getState().stakes.filter((s) => s.investor === nation).map((s) => ({ ...s, hostName: nationName(s.host), influence: influenceIn(s.host, s.investor), annualReturn: s.frozen ? 0 : s.amount * (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(s.host)))) }));
export const investmentsIn = (host: string) => useOverseasStore.getState().stakes.filter((s) => s.host === host).map((s) => ({ ...s, investorName: nationName(s.investor) }));
export const basesOf = (owner: string) => useOverseasStore.getState().bases.filter((b) => b.owner === owner).map((b) => ({ ...b, hostName: nationName(b.host), label: BASES.kinds[b.kind].label }));
export const basesIn = (host: string) => useOverseasStore.getState().bases.filter((b) => b.host === host).map((b) => ({ ...b, ownerName: nationName(b.owner), label: BASES.kinds[b.kind].label }));

/** What building one costs, and what running it costs a year. */
export const baseCost = (kind: BaseKind, tier: number) => BASES.kinds[kind].setup * (1 + BASES.tierScale * (tier - 1));
export const baseUpkeep = (kind: BaseKind, tier: number) => BASES.kinds[kind].upkeep * (1 + BASES.tierScale * (tier - 1));
const CALLED: Record<BaseKind, [string, string]> = { AIR: ['air post', 'air base'], NAVAL: ['naval post', 'naval base'], GARRISON: ['garrison post', 'garrison'] };
export const baseName = (kind: BaseKind, tier: number): string => (tier === 1 ? CALLED[kind][0] : (tier === 3 ? 'large ' : '') + CALLED[kind][1]);

/** The host has signed: we pay to build it, and the zone is ours until the term is up. */
export function openBase(b: { by?: string; host: string; kind: BaseKind; tier: 1 | 2 | 3; province: number; zone?: number; rent: number; until: number; land: number }): string | null {
  const { by, ...rest } = b, me = by ?? playerActor(), id = `B:${me}>${b.host}:${b.kind}`;
  if (!me || controllerOf(b.province) !== b.host || useOverseasStore.getState().bases.some((x) => x.id === id)) return null;
  if (me === playerActor()) spendTreasury(baseCost(b.kind, b.tier), 'bases'); else if (!aiPay(me, baseCost(b.kind, b.tier))) return null;
  setBases((list) => [...list, { ...rest, id, owner: me, since: useSimStore.getState().gameHours }]);
  return id;
}
