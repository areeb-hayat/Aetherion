/** The same choices as on the stage, laid out inline (the event log). */
import { useState } from 'react';
import { noticeChoices } from './noticeChoices';
import type { GameEvent } from '@/types';

const btn = 'min-h-8 rounded-th border border-th-hair px-2 text-th-label font-semibold';

export function NoticeActions({ event }: { event: GameEvent }) {
  const [said, setSaid] = useState('');
  const choices = noticeChoices(event);
  if (said) return <p className="mt-1 text-th-label font-semibold">{said}</p>;
  if (!choices.length) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1" data-testid="notice-actions">
      {choices.map((c) => (
        <button key={c.id} title={c.hint} onClick={(ev) => { ev.stopPropagation(); setSaid(c.run() ?? ''); }}
          className={`${btn} ${c.kind === 'danger' ? 'bg-th-war text-th-panel' : c.kind === 'secondary' ? 'bg-th-header text-th-ink' : 'bg-th-action text-th-onAction'}`}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

