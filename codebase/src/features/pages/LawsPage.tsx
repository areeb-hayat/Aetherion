/** Taxes and laws on one page (docs/SPEC_DOMINATION.md 11.2): slide them as often as you like and see what it would do; nothing happens until Apply, once for all of them. */
import { useMemo, useState } from 'react';
import { DIALS, POLICY, POLICY_IDS, type PolicyId, type PolicyLevels } from '@/config/policy';
import { compact, pct, signedMoney } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { homePolitics } from '@/sim/homeChannel';
import { describeDial, levelName } from '@/sim/policy';
import { lawsView } from '@/store/lawsAhead';
import { usePolicyStore } from '@/store/policyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

const ICON: Record<PolicyId, PaintedName> = { TAX: 'pay', SUBSIDIES: 'p_health', RATIONING: 'FOOD', CONSCRIPTION: 'recruit', LIBERTIES: 'support' };
const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** The sliders, what they would change, and the one button. `only`: a part of them, for the money page. */
export function Laws({ me, only = POLICY_IDS }: { me: string; only?: readonly PolicyId[] }) {
  const rev = usePolicyStore((s) => s.rev), wish = usePolicyStore((s) => s.wish), day = useSimStore((s) => Math.floor(s.gameHours / 24)), regime = useRegimeStore((s) => s.rev), now = usePolicyStore.getState().levelsOf(me), going: PolicyLevels = { ...now, ...wish };
  const [moved, setMoved] = useState<Partial<PolicyLevels>>({}), [msg, setMsg] = useState(''), to: PolicyLevels = { ...going, ...moved }, changed = POLICY_IDS.filter((k) => !same(to[k], going[k]));
  const key = POLICY_IDS.map((k) => to[k]).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const before = useMemo(() => lawsView(me, now), [me, rev, day, regime]), after = useMemo(() => lawsView(me, to), [me, key, rev, day, regime]);
  if (!before || !after) return null;
  const turns = Math.max(0, ...POLICY_IDS.map((k) => Math.ceil(Math.abs(to[k] - now[k]) / POLICY.perTurn - 1e-9)));
  const rows: [PaintedName, string, string, string, number][] = [
    ['money', 'Money, a turn', '', signedMoney(after.money - before.money), after.money - before.money],
    ['support', 'Support at home', String(Math.round(before.support)), String(Math.round(after.support)), after.support - before.support],
    ['protest', 'Unrest', String(Math.round(before.unrest)), String(Math.round(after.unrest)), before.unrest - after.unrest],
    ['growth', 'What the country makes', '', `${after.output >= 1 ? '+' : '−'}${Math.abs((after.output - 1) * 100).toFixed(1)}%`, after.output - 1],
    ['soldiers', 'Soldiers', compact(before.soldiers), compact(after.soldiers), (after.soldiers - before.soldiers) / Math.max(1, before.soldiers)],
  ];
  const apply = () => { order('Changed the laws', () => { const r = usePolicyStore.getState().plan(moved); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); if (r.ok) setMoved({}); }); };
  return (
    <div className="laws" data-testid="laws">
      <div className="laws-list">
        {only.map((k) => {
          const d = DIALS[k], lock = homePolitics().lock(me, k), says = describeDial(k), span = d.max - d.min;
          return (
            <section key={k} className="law" data-law={k}>
              <header><Painted name={ICON[k]} size={32} /><div><b>{d.label}</b><small>{d.about}</small></div><strong>{k === 'TAX' ? pct(after.taxShare, 1) : levelName(k, to[k])}</strong></header>
              <div className="law-slide">
                <span aria-hidden className="law-now" style={{ left: `calc(8px + (100% - 16px) * ${(now[k] - d.min) / span})` }} title="Today" />
                <input type="range" className="th-slider" aria-label={d.label} disabled={!!lock} min={d.min} max={d.max} step={0.25} value={to[k]} onChange={(e) => { setMsg(''); setMoved((m) => ({ ...m, [k]: Number(e.target.value) })); }} />
              </div>
              <footer><span>{d.lowName}</span><span className={lock ? 'text-th-war' : ''}>{lock ?? (k === 'TAX' ? 'of all we make goes to the state' : to[k] > now[k] ? [says.buys && `For: ${says.buys}`, says.costs && `Against: ${says.costs}`].filter(Boolean).join('. ') : same(to[k], now[k]) ? '' : 'The other way round: what it cost comes back')}</span><span>{d.highName}</span></footer>
            </section>
          );
        })}
      </div>
      <aside className="laws-sum" data-testid="laws-sum">
        <h2>{changed.length || turns ? 'What it brings' : 'As things stand'}</h2>
        <ul className="raise-list">
          {rows.map(([icon, label, a, b, good]) => { const moves = a ? a !== b : Math.abs(good) > 1e-6 && !/^[+−±]?\$?0(\.0)?%?$/.test(b); return <li key={label}><span className="flex items-center gap-2"><Painted name={icon} size={24} />{label}</span><b className={!moves ? '' : good > 0 ? 'text-th-good' : 'text-th-war'}>{a ? (moves ? `${a} → ${b}` : a) : moves ? b : 'as now'}</b></li>; })}
        </ul>
        <p className="raise-says">{turns ? `It takes ${turnsText(turns)} until all of it is felt.` : 'Slide a law to see what it would do. Nothing happens until you apply it.'}</p>
        <button data-testid="laws-apply" type="button" className="page-go" disabled={!changed.length} onClick={apply}>Apply</button>
        {changed.length > 0 && <button data-plain data-noorder type="button" className="page-two" onClick={() => { setMoved({}); setMsg(''); }}>Put them back</button>}
        {msg && <p role="alert" className="text-th-war">{msg}</p>}
      </aside>
    </div>
  );
}
