/** The War section of the district panel (P-004/P-011): who is taking it, how long it holds,
 *  why, obstacles, works, supply, and the road/highway builder per neighbour. */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Chip, Meter, Tooltip } from '@/ui/kit';
import { districtWar } from '@/store/warViews';
import { useUnitStore } from '@/store/unitStore';
import { useRoadStore } from '@/store/roadStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { money, gameDate } from '@/lib/format';
import { useNotificationStore } from '@/store/notificationStore';

const FORT_WORD = ['None', 'Field works', 'Strongpoint', 'Fortress'];
function started(what: string, to: string, d: number) {
  const t = useSimStore.getState().gameHours;
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'ECONOMIC', severity: 'INFO', headline: `${what} to ${to} started`, detail: `Takes ${turnWord(d)}; done ${gameDate(t + d * 24)}.` });
}
const days = (d: number) => turnWord(d);

/** `part`: 'connect' shows only roads, rail and canals; otherwise everything but them. */
export function WarSection({ pid, part, to }: { pid: number; part?: 'connect'; to?: number | null }) {
  useUnitStore((s) => s.rev);
  useRoadStore((s) => s.projects);
  useRoadStore((s) => s.canals);
  const now = useSimStore((s) => Math.floor(s.gameHours / 6));
  const [msg, setMsg] = useState<string | null>(null);
  const v = districtWar(pid);
  if (!v) return <p className="text-th-row text-th-muted">Nothing to do here.</p>;
  const nations = useWorldStore.getState().nations;
  const name = (id: string | null) => (id ? nations.get(id)?.name ?? id : '');
  const mine = v.holder === playerActor();
  const quiet = v.phase === 'quiet' && v.ours === 0 && v.theirs === 0 && !v.obstacles && !v.works && !v.links.length;
  void now;
  if (quiet && !mine && !v.localForces.length) return <p className="text-th-row text-th-muted">No fighting here.</p>;
  const cut = v.supplyCutUntil > useSimStore.getState().gameHours;
  return (
    <div>
      {part !== 'connect' && (<>
      <div className="mb-1"><Chip tone={v.phase === 'quiet' ? 'neutral' : 'war'}>{v.phaseLabel}</Chip></div>
      {v.takenBy && (
        <Meter label={`${name(v.takenBy)} taking it`} value={v.progress} tone="war" />
      )}
      {v.holder !== v.owner && <p className="text-th-label text-th-muted">Held by {name(v.holder)}; belongs to {name(v.owner)}.</p>}
      <p className="mt-1 text-th-label text-th-muted">
        To take it: about {days(v.daysOneBrigade)} with one brigade, {days(v.daysFourBrigades)} with four.
        {v.ours + v.theirs > 0 && ` Here now: ${v.ours} of ours, ${v.theirs} of theirs.`}
      </p>
      {v.resistance.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {v.resistance.map((r) => (
            <Tooltip key={r.label} tip={`Slows the taking by about ${(r.value / 7).toFixed(1)} turns`}><Chip tone="neutral">{r.label}</Chip></Tooltip>
          ))}
        </div>
      )}
      {v.localForces.map((l) => (
        <div key={l.label} className="mt-1">
          <p className="text-th-row text-th-ink">{l.label}: worth {l.strength.toFixed(1)} brigades</p>
          <Meter label="Morale" value={l.morale} tone="neutral" />
        </div>
      ))}
      {v.localForces.length > 0 && <p className="text-th-label text-th-muted">They fight even with no army here.</p>}
      {mine && v.armOptions.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {v.armOptions.map((o) => (
            <Tooltip key={o.tier} tip={o.ok ? `Costs ${money(o.cost)} and adds unrest at home` : o.reason ?? 'Not possible'}>
              <Button disabled={!o.ok} onClick={() => { const r = useUnitStore.getState().armLocal(pid, o.tier); setMsg(r.ok ? null : r.reason ?? 'Not possible'); }}>
                {o.label} {money(o.cost)}
              </Button>
            </Tooltip>
          ))}
        </div>
      )}
      {cut && <p className="mt-1 rounded-th border border-th-war bg-th-chip-war-bg px-2 py-1 text-th-label text-th-ink">Supply to units here is cut by a raid.</p>}
      {(v.works > 0 || v.fortTier > 0) && <p className="mt-1 text-th-label text-th-muted">Defences: {FORT_WORD[Math.min(3, v.fortTier)] ?? 'Fortified'}.</p>}
      {v.obstacles > 0 || mine ? (
        <div className="mt-1 flex items-center gap-2">
          <div className="flex-1"><Meter label="Obstacles" value={v.obstacles / v.obstaclesMax} tone="neutral" /></div>
          {mine && (
            <Tooltip tip={v.laying ? 'Crews are already laying them' : v.obstacles >= v.obstaclesMax ? 'As thick as a belt gets' : 'Needs one of our brigades standing here'}>
              <Button disabled={v.laying || v.obstacles >= v.obstaclesMax} onClick={() => { const r = useUnitStore.getState().layMines(pid); setMsg(r.ok ? `Laying obstacles for ${money(r.cost ?? 0)}` : r.reason ?? 'Not possible'); }}>
                {v.laying ? 'Laying' : 'Lay'}
              </Button>
            </Tooltip>
          )}
        </div>
      ) : null}
      </>)}
      {part === 'connect' && v.links.length === 0 && <p className="text-th-row text-th-muted">No neighbour to connect to.</p>}
      {part === 'connect' && v.links.length > 0 && (
        <div>
          {v.links.filter((l) => to === undefined || l.to === to).map((l) => (
            <div key={l.to} className="flex flex-wrap items-center gap-1 border-b border-th-hair py-1 text-th-row last:border-b-0">
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              <Chip tone={l.tier ? 'good' : 'neutral'}>{l.building ? 'Building' : l.tierLabel}</Chip>
              {!l.building && l.options.map((o) => (
                <Tooltip key={o.tier} tip={o.ok ? `${o.label}: ${money(o.cost)}, ${days(o.days)}` : o.reason ?? 'Not possible'}>
                  <Button disabled={!o.ok} onClick={() => { const r = useRoadStore.getState().lay(pid, l.to, o.tier); setMsg(r.ok ? null : r.reason ?? 'Not possible'); if (r.ok) started(o.label, l.name, o.days); }}>
                    {o.label}{o.ok && ` ${money(o.cost)}`}
                  </Button>
                </Tooltip>
              ))}
              {l.canal.have || l.canal.building ? <Chip tone="info">{l.canal.building ? 'Canal digging' : 'Canal'}</Chip> : (
                <Tooltip tip={l.canal.option.ok ? `Canal: ${money(l.canal.option.cost)}, ${days(l.canal.option.days)}` : l.canal.option.reason ?? 'Not possible'}>
                  <Button disabled={!l.canal.option.ok} onClick={() => { const r = useRoadStore.getState().lay(pid, l.to, 4); setMsg(r.ok ? null : r.reason ?? 'Not possible'); if (r.ok) started('Canal', l.name, l.canal.option.days); }}>
                    Canal{l.canal.option.ok && ` ${money(l.canal.option.cost)}`}
                  </Button>
                </Tooltip>
              )}
              {/* a greyed button says why, in words, not only on hover */}
              {!l.building && [...l.options, ...(l.canal.have || l.canal.building ? [] : [l.canal.option])].filter((o) => !o.ok && o.reason).map((o) => (
                <p key={o.label} className="w-full text-th-label text-th-muted">{o.label}: {o.reason}</p>
              ))}
            </div>
          ))}
        </div>
      )}
      {msg && <p className="mt-1 text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
