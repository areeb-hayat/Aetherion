/** Pieces a factory finished for an order from abroad (docs/SPEC_CLEAR_PLAY.md 8b). A leaf: store/armsOrders fills it in, store/plants calls it, and no circle forms. */
export const lentDesk: { made: (order: string, n: number) => void } = { made: () => {} };
