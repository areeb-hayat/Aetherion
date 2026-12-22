/**
 * ============================================================================
 *  AETHERION — FOREIGN INVESTMENT AND MILITARY BASES  (pin P-021 E)
 * ============================================================================
 *  INVESTMENT: put money into another country. It pays a yearly return (more in
 *  a poorer host), buys influence (a friendlier host, proportional to the share
 *  of its economy we own) and is exposed: a nationalist host, a bad relationship,
 *  war or sanctions put it at risk (nationalised: stake lost; sanctioned: frozen).
 *  BASES: ask a host for a post, a base or a large base (air, naval, garrison).
 *  The host consents if it likes us (or is an ally) and we pay; an air or naval
 *  base is an installation our aircraft and ships can rebase to. It costs upkeep,
 *  breeds local resentment (more with brigades stationed there), alarms rival
 *  neighbours, and is ordered closed when the host's opinion sours.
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
import { baselineOpinion, pactPartnersOf } from '@/sim/diplomacy';
import { addOpinionTerm } from '@/sim/fearChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { unit } from '@/sim/people';
import { domainOfType } from '@/sim/units';
import { nationalismOf } from '@/store/emblemStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useUnitStore, landBorder } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate } from '@/lib/format';

const MONTH_H = 30 * 24;
export type BaseKind = keyof typeof BASES.kinds;

export interface Stake { id: string; investor: string; host: string; amount: number; since: number; frozen?: boolean }
/** `seed`: one of the opening postings (already inside every figure); the ones we ask for are not. */
export interface Base { id: string; owner: string; host: string; province: number; kind: BaseKind; tier: 1 | 2 | 3; since: number; seed?: true }

interface State {
  stakes: Stake[];
  bases: Base[];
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
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'GLOBAL', severity, headline, detail });

/** Influence (0..100) an investor holds in a host: its stakes as a share of the host's economy. */
export function influenceIn(host: string, investor: string): number {
  const total = useOverseasStore.getState().stakes.filter((s) => s.host === host && s.investor === investor && !s.frozen).reduce((t, s) => t + s.amount, 0);
  const gdp = hostGdp(host);
  return gdp > 0 ? Math.min(INVEST.influenceCap, (total / gdp) * 100 * INVEST.influencePerPctGdp) : 0;
}

export const useOverseasStore = create<State>()(
  persist(
    (set, get) => ({
      stakes: [], bases: [], seq: 0, lastMonth: 0, seeded: false,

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
            const sanctioned = (D.sanctions[`${st.host}>${st.investor}`]?.length ?? 0) > 0 || (D.sanctions[`${st.investor}>${st.host}`]?.length ?? 0) > 0;
            const atWar = Object.values(D.wars).some((w) => (w.attacker === st.host && w.defender === st.investor) || (w.attacker === st.investor && w.defender === st.host));
            const frozen = INVEST.frozenBySanction && (sanctioned || atWar);
            const op = D.opinionOf(st.host, st.investor);
            const hazard = INVEST.riskBase + INVEST.riskNationalism * nationalismOf(st.host) + INVEST.riskBadOpinion * Math.max(0, -op) / 100 + (atWar ? INVEST.riskWar : 0);
            if (unit(st.id, 'nationalise', Math.floor(at / MONTH_H)) < 1 - Math.pow(1 - Math.min(0.9, hazard), 1 / 12)) {
              D.applyDelta(st.host, st.investor, INVEST.nationalisedOpinion);
              if (st.investor === me) note('HIGH', `${nationName(st.host)} nationalises our holdings`, `Our ${money(st.amount)} stake is seized. Relations with ${nationName(st.host)} sour.`);
              continue;
            }
            if (!frozen && st.investor === me) spendTreasury(-(st.amount * (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(st.host)))) / 12));
            keep.push(frozen === !!st.frozen ? st : { ...st, frozen });
          }
          stakes = keep;
        }
        opMemo.clear();
        set({ stakes });
        // Bases: upkeep (ours), and ejection when the host sours
        const keepBases: Base[] = [];
        for (const b of get().bases) {
          if (b.owner === me) spendTreasury((BASES.kinds[b.kind].upkeep * (1 + BASES.tierScale * (b.tier - 1))) / 12 * months);
          const op = D.opinionOf(b.host, b.owner);
          if (op < BASES.ejectBelow && pactPartnersOf(b.host).indexOf(b.owner) < 0) {
            if (b.owner === me || b.host === me) note('HIGH', `${nationName(b.host)} orders our ${BASES.kinds[b.kind].label.toLowerCase()} closed`, `Feeling against us has risen past what the government can ignore.`);
            closeInstallation(b);
            continue;
          }
          keepBases.push(b);
        }
        if (keepBases.length !== get().bases.length) set({ bases: keepBases });
      },

      reset: () => {
        for (const b of get().bases) closeInstallation(b);
        opMemo.clear();
        set({ stakes: [], bases: [], seq: 0, lastMonth: Math.floor(useSimStore.getState().gameHours / MONTH_H), seeded: false });
      },
    }),
    {
      name: 'aetherion-overseas', version: 1, storage: deferredStorage(),
      partialize: (s) => ({ stakes: s.stakes, bases: s.bases, seq: s.seq, lastMonth: s.lastMonth, seeded: s.seeded }),
    },
  ),
);

