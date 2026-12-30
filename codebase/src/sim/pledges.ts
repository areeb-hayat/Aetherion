/** What a province remembers of our word to it, -1 (broken) to 1 (kept). Filled in by store/placeNeeds; a leaf, because growth and unrest ask it. */
export const pledges: { at: (pid: number) => number } = { at: () => 0 };
