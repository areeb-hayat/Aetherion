/** Treaties, talks and offers: paper with a stamp. */
import type { ReactNode } from 'react';
import { Panel } from './basics';

export type StampKind = 'signed' | 'refused' | 'pending';
const stampCls: Record<StampKind, string> = {
  signed: 'border-th-good text-th-good',
  refused: 'border-th-war text-th-war',
  pending: 'border-th-muted text-th-muted',
};
const stampText: Record<StampKind, string> = { signed: 'Signed', refused: 'Refused', pending: 'Waiting' };

/** Signed, refused or waiting: tilted, outline only. */
export function Stamp({ kind, text }: { kind: StampKind; text?: string }) {
  return (
    <span className={`inline-block -rotate-6 rounded-th-chip border-2 px-2 font-title text-th-title ${stampCls[kind]}`}>
      {text ?? stampText[kind]}
    </span>
  );
}

/** A treaty / talks / trade offer as a paper card: header strip, clause rows, signature area. */
export function Dossier({
  title, parties, clauses, stamp, actions, className = '',
}: {
  title: ReactNode;
  parties?: ReactNode;
  clauses: { label: ReactNode; value?: ReactNode }[];
  stamp?: StampKind;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <Panel
      card
      className={className}
      title={<span className="font-title text-th-title">{title}</span>}
      headerRight={parties && <span className="text-th-label text-th-muted">{parties}</span>}
      footer={
        <div className="flex min-h-[2.25rem] items-center justify-between gap-2">
          <div className="flex gap-2">{actions}</div>
          {stamp && <Stamp kind={stamp} />}
        </div>
      }
    >
      <ol className="text-th-row">
        {clauses.map((c, i) => (
          <li key={i} className="flex items-baseline gap-2 min-h-8 border-b border-th-hair px-4 py-1 last:border-b-0">
            <span className="w-4 shrink-0 text-th-label text-th-muted">{i + 1}.</span>
            <span className="min-w-0 flex-1">{c.label}</span>
            {c.value !== undefined && <span className="shrink-0 font-semibold">{c.value}</span>}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
