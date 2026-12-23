/**
 * RIVER PORTS (queue F c). A bank province of a reach can have a port: a large
 * town on a great river has one by nature (tier 1), and a nation can build or
 * enlarge one (tiers 1..3, money). A port lifts barge trade and transport
 * capacity, and joins its province to the river system: between two ports on
 * one river, armies and goods move at barge pace (sim/reaches riverLift).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { REACH } from '@/config/reaches';
import { hasZones } from '@/sim/zones';
import { freeZone } from '@/store/buildings';
import { allReaches, reachById, reachesAt, riverRoutes, setPortProvider, invalidateRiver, riverPortTier, type RiverRoute } from '@/sim/reaches';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { spendTreasury } from '@/engine/engineSingleton';

interface BuiltPort { tier: 1 | 2 | 3; owner: string; since: number; /** the river zone it stands on (P-042): one development per zone */ zone?: number }
interface State {
  built: Record<number, BuiltPort>;
  reset: () => void;
}

const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(1)}bn` : `$${Math.round(n / 1e6)}m`);

/** A big town on a great river is a port without being asked. */
export function naturalTier(pid: number): number {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || p.isSea || (p.data.population ?? 0) < REACH.naturalPop) return 0;
  return reachesAt(pid).some((id) => (reachById(id)?.importance ?? 0) >= REACH.greatAt) ? REACH.naturalTier : 0;
}

export const useRiverPorts = create<State>()(
  persist(
    (set) => ({
      built: {},
      reset: () => { set({ built: {} }); invalidateRiver(); },
    }),
    { name: 'aetherion-ports', version: 1, storage: deferredStorage(), partialize: (s) => ({ built: s.built }), onRehydrateStorage: () => () => invalidateRiver() },
  ),
);

const tierAt = (pid: number) => Math.max(useRiverPorts.getState().built[pid]?.tier ?? 0, naturalTier(pid));
setPortProvider(tierAt, () => {
  const out = new Set<number>(Object.keys(useRiverPorts.getState().built).map(Number));
  for (const r of allReaches()) for (const b of r.banks) if (naturalTier(b) > 0) out.add(b);
  return [...out];
});

const nationOf = (pid: number): string | null => useWorldStore.getState().provinces.get(pid)?.nationId ?? null;

export interface PortView {
  pid: number;
  name: string;
  /** The rivers it lies on. */
  reaches: { id: number; name: string; importance: number }[];
  tier: number;
  natural: boolean;
  /** Barge loads a month it can handle (trade and transport). */
  capacity: number;
  /** Ours to build or enlarge: options with plain-words reasons. */
  options: { tier: 1 | 2 | 3; label: string; cost: number; ok: boolean; reason?: string }[];
  says: string;
}

export function riverPortView(pid: number): PortView | null {
  const p = useWorldStore.getState().provinces.get(pid);
  const ids = reachesAt(pid);
  if (!p || !ids.length) return null;
  const me = playerActor();
  const tier = tierAt(pid);
  const nat = naturalTier(pid) >= tier && tier > 0 && !(useRiverPorts.getState().built[pid]);
  const ours = !!me && p.nationId === me;
  return {
    pid, name: p.name, reaches: ids.map((id) => ({ id, name: reachById(id)!.name, importance: reachById(id)!.importance })),
    tier, natural: nat, capacity: REACH.portCapacity[tier as 0 | 1 | 2 | 3] ?? 0,
    options: ([1, 2, 3] as const).filter((t) => t > tier).map((t) => {
      const cost = REACH.portCost[t];
      const reason = !ours ? 'Not our province' : useSimStore.getState().treasury < cost ? `It costs ${money(cost)}, more than we have` : undefined;
      return { tier: t, label: ['', 'River landing', 'River port', 'Great river port'][t], cost, ok: !reason, reason };
    }),
    says: tier === 0 ? 'A bank province with no port: goods and troops cannot take to the river here.' : nat ? 'A river town that has always been a port.' : `A ${['', 'landing', 'port', 'great port'][tier]} on the river.`,
  };
}

export function buildRiverPort(pid: number, tier: 1 | 2 | 3): { ok: boolean; reason?: string; cost?: number } {
  const v = riverPortView(pid);
  const me = playerActor();
  if (!v || !me) return { ok: false, reason: 'No river there' };
  const o = v.options.find((x) => x.tier === tier);
  if (!o) return { ok: false, reason: 'Already at least that large' };
  if (!o.ok) return { ok: false, reason: o.reason };
  // A river port stands on a RIVER zone, and a zone holds one development (P-050). An upgrade keeps its zone.
  const have = useRiverPorts.getState().built[pid];
  let zone = have?.zone;
  if (zone === undefined && hasZones()) {
    const fz = freeZone('River port', pid);
    if (!fz.zone) return { ok: false, reason: fz.reason ?? 'No river zone free' };
    zone = fz.zone.id;
  }
  spendTreasury(o.cost, 'build');
  useRiverPorts.setState((s) => ({ built: { ...s.built, [pid]: { tier, owner: me, since: useSimStore.getState().gameHours, zone } } }));
  invalidateRiver();
  return { ok: true, cost: o.cost };
}

/** Barge loads a month a nation's ports can handle, and the ports. */
export function riverCapacity(nation: string): { capacity: number; ports: { pid: number; name: string; tier: number }[] } {
  const ports: { pid: number; name: string; tier: number }[] = [];
  const seen = new Set<number>();
  for (const r of allReaches()) for (const b of r.banks) {
    if (seen.has(b) || nationOf(b) !== nation) continue;
    seen.add(b);
    const t = riverPortTier(b);
    if (t > 0) ports.push({ pid: b, name: useWorldStore.getState().provinces.get(b)!.name, tier: t });
  }
  return { capacity: ports.reduce((n, x) => n + REACH.portCapacity[x.tier as 1 | 2 | 3], 0), ports: ports.sort((a, b) => b.tier - a.tier || a.pid - b.pid) };
}

/** Whom a nation can trade with by water, nearest first. */
export const riverRoutesOf = (nation: string): RiverRoute[] => riverRoutes(nation, nationOf);
