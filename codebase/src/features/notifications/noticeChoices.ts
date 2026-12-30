/** What can be done about a notice: answer the offer it brings, reply to the country it names, renew or answer a trade deal, buy what is
 *  running out, or go where it happened. Nothing here is a new rule: each choice is an existing order. The stage (theatre) shows them as its
 *  buttons; the event log shows the same ones inline. `run` returns a few words about what happened, if anything. */
import { capitalProvinceOf } from '@/sim/territory';
import { useDialogueStore } from '@/store/dialogueStore';
import { effectWords, waysToAnswer } from '@/store/answers';
import { openMeeting, openTable } from '@/store/meeting';
import { groupOfAct } from '@/store/meetingActs';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { STOCK_IDS, STOCKS } from '@/config/stockpiles';
import { openGood, openTopic, showNation, showPath } from '@/store/askOrder';
import { PATH_NOTICE } from '@/store/pathFollow';
import { deals, posts } from '@/store/stockpiles';
import { renewStanding, offers, answerOffer } from '@/store/dealDesk';
import { closeBase, renewal, renewLease } from '@/store/leases';
import { setCut, useGrid } from '@/store/grid';
import { useUIStore } from '@/store/uiStore';
import { useOverseasStore } from '@/store/overseas';
import { money } from '@/lib/format';
import { locate } from '@/store/nav';
import { choose, dilemmas } from '@/store/dilemmas';
import { PLEA_NOTICE, pleaViews, promisePlea } from '@/store/placeNeeds';
import { turnsText } from '@/lib/turnText';
import { optionChips, type Chip } from '@/store/dilemmaChips';
import { heldOf, MADE_NOTICE } from '@/store/plants';
import { loadOf, unitOf } from '@/config/armsDictionary';
import { openMarket, sellThis } from '@/store/marketOpen';
import { acceptOffer } from '@/store/acceptOffer';
import { ORDER_NOTICE } from '@/store/armsOrders';
import { keepSecret, NEW_NOTICE } from '@/store/armsWishes';
import { madeButton } from '@/store/placing';
import { CAMP_NOTICE } from '@/store/camps';
import { useCamps } from '@/store/campState';
import { openPage } from '@/store/pages';
import { WORN_NOTICE, wornChoices } from '@/store/aging';
import type { UnitType } from '@/config/units';
import { QUARREL_NOTICE } from '@/store/quarrel';
import { quarrelOf } from '@/store/quarrelState';
import { EMBARGO_NOTICE } from '@/store/embargo';
import { AGENT_NOTICE, sendOff } from '@/store/agents';
import { useAgents } from '@/store/agentState';
import { demandOfUs, giveAfterAll, stillAsked } from '@/store/statecraft';
import { actionFor } from './alerts';
import type { GameEvent } from '@/types';

export interface Choice { id: string; label: string; kind?: 'primary' | 'secondary' | 'danger'; hint?: string; /** What it costs and brings (then the hint need not say it again). */ chips?: Chip[]; says?: string; run: () => string | void }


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

