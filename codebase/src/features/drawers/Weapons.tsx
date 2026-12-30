/** Missile stocks, cyber attack and sea mines on the Army drawer: every button shows its price, odds or stock, and asks before it spends
 *  (store/warfare, config/warfare). */
import { purposeOf } from '@/config/purpose';
import { pathShot } from '@/features/hud/PathCard';
import { openTopic } from '@/store/askOrder';
import { openMarket } from '@/store/marketOpen';
import { Shot } from '@/features/living/Shot';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button } from '@/ui/kit';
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
    <div className="arms-page" data-testid="weapons">
      <section><header className="flex items-center gap-2 pb-3"><h2 className="flex-1 !m-0">In store</h2><Button data-noorder onClick={() => openMarket('sale')}>Arms market</Button><Button data-noorder onClick={() => openTopic('army.paths')}>How to get a weapon</Button></header><div className="arms-cards">
        {([...kinds, 'interceptor'] as (MissileId | 'interceptor')[]).map((k) => { const d = k === 'interceptor' ? 'INTERCEPTOR' : k; return (
          <article key={k}><Shot src={pathShot(d)} className="shot" /><div><h3>{k === 'interceptor' ? 'Interceptors' : MISSILES[k].short}</h3><b>{cur[k].toLocaleString('en-US')}</b><p>{k === 'interceptor' ? 'Fired by themselves at what comes in. Built back a little every four turns.' : `${purposeOf(k)} Reaches ${MISSILES[k].reach} provinces.`}</p></div></article>); })}
      </div>{!kinds.length && <p>We have no missiles. A missile factory makes them, or the arms market sells them.</p>}
      </section>
      <aside>
        <h2>Cyber attack</h2>
        <p>{known ? `It cuts a province's power for ${turnWord(CYBER.days)}${hasCommand(me) ? ', or wrecks its factories' : '. A cyber command makes it likelier and reaches into factories'}. It works ${Math.round((CYBER.odds + (hasCommand(me) ? CYBER.command.adds : 0)) * 100)}% of the time against an open network.` : 'It cuts the power of a province abroad. First we need the research: Cyber warfare.'}</p>
        <Button icon="hacking" disabled={!known || wait > 0} title={wait > 0 ? `Our access takes ${turnWord(wait)} more to rebuild` : !known ? 'Needs research: Cyber warfare' : 'Black out a foreign province\'s grid'} onClick={pick}>{wait > 0 ? turnWord(wait) : 'Choose target'}</Button>
        {target !== null && (
          <div className="border-b border-th-hair py-3">
            <p><b>{name(target)}</b>: odds {Math.round(odds * 100)}%{owner && knows(owner, 'cyber') ? ' (they defend their networks)' : ''}. {Math.round(CYBER.traced * 100)}% it is traced to us and relations sour. No money cost; our access takes {turnWord(CYBER.cooldownDays)} to rebuild.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button kind="danger" onClick={() => attack('grid')}>Confirm: the grid</Button>
              {works > 0 && <Button kind="danger" onClick={() => attack('works')}>{works === 1 ? 'The factory there' : `The ${works} factories there`}</Button>}
              <Button onClick={() => setTarget(null)}>Cancel</Button>
            </div>
          </div>
        )}
        <h2>Sea mines</h2>
        <p>{fields.length ? `${fields.length} field${fields.length > 1 ? 's' : ''} of ours lie${fields.length > 1 ? '' : 's'} at sea.` : 'None laid.'} A submarine, frigate or destroyer lays them from its own card. An enemy ship inside loses {Math.round((1 - (1 - SEA_MINES.damage) ** 7) * 100)}% of its strength each turn it stays.</p>
        {msg && <p role="status"><b>{msg}</b></p>}
      </aside>
    </div>
  );
}
