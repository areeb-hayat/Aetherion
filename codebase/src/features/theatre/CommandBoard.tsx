/** Assign generals to units. Every figure and warning is the sim's; this only draws. */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import type { Personality } from './types';

export interface CommandUnit { id: string; name: string; type: string; place: string; holderId: string | null; holderName: string }
export interface Commander { person: Personality; span: number; count: number; skills: string[]; effects: string[]; warnings: string[] }

const Stars = ({ n }: { n: number }) => <span aria-label={`Rank ${n} of 4`} className="">{'★'.repeat(n)}</span>;

export function CommandBoard({ generals, units, onAssign, onFile }: {
  generals: Commander[];
  units: CommandUnit[];
  onAssign: (unitIds: string[], personId: string | null) => void;
  onFile?: (personId: string) => void;
}) {
  const [chosen, setChosen] = useState<string>();
  const [ticked, setTicked] = useState<string[]>([]);
  const general = generals.find((g) => g.person.id === chosen) ?? generals[0];
  if (!general) return null;
  const p = general.person;
  const mine = units.filter((u) => u.holderId === p.id);
  const others = units.filter((u) => u.holderId !== p.id);
  const picked = ticked.filter((id) => others.some((u) => u.id === id));
  const row = 'flex items-center gap-2 rounded-th border border-th-hair bg-th-panel px-2 py-1 text-th-row';
  return (
    <div className="grid gap-3 text-th-ink md:grid-cols-[18rem_1fr]">
      <ul className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto pr-1" aria-label="Generals">
        {generals.map((g) => {
          const on = g.person.id === p.id;
          return (
            <li key={g.person.id}>
              <button onClick={() => setChosen(g.person.id)} aria-pressed={on} className={`flex w-full items-center gap-2 rounded-th border border-th-hair p-1 text-left ${on ? 'bg-th-action text-th-onAction' : 'bg-th-panel'}`}>
                <CharacterRenderer person={g.person} bust expression="neutral" className="h-14 w-12 shrink-0 rounded-th border border-th-hair bg-th-header" />
                <span className="min-w-0">
                  <span className="block truncate text-th-row font-semibold">{g.person.name}</span>
                  <span className="block text-th-label"><Stars n={g.person.rank} /> · {g.count} of {g.span} units</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex gap-3 rounded-th border border-th-hair bg-th-header p-2">
          <CharacterRenderer person={p} pose="confident" className="h-36 w-28 shrink-0" />
          <div className="min-w-0 flex-1 text-th-row">
            <h3 className="text-th-title font-semibold">{p.name}</h3>
            <p>{p.role} · age {p.age} · <Stars n={p.rank} /></p>
            <p className="text-th-muted">{general.skills.join(' · ')}</p>
            {general.effects.slice(0, 3).map((t) => <p key={t}>{t}</p>)}
            {general.warnings.map((t) => <p key={t} role="alert" className="mt-1 rounded-th border border-th-hair bg-th-action px-2 py-1 text-th-onAction">{t}</p>)}
            {onFile && <button className="mt-1 underline" onClick={() => onFile(p.id)}>Open their file</button>}
          </div>
        </div>

        <h4 className="text-th-label font-semibold">Under this command ({mine.length} of at most {general.span})</h4>
        <ul className="flex max-h-[18vh] flex-col gap-1 overflow-y-auto">
          {mine.map((u) => (
            <li key={u.id} className={row}>
              <span className="min-w-0 flex-1 truncate"><b>{u.name}</b> · {u.type} · {u.place}</span>
              <Button onClick={() => onAssign([u.id], null)}>Relieve</Button>
            </li>
          ))}
          {!mine.length && <li className="text-th-row text-th-muted">No units yet. Tick some below.</li>}
        </ul>

        <div className="flex items-center justify-between gap-2">
          <h4 className="text-th-label font-semibold">Other units</h4>
          {picked.length > 0 && <span className="text-th-label">With these: {mine.length + picked.length} units, at most {general.span}</span>}
          <Button kind="primary" disabled={!picked.length} onClick={() => { onAssign(picked, p.id); setTicked([]); }}>
            {picked.length ? `Give ${picked.length} to this general` : 'Give command'}
          </Button>
        </div>
        <ul className="flex max-h-[20vh] flex-col gap-1 overflow-y-auto">
          {others.map((u) => (
            <li key={u.id}>
              <label className={row}>
                <input type="checkbox" checked={ticked.includes(u.id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, u.id] : t.filter((x) => x !== u.id)))} />
                <span className="min-w-0 flex-1 truncate"><b>{u.name}</b> · {u.type} · {u.place}</span>
                <span className="shrink-0 text-th-muted">{u.holderName}</span>
              </label>
            </li>
          ))}
          {!units.length && <li className="text-th-row text-th-muted">We have no units yet.</li>}
        </ul>
      </div>
    </div>
  );
}
