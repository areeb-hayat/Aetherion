/** Our agents in a country: the ladder of what each level tells with what we have, what is paid, and the danger (docs/SPEC_CLEAR_PLAY.md 9d). */
import { useState } from 'react';
import { AGENTS } from '@/config/agents';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { agentBill, costOfLevel } from '@/store/agentCost';
import { dangerOf, dangerWords, dossier, knownAt, openLevel, paceParts, payFor, turnsUp } from '@/store/agents';
import { heldBy, levelOf, netOf, useAgents } from '@/store/agentState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { openTable } from '@/store/meeting';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Painted } from '@/ui/icons/Painted';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const ago = (n: number) => (n <= 0 ? 'seen this turn' : `${turnsText(n)} old`);

export function AgentsPanel({ them }: { them: string }) {
  useAgents((s) => s.nets); useAgents((s) => s.held); useSimStore((s) => Math.floor(s.gameHours / 168)); useDiplomacyStore((s) => s.rev);
  const me = playerActor() ?? '', [error, setError] = useState(''), level = levelOf(me, them), pay = netOf(me, them)?.pay ?? 0, up = turnsUp(me, them), p = dangerOf(me, them), told = openLevel(them), parts = paceParts(me, them), ours = heldBy(them, me), theirs = heldBy(me, them);
  const set = (n: number) => { const r = order(`Agents in ${nameOf(them)}: pay for level ${n}`, () => payFor(them, n)); setError(r.ok ? '' : r.reason ?? 'Not possible now'); };
  return (
    <div data-testid="agents" data-level={level} data-pay={pay} className="pt-2 text-th-row">
      <div className="flex items-center gap-3 border-b border-th-ink pb-3">
        <Painted name="spy" size={48} />
        <div className="min-w-0 flex-1">
          <b className="block text-th-title">Agents: level {level} of {AGENTS.most}</b>
          <span className="block text-th-label text-th-muted">{up !== null ? `Level ${level + 1} in ${turnsText(up)}` : pay < level ? 'It slips: we pay for less than we have' : pay === level && level > 0 ? 'It holds as it is' : 'Nobody of ours is there'}</span>
          <span className="block text-th-label" data-testid="danger">Danger of being caught: <b className={p > 0.02 ? 'text-th-war' : ''}>{dangerWords(p)}</b></span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="meet-small" aria-label="Pay for one level less" disabled={pay <= 0} onClick={() => set(pay - 1)}>−</button>
          <span className="text-center" style={{ minWidth: 124 }}><b className="block">We pay for level {pay}</b><span className="block text-th-label text-th-muted tabular-nums">{pay ? `${money(costOfLevel(them, pay))} a turn` : 'nothing'}</span></span>
          <button type="button" className="meet-small" aria-label="Pay for one level more" title={pay < AGENTS.most ? `${money(costOfLevel(them, pay + 1))} a turn, danger ${dangerWords(dangerOf(me, them, pay + 1))}` : undefined} disabled={pay >= AGENTS.most} onClick={() => set(pay + 1)}>+</button>
        </div>
      </div>
      {error && <p role="status" className="pt-2 text-th-war">{error}</p>}
      <p className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-th-label">{parts.map((x) => <span key={x.says}>{x.says} <b className={x.times >= 1 ? 'text-th-good' : 'text-th-war'}>{x.times >= 1 ? 'faster' : 'slower'}</b></span>)}</p>
      <ol className="know" data-testid="ladder">
        {dossier(them).map((x) => (
          <li key={x.level} data-state={x.state} data-at={x.level}>
            <b className="know-n">{x.level}</b>
            <div className="min-w-0 flex-1">
              {x.state === 'none' ? <span className="text-th-muted">{x.shows}</span> : x.lines.map((l) => <span key={l} className="block">{l}</span>)}
            </div>
            <small className="shrink-0 text-th-muted">{x.state === 'none' ? 'we do not know' : x.state === 'now' && x.level > level && x.level <= told ? 'they tell us' : ago(x.old)}</small>
          </li>
        ))}
      </ol>
      {pay > 0 && <p className="pt-2 text-th-label text-th-muted">All our agents cost {money(agentBill(me))} a turn. Hurrying them makes the danger greater.</p>}
      {(ours || theirs) && <div className="flex items-center gap-3 pt-2"><Painted name="cuffs" size={24} /><span className="flex-1">{ours ? 'They hold an agent of ours.' : 'We hold an agent of theirs.'}</span><button type="button" className="meet-small" onClick={() => openTable(them, { partner: them, turns: 1, give: theirs ? [{ kind: 'agent' }] : [], get: ours ? [{ kind: 'agent' }] : [] })}>Trade him</button></div>}
    </div>
  );
}

/** For the drawer: the level, and what it tells. */
export function KnownStrip({ them }: { them: string }) {
  useAgents((s) => s.nets); useSimStore((s) => Math.floor(s.gameHours / 168));
  const me = playerActor() ?? '', level = levelOf(me, them), pages = dossier(them).filter((x) => x.level > 1 && x.level !== 4 && x.state !== 'none');
  return (
    <div data-testid="known">
      <p className="flex items-center gap-2 border-b border-th-hair py-1 text-th-row"><Painted name="spy" size={20} /><span className="flex-1 text-th-muted">Our agents</span><b>level {level} of {AGENTS.most}</b></p>
      {pages.flatMap((x) => x.lines.slice(0, 2).map((l) => <p key={l} className="pt-1 text-th-label">{l}{x.old > 0 ? <span className="text-th-muted"> ({ago(x.old)})</span> : null}</p>))}
      {knownAt(them) < 2 && !pages.length && <p className="pt-1 text-th-label text-th-muted">We know only what everybody knows.</p>}
    </div>
  );
}
