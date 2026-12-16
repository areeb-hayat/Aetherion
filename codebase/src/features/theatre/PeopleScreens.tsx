/** The command and people screens in a live game. Time stands still while open. */
import { useEffect } from 'react';
import { UNIT_TYPES } from '@/config/units';
import { setSimSpeed } from '@/engine/engineSingleton';
import { unitName } from '@/sim/units';
import { assignCommander, COMMAND_SLOTS, commanderOf, commandOf } from '@/store/command';
import { playerActor } from '@/store/diplomacyStore';
import { usePeopleStore } from '@/store/peopleStore';
import { officeHolder } from '@/store/peopleViews';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Modal } from '@/ui/kit';
import { CommandBoard } from './CommandBoard';
import { PeopleBoard } from './PeopleBoard';
import { asPersonality } from './people';
import { useScreenStore } from './screenStore';

function Command({ nation }: { nation: string }) {
  useUnitStore((s) => s.rev);
  const units = useUnitStore((s) => s.units);
  const provinces = useWorldStore((s) => s.provinces);
  const show = useScreenStore((s) => s.show);
  const generals = COMMAND_SLOTS.map((slot) => {
    const v = officeHolder(nation, slot);
    const c = commandOf(v.id);
    return {
      person: asPersonality(v),
      span: c?.span ?? 0,
      count: c?.count ?? 0,
      skills: v.skills.map((s) => s.label),
      effects: c?.effects ?? [],
      warnings: c?.warnings ?? [],
    };
  });
  return (
    <CommandBoard
      generals={generals}
      onAssign={(ids, personId) => assignCommander(ids, personId)}
      onFile={(id) => show('people', id)}
      units={units.filter((u) => u.nation === nation && u.strength > 0).map((u) => {
        const c = commanderOf(u.id);
        return { id: u.id, name: unitName(u), type: UNIT_TYPES[u.type].label, place: provinces.get(u.location)?.name ?? 'In transit', holderId: c.personId, holderName: c.name };
      })}
    />
  );
}

export function PeopleScreens() {
  const screen = useScreenStore((s) => s.screen);
  const hide = useScreenStore((s) => s.hide);
  usePeopleStore();

  useEffect(() => {
    if (!screen) return;
    const before = useSimStore.getState().speed;
    if (before > 0) setSimSpeed(0);
    // Esc closes this screen only; game hotkeys stay quiet behind it
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') hide();
      if (e.code !== 'Tab') e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      if (before > 0 && useSimStore.getState().speed === 0) setSimSpeed(before);
    };
    // only opening and closing matter, not switching between the two screens
  }, [!screen, hide]);

  const nation = playerActor();
  if (!screen || !nation) return null;
  return (
    <Modal title={screen === 'command' ? 'Command' : 'Governments and people'} onClose={hide} width="60rem">
      {screen === 'command' ? <Command nation={nation} /> : <PeopleBoard />}
    </Modal>
  );
}
