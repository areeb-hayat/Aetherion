/** Sanctions on chosen goods: what each would take from both sides, before anything is done (slice S8; the looks are S13's). */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { useState } from 'react';
import { SECTOR_ORDER, type Sector } from '@/config/tradeRules';
import { aimSanctions, aimView, shareWord } from '@/store/tradeActs';
import { playerActor } from '@/store/diplomacyStore';
import { sanctionedSectors, useTradeState } from '@/store/tradeState';
import { Button } from '@/ui/kit';

const AIM_ICON: Record<Sector, PaintedName> = { ENERGY: 'OIL', FOOD: 'FOOD', METALS: 'METAL', RARE: 'RARE', GOODS: 'machines', MONEY: 'money' };
export function SanctionAims({ target, onDone }: { target: string; onDone: (msg: string | null) => void }) {
  useTradeState((s) => s.rev);
  const me = playerActor();
  const [want, setWant] = useState<Sector[]>(() => (me ? [...sanctionedSectors(me, target)] : []));
  if (!me || me === target) return null;
  const v = aimView(target, want);
  return (
    <div data-testid="sanction-aims" className="flex flex-col gap-1 border-th border-th-hair p-2">
            {v.sectors.map((s) => (
        <label key={s.id} className="flex min-h-8 items-center gap-2 text-th-row">
          <input type="checkbox" checked={want.includes(s.id)} onChange={(e) => setWant(SECTOR_ORDER.filter((x) => (x === s.id ? e.target.checked : want.includes(x))))} />
          <Painted name={AIM_ICON[s.id]} size={24} />
          <span className="min-w-0 flex-1">{s.label}{s.on ? ' (now)' : ''}
            <span className="block text-th-label text-th-muted">{s.id === 'MONEY' ? 'loans and holdings' : `they lose ${shareWord(s.them)}, we ${shareWord(s.us)}`}</span>
          </span>
        </label>
      ))}
      <p className="text-th-label">{v.block ?? v.says}</p>
      <Button className="min-h-9" disabled={!!v.block} onClick={() => { const r = aimSanctions(target, want); onDone(r.ok ? null : r.reason); }}>{want.length ? 'Set these sanctions' : 'Lift our sanctions'}</Button>
    </div>
  );
}
