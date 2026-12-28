/** The meeting: who we sit with, what lies on the paper, and what was done there (docs/SPEC_CLEAR_PLAY.md 5c and 9). A leaf: every place that shows a country opens it here. */
import { create } from 'zustand';
import type { Deal } from '@/sim/deals';

export type MeetGroup = 'friendship' | 'trade' | 'pressure' | 'war' | 'spies';
/** Something done here, and by how much it moved what they think of us. */
export interface Done { them: string; says: string; by: number | null; turn: number; /** The order it was, so that taking it back takes this with it. */ at?: number }
interface State {
  them: string | null; page: 'acts' | 'table'; group: MeetGroup; /** The act that lies on the paper. */ act: string | null;
  deal: Deal; /** Earlier states of it, for Undo. */ was: Deal[]; /** The offer of theirs this answers. */ offer: string | null; done: Done[];
}
const blank = (them: string): Deal => ({ partner: them, give: [], get: [], turns: 13 });
export const useMeeting = create<State>(() => ({ them: null, page: 'acts', group: 'friendship', act: null, deal: blank(''), was: [], offer: null, done: [] }));

export function openMeeting(them: string, group: MeetGroup = 'friendship', act: string | null = null): void {
  useMeeting.setState((s) => ({ them, page: 'acts', group, act, offer: null, ...(s.deal.partner === them ? {} : { deal: blank(them), was: [] }) }));
}
/** Sit down over a paper: empty, or with this on it. A paper left lying for the same country is still there. */
export function openTable(them: string, deal?: Deal, offer: string | null = null): void {
  useMeeting.setState((s) => ({ them, page: 'table', act: null, offer, deal: deal ?? (s.deal.partner === them ? s.deal : blank(them)), was: deal || s.deal.partner !== them ? [] : s.was }));
}
export const closeMeeting = (): void => useMeeting.setState({ them: null, act: null });
export const writeDeal = (next: Partial<Deal>): void => useMeeting.setState((s) => ({ deal: { ...s.deal, ...next }, was: [...s.was.slice(-30), s.deal] }));
export const undoDeal = (): void => useMeeting.setState((s) => (s.was.length ? { deal: s.was[s.was.length - 1], was: s.was.slice(0, -1) } : {}));
export const clearDeal = (): void => useMeeting.setState((s) => ({ deal: { ...blank(s.deal.partner), turns: s.deal.turns }, was: [...s.was.slice(-30), s.deal] }));
export const noteDone = (d: Done): void => useMeeting.setState((s) => ({ done: [d, ...s.done].slice(0, 24) }));
/** Taken back: it was not done after all. */
export const unDone = (at: number): void => useMeeting.setState((s) => ({ done: s.done.filter((x) => x.at !== at) }));
/** Another campaign: nobody sits here, and nothing was said. */
export const forgetMeeting = (): void => useMeeting.setState({ them: null, act: null, page: 'acts', group: 'friendship', deal: blank(''), was: [], offer: null, done: [] });
