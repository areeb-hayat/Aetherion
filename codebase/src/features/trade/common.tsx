/** Shared pieces of the trade screens (docs/SPEC_MARKET.md section 15). */
import type { ReactNode } from 'react';
import { create } from 'zustand';
import { useStockpiles, touchStockpiles } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { STOCKS, type StockId } from '@/config/stockpiles';

export type Tab = 'market' | 'deals' | 'arms' | 'offers';
export const useTrade = create<{ want: StockId | null; tab: Tab; /** Which side of the market is open. */ side: 'buy' | 'sell'; /** Open the deal form on this country. */ partner?: string }>(() => ({ want: null, tab: 'market', side: 'buy' }));

/** The market views are plain functions: re-render once a game day, and after anything we or a turn changes. */
export function useTradeTick(): void {
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useStockpiles((s) => s.rev);
}
/** Call after any order to the market, so every screen (the top bar too) reads it again. */
export const changed = () => touchStockpiles();

export const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export const goods = (id: StockId) => STOCKS[id].label.toLowerCase();
export const count = (n: number) => Math.floor(n + 1e-6).toLocaleString('en-US');
export const stepWord = (m: number) => (m === 0 ? 'Standard' : `${m > 0 ? '+' : '−'}${Math.round(Math.abs(m) * 100)}%`);

export const field = 'h-9 min-w-0 border border-th-hair bg-th-panel px-2 text-th-row text-th-ink';

/** One choice from a few, drawn as joined boxes. */
export function Choice<T>({ label, options, value, onChange }: { label: string; options: { v: T; text: string }[]; value: T | undefined; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-1 gap-1 bg-th-header p-1">
      {options.map((o) => (
        <button
          key={o.text}
          type="button"
          aria-pressed={o.v === value}
          onClick={() => onChange(o.v)}
          className={`min-h-8 flex-1 px-1 text-th-row ${o.v === value ? 'bg-th-panel font-semibold text-th-ink' : 'bg-transparent text-th-muted hover:text-th-ink'}`}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

/** A named line of a form. */
export function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-th-label font-semibold text-th-muted">{label}</span>
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</span>
    </div>
  );
}

export function Note({ bad, children }: { bad?: boolean; children: ReactNode }) {
  return <p role="status" className={`text-th-row font-semibold ${bad ? 'text-th-war' : 'text-th-ink'}`}>{children}</p>;
}
