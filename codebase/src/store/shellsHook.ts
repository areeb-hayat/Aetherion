/** Has a country ammunition in store? Hooked by store/stockpiles, which reads units; the battle asks here, so neither imports the other. */
let has: (nation: string) => boolean = () => true;
export const onShells = (f: (nation: string) => boolean): void => { has = f; };
export const shellsOf = (nation: string): boolean => has(nation);
