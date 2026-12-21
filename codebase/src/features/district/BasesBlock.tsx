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
import { zoneById } from '@/sim/zones';
import { placeWhyNot } from '@/store/deposits';
import { developmentsAt } from '@/store/buildings';
import { baseZones } from '@/store/baseZones';
import { INSTALLATION_KIND } from '@/config/buildings';

const BASES: [InstallationKind, string, string, string][] = [
  ['ACADEMY', 'Army base', 'Barracks', 'Recruit land units'],
  ['AIR_BASE', 'Air base', 'Airfield', 'Recruit aircraft and air defences'],
  ['NAVAL_YARD', 'Naval yard', 'Naval yard', 'Recruit ships'],
];

export function BasesBlock({ pid, at }: { pid: number; at?: number }) {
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
              onClick={() => {
                // every building stands on a zone: the player picks it on the map first
                const z = at === undefined ? undefined : zoneById(at);
                if (!z) return setMsg('Click a zone on the map first: the base will stand on it');
                const bad = placeWhyNot(INSTALLATION_KIND[kind], pid, z) ?? (developmentsAt(pid).some((d) => d.zone === z.id) || baseZones(pid).some((b) => b.zone === z.id) ? 'That zone is already built on' : null);
                if (bad) return setMsg(bad);
                const r = store.buildBase(pid, kind, z.id);
                setMsg(r.ok ? `${name} under way` : r.reason ?? 'Not possible');
              }} />
          );
        })}
      </div>
      {msg && <p role="status" className="text-th-label text-th-muted">{msg}</p>}
    </div>
  );
}
