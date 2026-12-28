/** What agents abroad cost, by the turn. A leaf beside store/agentState: the budget asks it too. */
import { AGENTS } from '@/config/agents';
import { yearsElapsed } from '@/sim/growth';
import { intelBudget } from '@/sim/intelligence';
import { useAgents } from '@/store/agentState';
import { useSimStore } from '@/store/simStore';

const years = () => Math.floor(yearsElapsed(useSimStore.getState().gameHours));
/** Dollars a turn for a level in a country. */
export const costOfLevel = (whom: string, level: number): number => (level <= 0 ? 0 : Math.round((level * Math.max(AGENTS.cost.least, (AGENTS.cost.share * intelBudget(whom, years())) / 52)) / 1e5) * 1e5);
/** What a country's agents cost it a turn, all together. */
export const agentBill = (n: string): number => { let sum = 0; for (const [k, v] of Object.entries(useAgents.getState().nets)) if (k.startsWith(`${n}>`)) sum += costOfLevel(k.slice(n.length + 1), v.pay); return sum; };
/** What one caught is worth to the country he worked for. */
export const heldWorth = (from: string): number => Math.max(AGENTS.held.least, AGENTS.held.worth * intelBudget(from, years()));
