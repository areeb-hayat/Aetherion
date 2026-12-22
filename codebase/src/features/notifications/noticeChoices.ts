/** What can be done about a notice: answer the offer it brings, reply to the country it names, renew or answer a trade deal, buy what is
 *  running out, or go where it happened. Nothing here is a new rule: each choice is an existing order. The stage (theatre) shows them as its
 *  buttons; the event log shows the same ones inline. `run` returns a few words about what happened, if anything. */
import { ANSWERS, useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { answerProposal } from '@/sim/dialogueEngine';
import { answerCall } from '@/store/statecraft';
import { dipOrders, dipClick } from '@/store/dipRing';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { mapControl } from '@/map/mapControl';
import { STOCK_IDS, STOCKS } from '@/config/stockpiles';
import { openTrade } from '@/features/state/TradePanel';
import { deals } from '@/store/stockpiles';
import { renewStanding, offers, answerOffer } from '@/store/dealDesk';
import { closeBase, renewal, renewLease } from '@/store/leases';
import { useOverseasStore } from '@/store/overseas';
import { money } from '@/lib/format';
import { locate } from '@/store/nav';
import { choose, dilemmas } from '@/store/dilemmas';
import { MADE_NOTICE, madeButton } from '@/store/plants';
import { WORN_NOTICE, wornChoices } from '@/store/aging';
import type { UnitType } from '@/config/units';
import { actionFor } from './alerts';
import type { GameEvent } from '@/types';

export interface Choice { id: string; label: string; kind?: 'primary' | 'secondary' | 'danger'; hint?: string; run: () => string | void }


/** The other country a notice speaks of (the longest name found, so "Niger" does not answer for "Nigeria"). */
export function namedNation(e: GameEvent): string | null {
  if (e.category !== 'DIPLOMATIC' && e.category !== 'MILITARY') return null;
  if (e.headline.startsWith('World desk')) return null;
  const me = playerActor();
  if (!me) return null;
  const text = `${e.headline} ${e.detail ?? ''}`;
  let found: { id: string; name: string } | null = null;
  for (const [id, n] of useWorldStore.getState().nations) {
    if (n.name.length > (found?.name.length ?? 3) && text.includes(n.name) && isSovereign(id) && effectiveForeignPolicyNation(id) !== effectiveForeignPolicyNation(me)) found = { id, name: n.name };
  }
  return found?.id ?? null;
}

function openNation(id: string) {
  const pid = capitalProvinceOf(id);
  const p = pid === null ? undefined : useWorldStore.getState().provinces.get(pid);
  if (!p?.centroid) return;
  useUIStore.getState().select(p.id);
  mapControl.focus(p.centroid[0], p.centroid[1], 'keep');
}

export function noticeChoices(e: GameEvent): Choice[] {
  const out: Choice[] = [];
  const map: Choice = { id: 'map', label: 'Show on map', kind: 'secondary', run: () => { locate(e.pid!); } };
  if (e.report) return e.pid === undefined ? [] : [map]; // a report is read, not answered

  // a question at home: its answers are the buttons
  if (e.id.startsWith('decide:')) {
    const id = e.id.slice(7), d = dilemmas().find((x) => x.id === id);
    for (const [i, o] of (d?.options ?? []).entries()) out.push({ id: o.id, label: o.label, kind: i ? 'secondary' : undefined, hint: o.says, run: () => { const r = choose(id, o.id); return r.ok ? r.result : r.reason; } });
    return out;
  }

  // made in our plants: one button recruits it, or says where a base for it could stand (A3)
  if (e.id.startsWith(MADE_NOTICE)) {
    const b = madeButton(e.id.slice(MADE_NOTICE.length));
    if (b) out.push({ id: 'recruit', ...b });
    return out;
  }

  // worn out: new weapons, the workshops, a while longer, or the end of its service (A6)
  if (e.id.startsWith(WORN_NOTICE)) return wornChoices(e.id.slice(WORN_NOTICE.length) as UnitType);

  // a trade offer from a country: its own notice carries its id
  if (e.id.startsWith('trade:')) {
    const o = offers().find((x) => x.id === e.id.slice(6));
    if (o) {
      out.push({ id: 'trade-yes', label: 'Accept', hint: o.says, run: () => { const r = answerOffer(o.id, true); return r.ok ? 'Deal signed' : r.reason ?? 'Refused'; } });
      out.push({ id: 'trade-no', label: 'Decline', kind: 'secondary', run: () => { answerOffer(o.id, false); return 'Declined'; } });
    } else out.push({ id: 'trade-gone', label: 'It has lapsed', kind: 'secondary', run: () => undefined });
  }

  // a deal about to end: run it on
  const ending = e.id.startsWith('deal-end:') ? deals().find((d) => d.id === e.id.slice(9)) : undefined;
  if (ending) out.push({ id: 'renew', label: 'Renew', hint: 'Run on for another term, same terms', run: () => { const r = renewStanding(ending.id); return r.ok ? `Renewed for ${r.turns} turns` : r.reason ?? 'They will not renew'; } });

  // a lease running out, or a host that wants us gone (S7b)
  if (e.id.startsWith('lease-end:')) { const id = e.id.slice(10), r = renewal(id); if (r) out.push({ id: 'lease-renew', label: 'Renew', hint: r.ok ? `${r.turns} more turns at ${money(r.rent)} a year` : r.reason, run: () => { const x = renewLease(id); return x.ok ? `Renewed for ${x.turns} turns` : x.reason ?? 'They will not renew'; } }); }
  if (e.id.startsWith('lease-leave:')) { const id = e.id.slice(12); if (useOverseasStore.getState().bases.some((b) => b.id === id)) out.push({ id: 'lease-leave', label: 'Leave', hint: 'Close the base and bring everybody home', run: () => { const x = closeBase(id); return x.ok ? 'We are leaving' : x.reason ?? 'Not possible'; } }); }

  // an offer, treaty or ultimatum from a country
  const nation = namedNation(e);
  const pending = useDialogueStore.getState().pending;
  const offer = pending.find((p) => e.id === `offer:${p.id}`) ?? (nation ? pending.find((p) => p.from === nation) : undefined);
  const answer = (p: Proposal, yes: boolean) => () => {
    const taken = useDialogueStore.getState().take(p.id);
    if (taken) answerProposal(taken, yes, useSimStore.getState().gameHours);
    return yes ? 'Answered: yes' : 'Answered: no';
  };
  if (offer) {
    out.push({ id: 'yes', label: ANSWERS[offer.kind][0], hint: offer.headline, run: answer(offer, true) });
    if (offer.kind === 'CALL') out.push({ id: 'supplies', label: 'Send supplies', kind: 'secondary', hint: 'Not what the treaty says, but better than nothing', run: () => { const p = useDialogueStore.getState().take(offer.id); if (p) answerCall(p, 'supplies'); return 'Supplies sent'; } });
    out.push({ id: 'no', label: ANSWERS[offer.kind][1], kind: offer.kind === 'ULTIMATUM' ? 'danger' : 'secondary', hint: offer.consequence, run: answer(offer, false) });
  }

  // reply to the country
  if (nation) for (const o of dipOrders(nation).filter((x) => x.id === 'talk' || x.id === 'threaten')) {
    if (o.tone === 'bad') continue;
    out.push({
      id: o.id, label: o.id === 'talk' ? 'Improve ties' : 'Denounce', kind: o.id === 'talk' ? 'secondary' : 'danger', hint: o.why,
      // the stage button is itself the confirmation: the second click the ring asks for is made here
      run: () => { let r = dipClick(nation, o); if (r === 'Click again to confirm') r = dipClick(nation, o); return r === 'Done' ? (o.id === 'talk' ? 'Relations improved' : 'Denounced') : r; },
    });
    }
  if (nation) out.push({ id: 'country', label: 'Open country', kind: 'secondary', run: () => { openNation(nation); } });

  // a depot running out
  const short = e.category === 'ECONOMIC' ? STOCK_IDS.find((id) => e.headline.startsWith(STOCKS[id].label) && /run/.test(e.headline)) : undefined;
  if (short) out.push({ id: 'buy', label: `Buy ${STOCKS[short].label.toLowerCase()}`, run: () => { openTrade(short); } });

  // the one thing the notice is about
  const other = actionFor(e);
  if (other && !offer && !(e.pid !== undefined && other.label === map.label)) out.push({ id: 'other', label: other.label, kind: 'secondary', run: () => { other.run(); } });
  if (e.pid !== undefined) out.push(map);
  return out;
}
