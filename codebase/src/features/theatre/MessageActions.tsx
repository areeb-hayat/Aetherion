/** The choices, in the game's own button language. */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import type { MessageAction } from './types';

export function MessageActions({ actions, onPick, muted, stacked = false }: {
  actions: MessageAction[];
  onPick: (a: MessageAction) => void;
  muted: string;
  /** Decisions: one row per choice with its consequence stated before choosing. */
  stacked?: boolean;
}) {
  const [hint, setHint] = useState<string>();
  const anyHint = actions.some((a) => a.hint);
  if (stacked) {
    // an answer that does something says so beside its button; the rest share the last line
    const said = anyHint ? actions.filter((a) => a.hint) : actions, rest = anyHint ? actions.filter((a) => !a.hint) : [];
    return (
      <ul className="flex flex-col gap-2">
        {said.map((a, i) => (
          <li key={a.id} className="flex items-center gap-3">
            <Button kind={a.kind ?? (i === 0 ? 'primary' : 'secondary')} data-autofocus={i === 0 || undefined} className="w-44 shrink-0 !px-3 !py-2 !text-[14px]" onClick={() => onPick(a)}>
              {a.label}
            </Button>
            {a.hint && <span className="text-[13px] leading-snug" style={{ color: muted }}>{a.hint}</span>}
          </li>
        ))}
        {rest.length > 0 && <li className="flex flex-wrap gap-2.5">{rest.map((a) => <Button key={a.id} kind={a.kind ?? 'secondary'} className="!px-3 !py-2 !text-[14px]" onClick={() => onPick(a)}>{a.label}</Button>)}</li>}
      </ul>
    );
  }
  return (
    <div>
      {anyHint && <p className="min-h-[18px] pb-1 text-th-label leading-tight" style={{ color: muted }}>{hint ?? ''}</p>}
      <div className="flex flex-wrap gap-2.5">
        {actions.map((a, i) => (
          <Button
            key={a.id}
            kind={a.kind ?? (i === 0 ? 'primary' : 'secondary')}
            data-autofocus={i === 0 || undefined}
            className="!px-4 !py-2 !text-[14px]"
            onClick={() => onPick(a)}
            onMouseEnter={() => setHint(a.hint)}
            onFocus={() => setHint(a.hint)}
            onMouseLeave={() => setHint(undefined)}
          >
            {a.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
