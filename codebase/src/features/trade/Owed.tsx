/** What is still running from deals already made: debts both ways, orders, things being learned, answers awaited, promises. */
import { Country } from '@/ui/Country';
import { useState } from 'react';
import { TECHS } from '@/config/research';
import { modelByCode } from '@/config/models';
import { TURN_DAYS } from '@/config/stockpiles';
import { useDeals } from '@/store/dealState';
import { DESIGNS } from '@/config/armsDictionary';
import { easeLent, forgiveLent, paymentOf, punishLent, thanksFor } from '@/store/loans';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { changed, nameOf, Note } from './common';

export function Owed() {
  const s = useDeals(), h = useSimStore((x) => x.gameHours), me = useSessionStore((x) => x.playerNation);
  const [said, setSaid] = useState<string | null>(null);
  const turns = (at: number) => { const n = Math.max(1, Math.ceil((at - h) / (TURN_DAYS * 24))); return n === 1 ? 'next turn' : `in ${n} turns`; };
  const act = (r: { ok: boolean; reason?: string }) => { setSaid(r.ok ? null : r.reason ?? 'Not possible'); changed(); };
  const lines = [
    ...s.orders.map((o) => ({ id: o.id, text: `${o.left} ${modelByCode.get(o.code)!.name} on order from ${nameOf(o.seller)}, the next ${turns(o.due)}${o.waiting ? ': no base has room for it' : o.delayed ? ', late because of their war' : ''}` })),
    ...s.learning.filter((l) => l.nation === me).map((l) => ({ id: l.what, text: `Learning ${(l.design ? modelByCode.get(l.what)! : TECHS.find((t) => t.id === l.what)!).name.toLowerCase()} from ${nameOf(l.from)}, ready ${turns(l.ready)}` })),
    ...s.joint.filter((j) => j.a === me || j.b === me).map((j) => ({ id: j.tech, text: `Working on ${TECHS.find((t) => t.id === j.tech)!.name.toLowerCase()} with ${nameOf(j.a === me ? j.b : j.a)}` })),
    ...s.pending.map((p) => ({ id: p.id, text: `${nameOf(p.deal.partner)} is asking at home and answers ${turns(p.answers)}` })),
    ...s.promises.map((p) => ({ id: p.id, text: `We promised ${nameOf(p.to)} ${p.kind === 'vote' ? 'our vote' : p.kind === 'stand' ? `sanctions on ${nameOf(p.about)}` : `not to use the ${(DESIGNS[p.about] ?? modelByCode.get(p.about)!).name.toLowerCase()} against their friends`}` })),
  ];
  if (!s.lent.length && !lines.length) return null;
  return (
    <div data-testid="owed" className="flex flex-col gap-1">
      {s.lent.map((l) => (
        <div key={l.id} className="flex flex-wrap items-center gap-2 border-b border-th-hair pb-1 text-th-row">
          <span className="min-w-0 flex-1"><b><Country id={l.borrower} /></b> owes us {money(l.owed)} at {(l.rate * 100).toFixed(1)}% a year{l.stopped ? ' and has stopped paying' : `, paying ${money(paymentOf(l).part + paymentOf(l).interest)} a turn`}</span>
          {l.stopped && <Button className="min-h-9" title="Part of it is written off, the rest is paid over longer" onClick={() => act(easeLent(l.id))}>New terms</Button>}
          <Button className="min-h-9" title={`They will think ${Math.round(thanksFor(l))} points better of us`} onClick={() => act(forgiveLent(l.id))}>Forgive</Button>
          {l.stopped && <Button kind="danger" className="min-h-9" title="Take goods, put sanctions on them, and gain a reason for war" onClick={() => act(punishLent(l.id))}>Make them pay</Button>}
        </div>
      ))}
      {lines.map((l) => <p key={l.id} className="text-th-row">{l.text}</p>)}
      {said && <Note bad>{said}</Note>}
    </div>
  );
}
