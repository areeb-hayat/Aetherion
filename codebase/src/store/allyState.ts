/** What is remembered between allies (rules: store/allies): places given at a base, what was asked, what each brought and lost, and who has had enough. Apart from the rules because the map asks it daily. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { WishKind } from '@/config/allies';
import { deferredStorage } from '@/lib/deferredStorage';

export type LeaveKind = 'AIR_BASE' | 'NAVAL_YARD';
export interface Leave { host: string; guest: string; kind: LeaveKind; at: number; /** It has ended: the guests must be gone by then. */ until?: number }
export interface Wish { id: string; from: string; to: string; what: WishKind; pid: number; at: number; until: number; state: 'asked' | 'doing' | 'done' | 'late'; says?: string }
/** What a helper has done in a war: strength lost, province-days fought, most units sent, and how worn out. */
export interface Effort { /** Whose war it is. */ owner: string; since: number; lost0: number; lost: number; fought: number; sent: number; worn: number; toldAt?: number }
interface State { leaves: Leave[]; wishes: Wish[]; effort: Record<string, Effort>; rest: Record<string, number>; /** Wars whose money we keep to ourselves. */ keep: Record<string, true>; /** Helpers paid out of a peace: "war" -> who gets which part. */ shares: Record<string, Record<string, number>>; turn: number }
const fresh = (): State => ({ leaves: [], wishes: [], effort: {}, rest: {}, keep: {}, shares: {}, turn: -1 });
export const useAllies = create<State>()(persist(fresh, { name: 'aetherion-allies', version: 1, storage: deferredStorage<State>() }));
export const resetAllies = (): void => useAllies.setState(fresh(), true);
/** Has `host` given `guest` places at its bases of this kind, and do they still stand? */
export const leaveOf = (host: string, guest: string, kind: string): Leave | undefined => { const l = useAllies.getState().leaves; return l.length ? l.find((x) => x.host === host && x.guest === guest && x.kind === kind) : undefined; };
export const wishOf = (to: string): Wish | undefined => { const l = useAllies.getState().wishes; return l.length ? l.find((x) => x.to === to && (x.state === 'asked' || x.state === 'doing')) : undefined; };
