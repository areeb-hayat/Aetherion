/**
 * STANDING (called prestige in the code): the name a state has before the world, 0 to 100. Only a war is paid for with it; ordinary acts towards others are
 * paid for in Influence (store/influence). It is earned and lost by how a state behaves: battles and wars won or lost, treaties kept or broken, votes carried,
 * a growing, solvent economy against a defaulting one, a stable government against a coup. Only the player's prestige is tracked.
 *
 * It matters twice: you cannot start a war you cannot afford the standing for, and a state with high prestige carries more weight when
 * it lobbies a vote (config/orgs lobbyShift x PRESTIGE.clout).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { getNationStat } from '@/features/menu/nationStats';
import { gameDate } from '@/lib/format';
import { VICTORY, fameStep } from '@/config/victories';

export const PRESTIGE = {
  max: 100,
  /** What things cost, in prestige points. */
  cost: { war: 10, warGroundless: 25 },
  /** What earns and loses it. */
  gain: { battleWon: 1, warWon: 12, treaty: 2, alliance: 4, voteCarried: 2, growth: 2, pledgeKept: 1, peaceMonth: 0.25, solventMonth: 0.2 },
  loss: { battleLost: 1, warLost: 15, province: 3, default: 12, coup: 8, voteLost: 1, treatyBroken: 6, insolventMonth: 0.6, groundlessWar: 10 },
  /** Above this a lobbying embassy is heard louder: the shift it makes is multiplied. */
  clout: { from: 70, mult: 1.25 },
  /** Below this a state is not trusted to start a war. */
  trustFloor: 15,
  /** Below that floor the world forgets: so much comes back a month by itself, war or not. Without it a state with none could never begin a study again. */
  forgets: 1.5,
} as const;

export interface PrestigeEntry { at: string; delta: number; why: string }
interface State { points: number | null; nation: string | null; log: PrestigeEntry[]; lastMonth: number }

export const usePrestige = create<State>()(persist((): State => ({ points: null, nation: null, log: [], lastMonth: -1 }), { name: 'aetherion-prestige', version: 1, storage: deferredStorage() as never }));
export const resetPrestige = () => usePrestige.setState({ points: null, nation: null, log: [], lastMonth: -1 });

/** A new nation starts with the standing its size earns: a great economy starts high, a small one low. */
function opening(nation: string): number {
  const s = getNationStat(nation);
  const gdp = s ? s.population * s.gdpPerCapita : 0;
  return Math.round(25 + 45 * Math.min(1, Math.sqrt(gdp / 8e12)));
}

/** The player's prestige now (set on first read for a campaign). */
export function prestigeOf(): number {
  const me = playerActor();
  if (!me) return 0;
  const s = usePrestige.getState();
  if (s.points === null || s.nation !== me) { const p = opening(me); usePrestige.setState({ points: p, nation: me, log: [], lastMonth: -1 }); return p; }
  return s.points;
}

const clamp = (n: number) => Math.max(0, Math.min(PRESTIGE.max, n));

function change(delta: number, why: string, loud = false) {
  const me = playerActor();
  if (!me || !delta) return;
  const before = prestigeOf();
  const after = clamp(before + fameStep(before, delta)), real = Math.round((after - before) * 10) / 10;
  if (after === before) return;
  const at = gameDate(useSimStore.getState().gameHours);
  const log = [{ at, delta: real, why }, ...usePrestige.getState().log].slice(0, 40);
  usePrestige.setState({ points: after, log });
  if (loud || Math.abs(real) >= 5) {
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: at, category: 'DIPLOMATIC', severity: delta < 0 ? 'HIGH' : 'INFO', headline: `${real > 0 ? '+' : ''}${Math.round(real)} standing: ${why}`, detail: `Our standing is now ${Math.round(after)}.` });
  }
}
export const gainPrestige = (n: number, why: string) => change(Math.abs(n), why);
export const losePrestige = (n: number, why: string) => change(-Math.abs(n), why);

/** Can the player pay? */
export const canSpendPrestige = (cost: number): boolean => prestigeOf() >= cost;

/** Pay it, or say why not. */
export function spendPrestige(cost: number, why: string): { ok: boolean; reason?: string } {
  if (cost <= 0) return { ok: true };
  if (!canSpendPrestige(cost)) return { ok: false, reason: `Needs ${cost} standing (we have ${Math.round(prestigeOf())})` };
  change(-cost, why);
  return { ok: true };
}

/** Monthly: peace and a solvent treasury earn a little standing; a state beyond its means loses it; a great name fades: the higher it stands, the faster (the same rule the other countries' names follow, store/victories). */
export function tickPrestige(gameHours: number, atWar: boolean, solvent: boolean): void {
  const month = Math.floor(gameHours / 720);
  const s = usePrestige.getState();
  if (s.lastMonth < 0 || month < s.lastMonth) { usePrestige.setState({ lastMonth: month }); return; }
  if (month === s.lastMonth) return;
  usePrestige.setState({ lastMonth: month });
  let d = (atWar ? 0 : PRESTIGE.gain.peaceMonth) + (solvent ? PRESTIGE.gain.solventMonth : -PRESTIGE.loss.insolventMonth);
  d = fameStep(prestigeOf(), d);
  if (prestigeOf() < PRESTIGE.trustFloor) d = Math.max(d, 0) + PRESTIGE.forgets;
  d -= Math.max(0, prestigeOf() - VICTORY.fame.fadeFrom) * VICTORY.fame.fade;
  const p = prestigeOf();
  usePrestige.setState({ points: clamp(p + d) });
}
