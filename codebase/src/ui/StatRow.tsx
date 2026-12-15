/** A label/value row used throughout the data panels. */
import type { ReactNode } from 'react';

export function StatRow({ label, value, accent }: { label: string; value: ReactNode; accent?: 'gold' | 'crimson' | 'code' }) {
  const valueClass =
    accent === 'gold'
      ? 'text-th-ink'
      : accent === 'crimson'
        ? 'text-th-war'
        : accent === 'code'
          ? 'text-th-info'
          : 'text-th-ink';
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="font-sans text-[11px] uppercase tracking-wider text-th-muted">{label}</span>
      <span className={`font-mono text-sm tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}
