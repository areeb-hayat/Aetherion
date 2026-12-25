/** Drag the tax: what it would change next turn is said before it is set, and who would like it. A law like the others (store/policyStore): once set it stands for a while. */
import { useEffect, useState } from 'react';
import { DIALS } from '@/config/policy';
import { signedMoney } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { governmentFor } from '@/sim/economy';
import { describeDial, effectsOf, levelName } from '@/sim/policy';
import { familyOf } from '@/sim/regime';
import { playerActor } from '@/store/diplomacyStore';
import { usePolicyStore } from '@/store/policyStore';
import { useSimStore } from '@/store/simStore';
import { Button, Slider } from '@/ui/kit';

export function TaxDial({ tax }: { tax: number }) {
  const me = playerActor() ?? '', levels = usePolicyStore((s) => s.levelsOf(me)), day = useSimStore((s) => Math.floor(s.gameHours / 24)), now = levels.TAX, [to, setTo] = useState(now), [said, setSaid] = useState('');
  useEffect(() => { setTo(now); }, [now]);
  const family = familyOf(governmentFor(me)), change = tax * (effectsOf({ ...levels, TAX: to }, family).taxMult / effectsOf(levels, family).taxMult - 1) / 52, wait = usePolicyStore.getState().cooldownLeft(me, 'TAX', day * 24), says = describeDial('TAX');
  return (
    <div className="mt-4 border-t border-th-hair pt-3" data-testid="tax-dial">
      <p className="flex items-baseline justify-between text-th-row"><b>Taxes: {levelName('TAX', to).toLowerCase()}</b><b className={change > 0 ? 'text-th-good' : change < 0 ? 'text-th-war' : 'text-th-muted'}>{Math.abs(change) < 1 ? 'as now' : `${signedMoney(change)} a turn`}</b></p>
      <Slider value={to} min={DIALS.TAX.min} max={DIALS.TAX.max} step={1} show={(v) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0')} onChange={(v) => { setTo(v); setSaid(''); }} />
      <p className="text-th-label text-th-muted">{to > now ? `Costs us: ${says.costs}.` : to < now ? `Lower taxes please those who pay them.` : wait > 0 ? `The last change stands ${turnWord(wait)} more.` : 'Drag to see what a change would bring.'}</p>
      {to !== now && <Button kind="primary" className="mt-2 w-full" data-order={`Taxes: ${levelName('TAX', to).toLowerCase()}`} disabled={wait > 0} onClick={() => { const r = usePolicyStore.getState().setLevel('TAX', to); setSaid(r.ok ? '' : r.reason ?? 'Not possible now'); }}>{wait > 0 ? `Can change in ${turnWord(wait)}` : 'Set this tax'}</Button>}
      {said && <p role="status" className="mt-1 text-th-label text-th-war">{said}</p>}
    </div>
  );
}
