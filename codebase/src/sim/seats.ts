/** Where a government sits that had to leave its capital (store/seats). A leaf: anything that asks for a capital may read it. */
export const seatWork = { /** The province it moved to; nothing while it sits at home. */ of: (_nation: string): number | undefined => undefined };