const toMap = (pid: number): Choice => ({ id: 'map', label: 'Show on map', kind: 'secondary', run: () => { locate(pid); } });
/** What can be done about it, and always the way to its place: that of the thing itself, else the capital of the country it names. */
export function noticeChoices(e: GameEvent): Choice[] {
  const out = answersTo(e); if (out.some((c) => c.id === 'map')) return out; if (e.pid !== undefined) return [...out, toMap(e.pid)];
  const n = e.report ? null : namedNation(e), c = n ? capitalProvinceOf(n) : null; return c === null || c === undefined ? out : [...out, toMap(c)];
}
function answersTo(e: GameEvent): Choice[] {
  const out: Choice[] = [];
  const map = { label: 'Show on map' };
  if (e.report) return []; // a report is read, not answered

  // a question at home: its answers are the buttons
  if (e.id.startsWith('decide:')) {
    const id = e.id.slice(7), d = dilemmas().find((x) => x.id === id);
    for (const [i, o] of (d?.options ?? []).entries()) out.push({ id: o.id, label: o.label, kind: i ? 'secondary' : undefined, hint: [o.says, optionChips(d!, o.id).map((c) => c.text).join(', ')].filter(Boolean).join(' '), says: o.says, chips: optionChips(d!, o.id), run: () => { const r = choose(id, o.id); return r.ok ? r.result : r.reason; } });
    return out;
  }

  // a place asks for something it lacks: our word, or the whole matter
  if (e.id.startsWith(PLEA_NOTICE)) {
    const id = e.id.slice(PLEA_NOTICE.length), p = pleaViews().find((x) => x.id === id && !x.promised); if (!p) return [];
    return [{ id: 'promise', label: 'Promise it', hint: `It must stand within ${turnsText(p.term)}`, run: () => { const r = promisePlea(id); return r.ok ? `${p.place} has our word.` : r.reason; } }, { id: 'more', label: 'Other answers', kind: 'secondary', run: () => { openTopic('waiting'); return undefined; } }];
  }

  // Power runs short: who goes without, or more of it (store/grid)
  if (/^(Next turn we|We) need .* GW and make/.test(e.headline)) {
    const now = useGrid.getState().cut; for (const [id, label] of [['civil', 'Works go without'], ['towns', 'Towns go without'], ['arms', 'Arms works go without']] as const) out.push({ id, label: id === now ? `${label} (as now)` : label, kind: 'secondary', run: () => { setCut(id); return `${label} first`; } });
    return [{ id: 'more', label: 'Make or buy more', run: () => { useUIStore.getState().openSubject({ kind: 'grid', id: 'grid' }); } }, ...out];
  }

  // a weapon we follow: its way, open at the step that waits (store/pathFollow)
  if (e.id.startsWith(PATH_NOTICE)) return [{ id: 'path', label: 'Show the way', run: () => { showPath(e.id.slice(PATH_NOTICE.length)); return undefined; } }];

  // made in our plants: one button recruits it, or says where a base for it could stand (A3)
  if (e.id.startsWith(MADE_NOTICE)) {
    const b = madeButton(e.id.slice(MADE_NOTICE.length));
    const made = e.id.slice(MADE_NOTICE.length);
    if (b) out.push({ id: 'recruit', ...b });
    if (heldOf(playerActor() ?? '', made) >= (unitOf(made)?.size ?? loadOf(made))) out.push({ id: 'sell', label: 'Sell', kind: 'secondary', hint: 'Put it on the arms market, at our price', run: () => sellThis({ design: made, count: unitOf(made)?.size ?? loadOf(made) }) });
    return out;
  }

  // worn out: new weapons, the workshops, a while longer, or the end of its service (A6)
  if (e.id.startsWith(WORN_NOTICE)) return wornChoices(e.id.slice(WORN_NOTICE.length) as UnitType);

  // a trade offer from a country: its own notice carries its id
  if (e.id.startsWith('trade:')) {
    const o = offers().find((x) => x.id === e.id.slice(6));
    if (o) {
      out.push({ id: 'trade-yes', label: 'Accept', run: () => { const r = acceptOffer(o); return r === null ? undefined : r.ok ? 'Deal signed' : r.reason ?? 'Refused'; } });
      if (!o.terms) out.push({ id: 'trade-talk', label: 'Negotiate', kind: 'secondary', hint: 'Sit down with them over their offer', run: () => { openTable(o.partner, o.deal, o.id); } });
      out.push({ id: 'trade-no', label: 'Decline', kind: 'secondary', run: () => { answerOffer(o.id, false); return 'Declined'; } });
    } else out.push({ id: 'trade-gone', label: 'It has lapsed', kind: 'secondary', run: () => undefined });
  }

  // people without a home: find them a place (store/camps)
  if (e.id.startsWith(CAMP_NOTICE)) { const about = e.id.slice(CAMP_NOTICE.length).split(':').slice(0, -1).join(':'), s = useCamps.getState(), g = s.groups[about]; if (g || s.camps[about]) out.push({ id: 'camp', label: g?.border ? 'Decide' : g ? 'Find them a place' : 'See how it is run', run: () => openPage({ kind: 'camps', at: about }) }); }
  // an order of ours that no factory builds any more
  if (e.id.startsWith(NEW_NOTICE)) { const [design, by] = e.id.slice(NEW_NOTICE.length).split(':'), ours = by === playerActor(); return [{ id: 'market', label: ours ? 'Who wants it' : 'Buy it', run: () => openMarket(ours ? 'wants' : 'new', ours ? null : design) }, ...(ours ? [{ id: 'secret', label: 'Keep it secret', run: () => keepSecret(design, true) }] : [])]; }
  if (e.id.startsWith(ORDER_NOTICE)) return [{ id: 'orders', label: 'See the order', run: () => openMarket('orders') }];

  // buyers for what we put up: the best of them here, all of them in the market
  if (e.id.startsWith('post:') || e.id.startsWith('unsold:')) {
    const p = posts().find((x) => x.id === e.id.slice(e.id.indexOf(':') + 1));
    if (p) out.push({ id: 'post-see', label: p.bids?.length ? 'See the buyers' : 'Change the price', run: () => openGood(p.res, 'sell') });
  }

  // a deal about to end: run it on
  const ending = e.id.startsWith('deal-end:') ? deals().find((d) => d.id === e.id.slice(9)) : undefined;
  if (ending) out.push({ id: 'renew', label: 'Renew', hint: 'Run on for another term, at the price it has then', run: () => { const r = renewStanding(ending.id); return r.ok ? `Renewed for ${r.turns} turns` : r.reason ?? 'They will not renew'; } });

  if (ending) { const res = STOCK_IDS.find((id) => ending.get.bag?.[id]); if (res) out.push({ id: 'sellers', label: 'Find sellers', kind: 'secondary', run: () => openGood(res, 'buy') }); }
  // a deal that is over: what it brought must come from somewhere else
  if (e.id.startsWith('deal-over:')) { const res = STOCK_IDS.find((id) => id === e.id.split(':')[1]); if (res) out.push({ id: 'sellers', label: 'Find sellers', run: () => openGood(res, 'buy') }); }
  if (e.id === 'deals-wait') out.push({ id: 'get-money', label: 'Get money', run: () => openTopic('nation.budget') });
  if (e.id.startsWith('full:')) { const res = STOCK_IDS.find((id) => id === e.id.slice(5)); if (res) out.push({ id: 'sell-it', label: 'Sell some', run: () => openGood(res, 'sell') }); }

  // a lease running out, or a host that wants us gone (S7b)
  if (e.id.startsWith('lease-end:')) { const id = e.id.slice(10), r = renewal(id); if (r) out.push({ id: 'lease-renew', label: 'Renew', hint: r.ok ? `${r.turns} more turns at ${money(r.rent)} a year` : r.reason, run: () => { const x = renewLease(id); return x.ok ? `Renewed for ${x.turns} turns` : x.reason ?? 'They will not renew'; } }); }
  if (e.id.startsWith('lease-leave:')) { const id = e.id.slice(12); if (useOverseasStore.getState().bases.some((b) => b.id === id)) out.push({ id: 'lease-leave', label: 'Leave', hint: 'Close the base and bring everybody home', run: () => { const x = closeBase(id); return x.ok ? 'We are leaving' : x.reason ?? 'Not possible'; } }); }

  // a quarrel has climbed a step: what would calm it (store/quarrel)
  if (e.id.startsWith(QUARREL_NOTICE)) {
    const them = e.id.split(':')[1], asks = stillAsked(them, playerActor() ?? '');
    if (quarrelOf(playerActor() ?? '', them)) out.push({ id: 'calm', label: 'Calm it', hint: 'What would bring it down a step', run: () => { openMeeting(them, 'friendship', 'calm'); } });
    if (asks.length) out.push({ id: 'give', label: 'Do what they asked', kind: 'secondary', hint: `We ${asks.map(demandOfUs).join('; ')}`, run: () => { const r = giveAfterAll(them); return r.says; } });
    out.push({ id: 'pass', label: 'Let it stand', kind: 'secondary', hint: 'It may go further, or cool by itself', run: () => 'Noted' });
    return out;
  }
  // all trade cut off: sellers for what came from them, or a word with them (store/embargo)
  if (e.id.startsWith(EMBARGO_NOTICE) && !e.id.startsWith(`${EMBARGO_NOTICE}we:`)) {
    const them = e.id.split(':')[1], good = STOCK_IDS.find((id) => (e.detail ?? '').includes(`of ${STOCKS[id].label.toLowerCase()} from them`));
    out.push({ id: 'sellers', label: 'Find sellers', run: () => (good ? openGood(good, 'buy') : openTopic('trade')) });
    out.push({ id: 'talk', label: 'Talk to them', kind: 'secondary', run: () => { openMeeting(them, 'friendship', quarrelOf(playerActor() ?? '', them) ? 'calm' : null); } });
    return out;
  }

  // one of theirs, caught here (store/agents)
  if (e.id.startsWith(AGENT_NOTICE)) {
    const id = e.id.slice(AGENT_NOTICE.length), from = id.split(':')[0], here = useAgents.getState().held.some((h) => h.id === id);
    if (!here) return [{ id: 'agent-gone', label: 'He is no longer here', kind: 'secondary', run: () => undefined }];
    out.push({ id: 'agent-public', label: 'Make it public', hint: 'They lose standing, and like us less', run: () => sendOff(id, 'public').says });
    out.push({ id: 'agent-hold', label: 'Hold him for a trade', kind: 'secondary', hint: 'He is something to give at the table (also if we say nothing)', run: () => 'He stays in our prison' });
    out.push({ id: 'agent-table', label: 'Trade him now', kind: 'secondary', run: () => { openTable(from, { partner: from, turns: 1, give: [{ kind: 'agent' }], get: [] }); } });
    out.push({ id: 'agent-expel', label: 'Expel him', kind: 'secondary', hint: 'Quietly, on the next plane', run: () => sendOff(id, 'expel').says });
    return out;
  }

  // an offer, treaty or ultimatum from a country
  const nation = namedNation(e);
  const pending = useDialogueStore.getState().pending;
  const offer = pending.find((p) => e.id === `offer:${p.id}`) ?? (nation && !e.id.startsWith('act:') ? pending.find((p) => p.from === nation) : undefined);
  if (offer) { for (const w of waysToAnswer(offer)) out.push(w); out.push({ id: 'talk', label: 'Talk to them', kind: 'secondary', hint: 'The letter waits', run: () => { openMeeting(offer.from); } }); }

  // something done to us that asks for no answer: give it back in kind, or let it pass (S11)
  const did = e.id.startsWith('act:') ? e.id.split(':') : null;
  if (did && playerActor()) {
    const [, by, verb] = did, a = useDiplomacyStore.getState().availability(verb, by);
    if (a.ok) out.push({ id: 'kind', label: 'Answer in kind', kind: 'danger', hint: `We do the same to them. ${effectWords(verb)}`, run: () => { openMeeting(by, groupOfAct(verb), verb === 'sanctions' ? 'aims' : verb); } });
    out.push({ id: 'pass', label: 'Let it pass', kind: 'secondary', hint: 'Nothing changes (also if we say nothing)', run: () => 'Noted' });
  }

  // reply to the country
  if (nation && !offer && !did && nation !== playerActor()) out.push({ id: 'talk', label: 'Talk to them', kind: 'secondary', run: () => { openMeeting(nation); } });
  if (nation) out.push({ id: 'country', label: 'Open country', kind: 'secondary', run: () => { showNation(nation); } });

  // a depot running out
  const short = e.category === 'ECONOMIC' ? STOCK_IDS.find((id) => e.headline.startsWith(STOCKS[id].label) && /run/.test(e.headline)) : undefined;
  if (short) out.push({ id: 'buy', label: 'Find sellers', run: () => openGood(short, 'buy') });

  // the one thing the notice is about
  const other = actionFor(e);
  if (other && !offer && !did && !(e.pid !== undefined && other.label === map.label)) out.push({ id: 'other', label: other.label, kind: 'secondary', run: () => { other.run(); } });
  return out;
}
