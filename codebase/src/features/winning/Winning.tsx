/** Domination (docs/SPEC_DOMINATION.md 15): how much of the world's land and people we and the other powers hold. Half of both wins. */
import { GAME } from '@/config/victories';
import { turnsText } from '@/lib/turnText';
import { EVENTS } from '@/config/worldEvents';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { showNation } from '@/store/askOrder';
import { useSimStore } from '@/store/simStore';
import { share, table, useVictories, type Standing } from '@/store/victories';
import { running, useWorldEvents } from '@/store/worldEvents';
import { useWorldStore } from '@/store/worldStore';

export const nameOf = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? '';
export const FlagOf = ({ n, className = 'h-4' }: { n: string; className?: string }) => <Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} className={className} />;

const Bar = ({ v, need, us, what }: { v: number; need: number; us: boolean; what: string }) => (
  <span className="flex items-center gap-2">
    <span className="w-12 shrink-0 text-th-label text-th-muted">{what}</span>
    <span className="relative h-3 min-w-0 flex-1 border border-th-line bg-th-header"><span className={`absolute inset-y-0 left-0 transition-all duration-th ${us ? 'bg-th-good' : v >= need * 0.6 ? 'bg-th-war' : 'bg-th-muted'}`} style={{ width: `${Math.max(1, Math.min(100, (v / need) * 100))}%` }} /></span>
    <b className="w-11 shrink-0 text-right text-th-label tabular-nums">{share(v)}</b>
  </span>
);
export function Lane({ s }: { s: Standing }) {
  return (
    <button data-noorder data-plain onClick={() => !s.us && showNation(s.nation)} title={`${s.us ? 'We' : nameOf(s.nation)}: ${s.stands}`} className="flex w-full items-center gap-3 border-b border-th-hair py-2 text-left last:border-b-0">
      <FlagOf n={s.nation} className="h-6" />
      <span className="min-w-0 flex-1 space-y-1"><b className="block truncate text-th-row">{s.us ? 'We' : nameOf(s.nation)}</b><Bar what="Land" v={s.land} need={GAME.land} us={s.us} /><Bar what="People" v={s.people} need={GAME.people} us={s.us} /></span>
    </button>
  );
}
/** The great events of the world that go on now. */
export function EventsNow() {
  const h = useSimStore((s) => Math.floor(s.gameHours / 24) * 24); useWorldEvents((s) => s.past);
  return <>{running(h).map((e) => (
    <button key={e.id} data-noorder data-plain onClick={() => useWorldEvents.setState({ card: { event: e.id } })} className="flex w-full items-center gap-2 border-t border-th-hair py-2 text-left">
      <Painted name={EVENTS[e.id].icon} size={24} /><b className="min-w-0 flex-1 text-th-row">{EVENTS[e.id].label}</b><span className="text-th-label text-th-muted">{turnsText(Math.max(1, Math.ceil((e.until - h) / 168)))} more</span>
    </button>))}</>;
}
export function Winning() {
  const s = useVictories();
  if (!s.start) return <p className="text-th-row text-th-muted">The count begins with our first turn.</p>;
  return (
    <div data-testid="winning" className="space-y-1">
      <p className="text-th-row font-semibold">Whoever holds half the world wins</p>
      <p className="pb-1 text-th-label text-th-muted">Half of the land and half of the people. Vassals count in full, land taken in a war that is not over counts half.</p>
      {table().map((r) => <Lane key={r.nation} s={r} />)}
      <EventsNow />
    </div>
  );
}
