/** What sim/intelligence is told of agents: the level of a network, null while nobody keeps count of them (store/agentState). */
export const agentNet: { level: (a: string, b: string) => number | null; isPlayer: (n: string) => boolean } = { level: () => null, isPlayer: () => false };
