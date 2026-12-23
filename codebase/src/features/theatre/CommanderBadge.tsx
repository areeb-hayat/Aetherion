/** Portrait and name of whoever commands a unit, for the unit order bar. */
import { commanderOf } from '@/store/command';
import { usePeopleStore } from '@/store/peopleStore';
import { personality } from '@/store/peopleViews';
import { useUnitStore } from '@/store/unitStore';
import { CharacterRenderer } from './CharacterRenderer';
import { asPersonality } from './people';
import { useScreenStore } from './screenStore';

export function CommanderBadge({ unitId }: { unitId: string }) {
  useUnitStore((s) => s.rev);
  usePeopleStore();
  const show = useScreenStore((s) => s.show);
  const c = commanderOf(unitId);
  const view = c.personId ? personality(c.personId) : null;
  return (
    <button onClick={() => show('command')} className="flex items-center gap-2 text-th-label" title={`${c.says} Click to change commander.`}>
      {view && <CharacterRenderer person={asPersonality(view)} bust expression="neutral" className="h-9 w-8 rounded-th border border-th-hair bg-th-header" />}
      <span>{c.name}</span>
    </button>
  );
}
