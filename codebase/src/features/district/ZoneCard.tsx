/** The zone picked on the map: what stands there and what can be done with it. */
import { ZONE_CAP } from '@/config/combatDictionary';
import { depositOn, worksFor } from '@/store/deposits';
import { RawIcon } from '@/features/paper/RawIcon';
import { resourceById } from '@/config/resources';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Meter } from '@/ui/kit';
import { canTake, developmentsAt, repair, townRoom, useBuildingStore } from '@/store/buildings';
import { coBelligerents, useUnitStore } from '@/store/unitStore';
import { Flag } from '@/ui/Flag';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { realDays } from '@/sim/stockChannel';
import { isLake, zonesOf } from '@/sim/zones';
import { unitName } from '@/sim/units';
import { TERRAIN_NAMES } from '@/config/terrain';
import { money } from '@/lib/format';
import { wonderOn } from '@/config/landmarks';
import { landmarksSeen } from '@/features/living/world/stands';
import { KnownBy, WonderRow } from './Landmarks';
import { PlantCard } from './PlantCard';
import { WhoEarns } from './WhoEarns';
import { groundBack, groundHurt, repairGround, zoneGives } from '@/store/groundHurt';
import { amountOf } from '@/lib/amount';
import { DAMAGE } from '@/config/buildings';
import { earnerOf } from '@/store/zoneHold';
import { BunkerWords, Raise } from './Raise';
import { useWorldStore } from '@/store/worldStore';
import { conditionWords, provincesReached, shields } from '@/store/shields';

