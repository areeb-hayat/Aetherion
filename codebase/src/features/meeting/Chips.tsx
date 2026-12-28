/** What one side can put on the paper: nine kinds, then the things of that kind. What cannot be given is grey and says why. */
import { useMemo, useState } from 'react';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { modelByCode } from '@/config/models';
import type { DealItem } from '@/sim/deals';
import { amountNumber } from '@/lib/amount';
import { itemWords, mostOf, namePrice, quoteDeal, theyLack, thingsWith, verbsWith } from '@/store/dealDesk';
import { lacksKnown } from '@/store/agents';
import { turnsText } from '@/lib/turnText';
import { netOf } from '@/store/barFacts';
import { playerActor } from '@/store/diplomacyStore';
import { stockView } from '@/store/stockpiles';
import { wireWhyNot } from '@/store/gridWays';
import { useMeeting, writeDeal } from '@/store/meeting';
import { useSimStore } from '@/store/simStore';
import { TREATY_ICON } from '@/ui/treatyIcons';
import { unitPicture } from '@/ui/unitPicture';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { signOfBase, signOfDesign } from '@/config/signs';

export type Who = 'us' | 'them';
type Group = 'money' | 'goods' | 'power' | 'units' | 'made' | 'lot' | 'know' | 'base' | 'treaty' | 'loan' | 'vote' | 'word' | 'agent';
const KINDS: [Group, string, PaintedName, DealItem['kind'][]][] = [
  ['money', 'Money', 'money', ['money']], ['goods', 'Goods', 'OIL', ['goods']], ['power', 'Power', 'volt', ['power']], ['units', 'Units', 'jet', ['units']], ['made', 'Make to order', 'machines', ['made']], ['lot', 'On the market', 'ship', ['lot']], ['know', 'Knowledge', 'research', ['tech', 'design', 'joint']],
  ['base', 'Land for a base', 'base', ['base']], ['treaty', 'Treaties and passage', 'passage', ['treaty']], ['loan', 'Loan', 'growth', ['loan', 'forgive']], ['vote', 'A vote', 'vote', ['vote']], ['word', 'A promise', 'pledge', ['stand', 'duty', 'lift']], ['agent', 'A caught agent', 'spy', ['agent']],
];
/** Whose refusal stands for a whole kind (store/dealDesk verbsWith). */
const VERB: Partial<Record<Group, string>> = { goods: 'goods1', units: 'arms2', made: 'arms2', know: 'tech', base: 'base', loan: 'loan', vote: 'vote' };
export function iconOf(i: DealItem): PaintedName {
  switch (i.kind) {
    case 'goods': return i.res;
    case 'units': return unitPicture(modelByCode.get(i.code)?.type ?? '');
    case 'lot': return 'ship';
    case 'made': return signOfDesign(i.design) ?? 'machines';
    case 'treaty': return TREATY_ICON[i.treaty];
    case 'base': return signOfBase(i.base === 'NAVAL' ? 'NAVAL_YARD' : i.base === 'AIR' ? 'AIR_BASE' : 'ACADEMY');
    case 'tech': case 'design': case 'joint': return 'research';
    case 'loan': return 'growth';
    case 'forgive': return 'debt';
    case 'vote': return 'vote';
    case 'power': return 'volt';
    case 'stand': return 'sanction';
    case 'duty': return 'trade';
    case 'lift': return 'sanctionOff';
    case 'agent': return 'spy';
    default: return 'money';
  }
}

