/**
 * COMMAND CHANNEL (pure, no imports from stores). store/command publishes, once
 * a game day, what each unit's commander does for it; the combat and supply
 * maths read it here. Same arrangement as the other channels: the sim cannot
 * import the stores that feed it.
 */
export interface CommandEffect {
  /** Multiplier on the unit's worth in battle, ~0.88..1.3. */
  combat: number;
  /** Share added to its supply level (a logistician's lines), 0..0.3. */
  supply: number;
}

let effects: ReadonlyMap<string, CommandEffect> = new Map();

export function publishCommand(m: ReadonlyMap<string, CommandEffect>) {
  effects = m;
}
export const commandCombat = (unitId: string): number => effects.get(unitId)?.combat ?? 1;
export const commandSupply = (unitId: string): number => effects.get(unitId)?.supply ?? 0;
