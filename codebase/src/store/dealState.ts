/**
 * What deals leave behind (S7c): money lent, orders for units, knowledge being learned, promises, answers awaited and offers made.
 * A leaf: it imports no other store, so recruiting, research and the units' reset can read it. The desk is store/dealDesk.
 * Saved with the campaign ('aetherion-deals').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { Deal, Pledged } from '@/sim/deals';
import type { UnitType } from '@/config/units';

/** Money we lent. `stopped`: they no longer pay, and we have yet to say what we do about it. */
export interface Lent { id: string; borrower: string; principal: number; owed: number; rate: number; turns: number; since: number; missed: number; stopped?: true }
/** What the finance books do not hold about a loan of ours (economyStore finance.loans, by its id). */
export interface Owing { turns: number; missed: number; pledge?: Pledged; /** Hour of the last favour asked. */ asked?: number; termsAsked?: true }
/** Units on order: `due` is the hour the first is ready; `every` the hours between them. */
export interface UnitOrder { id: string; seller: string; code: string; type: UnitType; left: number; each: number; due: number; every: number; used?: true; delayed?: true; waiting?: number }
/** Weapons built to order (A4), anybody's for anybody: pieces still owed out of so many, dollars for one as it is handed over, and what one is worth. `from`: the hour nothing arrives before; `due`: the hour all of it was promised by. */
export interface ArmsOrder { id: string; seller: string; buyer: string; design: string; left: number; total: number; price: number; fair: number; from: number; due: number; /** Turns past `due`, and turns the buyer could not pay. */ late?: number; unpaid?: number; delayed?: true;
  /** Dollars paid so far, the part of them that came at signing, and what is due each turn until all of it is paid. */ paid?: number; signed?: number; pay?: number;
  /** Ours to build: the factory that works on it (none: nobody does), the pieces that wait to be handed over, and that we were told nobody makes it. */ site?: string; ready?: number; told?: true }
/** Something being learned: a technology, or the right to build a design. */
export interface Learning { nation: string; what: string; design?: true; stolen?: true; from: string; ready: number; began: number }
export interface Joint { a: string; b: string; tech: string }
/** `until`: the hour it stops binding. */
export interface Promise_ { id: string; by: string; to: string; kind: 'vote' | 'stand' | 'endUse'; about: string; vote?: 'YES' | 'NO'; until: number }
/** Power sold over the border: GW, dollars a turn, and the hour it ends. */
export interface PowerLine { id: string; seller: string; buyer: string; gw: number; pay: number; until: number }
export interface DealOffer { id: string; partner: string; deal: Deal; /** Turns of its standing part, and turns before the offer lapses. */ turns: number; expiresIn: number; says: string; /** A creditor's request: saying no costs a little. */ favour?: true; /** New terms on this loan. */ terms?: string }

interface State {
  lent: Lent[]; owing: Record<string, Owing>; orders: UnitOrder[]; arms: ArmsOrder[]; /** Units of ours we would sell, by id. */ listed: string[];
  learning: Learning[]; joint: Joint[];
  /** Designs a country may build under licence; technologies it may use but not pass on; units it promised not to. */
  designs: Record<string, string[]>; licensed: Record<string, string[]>; bound: string[];
  promises: Promise_[]; offers: DealOffer[]; power?: PowerLine[];
  /** Designs of ours the world does not know of; and those it has just heard of: since when, and who has asked. */
  secret?: string[]; shown?: { design: string; at: number; asked: string[] }[];
  seq: number;
  /** Loan payments of the last turn, for the turn's account. */
  turnIn: number; turnOut: number;
}
const fresh = (): State => ({ lent: [], owing: {}, orders: [], arms: [], listed: [], learning: [], joint: [], designs: {}, licensed: {}, bound: [], promises: [], offers: [], seq: 0, turnIn: 0, turnOut: 0 });
export const useDeals = create<State>()(persist(fresh, { name: 'aetherion-deals', version: 1, storage: deferredStorage<State>() }));
export const resetDeals = () => useDeals.setState(fresh(), true);
export const dealsNow = (): State => useDeals.getState();
export const setDeals = (p: Partial<State>) => useDeals.setState(p);
export const nextId = (letter: string): string => { const seq = dealsNow().seq + 1; setDeals({ seq }); return `${letter}${seq}`; };
/** May this country build the design although its own industry could not have drawn it? */
export const mayBuild = (nation: string, code: string): boolean => dealsNow().designs[nation]?.includes(code) ?? false;
/** Pieces of a design a country owes on its arms orders out of its own store. (An order of ours is made apart, by the factory it was given to.) */
export const owedBy = (nation: string, design: string): number => dealsNow().arms.reduce((n, o) => n + (o.seller === nation && o.design === design && o.ready === undefined ? o.left : 0), 0);
/** Whoever we promised not to pass this design on, if the promise still binds. */
export const keptFor = (design: string, buyer?: string): string | undefined => dealsNow().promises.find((p) => p.kind === 'endUse' && p.about === design && p.to !== buyer)?.to;
/** Who works on this technology together with `nation`. */
export const partnersOn = (nation: string, tech: string): string[] => dealsNow().joint.filter((j) => j.tech === tech && (j.a === nation || j.b === nation)).map((j) => (j.a === nation ? j.b : j.a));
