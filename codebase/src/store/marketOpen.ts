/** What of the arms market is open, and the order that waits for a factory (docs/SPEC_CLEAR_PLAY.md 8b). A leaf: nothing is imported here but the store library. */
import { create } from 'zustand';

export type MarketTab = 'sale' | 'ours' | 'new' | 'wants' | 'tech' | 'orders';
/** Something of ours about to be put up: a unit on the map, or finished pieces out of a store. */
export type Draft = { unit: string } | { design: string; count: number };
export const useMarket = create<{ up: boolean; tab: MarketTab; kind: 'all' | 'land' | 'air' | 'sea' | 'missiles'; pick: string | null; draft: Draft | null }>(() => ({ up: false, tab: 'sale', kind: 'all', pick: null, draft: null }));
export const openMarket = (tab: MarketTab = 'sale', pick: string | null = null): void => useMarket.setState({ up: true, tab, pick, draft: null });
export const sellThis = (draft: Draft): void => useMarket.setState({ up: true, tab: 'ours', pick: null, draft });
export const closeMarket = (): void => useMarket.setState({ up: false, draft: null });

/** An order from abroad that needs one of our factories before it can be signed. */
export interface OrderAsk { buyer: string; design: string; count: number; price: number; /** Sign it, with this factory. */ sign: (site: string) => { ok: boolean; reason?: string }; /** Left without an answer. */ leave?: () => void }
export const useOrderAsk = create<{ ask: OrderAsk | null }>(() => ({ ask: null }));
export const askFactory = (ask: OrderAsk): void => useOrderAsk.setState({ ask });
export const leaveOrder = (): void => { const a = useOrderAsk.getState().ask; useOrderAsk.setState({ ask: null }); a?.leave?.(); };
