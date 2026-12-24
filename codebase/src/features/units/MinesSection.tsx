/** A submarine, frigate or destroyer at sea can lay a minefield in its cell: it shows what the field does and asks first (store/warfare). */
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Section } from '@/ui/kit';
import { laySeaMines, useWarfare } from '@/store/warfare';
import { useWorldStore } from '@/store/worldStore';
import { SEA_MINES } from '@/config/warfare';
import { tell } from './orderMove';
import type { Unit } from '@/sim/units';

export function MinesSection({ unit: u }: { unit: Unit }) {
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState('');
  const field = useWarfare((s) => s.mines[u.location]);
  if (!SEA_MINES.layers.includes(u.type) || !useWorldStore.getState().provinces.get(u.location)?.isSea) return null;
  const ours = field && field.strength > 0;
  return (
    <Section id="unit.mines" picture="mines" title="Mines" summary={ours ? `${Math.round(field.strength * 100)}%` : 'none here'}>
      <Button className="w-full" onClick={() => { setMsg(''); setAsking(!asking); }}>Lay mines here</Button>
      {asking && (
        <div className="mt-1 border-b border-th-hair py-3 text-th-label">
          <p>No money cost. An enemy ship inside the field loses {Math.round((1 - (1 - SEA_MINES.damage) ** 7) * 100)}% a turn; the field silts up by {((1 - (1 - SEA_MINES.decay) ** 7) * 100).toFixed(1)}% a turn (about {turnWord(1 / SEA_MINES.decay)}) and an enemy frigate in the cell sweeps {Math.round((1 - (1 - SEA_MINES.sweep) ** 7) * 100)}% a turn. Our own ships are not hurt. The ship stays at sea while it lays.</p>
          <div className="mt-1 flex gap-1">
            <Button kind="danger" onClick={() => { const r = laySeaMines(u.id); if (r.ok) { tell('Minefield laid', 'The field starts at full strength.'); setAsking(false); } else setMsg(r.reason ?? 'Not possible'); }}>Confirm</Button>
            <Button onClick={() => setAsking(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {msg && <p role="alert" className="text-th-label text-th-war">{msg}</p>}
    </Section>
  );
}
