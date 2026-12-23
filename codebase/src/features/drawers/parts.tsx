import { tc } from '@/config/tokens';
import { Bar } from '@/ui/Bar';
import { useWorldStore } from '@/store/worldStore';
import { money } from '@/lib/format';

export const balanceColor = (v: number) => (v >= 0 ? tc.good : tc.war);

/* -------------------------------------------------------------------------- */

/** The colour of a feeling as text: the bands' own colours are for the map, and too pale to read. */
export const feelingTone = (opinion: number): string => (opinion >= 10 ? 'text-th-good' : opinion < -30 ? 'text-th-war' : 'text-th-ink');

export function Cell({ label, value, accent, title }: { label: string; value: string; accent?: string; title?: string }) {
  return (
    <div className="rounded-sm bg-th-header px-2.5 py-1.5" title={title}>
      <div className="font-sans text-th-micro text-th-muted">{label}</div>
      <div className="font-mono text-[13px] tabular-nums" style={{ color: accent ?? tc.ink }}>
        {value}
      </div>
    </div>
  );
}

/** One revenue/expenditure line: label, amount, and a share-of-total bar. */
export function LedgerLine({ label, amount, total, tint }: { label: string; amount: number; total: number; tint: string }) {
  return (
    <div className="py-[3px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-sans text-th-micro text-th-muted">{label}</span>
        <span className="font-mono text-th-micro tabular-nums text-th-ink">{money(amount)}</span>
      </div>
      <Bar value={total > 0 ? amount / total : 0} color={tint} className="mt-1" />
    </div>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1 mt-3 flex items-center justify-between border-t border-th-hair pt-2 first:mt-0 first:border-0 first:pt-0">
      <span className="font-sans text-th-micro text-th-ink">{children}</span>
      {right}
    </div>
  );
}

/* ---- tabs ---------------------------------------------------------------- */

/** A coalition of a hundred is a count, not a sentence. */
export function namesOf(ids: string[]): string {
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
  return ids.length <= 6 ? ids.map(name).join(', ') : `${ids.slice(0, 4).map(name).join(', ')} and ${ids.length - 4} more`;
}
