/** Missile stocks, cyber attack and sea mines on the Army drawer: every button shows its price, odds or stock, and asks before it spends
 *  (store/warfare, config/warfare). */
import { signOfDesign } from '@/config/signs';
import { Painted } from '@/ui/icons/Painted';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { Bar } from '@/ui/Bar';
import { useWarfare, roundsOf, openingRounds, cyberAttack, cyberOdds, hasCommand, worksThere } from '@/store/warfare';
import { MISSILES, MISSILE_IDS, type MissileId } from '@/config/armsDictionary';
import { mayMake } from '@/store/plants';
import { controllerOf } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { knows } from '@/store/research';
import { CYBER, SEA_MINES } from '@/config/warfare';
import { tell } from '@/features/units/orderMove';


export function Weapons({ me }: { me: string }) {
  useWarfare((s) => s.stocks);
  useWarfare((s) => s.cyberAt);
  useWarfare((s) => s.mines);
  const hours = useSimStore((s) => Math.floor(s.gameHours / 24) * 24);
  const [target, setTarget] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const cur = roundsOf(me), max = openingRounds(me);
  const kinds = MISSILE_IDS.filter((id) => cur[id] > 0 || max[id] > 0 || mayMake(me, id));
  const known = knows(me, 'cyber');
  const last = useWarfare.getState().cyberAt[me];
  const wait = last === undefined ? 0 : Math.max(0, Math.ceil(CYBER.cooldownDays - (hours - last) / 24));
  const fields = Object.values(useWarfare.getState().mines).filter((m) => m.nation === me && m.strength > 0);
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const owner = target !== null ? controllerOf(target) : null;
  const odds = owner ? cyberOdds(me, owner) : CYBER.odds, works = target !== null && hasCommand(me) ? worksThere(target).length : 0;
  const attack = (what: 'grid' | 'works') => { const r = cyberAttack(target!, me, what); if (r.ok) { setTarget(null); setMsg(r.worked ? what === 'works' ? 'Their machines are wrecked.' : 'The grid is dark.' : 'The attack failed.'); } else setMsg(r.reason ?? 'Not possible'); };
  const pick = () => {
    setMsg(''); setTarget(null);
    useUIStore.getState().setPick({ label: 'Click a province of another nation to cut the power of', go: (pid) => {
      const o = controllerOf(pid);
      if (!o || o === me) return tell('Pick a province of another nation', '', 'HIGH');
      useUIStore.getState().setPick(null); setTarget(pid);
    } });
  };
  return (
    <div className="space-y-2 text-th-row" data-testid="weapons">
      {([...kinds, 'interceptor'] as (MissileId | 'interceptor')[]).map((k) => (
        <div key={k} title={k === 'interceptor' ? 'Built back a little every four turns' : `Reaches ${MISSILES[k].reach} provinces. Made at a missile factory`}>
          <div className="flex items-center gap-2"><Painted name={signOfDesign(k === 'interceptor' ? 'INTERCEPTOR' : k)!} size={24} /><span className="flex-1">{k === 'interceptor' ? 'Interceptors' : MISSILES[k].short}</span><span className="tabular-nums">{cur[k].toLocaleString('en-US')}{k === 'interceptor' ? '' : ` · ${MISSILES[k].reach} provinces`}</span></div>
          <Bar value={Math.min(1, cur[k] / Math.max(1, max[k], cur[k]))} color="var(--th-action)" height={3} />
        </div>
      ))}
      <div className="border-t border-th-hair pt-2">
        <div className="flex items-center justify-between gap-2">
          <Painted name="hacking" size={24} /><span className="flex-1">Cyber attack <span className="text-th-muted">{known ? `· works ${Math.round(CYBER.odds * 100)}% of the time` : '· needs research: Cyber warfare'}</span></span>
          <Button disabled={!known || wait > 0} title={wait > 0 ? `Our access takes ${turnWord(wait)} more to rebuild` : 'Black out a foreign province\'s grid'} onClick={pick}>{wait > 0 ? turnWord(wait) : 'Choose target'}</Button>
        </div>
        {target !== null && (
          <div className="mt-1 border-b border-th-hair py-3 text-th-label">
            <p><b>{name(target)}</b>: odds {Math.round(odds * 100)}%{owner && knows(owner, 'cyber') ? ' (they defend their networks)' : ''}. If it works the grid is dark for {turnWord(CYBER.days)}. {Math.round(CYBER.traced * 100)}% it is traced to us and relations sour. No money cost; our access takes {turnWord(CYBER.cooldownDays)} to rebuild.</p>
            <div className="mt-1 flex gap-1">
              <Button kind="danger" onClick={() => attack('grid')}>Confirm: the grid</Button>
              {works > 0 && <Button kind="danger" onClick={() => attack('works')}>{works === 1 ? 'The factory there' : `The ${works} factories there`}</Button>}
              <Button onClick={() => setTarget(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </div>
      <div className="flex items-start gap-2 border-t border-th-hair pt-2 text-th-label text-th-muted"><Painted name="mines" size={24} /><span>
        Sea mines: {fields.length ? `${fields.length} field${fields.length > 1 ? 's' : ''} of ours` : 'none laid'}. A submarine, frigate or destroyer at sea lays one from its own card; an enemy ship inside loses {Math.round((1 - (1 - SEA_MINES.damage) ** 7) * 100)}% of its strength each turn it stays.
      </span></div>
      {msg && <p role="status" className="text-th-label">{msg}</p>}
    </div>
  );
}