export function Chips({ who, them }: { who: Who; them: string }) {
  const turn = useSimStore((s) => Math.floor(s.gameHours / 168)), deal = useMeeting((s) => s.deal), [open, setOpen] = useState<Group | null>(null), [find, setFind] = useState('');
  const things = useMemo(() => { void turn; return thingsWith(them, who); }, [them, who, turn]), verbs = useMemo(() => { void turn; return new Map(verbsWith(them).verbs.map((v) => [v.id, v.why])); }, [them, turn]);
  const mine = who === 'us' ? deal.give : deal.get, put = (i: DealItem) => { writeDeal(who === 'us' ? { give: [...mine, i] } : { get: [...mine, i] }); setOpen(null); setFind(''); };
  const of = (g: Group) => { const kinds = KINDS.find((k) => k[0] === g)![3]; return things.filter((t) => kinds.includes(t.item.kind)); };
  const spare = (r: StockId, each: boolean) => mostOf(them, each ? { kind: 'goods', res: r, units: 1, each: true } : { kind: 'goods', res: r, units: 1 }, who) ?? 0;
  const lacks = useMemo(() => { void turn; return lacksKnown(them); }, [them, turn]);
  /** To begin with: what the one who gets it is short of, or a tenth of what it uses. */
  const first = (r: StockId, most: number, each: boolean) => { const mine = stockView(playerActor() ?? '').find((x) => x.id === r), want = who === 'us' ? (lacks?.lacks.includes(r) ? theyLack(them, r) : spare(r, true) * 0.1) : mine ? Math.max(-netOf(mine), mine.used * 0.1) : 0; return Math.max(1, Math.floor(Math.min(most, want >= 1 ? want * (each ? 1 : 4) : most * 0.25))); };
  const addGoods = (r: StockId) => { const flow = spare(r, true), once = spare(r, false), each = flow >= 1; put({ kind: 'goods', res: r, units: first(r, each ? flow : once, each), ...(each ? { each: true, turns: deal.turns } : {}) }); };
  /** What they will not hand over whatever we pay. */
  const never = useMemo(() => { const m = new Map<StockId, string>(); if (open === 'goods' && who === 'them') for (const r of STOCK_IDS) { const a = quoteDeal({ partner: them, turns: 1, give: [{ kind: 'money', amount: 1e6 }], get: [{ kind: 'goods', res: r, units: 1 }] }); if (!a.ok && !a.gap) m.set(r, a.says); } return m; }, [open, who, them, turn]);
  const none = (g: Group): string | null => {
    if (g === 'money') return null;
    if (g === 'goods') return STOCK_IDS.some((r) => spare(r, false) >= 1) ? null : who === 'us' ? 'We have none to spare' : verbs.get('goods1') ?? 'They have none to spare';
    const shut = who === 'them' && VERB[g] ? verbs.get(VERB[g]!) : undefined; if (shut) return shut;
    if (of(g).length) return null;
    return g === 'power' ? wireWhyNot(playerActor() ?? '', them) ?? (who === 'us' ? 'We have none to spare' : 'They have none to spare') : g === 'vote' ? 'No vote is open in the world' : g === 'treaty' ? (who === 'us' ? 'A treaty binds both: ask them for it' : 'Every treaty we could have, we have') : g === 'base' ? (who === 'us' ? 'We let nobody build here' : 'They give nobody land') : g === 'lot' ? (who === 'us' ? 'We have nothing on the arms market' : 'They have nothing on the arms market') : who === 'us' ? 'We have none to give' : 'They have none to give';
  };
  const click = (g: Group) => {
    if (g === 'money') { const fair = (who === 'us' ? deal.get : deal.give).length ? namePrice(deal)?.[who === 'us' ? 'give' : 'get'].find((i) => i.kind === 'money') : undefined; if (fair) return put(fair); return put({ kind: 'money', amount: Math.max(1e6, Math.floor(((mostOf(them, { kind: 'money', amount: 1 }, who) ?? 1e8) * 0.05) / 1e6) * 1e6) }); }
    const list = of(g); if (g !== 'goods' && list.length === 1) return put(list[0].item);
    setOpen(g);
  };
  if (open === null) return (
    <div data-testid={`chips-${who}`}>
      <p className="pb-2 text-th-row font-semibold">{who === 'us' ? 'Click to put on the paper' : 'Click to ask of them'}</p>
      <div className="flex flex-wrap gap-2">{KINDS.filter(([g]) => !(g === 'treaty' && who === 'us') && !(g === 'agent' && !of(g).length)).map(([g, label, icon]) => { const no = none(g); return <button key={g} type="button" data-put={g} disabled={!!no} title={no ?? undefined} onClick={() => click(g)} className="meet-chip"><Painted name={icon} size={20} />{label}</button>; })}</div>
    </div>
  );
  const list = of(open).filter((t) => !find || t.text.toLowerCase().includes(find.toLowerCase()));
  return (
    <div data-testid={`list-${who}`}>
      <button type="button" className="meet-back" onClick={() => { setOpen(null); setFind(''); }}>← {KINDS.find((k) => k[0] === open)![1]}</button>
      {open === 'goods' ? (
        <div className="grid grid-cols-1">
          {who === 'us' && !lacks && <button type="button" data-testid="lacks-unknown" className="meet-line" onClick={() => useMeeting.setState({ page: 'acts', group: 'spies', act: null })}><Painted name="spy" size={24} /><span className="min-w-0 flex-1">What they are short of, agents at level 2 would tell us</span></button>}
          {STOCK_IDS.map((r) => { const flow = spare(r, true), once = spare(r, false), short = who === 'us' && !!lacks?.lacks.includes(r), bare = once < 1 && flow < 1, no = bare ? undefined : never.get(r); return (
            <button key={r} type="button" data-good={r} disabled={bare || !!no} title={no} onClick={() => addGoods(r)} className="meet-line">
              <Painted name={r} size={24} /><span className="min-w-0 flex-1"><b>{STOCKS[r].label}</b>{short && <small className="text-th-war">{lacks!.old ? `They were short of it ${turnsText(lacks!.old)} ago` : 'They are short of it'}</small>}</span>
              <small className="text-right">{bare ? 'none to spare' : no ? 'not to us' : flow >= 1 ? <>{amountNumber(r, flow)} a turn</> : <>{amountNumber(r, once)} once</>}</small>
            </button>
          ); })}
        </div>
      ) : (<>
        {of(open).length > 10 && <input aria-label="Find in the list" placeholder="Find" value={find} onChange={(e) => setFind(e.target.value)} className="meet-find" />}
        {list.map((t, k) => <button key={k} type="button" data-thing={t.item.kind} onClick={() => put(t.item)} className="meet-line"><Painted name={iconOf(t.item)} size={24} /><span className="min-w-0 flex-1">{t.text}</span></button>)}
        {!list.length && <p className="py-2 text-th-row text-th-muted">Nothing by that name.</p>}
      </>)}
    </div>
  );
}
/** The line's name on the paper: what its own controls beside it say is not said twice. */
export function wordsOf(them: string, i: DealItem, who: Who): string {
  if (i.kind === 'goods') return STOCKS[i.res].label;
  if (i.kind === 'money') return i.each ? 'Money' : 'Money at signing';
  if (i.kind === 'loan') return 'A loan';
  if (i.kind === 'power') return 'Power';
  if (i.kind === 'base' && !i.renew) return 'Land for a base';
  if (i.kind === 'units') return itemWords(them, { ...i, count: 1 }, who).replace(/^One /, '').replace(/^./, (c) => c.toUpperCase());
  if (i.kind === 'made') return 'Made for them'.replace('them', who === 'us' ? 'them' : 'us');
  return itemWords(them, i, who);
}

