/** Top bar: who we are, the date and speed, and four figures that each open their drawer. */
import { useEffect, type ReactNode } from 'react';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useEconomyStore } from '@/store/economyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useUIStore, type DrawerId } from '@/store/uiStore';
import { setSimSpeed } from '@/engine/engineSingleton';
import { populationNow } from '@/sim/nationLedger';
import { forcesOf } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { legitimacyOf } from '@/sim/regime';
import { compact, gameDate, money, signedMoney } from '@/lib/format';
import { Flag } from '@/ui/Flag';
import { Panel, Tooltip, useSections } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/icons';
import { usePrestige, prestigeOf } from '@/store/prestige';
import { openChip } from '@/features/popover/Popovers';
import { useTurns, endTurn } from '@/store/turns';
import { ResourceRow } from './ResourceRow';
import { AdvisorLine } from '@/features/drawers/govern';
import { nextTurnMoney } from '@/store/turnAccount';

/** A figure opens its drawer at the section that explains it. */
function open(to: DrawerId, section: string) {
  const chip = ({ 'nation.budget': 'Treasury', 'nation.living': 'People', 'army.strength': 'Troops', 'nation.government': 'Stability' } as const)[section as 'nation.budget'];
  if (chip) return openChip(chip); // one focused panel, not the long accordion
  useSections.setState((s) => ({ open: { ...s.open, [section]: true } }));
  if (useUIStore.getState().drawer !== to) useUIStore.getState().openDrawer(to);
}

function Resource({ icon, label, value, sub, tone = 'text-th-muted', tip, to, section }: {
  icon: IconName; label: string; value: string; sub?: string; tone?: string; tip: ReactNode; to: DrawerId; section: string;
}) {
  return (
    <Tooltip tip={tip}>
      <button onClick={() => open(to, section)} className="flex min-h-9 items-center gap-1.5 px-1.5 hover:bg-th-header">
        <Icon name={icon} size={18} />
        <span className="flex min-w-[4.5rem] flex-col items-start leading-tight">
          <span className="text-th-micro uppercase tracking-wide text-th-muted">{label}</span>
          <span className="font-mono text-th-row font-semibold tabular-nums">{value}{sub && <span className={`ml-1 text-th-micro font-normal ${tone}`}>{sub}</span>}</span>
        </span>
      </button>
    </Tooltip>
  );
}

export function TopBar() {
  const speed = useSimStore((s) => s.speed);
  const { running, turn } = useTurns();
  const plog = usePrestige((s) => s.log);
  const prestige = usePrestige((s) => s.points) ?? 0;
  const meNow = useSessionStore((s) => s.playerNation);
  useEffect(() => { prestigeOf(); }, [meNow, prestige]);
  // turns: the clock is stopped unless a turn is running
  useEffect(() => { if (!running && speed !== 0) setSimSpeed(0); }, [running, speed]);
  const gameHours = useSimStore((s) => s.gameHours);
  const treasury = useSimStore((s) => s.treasury);
  useEconomyStore((s) => s.ledger);
  const financing = useEconomyStore((s) => s.financing);
  const me = useSessionStore((s) => s.playerNation);
  const nation = useWorldStore((s) => (me ? s.nations.get(me) : undefined));
  useRegimeStore((s) => s.rev);
  if (!me || !nation) return null;
  const next = nextTurnMoney(), perTurn = next.total;
  // reserves burning is the alarm; a deficit covered by bonds is only debt
  const tone = financing?.mode === 'reserves' ? 'text-th-war' : financing?.mode === 'bonds' ? 'text-th-muted' : perTurn >= 0 ? 'text-th-good' : 'text-th-war';
  return (
    <div data-hud data-hud-name="top bar" className="pointer-events-auto">
      <Panel>
        <div className="flex flex-nowrap items-center gap-2 whitespace-nowrap px-2 py-1">
          <button onClick={() => useUIStore.getState().openDrawer('nation')} className="flex min-h-9 items-center gap-2 px-1 text-th-title font-semibold hover:bg-th-header">
            <Flag iso2={nation.flag} className="h-4" />
            <span className="w-36 truncate text-left">{nation.name}</span>
          </button>
          <span className="w-24 text-center font-mono text-th-row tabular-nums">{gameDate(gameHours)}</span>
          <span className="flex items-center gap-1" data-testid="turn-controls">
            <button onClick={() => endTurn()} disabled={running} title="End turn (Space or Enter): one turn is one week"
              className="flex h-9 items-center gap-1.5 border-th border-th-ink bg-th-action px-3 text-th-row font-bold text-th-onAction disabled:opacity-60">
              <Icon name="play" size={14} />{running ? 'Running…' : `End turn ${turn}`}
            </button>
          </span>
          <Resource icon="money" label="Treasury" value={money(treasury)} sub={next.lines.length ? `${signedMoney(perTurn)}/turn` : undefined} tone={tone} tip={<span className="block w-56"><b className="block">What next turn should bring</b>{next.lines.map((l) => <span key={l.label} className="flex justify-between gap-2"><span className="text-th-muted">{l.label}</span><span className="font-mono">{signedMoney(l.amount)}</span></span>)}{financing?.mode === 'bonds' && <span className="block text-th-muted">The gap is borrowed, so debt grows.</span>}</span>} to="nation" section="nation.budget" />
          <Resource icon="people" label="People" value={compact(populationNow(me))} tip="People living in our country" to="nation" section="nation.living" />
          <Resource icon="shield" label="Troops" value={compact(forcesOf(me, yearsElapsed(gameHours)).personnel)} tip="Soldiers in service" to="army" section="army.strength" />
          <Resource icon="nation" label="Prestige" value={`${Math.round(prestige)}`} tone="text-th-muted" tip={`Prestige: standing before the world. Wars, lobbying and pretexts cost it; wins, treaties and a growing economy earn it.${plog.length ? ` Latest: ${plog.slice(0, 3).map((e) => `${e.delta > 0 ? '+' : ''}${e.delta} ${e.why}`).join('; ')}.` : ''}`} to="nation" section="nation.living" />
          <Resource icon="stability" label="Stability" value={`${Math.round(legitimacyOf(useRegimeStore.getState().factsFor(me, gameHours)))}`} tip="Stability: how accepted the government is, out of 100" to="nation" section="nation.government" />
        </div>
        <ResourceRow />
        <AdvisorLine />
      </Panel>
    </div>
  );
}
