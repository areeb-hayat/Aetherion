/** A country in a list: its flag and its name, wherever one is spoken of (docs/SPEC_SHIP.md 6: a picture before a word). */
import type { ReactNode } from 'react';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from './Flag';

export function Country({ id, children, className = '' }: { id: string; /** Said instead of the bare name. */ children?: ReactNode; className?: string }) {
  const n = useWorldStore((s) => s.nations.get(id));
  return (
    <span data-country={id} className={`inline-flex min-w-0 max-w-full items-center gap-2 ${className}`}>
      <Flag iso2={n?.flag ?? null} className="h-3 shrink-0" /><span className="min-w-0 truncate">{children ?? n?.name ?? id}</span>
    </span>
  );
}

/** Many countries in a small space: only their flags, each naming itself on hover. */
export function FlagRow({ ids, most = 12, says }: { ids: readonly string[]; most?: number; says?: (id: string) => string }) {
  const nations = useWorldStore((s) => s.nations), name = (id: string) => nations.get(id)?.name ?? id;
  return (
    <span className="flex flex-wrap items-center gap-1">
      {ids.slice(0, most).map((id) => <span key={id} data-country={id} role="img" aria-label={says?.(id) ?? name(id)} title={says?.(id) ?? name(id)}><Flag iso2={nations.get(id)?.flag ?? null} className="h-4" /></span>)}
      {ids.length > most && <span className="text-th-label text-th-muted" title={ids.slice(most).map(name).join(', ')}>and {ids.length - most} more</span>}
    </span>
  );
}