function closeInstallation(b: Base) {
  const k = BASES.kinds[b.kind].installation;
  if (!k) return;
  useUnitStore.setState((s) => ({ installations: s.installations.filter((i) => !(i.nation === b.owner && i.province === b.province && i.kind === k && i.id.startsWith('B:'))), rev: s.rev + 1 }));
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
      const troops = useUnitStore.getState().units.filter((u) => u.nation === b && u.strength > 0 && domainOfType(u.type) === 'land' && useWorldStore.getState().provinces.get(u.location)?.nationId === a).length;
      const allied = pactPartnersOf(a).includes(b);
      v -= Math.min(BASES.protestMax, here.reduce((t, x) => t + BASES.protestPerTier * x.tier, 0) + BASES.protestPerBrigade * troops) * (allied ? BASES.alliedRelief : 1);
    }
    // rivals next door
    const owned = bases.filter((x) => x.owner === b && x.host !== a);
    if (owned.length && baselineOpinion(a, b) < BASES.rivalBelow) {
      const near = owned.filter((x) => landBorder(a, x.host));
      if (near.length) v -= Math.min(BASES.threatMax, near.reduce((t, x) => t + BASES.threatPerTier * x.tier, 0));
    }
  }
  opMemo.set(k, v);
  return v;
}
addOpinionTerm(overseasOpinion);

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
  if (useSimStore.getState().treasury < amount) return { ok: false, reason: `Needs ${money(amount)} — treasury short` };
  spendTreasury(amount);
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
  spendTreasury(-got);
  opMemo.clear();
  useOverseasStore.setState({ stakes: s.stakes.filter((x) => x.id !== id) });
  return { ok: true, received: got };
}

export const investmentsOf = (nation: string) => useOverseasStore.getState().stakes.filter((s) => s.investor === nation).map((s) => ({ ...s, hostName: nationName(s.host), influence: influenceIn(s.host, s.investor), annualReturn: s.frozen ? 0 : s.amount * (INVEST.baseYield + INVEST.poorerBonus * (1 - devIndex(perCapitaFor(s.host)))) }));
export const investmentsIn = (host: string) => useOverseasStore.getState().stakes.filter((s) => s.host === host).map((s) => ({ ...s, investorName: nationName(s.investor) }));
export const basesOf = (owner: string) => useOverseasStore.getState().bases.filter((b) => b.owner === owner).map((b) => ({ ...b, hostName: nationName(b.host), label: BASES.kinds[b.kind].label }));
export const basesIn = (host: string) => useOverseasStore.getState().bases.filter((b) => b.host === host).map((b) => ({ ...b, ownerName: nationName(b.owner), label: BASES.kinds[b.kind].label }));

