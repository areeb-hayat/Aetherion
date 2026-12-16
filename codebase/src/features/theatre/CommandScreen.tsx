/** The command screen in a live game: the player's own units and generals. */
import { useEffect, useMemo } from 'react';
import { UNIT_TYPES } from '@/config/units';
import { unitName } from '@/sim/units';
import { useSessionStore } from '@/store/sessionStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Modal } from '@/ui/kit';
import { CommandBoard } from './CommandBoard';
import { useCommandStore } from './commandStore';
import { generalsOf } from './stubData';

export function CommandScreen() {
  const open = useCommandStore((s) => s.open);
  const hide = useCommandStore((s) => s.hide);
  const nation = useSessionStore((s) => s.playerNation);
  const units = useUnitStore((s) => s.units);
  const provinces = useWorldStore((s) => s.provinces);
  const generals = useMemo(() => (nation ? generalsOf(nation) : []), [nation]);

  useEffect(() => {
    if (!open) return;
    // Esc closes this screen only; game hotkeys stay quiet behind it
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') hide();
      if (e.code !== 'Tab') e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, hide]);

  if (!open || !nation) return null;
  return (
    <Modal title="Command" onClose={hide} width="58rem">
      <CommandBoard
        generals={generals}
        units={units.filter((u) => u.nation === nation).map((u) => ({
          id: u.id,
          name: unitName(u),
          type: UNIT_TYPES[u.type].label,
          place: provinces.get(u.location)?.name ?? 'In transit',
        }))}
      />
    </Modal>
  );
}
