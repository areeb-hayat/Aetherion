/** DEV ONLY: browse random faces. Same seed, same page of people. */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import { CULTURES, type CultureId } from './faces/cultures';
import { hashString } from './seed';
import { personOf } from './stubData';
import type { DepartmentId, Sex } from './types';

const PAGE = 24;
const q = new URLSearchParams(location.search);
const cultureIds = Object.keys(CULTURES) as CultureId[];
const field = 'rounded-th border border-th-hair bg-th-panel px-1 py-1';

export function FaceBrowser({ department }: { department: DepartmentId }) {
  const [seed, setSeed] = useState(q.get('seed') ?? '1');
  const [sex, setSex] = useState(q.get('sex') ?? 'any');
  const [culture, setCulture] = useState(q.get('culture') ?? 'all');
  const people = Array.from({ length: PAGE }, (_, i) => {
    const s = hashString(`${seed}:${i}`);
    const p = personOf({
      id: `face:${seed}:${i}`,
      seed: s,
      department,
      nation: '',
      culture: culture === 'all' ? cultureIds[(s >>> 3) % cultureIds.length] : (culture as CultureId),
      sex: sex === 'any' ? (i % 2 ? 'f' : 'm') : (sex as Sex),
    });
    // every adult age here, so greying and lines vary; offices pick their own
    return { ...p, age: 24 + (s % 50) };
  });
  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-th-row">
        <Button kind="primary" onClick={() => setSeed(String(Math.floor(Math.random() * 1e6)))}>Shuffle</Button>
        <label>Seed <input value={seed} onChange={(e) => setSeed(e.target.value)} className={`w-28 ${field}`} /></label>
        <label>Sex <select value={sex} onChange={(e) => setSex(e.target.value)} className={field}>
          <option value="any">any</option><option value="f">female</option><option value="m">male</option>
        </select></label>
        <label>Culture <select value={culture} onChange={(e) => setCulture(e.target.value)} className={field}>
          <option value="all">all</option>
          {cultureIds.map((c) => <option key={c} value={c}>{CULTURES[c].name}</option>)}
        </select></label>
        <span className="text-th-muted">Dressed for: {department}</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
        {people.map((p) => (
          <figure key={p.id} className="rounded-th border border-th-hair bg-th-header">
            <CharacterRenderer person={p} bust expression="neutral" className="h-44 w-full" />
            <figcaption className="truncate px-1 text-center text-th-label">{p.name}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