export interface BaseOption { kind: BaseKind; tier: 1 | 2 | 3; label: string; cost: number; upkeep: number; consent: 'likely' | 'doubtful' | 'refused'; says: string; ok: boolean; reason?: string }
const kindCost = (kind: BaseKind, tier: number) => BASES.kinds[kind].setup * (1 + BASES.tierScale * (tier - 1));
const kindUpkeep = (kind: BaseKind, tier: number) => BASES.kinds[kind].upkeep * (1 + BASES.tierScale * (tier - 1));

/** What we could ask of a host, and how it is likely to answer, in words. */
export function baseOptions(host: string): BaseOption[] {
  const me = playerActor();
  if (!me || host === me) return [];
  const D = useDiplomacyStore.getState();
  const op = D.opinionOf(host, me);
  const allied = pactPartnersOf(host).includes(me);
  const atWar = Object.values(D.wars).some((w) => (w.attacker === host && w.defender === me) || (w.attacker === me && w.defender === host));
  const out: BaseOption[] = [];
  for (const kind of Object.keys(BASES.kinds) as BaseKind[]) for (const tier of [1, 2, 3] as const) {
    const cost = kindCost(kind, tier);
    const score = op + (allied ? BASES.alliedBonus : 0) - (tier - 1) * 8;
    const consent = score >= BASES.consentAt ? 'likely' : score >= BASES.consentAt - 15 ? 'doubtful' : 'refused';
    const have = useOverseasStore.getState().bases.some((b) => b.owner === me && b.host === host && b.kind === kind);
    const reason = atWar ? 'We are at war with them' : have ? 'We already have one of that kind there' : useSimStore.getState().treasury < cost ? 'Treasury short' : consent === 'refused' ? 'They would refuse: they do not like us enough' : undefined;
    out.push({ kind, tier, label: `${BASES.kinds[kind].label}, ${['', 'post', 'base', 'large base'][tier]}`, cost, upkeep: kindUpkeep(kind, tier), consent, ok: !reason, reason,
      says: consent === 'likely' ? 'They are likely to say yes' : consent === 'doubtful' ? 'They are doubtful; a bigger presence is harder to ask' : 'They will say no' });
  }
  return out;
}

export function requestBase(host: string, kind: BaseKind, tier: 1 | 2 | 3): { ok: boolean; reason?: string; id?: string } {
  const me = playerActor();
  const opt = baseOptions(host).find((o) => o.kind === kind && o.tier === tier);
  if (!me || !opt) return { ok: false, reason: 'No such request' };
  if (!opt.ok) return { ok: false, reason: opt.reason };
  return grantBase(host, kind, tier);
}

/** The host has agreed: we pay to build it and it is ours. */
export function grantBase(host: string, kind: BaseKind, tier: 1 | 2 | 3): { ok: boolean; reason?: string; id?: string } {
  const me = playerActor(), cap = capitalProvinceOf(host);
  if (!me || cap === null) return { ok: false, reason: 'They have nowhere to put it' };
  spendTreasury(kindCost(kind, tier));
  const s = useOverseasStore.getState();
  const id = `B:${me}>${host}:${kind}`;
  opMemo.clear();
  useOverseasStore.setState({ seq: s.seq + 1, bases: [...s.bases, { id, owner: me, host, province: cap, kind, tier, since: useSimStore.getState().gameHours }] });
  const inst = BASES.kinds[kind].installation;
  if (inst) useUnitStore.setState((u) => ({ installations: [...u.installations, { id, nation: me, province: cap, kind: inst, level: tier }], rev: u.rev + 1 }));
  useDiplomacyStore.getState().applyDelta(host, me, 3);
  return { ok: true, id };
}

export function closeBase(id: string): { ok: boolean; reason?: string } {
  const s = useOverseasStore.getState();
  const b = s.bases.find((x) => x.id === id);
  if (!b || b.owner !== playerActor()) return { ok: false, reason: 'Not one of ours' };
  closeInstallation(b);
  opMemo.clear();
  useOverseasStore.setState({ bases: s.bases.filter((x) => x.id !== id) });
  return { ok: true };
}
