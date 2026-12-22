/** What can this unit attack from where it stands, and how would it go? One button per option, coloured by the odds;
 *  a click shows the forecast and asks to confirm before anything is launched (store/attackOptions, P-067). */
import { useState } from 'react';
import { helpLevel } from '@/config/difficulty';
import { Button, Section } from '@/ui/kit';
import { attackOptions, launchOption, type AttackOption } from '@/store/attackOptions';
import { useUnitStore } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { tell } from './orderMove';
import type { Unit } from '@/sim/units';

export const ODDS_WORD = { strong: 'good odds', fair: 'even odds', thin: 'poor odds', hopeless: 'hopeless' } as const;
export const ODDS_CLASS = { strong: 'text-green-800', fair: 'text-amber-800', thin: 'text-th-war', hopeless: 'text-th-war font-bold' } as const;

export function AttackSection({ unit: u }: { unit: Unit }) {
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useUnitStore((s) => s.rev);
  const [asking, setAsking] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const options = attackOptions(u.id);
  if (!options.length) return null;
  const key = (o: AttackOption) => `${o.kind}:${o.target}`;
  return (
    <Section id="unit.attack" title="Attack" icon="war" summary={String(options.length)}>
      {options.slice(0, 8).map((o) => (
        <div key={key(o)} className="mb-1">
          <Button className="w-full text-left" disabled={!o.ok} title={o.reason} onClick={() => { setMsg(''); setAsking(asking === key(o) ? null : key(o)); }}>
            <span className="font-semibold">{o.label}</span> {o.targetName}
            {o.odds && helpLevel() !== 'thin' && <span className={`ml-1 ${ODDS_CLASS[o.odds]}`}>· {ODDS_WORD[o.odds]}</span>}
          </Button>
          {asking === key(o) && (
            <div className="mt-0.5 border border-th-ink bg-th-header p-1.5 text-th-label">
              <p>{o.says}</p>
              <div className="mt-1 flex gap-1">
                <Button kind="danger" onClick={() => { const r = launchOption(u, o); if (r.ok) { tell(`${o.label}: ${o.targetName}`, o.says); setAsking(null); } else setMsg(r.reason ?? 'Not possible'); }}>Confirm</Button>
                <Button onClick={() => setAsking(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </div>
      ))}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </Section>
  );
}
