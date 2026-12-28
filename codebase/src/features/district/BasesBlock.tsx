/** The three military bases, first under Build > Military: an army base raises brigades, an air base squadrons, a naval base ships. */
import { Cure } from '@/ui/Cure';
import { useState } from 'react';
import { Tile } from '@/ui/kit';
import { DevGlyph } from '@/features/paper/paper';
import { basePrice, useUnitStore } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { isCoastal } from '@/sim/infrastructure';
import { INSTALLATIONS, type InstallationKind } from '@/config/installations';
import { money } from '@/lib/format';
import { create } from 'zustand';
import { zonesOf, zoneProvince, zoneById, type Zone } from '@/sim/zones';
import { placeWhyNot } from '@/store/deposits';
import { developmentsAt } from '@/store/buildings';
import { baseZones } from '@/store/baseZones';
import { INSTALLATION_KIND } from '@/config/buildings';

const BASES: [InstallationKind, string, string, string][] = [
  ['ACADEMY', 'Army base', 'Barracks', 'Recruit land units'],
  ['AIR_BASE', 'Air base', 'Airfield', 'Recruit aircraft and air defences'],
  ['NAVAL_YARD', 'Naval base', 'Naval base', 'Recruit ships'],
];

/** The base the player is placing: while set, the map shows where it can and cannot stand (the same zone outline as any other building). */
export const useBasePick = create<{ kind: InstallationKind | null }>(() => ({ kind: null }));

/** Each zone of the province for a base: null = it can stand there, else the plain reason it cannot. */
export function baseChoices(kind: InstallationKind, pid: number): { zone: Zone; reason: string | null }[] {
  const taken = new Set([...developmentsAt(pid).flatMap((d) => (d.zone === null ? [] : [d.zone])), ...baseZones(pid).map((b) => b.zone), ...Object.values(useUnitStore.getState().baseAt).filter((z) => zoneProvince(z) === pid)]);
  return zonesOf(pid).map((zone) => ({ zone, reason: taken.has(zone.id) ? 'Already built on' : placeWhyNot(INSTALLATION_KIND[kind], pid, zone) }));
}

export function BasesBlock({ pid, at }: { pid: number; at?: number }) {
  useUnitStore((s) => s.rev);
  const picking = useBasePick((s) => s.kind);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const store = useUnitStore.getState();
  const build = (kind: InstallationKind, name: string, zone: number | undefined) => {
    const r = store.buildBase(pid, kind, zone);
    setMsg(r.ok ? `${name} under way` : r.reason ?? 'Not possible');
    if (r.ok) useBasePick.setState({ kind: null });
  };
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
              meta={coming === kind ? 'Being built' : level && kind !== 'ACADEMY' ? `Here. Holds ${INSTALLATIONS.berths}` : `${money(basePrice(kind, pid).money)} a turn · ${level ? 'enlarge' : says.toLowerCase()}`}
              onClick={() => {
                // enlarging what stands already needs no new ground
                if (level > 0) return build(kind, name, undefined);
                // every building stands on a zone: the map shows which, and a click on one places it
                const z = at === undefined ? undefined : zoneById(at);
                const bad = z ? baseChoices(kind, pid).find((c) => c.zone.id === z.id)?.reason : 'pick';
                if (z && !bad) return build(kind, name, z.id);
                useBasePick.setState({ kind: picking === kind && !z ? null : kind });
                setMsg(bad && bad !== 'pick' ? `${bad}. Click a gold zone instead` : `Click a gold zone on the map: the ${name.toLowerCase()} will stand there`);
              }} />
          );
        })}
      </div>
      {msg && <div className="flex flex-wrap items-center gap-2"><p role="status" className="text-th-label text-th-muted">{msg}</p><Cure why={msg} at={{ pid }} onSaid={setMsg} /></div>}
    </div>
  );
}
