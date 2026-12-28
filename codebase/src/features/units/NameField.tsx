/** The name of a unit: filled in by its country's own list, shuffled to another, or typed (docs/SPEC_CLEAR_PLAY.md 8b). */
import { useEffect, useState } from 'react';

export function NameField({ value, shuffle, set, note }: { value: string; shuffle: () => void; /** Says why not, or nothing. */ set: (name: string) => string | void; note?: string }) {
  const [draft, setDraft] = useState(value), [bad, setBad] = useState('');
  useEffect(() => { setDraft(value); setBad(''); }, [value]);
  const save = () => { if (draft.trim() === value) return; const no = set(draft); if (no) { setBad(no); setDraft(value); } };
  return (
    <div className="name-field" data-noorder data-testid="unit-name-field">
      <span><input aria-label="Name of the unit" value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { save(); e.currentTarget.blur(); } if (e.key === 'Escape') { setDraft(value); e.currentTarget.blur(); } }} />
        <button type="button" data-plain title="Another name from our own list" onMouseDown={(e) => e.preventDefault()} onClick={() => { setBad(''); shuffle(); }}>Shuffle</button></span>
      {(bad || note) && <small className={bad ? 'text-th-war' : ''}>{bad || note}</small>}
    </div>
  );
}
