/** The three military bases, first under Build > Military: an army base raises brigades, an air base squadrons, a naval yard ships. */
import { useState } from 'react';
import { Tile } from '@/ui/kit';
import { DevGlyph } from '@/features/paper/paper';
import { useUnitStore } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { isCoastal } from '@/sim/infrastructure';
import { INSTALLATIONS, type InstallationKind } from '@/config/installations';
import { money } from '@/lib/format';

const BASES: [InstallationKind, string, string, string][] = [
  ['ACADEMY', 'Army base', 'Barracks', 'Recruit land units'],
  ['AIR_BASE', 'Air base', 'Airfield', 'Recruit aircraft and air defences'],
  ['NAVAL_YARD', 'Naval yard', 'Naval yard', 'Recruit ships'],
];

export function BasesBlock({ pid }: { pid: number }) {
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const store = useUnitStore.getState();
  const province = useWorldStore.getState().provinces.get(pid);
  const coming = store.building[pid] !== undefined ? store.makes[pid] ?? 'ACADEMY' : null;
  return (
    <div className="mb-2" data-testid="build-bases">
      <div className="grid grid-cols-3 gap-1">
        {BASES.map(([kind, name, art, says]) => {
          const level = store.installations.find((i) => i.province === pid && i.kind === kind)?.level ?? 0;
          const inland = kind === 'NAVAL_YARD' && !(province && isCoastal(province));
          return (
            <Tile key={kind} locked={inland ? 'Needs a coast' : undefined} name={level && kind === 'ACADEMY' ? `${name} (level ${level})` : name} art={<DevGlyph name={art} size={72} />}
              meta={coming === kind ? 'Being built' : level && kind !== 'ACADEMY' ? `Here. Holds ${INSTALLATIONS.berths}` : `${money(store.baseCost(pid, kind))} · ${level ? 'enlarge' : says.toLowerCase()}`}
              onClick={() => { const r = store.buildBase(pid, kind); setMsg(r.ok ? `${name} under way` : r.reason ?? 'Not possible'); }} />
          );
        })}
      </div>
      {msg && <p role="status" className="text-th-label text-th-muted">{msg}</p>}
    </div>
  );
}
