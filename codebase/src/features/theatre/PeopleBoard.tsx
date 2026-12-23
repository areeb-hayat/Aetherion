/** A nation's people, with the coup pressure on its government. */
import { useState } from 'react';
import { coupView } from '@/store/coups';
import { playerActor } from '@/store/diplomacyStore';
import { nationsWithPeople, personalitiesOf } from '@/store/peopleViews';
import { useWorldStore } from '@/store/worldStore';
import { CharacterRenderer } from './CharacterRenderer';
import { asPersonality } from './people';
import { PersonDossier } from './PersonDossier';
import { useScreenStore } from './screenStore';

const pct = (v: number) => `${Math.round(v * 100)}%`;

function CoupPanel({ nation }: { nation: string }) {
  const c = coupView(nation);
  return (
    <section className="rounded-th border border-th-hair bg-th-header p-2">
      <h3 className="text-th-label font-semibold">Danger of a coup</h3>
      <div className="flex items-center gap-2">
        <span className="h-3 flex-1 rounded-th border border-th-hair bg-th-panel"><span className="block h-full bg-th-action" style={{ width: pct(c.pressure) }} /></span>
        <b>{pct(c.pressure)}</b>
      </div>
      <p>{c.plotting ? 'Officers are talking.' : 'The army is quiet.'}{c.progress !== null && ` A plot is ${pct(c.progress)} of the way.`}</p>
      {c.drivers.map((d) => <p key={d}>{d}.</p>)}
      {c.plotting && c.outcomes.map((o) => <p key={o} className="text-th-muted">{o}.</p>)}
      <h4 className="mt-1 text-th-label font-semibold">Who would lead it</h4>
      <ul>
        {c.plotters.slice(0, 3).map((p) => <li key={p.name}>{p.name}, {p.role}{p.why.length ? `: ${p.why.join(', ')}` : ''}</li>)}
      </ul>
    </section>
  );
}

export function PeopleBoard() {
  const me = playerActor();
  const personId = useScreenStore((s) => s.personId);
  const open = useScreenStore((s) => s.open);
  const nations = useWorldStore((s) => s.nations);
  const [picked, setPicked] = useState<string>();
  const nation = picked ?? me ?? '';
  if (personId) return <PersonDossier key={personId} id={personId} onOpen={open} />;
  const all = nationsWithPeople().map((id) => ({ id, name: nations.get(id)?.name ?? id })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="flex flex-col gap-3 text-th-row text-th-ink">
      <label className="flex items-center gap-2">Country
        <select value={nation} onChange={(e) => setPicked(e.target.value)} className="rounded-th border border-th-hair bg-th-panel px-1 py-1">
          {!all.some((n) => n.id === nation) && <option value={nation}>{nations.get(nation)?.name ?? nation}</option>}
          {all.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
        {nation === me && <span className="text-th-muted">Our own government: open a file to dismiss or appoint.</span>}
      </label>
      <CoupPanel nation={nation} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
        {personalitiesOf(nation).map((v) => (
          <li key={v.id}>
            <button onClick={() => open(v.id)} className="flex w-full flex-col items-center rounded-th border border-th-hair bg-th-panel p-1 text-center hover:bg-th-header">
              <CharacterRenderer person={asPersonality(v)} bust expression="neutral" className="h-32 w-28" />
              <b className="line-clamp-1">{v.name}</b>
              <span className="line-clamp-2 min-h-[2lh] text-th-label text-th-muted">{v.role}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
