/** What the world's navies and air forces would let go now, and what of ours is on the list (docs/SPEC_REALISM.md 6). */
import { useState } from 'react';
import { unitName, type Unit } from '@/sim/units';
import { lifeOf, YEAR_HOURS } from '@/sim/competence';
import { domainOfType } from '@/sim/units';
import { UNIT_TYPES } from '@/config/units';
import { askedFor, buyUsed, buyWhyNot, listUnit, ourPrice, whatIs } from '@/store/usedMarket';
import { useUsed } from '@/store/usedState';
import { useDeals } from '@/store/dealState';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { turnsText } from '@/lib/turnText';
import { money } from '@/lib/format';
import { Country } from '@/ui/Country';
import { Button, Section } from '@/ui/kit';
import { ModelCard, modelOfUnit } from '@/features/paper/paper';
import { changed, Note } from './common';

const row = 'flex items-center gap-2 border-b border-th-hair pb-1 text-th-row';
const state = (u: Unit, h: number) => `${Math.max(0, Math.round((h - (u.born ?? h)) / YEAR_HOURS))} of about ${lifeOf(u)} years, strength ${Math.round(u.strength * 100)}%`;
const Pic = ({ u }: { u: Unit }) => { const m = modelOfUnit(u); return m ? <ModelCard code={m} width={72} height={40} /> : null; };
export function Used({ me }: { me: string }) {
  const lots = useUsed((s) => s.lots), coming = useUsed((s) => s.coming), listed = useDeals((s) => s.listed), units = useUnitStore((s) => s.units), h = useSimStore((s) => s.gameHours);
  const [kind, setKind] = useState<'naval' | 'air'>('naval'), [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const of = (d: 'naval' | 'air') => lots.filter((l) => l.seller !== me && domainOfType(l.unit.type) === d), shown = of(kind).map((l) => ({ l, why: buyWhyNot(l) })).sort((a, b) => Number(!!a.why) - Number(!!b.why) || askedFor(a.l) - askedFor(b.l));
  const ours = units.filter((u) => u.nation === me && listed.includes(u.id));
  return (
    <>
      <Section id="arms.used" picture="ship" title="Used, for sale now" summary={String(of('naval').length + of('air').length)} defaultOpen>
        <div className="space-y-2" data-testid="used-market">
          <div role="group" aria-label="Kind" className="flex gap-1">{(['naval', 'air'] as const).map((d) => <button key={d} aria-pressed={kind === d} onClick={() => setKind(d)} className={`min-h-9 flex-1 border-th border-th-line text-th-row ${kind === d ? 'bg-th-action font-semibold text-th-onAction' : 'bg-th-panel'}`}>{d === 'naval' ? 'Ships' : 'Aircraft'} ({of(d).length})</button>)}</div>
          {said && <Note bad={said.bad}>{said.text}</Note>}
          {shown.length === 0 && <p className="text-th-row text-th-muted">None on offer this turn. New ones come every few turns.</p>}
          {shown.map(({ l, why }) => (
            <div key={l.id} data-lot={l.id} className={row}>
              <Pic u={l.unit} />
              <span className="min-w-0 flex-1"><b>{whatIs(l.unit)}</b><span className="block text-th-label text-th-muted">{UNIT_TYPES[l.unit.type].label === whatIs(l.unit) ? '' : `${UNIT_TYPES[l.unit.type].label}, `}<Country id={l.seller} /></span><span className="block text-th-label text-th-muted">{state(l.unit, h)}</span>{why && <span className="block text-th-label">{why}</span>}</span>
              <Button className="shrink-0" disabled={!!why} title={why ?? 'It is here in three turns'} onClick={() => { const r = buyUsed(l.id); setSaid(r.ok ? { text: 'Bought. It is on its way.', bad: false } : { text: r.reason ?? '', bad: true }); changed(); }}>Buy {money(askedFor(l))}</Button>
            </div>
          ))}
          {coming.map((c) => <p key={c.unit.id} className={row}><span className="min-w-0 flex-1">{whatIs(c.unit)} from <Country id={c.from} /></span><span className="text-th-muted">{c.due > h ? `here in ${turnsText(Math.ceil((c.due - h) / 168))}` : 'waits for a base with room'}</span></p>)}
        </div>
      </Section>
      {ours.length > 0 && (
        <Section id="arms.ours" title="Ours for sale" summary={String(ours.length)} defaultOpen>
          {ours.map((u) => <div key={u.id} className={row}><span className="min-w-0 flex-1">{unitName(u)} <span className="block text-th-label text-th-muted">{whatIs(u)}, {money(ourPrice(u))}</span></span><Button className="shrink-0" onClick={() => { listUnit(u.id, false); changed(); }}>Keep it</Button></div>)}
        </Section>
      )}
    </>
  );
}
