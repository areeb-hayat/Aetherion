/** Raising air defence or bunkers to the next level: the button, and what is under way. */
import { Cure } from '@/ui/Cure';
import { Button, Meter } from '@/ui/kit';
import { raiseOf, upgrade, type DevelopmentView } from '@/store/buildings';
import { order } from '@/store/undo';
import { Paused } from '@/features/money/Money';
import { afterSays, priceEach, priceSays } from '@/store/works';
import { turnWord } from '@/lib/turnText';
import { money } from '@/lib/format';
import { BUNKER, lineOf } from '@/config/levels';

export function Raise({ d, place, onSay }: { d: DevelopmentView; place: string; onSay: (why: string) => void }) {
  if (!d.level) return null;
  if (d.raising) return <div className="mt-1 text-th-label">Being raised to {d.raising.name.toLowerCase()}, {turnWord(d.raising.daysLeft)} left <Meter value={d.raising.progress} /><Paused id={`up:${d.id}`} /></div>;
  const r = d.state === 'intact' ? raiseOf(d.id) : null;
  if (!r) return d.state === 'intact' ? <p className="mt-1 text-th-label text-th-muted">As high as it goes.</p> : null;
  const p = priceEach(r.cost, {}, r.days);
  return (
    <div className="mt-1">
      <Button className="w-full" disabled={!!r.reason} title={r.reason ?? `${r.says} ${priceSays(p)} ${afterSays(p)}`} onClick={() => { const x = order(`Raise ${d.kind.toLowerCase()} in ${place}`, () => upgrade(d.id)); onSay(x.ok ? '' : x.reason ?? 'Not possible'); }}>
        Raise to {r.name.toLowerCase()}: {money(p.money)} a turn, {turnWord(r.days)}
      </Button>
      {r.reason && <div className="mt-1 flex flex-wrap items-center gap-2"><span className="text-th-label text-th-muted">{r.reason}</span><Cure why={r.reason} at={{ pid: d.pid }} /></div>}
    </div>
  );
}

/** What bunkers of this level do for whoever stands there, in words; nothing for the other kinds. */
export function BunkerWords({ d }: { d: DevelopmentView }) {
  if (!d.level || lineOf(d.code ?? '')?.id !== 'bunkers' || d.state !== 'intact') return null;
  const b = BUNKER.levels[d.level - 1];
  return <p className="mt-1 text-th-label" data-testid="bunker-words">Our brigades here lose {Math.round(b.saves * 100)}% less to strikes and shells. The province holds {Math.round(b.fort * 25)}% better.</p>;
}
