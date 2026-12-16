/** Calm Brutal kit — readable armies: UnitToken (NATO-style echelon) and StackBadge. */
import type { ReactNode } from 'react';

export type Relation = 'friendly' | 'hostile' | 'allied' | 'neutral';
export type Echelon = 'I' | 'II' | 'III' | 'X' | 'XX' | 'XXX' | 'XXXX';

const fill: Record<Relation, string> = { friendly: 'bg-th-info', hostile: 'bg-th-war', allied: 'bg-th-good', neutral: 'bg-th-muted' };

/** Small flat token, 2px outline, echelon mark above, strength bar below. Same shape in both themes. */
export function UnitToken({
  relation = 'friendly', echelon, strength, glyph, title,
}: { relation?: Relation; echelon?: Echelon; strength?: number; glyph?: ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex flex-col items-center leading-none">
      {echelon && <span className="mb-px font-mono text-th-micro font-bold text-th-ink">{echelon}</span>}
      <span className={`grid h-4 w-6 place-items-center rounded-th-chip border-th border-th-ink font-mono text-th-micro font-bold text-th-page ${fill[relation]}`}>
        {glyph}
      </span>
      {strength !== undefined && (
        <span className="mt-px h-[3px] w-6 border border-th-ink bg-th-panel" aria-label={`strength ${Math.round(strength * 100)}%`}>
          <span className="block h-full bg-th-ink" style={{ width: `${Math.max(0, Math.min(1, strength)) * 100}%` }} />
        </span>
      )}
    </span>
  );
}

/** "n units" count badge over a map stack. */
export function StackBadge({ count, relation = 'friendly' }: { count: number; relation?: Relation }) {
  return (
    <span className={`inline-block rounded-th-chip border-th border-th-ink px-1 font-mono text-th-micro font-bold text-th-page ${fill[relation]}`}>
      {count}
    </span>
  );
}
