/** Who is winning (docs/SPEC_SHIP.md 10): five victories, we and the best three others in each, with how far each has come. */
import { useState } from 'react';
import { VICTORIES, VICTORY_IDS, type VictoryId } from '@/config/victories';
import { turnsText } from '@/lib/turnText';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { showNation } from '@/store/askOrder';
import { closest, table, turnsToEnd, useVictories, type Standing } from '@/store/victories';
import { useWorldStore } from '@/store/worldStore';
import { AgeStrip } from './Ages';

export const nameOf = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? '';
export const FlagOf = ({ n, className = 'h-4' }: { n: string; className?: string }) => <Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} className={className} />;

export function Lane({ s }: { s: Standing }) {
  const w = Math.max(1.5, s.progress * 100);
  return (
    <button data-noorder data-plain onClick={() => !s.us && showNation(s.nation)} title={`${s.us ? 'We' : nameOf(s.nation)}: ${s.stands}`} className="flex w-full items-center gap-2 py-1 text-left">
      <FlagOf n={s.nation} />
      <span className="relative h-3 min-w-0 flex-1 rounded-full bg-th-hair" role="img" aria-label={`${s.us ? 'We' : nameOf(s.nation)}: ${Math.round(s.progress * 100)} of 100`}>
        <span className={`absolute inset-y-0 left-0 rounded-full transition-all duration-th ${s.us ? 'bg-th-good' : s.progress >= 0.8 ? 'bg-th-war' : 'bg-th-muted'}`} style={{ width: `${w}%` }} />
      </span>
      <b className="w-9 shrink-0 text-right text-th-label tabular-nums">{Math.round(s.progress * 100)}%</b>
    </button>
  );
}
export function Winning() {
  const s = useVictories(), [open, setOpen] = useState<VictoryId | null>(null);
  if (!s.start) return <p className="text-th-row text-th-muted">The count begins with our first turn.</p>;
  const us = table('conquest').find((x) => x.us)?.nation, best = us ? closest(us).v : null;
  return (
    <div data-testid="winning" className="space-y-1">
      <AgeStrip />
      <p className="mb-2 flex items-baseline justify-between text-th-row font-semibold"><span>Five ways to win</span><span className="text-th-label text-th-muted">The end year is {turnsText(turnsToEnd())} away</span></p>
      {VICTORY_IDS.map((v) => {
        const rows = table(v), mine = rows.find((r) => r.us), V = VICTORIES[v], on = (open ?? best) === v;
        return (
          <section key={v} data-testid={`victory-${v}`} className="border-t border-th-hair py-2">
            <button data-noorder data-plain aria-expanded={on} onClick={() => setOpen(v)} className="flex min-h-9 w-full items-center gap-3 text-left">
              <Painted name={V.icon} size={32} />
              <span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{V.label}</b><span className="block text-th-label text-th-muted">{mine?.stands}</span></span>
              {!on && rows.some((r) => !r.us && r.progress >= 0.01) && <span className="flex shrink-0 items-center gap-1">{rows.filter((r) => !r.us).slice(0, 1).map((r) => <FlagOf key={r.nation} n={r.nation} />)}<b className="text-th-label tabular-nums">{Math.round((rows.find((r) => !r.us)?.progress ?? 0) * 100)}%</b></span>}
            </button>
            {on ? <div className="mt-1">{rows.map((r) => <Lane key={r.nation} s={r} />)}<p className="mt-1 text-th-label text-th-muted">{V.how}</p></div> : mine && <span className="mt-1 block h-1 rounded-full bg-th-hair"><span className="block h-full rounded-full bg-th-good" style={{ width: `${mine.progress * 100}%` }} /></span>}
          </section>
        );
      })}
    </div>
  );
}