/** On another nation's ground (`foreign`) it only tells: what stands there, and the forces we can see. */
export function ZoneCard({ pid, zone, onBuild, foreign }: { pid: number; zone: number; onBuild: () => void; foreign?: boolean }) {
  useBuildingStore((s) => s.sites);
  useBuildingStore((s) => s.shieldHp);
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [msg, setMsg] = useState('');
  const all = zonesOf(pid);
  const n = all.findIndex((z) => z.id === zone);
  if (n < 0) return null;
  const z = all[n];
  const here = developmentsAt(pid).filter((d) => d.zone === zone).sort((a, b) => Number(!!a.level) - Number(!!b.level)); // what stands there, then the defences beside it
  const seen = foreign ? new Set(useUnitMarkerStore.getState().markers.flatMap((m) => m.unitIds)) : null;
  const units = useUnitStore.getState().units.filter((u) => u.location === pid && u.zone === zone && u.strength > 0 && (!seen || seen.has(u.id)));
  const deposit = depositOn(pid, zone);
  const town = townRoom(pid, zone), open = !foreign && canTake(pid, zone);
  const lake = isLake(z), tags = lake ? 'lake' : [TERRAIN_NAMES[z.t]?.toLowerCase(), z.g.includes('urban') && 'city', z.g.includes('coast') && 'coast', z.g.includes('river') && 'river', z.g.includes('lake') && 'by a lake'].filter(Boolean).join(', ');
  return (
    <div className="mb-2 border-b border-th-hair py-3">
      <div className="text-th-row"><b>Zone {n + 1}</b> <span className="text-th-muted">{tags}</span></div>
      <WhoEarns pid={pid} zone={zone} />
      {wonderOn(zone) && <WonderRow w={wonderOn(zone)!} />}
      {landmarksSeen(pid, zone).map((l) => <KnownBy key={l.piece} l={l} />)}
      {lake && <p className="mt-1 text-th-label text-th-muted">Open water. Units go round it. A rig, a fishing harbour or a wind farm can stand here.</p>}
      {deposit && (
        <p className="mt-1 flex items-center gap-2 text-th-row">
          <RawIcon res={deposit.res} /> <b>{resourceById.get(deposit.res)?.name}</b>
          <span className="text-th-label text-th-muted">{here.some((d) => d.kind === worksFor(deposit.res)) ? 'being worked' : worksFor(deposit.res) ? `${worksFor(deposit.res)} can be built here` : 'adds to output as it is'}</span>
        </p>
      )}
      {(() => { // what this zone gives a turn, to the last tonne: nothing here grows by levels
        const g = zoneGives(pid, zone); if (!g) return null;
        const flat = groundHurt(zone), works = here.find((d) => deposit && d.kind === worksFor(deposit.res)), on = !!works && works.output > 0;
        return (
          <div data-testid="zone-gives" className="mt-1 border-th border-th-hair bg-th-header p-2 text-th-label">
            <p className="flex justify-between gap-2"><span>It gives a turn</span><b className={flat ? 'text-th-war' : ''}>{amountOf(g.id, flat ? 0 : g.itself + (on ? g.works * works!.output : 0))}</b></p>
            {flat ? <p className="text-th-war">Struck flat. It gives again in {groundBack(flat)} turn{groundBack(flat) === 1 ? '' : 's'}.</p> : <p className="flex justify-between gap-2 text-th-muted"><span>{on ? `Of that, the ${works!.kind.toLowerCase()}` : `${worksFor(deposit!.res)} would add`}</span><b>+{amountOf(g.id, on ? g.works * works!.output : g.works)}</b></p>}
            {flat && !flat.mending && !foreign && <Button className="mt-1 w-full" onClick={() => { const r = repairGround(zone); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>Have it back in {DAMAGE.groundFast} turns, {money(DAMAGE.groundPrice)}</Button>}
          </div>
        );
      })()}
      {here.map((d) => (
        <div key={d.id} className="mt-1">
          <div className="flex items-center gap-2 text-th-row">
            <span className="min-w-0 flex-1 truncate" title={d.says}>{d.kind}{d.level ? `, level ${d.level}` : ''}</span>
            {d.state !== 'intact' && <span className="text-th-label text-th-muted">{d.gone && d.state === 'pillaged' ? 'destroyed' : d.state}{d.daysLeft !== undefined ? `, ${turnWord(realDays(playerActor() ?? '', d.daysLeft))} left` : ''}</span>}
            {d.state === 'pillaged' && <Button onClick={() => { const r = repair(d.id); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{d.gone ? 'Build it again' : 'Repair'} {money(d.repairCost ?? 0)}</Button>}
          </div>
          {(d.state === 'building' || d.state === 'repairing') && <Meter value={d.progress} />}
          <BunkerWords d={d} />
          {(() => {
            const sh = d.state === 'intact' ? shields().find((x) => x.id === d.id) : undefined;
            if (!sh) return null;
            const w = conditionWords(sh);
            return (
              <div className="mt-1 text-th-label" data-testid="shield-card">
                <p>{provincesReached(sh.pid, sh.km) ? `Covers this province and ${provincesReached(sh.pid, sh.km)} around it.` : 'Covers this province.'} {w.note}</p>
                <div>Health {w.health} <Meter value={sh.health} /></div>
                {Math.abs(sh.effectiveness - sh.health) > 0.01 && <div>Working at {w.works} of full strength <Meter value={sh.effectiveness} /></div>}
              </div>
            );
          })()}
          {foreign && d.code && earnerOf(pid, zone) === playerActor() && <PlantCard id={d.id} />}
          {!foreign && <Raise d={d} place={useWorldStore.getState().provinces.get(pid)?.name ?? ''} onSay={setMsg} />}
        </div>
      ))}
      {!foreign && units.length > 0 && <p data-testid="zone-room" className="mt-2 text-th-label text-th-muted">{units.length} of {ZONE_CAP} places taken by units</p>}
      {/* every flag in it: ours to pick, a friend's and an enemy's to read */}
      {units.map((u) => (u.nation !== playerActor()
        ? <p key={u.id} className={`mt-1 flex items-center gap-2 text-th-row ${coBelligerents(u.nation, playerActor() ?? '') ? '' : 'text-th-war'}`}><Flag iso2={useWorldStore.getState().nations.get(u.nation)?.flag ?? null} className="h-4 w-6 shrink-0" />{unitName(u)}, of {useWorldStore.getState().nations.get(u.nation)?.name}</p>
        : <Button key={u.id} className="mt-1 w-full" onClick={() => useUnitMarkerStore.getState().selectUnit(u.id)}>{unitName(u)}</Button>
      ))}
      {foreign && !here.length && !units.length && !wonderOn(zone) && !landmarksSeen(pid, zone).length && <p className="text-th-label text-th-muted">Nothing built or seen here.</p>}
      {town !== null && !foreign && <p className="mt-1 text-th-label text-th-muted">{town ? `A town. It has room for ${town} more town building${town === 1 ? '' : 's'}: a hospital, a school, a market.` : 'A town, and it is full.'}</p>}
      {!foreign && playerActor() && open && (
        <Button kind="primary" className="mt-1 w-full" onClick={() => { useUIStore.getState().setPick(null); onBuild(); }}>{here.length ? 'Build something with it' : 'Build here'}</Button>
      )}
      {msg && <p className="text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
