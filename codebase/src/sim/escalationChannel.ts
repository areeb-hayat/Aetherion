/**
 * The escalation locks' gate (GDD 4.1), for the modules that cannot import the
 * thing that reads the world: the diplomacy store and the coalition engine.
 * `sim/escalationNow` registers itself; until it does, nothing is locked. No
 * imports, like the other channels.
 */
export interface Gate {
  /** Why `actor` may not open a war on `them` right now, or null. */
  declare: (actor: string, them: string, undeclared: boolean) => string | null;
  /** May `joiner` enter this war (by its own choice) on `side`? Null, or why not. */
  join: (pk: string, joiner: string, side: 'attacker' | 'defender') => string | null;
}
let gate: Gate | null = null;
/** Puts a gate in place, and hands back the one that stood there. */
export const registerEscalationGate = (g: Gate | null): Gate | null => {
  const was = gate;
  gate = g;
  return was;
};
export const declareBlock = (actor: string, them: string, undeclared: boolean) => gate?.declare(actor, them, undeclared) ?? null;
export const joinBlock = (pk: string, joiner: string, side: 'attacker' | 'defender') => gate?.join(pk, joiner, side) ?? null;
