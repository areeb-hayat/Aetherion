/** Our four commanders: who they are, what they lead and what they are good at. Which unit goes to whom is set on the command table. */
import { COMMAND_SLOTS, commandOf } from '@/store/command';
import { usePeopleStore } from '@/store/peopleStore';
import { officeHolder } from '@/store/peopleViews';
import { useUnitStore } from '@/store/unitStore';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { asPersonality } from '@/features/theatre/people';
import { useScreenStore } from '@/features/theatre/screenStore';

export function Commanders({ me }: { me: string }) {
  useUnitStore((s) => s.rev); usePeopleStore();
  return (
    <div data-testid="commanders">
      {COMMAND_SLOTS.map((slot) => {
        const v = officeHolder(me, slot), c = commandOf(v.id), who = asPersonality(v);
        return (
          <div key={slot} className="flex gap-3 border-b border-th-hair py-3">
            <CharacterRenderer person={who} bust expression="neutral" className="h-16 w-14 shrink-0 rounded-th bg-th-header" />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-2 text-th-row"><b className="truncate">{v.name}</b><span className={c && c.count > c.span ? 'text-th-war' : 'text-th-muted'}>{c?.count ?? 0} of {c?.span ?? 0} units</span></p>
              {(c?.effects ?? []).slice(0, 2).map((e) => <p key={e} className="text-th-label text-th-muted">{e}</p>)}
              {(c && c.count ? c.warnings : []).map((w) => <p key={w} className="text-th-label text-th-war">{w}</p>)}
            </div>
          </div>
        );
      })}
      <Button className="mt-3 w-full" onClick={() => useScreenStore.getState().show('command')}>Give units to a commander</Button>
    </div>
  );
}
