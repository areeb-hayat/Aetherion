/**
 * Top status bar: campaign date, speed controls, treasury and world counters.
 * One kit Panel across the top of the theatre.
 */
import { useSimStore } from '@/store/simStore';
import { Wordmark } from '@/ui/Logo';
import { useWorldStore } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { setSimSpeed } from '@/engine/engineSingleton';
import { gameDate, money, signedMoney } from '@/lib/format';
import { Panel, Button, Chip } from '@/ui/kit';
import type { SimSpeed } from '@/types';

const SPEEDS: { value: SimSpeed; label: string; title: string }[] = [
  { value: 0, label: '❙❙', title: 'Pause' },
  { value: 1, label: '▶', title: 'Speed 1' },
  { value: 2, label: '▶▶', title: 'Speed 2' },
  { value: 3, label: '▶▶▶', title: 'Speed 3' },
];

export function TopBar() {
  const speed = useSimStore((s) => s.speed);
  const gameHours = useSimStore((s) => s.gameHours);
  const treasury = useSimStore((s) => s.treasury);
  const balance = useEconomyStore((s) => s.ledger?.balance ?? 0);
  const financing = useEconomyStore((s) => s.financing);
  const nationCount = useWorldStore((s) => s.nations.size);
  const provinceCount = useWorldStore((s) => s.provinceCount);
  const monthly = balance / 12;

  // How the gap is funded colours the figure: teal surplus, brick when reserves burn.
  const fmode = financing?.mode;
  const balanceTone = fmode === 'reserves' ? 'text-th-war' : fmode === 'bonds' ? 'text-th-muted' : monthly >= 0 ? 'text-th-good' : 'text-th-war';
  const balanceTitle =
    fmode === 'bonds'
      ? 'Deficit rolled at market: bond issuance covers the gap, so debt grows instead of the treasury draining'
      : fmode === 'reserves'
        ? 'Locked out of bond markets: the deficit burns treasury reserves'
        : 'Net monthly balance (revenue − expenditure)';

  return (
    <div data-hud className="pointer-events-auto relative">
      <Panel>
        <div className="flex flex-nowrap items-center gap-4 whitespace-nowrap px-3 py-1.5 text-th-row">
          <Wordmark size={18} className="text-th-title" />
          <span className="flex items-center gap-2">
            <span className="font-mono tabular-nums">{gameDate(gameHours)}</span>
            {speed === 0 && <Chip tone="neutral">Paused</Chip>}
          </span>
          <span className="flex items-center gap-1">
            {SPEEDS.map((s) => (
              <Button key={s.value} kind={speed === s.value ? 'primary' : 'secondary'} onClick={() => setSimSpeed(s.value)} title={s.title} className="min-w-[32px] !px-1.5 !py-0.5 font-mono">
                {s.label}
              </Button>
            ))}
          </span>
          <span className="flex items-baseline gap-2">
            <span className="text-th-muted">Treasury</span>
            <span className="font-mono tabular-nums font-semibold">{money(treasury)}</span>
            {balance !== 0 && (
              <span className={`font-mono text-th-label tabular-nums ${balanceTone}`} title={balanceTitle}>
                {monthly >= 0 ? '▲' : '▼'} {signedMoney(monthly)}/mo
              </span>
            )}
          </span>
          <span className="hidden font-mono text-th-label tabular-nums text-th-muted xl:inline">
            {nationCount} nations · {provinceCount.toLocaleString()} provinces
          </span>
        </div>
      </Panel>
    </div>
  );
}
