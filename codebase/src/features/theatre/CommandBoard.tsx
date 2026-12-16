/** Assign generals to units. One general may hold several units, of mixed types,
 *  in different provinces. */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import { commandOf, spanOf, useCommandStore } from './commandStore';
import type { Personality } from './types';

export interface CommandUnit { id: string; name: string; type: string; place: string }

const Stars = ({ n }: { n: number }) => <span aria-label={`Rank ${n} of 4`} className="tracking-widest">{'★'.repeat(n)}</span>;

export function CommandBoard({ generals, units }: { generals: Personality[]; units: CommandUnit[] }) {
  const commanderOf = useCommandStore((s) => s.commanderOf);
  const assign = useCommandStore((s) => s.assignCommander);
  const [chosen, setChosen] = useState(generals[0]?.id);
  const [ticked, setTicked] = useState<string[]>([]);
  const general = generals.find((g) => g.id === chosen) ?? generals[0];
  if (!general) return null;

  const held = new Set(commandOf(commanderOf, general.id));
  const mine = units.filter((u) => held.has(u.id));
  const others = units.filter((u) => !held.has(u.id));
  const span = spanOf(general);
  const picked = ticked.filter((id) => others.some((u) => u.id === id));
  const after = mine.length + picked.length;
  const holder = (id: string) => generals.find((g) => g.id === commanderOf[id]);

  const row = 'flex items-center gap-2 border-th border-th-ink bg-th-panel px-2 py-1 text-th-row';
  return (
    <div className="grid gap-3 text-th-ink md:grid-cols-[18rem_1fr]">
      <ul className="flex max-h-[62vh] flex-col gap-1.5 overflow-y-auto pr-1" aria-label="Generals">
        {generals.map((g) => {
          const n = commandOf(commanderOf, g.id).filter((id) => units.some((u) => u.id === id)).length;
          const on = g.id === general.id;
          return (
            <li key={g.id}>
              <button onClick={() => setChosen(g.id)} aria-pressed={on} className={`flex w-full items-center gap-2 border-th border-th-ink p-1 text-left ${on ? 'bg-th-action text-th-onAction' : 'bg-th-panel'}`}>
                <CharacterRenderer person={g} bust expression="neutral" className="h-14 w-12 shrink-0 border-th border-th-ink bg-th-header" />
                <span className="min-w-0">
                  <span className="block truncate text-th-row font-semibold">{g.name}</span>
                  <span className="block text-th-label"><Stars n={g.rank} /> · {n} of {spanOf(g)} units</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex gap-3 border-th border-th-ink bg-th-header p-2">
          <CharacterRenderer person={general} pose="confident" className="h-36 w-28 shrink-0" />
          <div className="min-w-0 text-th-row">
            <h3 className="text-th-title font-semibold">{general.name}</h3>
            <p>{general.role} · age {general.age} · <Stars n={general.rank} /></p>
            <p className="text-th-muted">{general.skills?.join(' · ')}</p>
            <p className="mt-1">Handles up to <b>{span}</b> units well. Holding <b>{mine.length}</b>.</p>
            {after > span && (
              <p role="alert" className="mt-1 border-th border-th-ink bg-th-action px-2 py-1 text-th-onAction">
                {mine.length > span ? 'Stretched too thin' : 'This would stretch them too thin'}: {after - span} over the limit.
              </p>
            )}
          </div>
        </div>

        <h4 className="text-th-label font-semibold">Under this command</h4>
        <ul className="flex max-h-[18vh] flex-col gap-1 overflow-y-auto">
          {mine.map((u) => (
            <li key={u.id} className={row}>
              <span className="min-w-0 flex-1 truncate"><b>{u.name}</b> · {u.type} · {u.place}</span>
              <Button onClick={() => assign([u.id], null)}>Relieve</Button>
            </li>
          ))}
          {!mine.length && <li className="text-th-row text-th-muted">No units yet. Tick some below.</li>}
        </ul>

        <div className="flex items-center justify-between">
          <h4 className="text-th-label font-semibold">Other units</h4>
          <Button kind="primary" disabled={!picked.length} onClick={() => { assign(picked, general.id); setTicked([]); }}>
            {picked.length ? `Give ${picked.length} to this general` : 'Give command'}
          </Button>
        </div>
        <ul className="flex max-h-[20vh] flex-col gap-1 overflow-y-auto">
          {others.map((u) => (
            <li key={u.id}>
              <label className={row}>
                <input type="checkbox" checked={ticked.includes(u.id)} onChange={(e) => setTicked((t) => (e.target.checked ? [...t, u.id] : t.filter((x) => x !== u.id)))} />
                <span className="min-w-0 flex-1 truncate"><b>{u.name}</b> · {u.type} · {u.place}</span>
                <span className="shrink-0 text-th-muted">{holder(u.id)?.name ?? 'Junior officer'}</span>
              </label>
            </li>
          ))}
          {!units.length && <li className="text-th-row text-th-muted">You have no units to command yet.</li>}
        </ul>
      </div>
    </div>
  );
}
