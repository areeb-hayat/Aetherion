/** Missile stocks, cyber attack and sea mines on the Army drawer: every button shows its price, odds or stock, and asks before it spends
 *  (store/warfare, config/warfare). */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { Bar } from '@/ui/Bar';
import { useWarfare, stockOf, cyberAttack, type Stock } from '@/store/warfare';
import { controllerOf } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useUIStore } from '@/store/uiStore';
import { knows } from '@/store/research';
import { forcesOf } from '@/sim/military';
import { STOCKS, CYBER, SEA_MINES } from '@/config/warfare';
import { tell } from '@/features/units/orderMove';

const LABEL: Record<keyof Stock, string> = { cruise: 'Cruise missiles', ballistic: 'Ballistic missiles', interceptor: 'Interceptors' };
const full = (nation: string): Stock => { const bn = forcesOf(nation).budget / 1e9; return { cruise: Math.round(bn * STOCKS.cruisePerBn), ballistic: Math.round(bn * STOCKS.ballisticPerBn), interceptor: Math.round(bn * STOCKS.interceptorPerBn) }; };

export function Weapons({ me }: { me: string }) {
  useWarfare((s) => s.stocks);
  useWarfare((s) => s.cyberAt);
  useWarfare((s) => s.mines);
  const hours = useSimStore((s) => Math.floor(s.gameHours / 24) * 24);
  const [target, setTarget] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const cur = stockOf(me), max = full(me);
  const known = knows(me, 'cyber');
  const last = useWarfare.getState().cyberAt[me];
  const wait = last === undefined ? 0 : Math.max(0, Math.ceil(CYBER.cooldownDays - (hours - last) / 24));
  const fields = Object.values(useWarfare.getState().mines).filter((m) => m.nation === me && m.strength > 0);
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const owner = target !== null ? controllerOf(target) : null;
  const odds = owner && knows(owner, 'cyber') ? CYBER.defendedOdds : CYBER.odds;
  const pick = () => {
    setMsg(''); setTarget(null);
    useUIStore.getState().setPick({ label: 'Click a province of another nation to black out', go: (pid) => {
      const o = controllerOf(pid);
      if (!o || o === me) return tell('Pick a province of another nation', '', 'HIGH');
      useUIStore.getState().setPick(null); setTarget(pid);
    } });
  };
  return (
    <div className="space-y-1.5 text-th-row" data-testid="weapons">
      {(Object.keys(LABEL) as (keyof Stock)[]).map((k) => (
        <div key={k} title={`Opened the campaign with ${max[k].toLocaleString()}; ${Math.round(STOCKS.monthly * 100)}% of that is built back every four turns`}>
          <div className="flex justify-between"><span>{LABEL[k]}</span><span className="font-mono tabular-nums">{cur[k].toLocaleString()} of {max[k].toLocaleString()}</span></div>
          <Bar value={max[k] ? cur[k] / max[k] : 0} color="var(--th-action)" height={3} />
        </div>
      ))}
      <div className="border-t border-th-hair pt-1.5">
        <div className="flex items-center justify-between gap-2">
          <span>Cyber attack <span className="text-th-muted">{known ? `· works ${Math.round(CYBER.odds * 100)}% of the time` : '· needs research: Cyber warfare'}</span></span>
          <Button disabled={!known || wait > 0} title={wait > 0 ? `Our access takes ${turnWord(wait)} more to rebuild` : 'Black out a foreign province\'s grid'} onClick={pick}>{wait > 0 ? turnWord(wait) : 'Choose target'}</Button>
        </div>
        {target !== null && (
          <div className="mt-1 border border-th-ink bg-th-header p-1.5 text-th-label">
            <p><b>{name(target)}</b>: odds {Math.round(odds * 100)}%{owner && knows(owner, 'cyber') ? ' (they defend their networks)' : ''}. If it works the grid is dark for {turnWord(CYBER.days)}. {Math.round(CYBER.traced * 100)}% it is traced to us and relations sour. No money cost; our access takes {turnWord(CYBER.cooldownDays)} to rebuild.</p>
            <div className="mt-1 flex gap-1">
              <Button kind="danger" onClick={() => { const r = cyberAttack(target, me); if (r.ok) { setTarget(null); setMsg(r.worked ? 'The grid is dark.' : 'The attack failed.'); } else setMsg(r.reason ?? 'Not possible'); }}>Confirm</Button>
              <Button onClick={() => setTarget(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </div>
      <div className="border-t border-th-hair pt-1.5 text-th-label text-th-muted">
        Sea mines: {fields.length ? `${fields.length} field${fields.length > 1 ? 's' : ''} of ours` : 'none laid'}. A submarine, frigate or destroyer at sea lays one from its own card; an enemy ship inside loses {Math.round(SEA_MINES.damage * 100)}% a day.
      </div>
      {msg && <p role="status" className="text-th-label">{msg}</p>}
    </div>
  );
}
