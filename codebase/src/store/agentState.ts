/** Whose agents work where, how deep they are, and whom we hold. A leaf: anything may read it. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { AGENTS, type AgentLevel } from '@/config/agents';
import { agentNet } from '@/sim/agentChannel';

/** `at`: the level with what is done towards the next one; `pay`: the level it is paid for. */
export interface Net { at: number; pay: number }
/** `by` holds one who worked for `from`. */
export interface Held { id: string; by: string; from: string; turn: number }
/** What we knew at a level when we last looked: the lines, and the goods they were short of. */
export interface Sight { turn: number; lines: string[]; lacks?: string[] }
export interface Report { turn: number; about: string; says: string }
interface State { nets: Record<string, Net>; held: Held[]; /** What came in, the newest first. */ reports: Report[]; /** Whom of those who spy on us we have found out, and the level they had. */ found: Record<string, { level: number; turn: number }>; told: Record<string, number>; /** By country, then level. */ known: Record<string, Partial<Record<number, Sight>>>; /** Whom we could not pay at the last turn. */ unpaid: boolean; turn: number }
const fresh = (): State => ({ nets: {}, held: [], reports: [], found: {}, told: {}, known: {}, unpaid: false, turn: -1 });
export const useAgents = create<State>()(persist(fresh, { name: 'aetherion-agents', version: 1, storage: deferredStorage() as never }));
export const resetAgents = (): void => useAgents.setState(fresh());
export const netOf = (who: string, whom: string): Net | undefined => useAgents.getState().nets[`${who}>${whom}`];
export const levelOf = (who: string, whom: string): AgentLevel => Math.floor(Math.min(AGENTS.most, (netOf(who, whom)?.at ?? 0) + 1e-9)) as AgentLevel;
export function setNet(who: string, whom: string, n: Net | null): void { useAgents.setState((s) => { const nets = { ...s.nets }; if (n) nets[`${who}>${whom}`] = n; else delete nets[`${who}>${whom}`]; return { nets }; }); }
agentNet.level = (a, b) => { const s = useAgents.getState(); return s.turn < 0 ? null : s.nets[`${a}>${b}`] ? levelOf(a, b) : 0; };
/** The share of `whom`'s brigades and bases agents of `who` can place: null where nobody keeps count of them. */
export const agentsSee = (who: string, whom: string): number | null => { const l = agentNet.level(who, whom); return l === null ? null : l >= AGENTS.see.from ? AGENTS.see.share : agentNet.isPlayer(who) ? 0 : null; };
export const dropHeld = (id: string): void => useAgents.setState((s) => ({ held: s.held.filter((x) => x.id !== id) }));
export const heldBy = (by: string, from: string): Held | undefined => useAgents.getState().held.find((x) => x.by === by && x.from === from);
/** How much harder a blow lands on what our agents have described. */
export const wellAimed = (who: string, whom: string): number => (levelOf(who, whom) >= AGENTS.see.from ? AGENTS.aim : 1);
