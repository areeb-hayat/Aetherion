/** The towns of a province of ours, and new names for them (docs/SPEC_REALISM.md 8). */
import { useState } from 'react';
import type { City } from '@/map/data/mapLoader';
import { compact } from '@/lib/format';
import { useMarks } from '@/store/marks';
import { CITY_NAME_LENGTH, citiesIn, renameCity } from '@/store/ownNames';
import { order } from '@/store/undo';
import { Button } from '@/ui/kit';

export function CityNames({ pid }: { pid: number }) {
  useMarks((s) => s.cities);
  const towns = citiesIn(pid).slice(0, 4);
  return towns.length ? <ul className="mt-1 space-y-1" data-testid="city-names">{towns.map((c) => <Town key={`${c.x}:${c.y}`} c={c} />)}</ul> : null;
}
function Town({ c }: { c: City }) {
  const [draft, setDraft] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const save = () => { let r: { ok: boolean; reason?: string } = { ok: true }; if (draft !== null && draft.trim() !== c.name) order(`A new name for ${c.name}`, () => { r = renameCity(c, draft); }); if (r.ok) setDraft(null); setMsg(r.ok ? null : r.reason ?? null); };
  return (
    <li className="text-th-row">
      <div className="flex min-h-9 items-center gap-2">
        {draft === null
          ? <><span className="min-w-0 flex-1 truncate">{c.name}{c.cap ? ', the capital' : ''} <span className="text-th-label text-th-muted">{compact(c.pop)}</span></span><Button onClick={() => setDraft(c.name)}>Rename</Button></>
          : <><input autoFocus aria-label={`A new name for ${c.name}`} value={draft} maxLength={CITY_NAME_LENGTH} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') { setDraft(null); setMsg(null); } }} className="min-h-9 min-w-0 flex-1 border border-th-ink bg-th-panel px-2" /><Button kind="primary" onClick={save}>Save</Button></>}
      </div>
      {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
    </li>
  );
}
