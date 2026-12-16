/** Portrait and name of whoever commands a unit, for the unit order bar. */
import { useSessionStore } from '@/store/sessionStore';
import { CharacterRenderer } from './CharacterRenderer';
import { useCommandStore } from './commandStore';
import { generalsOf } from './stubData';

export function CommanderBadge({ unitId }: { unitId: string }) {
  const personId = useCommandStore((s) => s.commanderOf[unitId]);
  const show = useCommandStore((s) => s.show);
  const nation = useSessionStore((s) => s.playerNation);
  const general = nation ? generalsOf(nation).find((g) => g.id === personId) : undefined;
  return (
    <button onClick={show} className="flex items-center gap-1.5 text-th-label" title="Change commander">
      {general && <CharacterRenderer person={general} bust expression="neutral" className="h-9 w-8 border-th border-th-ink bg-th-header" />}
      <span>{general?.name ?? 'Junior officer'}</span>
    </button>
  );
}
