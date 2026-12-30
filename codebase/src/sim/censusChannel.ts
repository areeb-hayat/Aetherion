/** People gone from where they lived (store/census fills it in), for what must not import a store: a province's, a country's, and a number that goes up when it changes. */
export const census = { lostIn: (_pid: number): number => 0, /** The provinces somebody is gone from (or came to). */ places: (): Iterable<number> => [], lostOf: (_nation: string): number => 0, rev: (): number => 0 };
