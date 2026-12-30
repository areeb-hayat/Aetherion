/** Who governs with us: a face, an office, what they are good at and how far they can be trusted. */
import { officeHolder } from '@/store/peopleViews';
import { usePeopleStore } from '@/store/peopleStore';
import type { SlotId } from '@/config/people';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { asPersonality } from '@/features/theatre/people';

const SEATS: readonly SlotId[] = ['head', 'finance', 'foreign', 'defence', 'interior', 'intel'];
const tone = (v: number) => (v < 0.35 ? 'text-th-war' : v > 0.65 ? 'text-th-good' : '');

export function Ministers({ me }: { me: string }) {
  usePeopleStore();
  return (
    <ul className="cabinet" data-testid="ministers">
      {SEATS.map((slot) => {
        const v = officeHolder(me, slot), of = (id: string) => v.stats.find((s) => s.id === id);
        return (
          <li key={slot}>
            <CharacterRenderer person={asPersonality(v)} bust expression="neutral" className="h-28 w-24 shrink-0 bg-th-header" />
            <div className="min-w-0"><small>{v.role}</small><b>{v.name}</b>
              {v.skills.slice(0, 2).map((s) => <p key={s.id} title={s.says}>{s.label}</p>)}
              {(['competence', 'loyalty'] as const).map((id) => { const s = of(id); return s && <p key={id}>{s.label}: <span className={tone(s.value)}>{s.words}</span></p>; })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
