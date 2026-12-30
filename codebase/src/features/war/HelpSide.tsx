/** On the page of a war that is not ours: help one side of it, in secret (docs/SPEC_DOMINATION.md 12.5). What it costs, what it does and how likely it comes out stand on the button. */
import { useState } from 'react';
import { HELP, PROXY, type HelpKind } from '@/config/proxy';
import { money } from '@/lib/format';
import { amountGoods } from '@/lib/amount';
import { stance } from '@/sim/diplomacy';
import { pairKey } from '@/sim/diplomacy';
import { sideOf } from '@/sim/war';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { helpCost, helpKnown, helpRisk, helpWhyNot, startHelp, stopHelp } from '@/store/proxy';
import { useProxy } from '@/store/proxyState';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';

const N = (id: string) => useWorldStore.getState().nations.get(id), KINDS = Object.keys(HELP) as HelpKind[];

export function HelpSide({ attacker, defender }: { attacker: string; defender: string }) {
  const us = playerActor() ?? '', pk = pairKey(attacker, defender), war = useDiplomacyStore((s) => s.wars[pk]), like = useDiplomacyStore.getState().opinionOf, [to, setTo] = useState(like(us, attacker) > like(us, defender) ? attacker : defender), [said, setSaid] = useState('');
  useProxy((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 168)); if (!war) return null;
  const known = helpKnown(pk), foe = to === attacker ? defender : attacker, inIt = !!sideOf(war, us);
  return (
    <section data-testid="help-side" className="help-side">
      <h2>{inIt ? 'Who helps whom' : 'Help one side in secret'}</h2>
      {!inIt && (<>
        <div className="help-pick" role="radiogroup" aria-label="Which side">{[attacker, defender].map((id) => <button key={id} type="button" role="radio" aria-checked={to === id} data-plain data-noorder onClick={() => { setTo(id); setSaid(''); }}><Flag iso2={N(id)?.flag ?? null} className="h-5" /><b>{N(id)?.name}</b><small>{stance(like(id, us)).label}</small></button>)}</div>
        <ul className="help-kinds">{KINDS.map((k) => {
          const on = known.find((h) => h.by === us && h.to === to && h.kind === k), why = on ? null : helpWhyNot(pk, to, k), c = helpCost(us, to, k), risk = helpRisk(k, foe);
          return (
            <li key={k} data-help={k} className={on ? 'is-on' : ''}>
              <Painted name={HELP[k].icon} size={32} />
              <div><b>{HELP[k].label}</b><p>{HELP[k].does}</p>
                <p className="help-facts"><span>{c.shells ? `${amountGoods('AMMO', c.shells)} a turn` : `${money(c.money)} a turn`}</span><span>{on?.known !== undefined ? 'Everybody knows' : `Comes out: 1 in ${Math.max(2, Math.round(1 / risk))} a turn`}</span></p>
                {on && <p className="help-facts"><span>{on.turns} {on.turns === 1 ? 'turn' : 'turns'} so far{on.spent > 0 ? `, ${money(on.spent)}` : ''}</span></p>}{why && <p className="text-th-war">{why}.</p>}</div>
              <button type="button" data-plain className="help-go" disabled={!!why} onClick={() => order(on ? 'Stop the help' : 'Send help', () => { if (on) stopHelp(pk, to, k); else { const r = startHelp(pk, to, k); setSaid(r.ok ? 'It leaves with the next turn, and goes on until we stop it.' : r.reason ?? ''); } })}>{on ? 'Stop' : 'Send'}</button>
            </li>);
        })}</ul>
        {said && <p role="status">{said}</p>}
        <p className="help-warn"><Flag iso2={N(foe)?.flag ?? null} className="h-4" /><span>If it comes out, {N(foe)?.name} has a reason for war with us, its friends like us less, and we lose {PROXY.prestige} prestige.</span></p>
      </>)}
      {known.filter((h) => h.by !== us).map((h) => <p key={`${h.by}${h.to}${h.kind}`} className="help-known"><Flag iso2={N(h.by)?.flag ?? null} className="h-4" />{N(h.by)?.name} sends {HELP[h.kind].label.toLowerCase()} to <Flag iso2={N(h.to)?.flag ?? null} className="h-4" />{h.to === us ? 'us' : N(h.to)?.name}</p>)}
      {inIt && !known.length && <p>Nobody we know of helps either side in secret.</p>}
    </section>
  );
}
