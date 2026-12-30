/** The peace table: the map on the left stays the map, the paper on the right holds what cannot be pointed at (docs/SPEC_DOMINATION.md 12.2). */
import { useEffect } from 'react';
import { TABLE } from '@/config/diplomacyDictionary';
import { GOALS } from '@/config/warGoals';
import { z } from '@/config/tokens';
import { frameLand } from '@/map/frameLand';
import { FREE, type TermItem } from '@/sim/peaceTerms';
import { peopleName } from '@/sim/peoples';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useDiplomacyStore, votedDown } from '@/store/diplomacyStore';
import { askMost, asksOf, asOffered, clearDesk, closePeace, drop, dropLand, friendsHere, LAND_COLOR, put, send, setBrush, usePeaceDesk, type Brush } from '@/store/peaceDesk';
import { peoplesIn, termsProblem, tipOf } from '@/store/peaceTable';
import { reparationsOf, useStatecraft } from '@/store/statecraft';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { money } from '@/lib/format';
import { Button } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import type { PaintedName } from '@/ui/icons/art';
import { ScoreBar } from './ScoreBar';
import './peace.css';

const N = (id: string) => useWorldStore.getState().nations.get(id), place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '';
const LOOK: Partial<Record<TermItem['kind'], { label: string; icon: PaintedName }>> = {
  reparations: { label: 'Money', icon: 'money' }, vassal: { label: 'Becomes a vassal', icon: 'ally' }, regime: { label: 'A new government', icon: 'law' }, arms: { label: 'A smaller army', icon: 'forces' },
  bases: { label: 'Use of the bases', icon: 'base' }, recognise: { label: 'The border for good', icon: 'map' }, prisoners: { label: 'Prisoners go home', icon: 'cuffs' }, truce: { label: 'No war for years', icon: 'calm' }, rights: { label: 'Rights for a people', icon: 'people' },
};
const Key = ({ color, children }: { color: string; children: string }) => <li><i style={{ background: color }} />{children}</li>;

export function PeaceDesk() {
  const { pk, us, foe, items, brush, theirs, said } = usePeaceDesk(), war = useDiplomacyStore((s) => (pk ? s.wars[pk] : undefined)); useUnitStore((s) => s.control); useDialogueStore((s) => s.pending);
  useEffect(() => { if (!pk) return; const held = provincesOf(foe).filter((p) => controllerOf(p) === us), lost = provincesOf(us).filter((p) => controllerOf(p) === foe), named = items.flatMap((t) => (t.pid === undefined ? [] : [t.pid])), all = [...new Set([...held, ...lost, ...named])]; frameLand(all.length ? all : provincesOf(foe), 'left'); }, [pk]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pk && !war) closePeace(); }, [pk, war]);
  if (!pk || !war) return null;
  const tip = tipOf(pk, items, us), signed = useDiplomacyStore.getState().peace[pk]?.stage === 'RATIFICATION', bad = signed ? null : termsProblem(pk, items), vote = signed || !items.length ? null : votedDown(pk, items), over = new Set(tip.over), friends = friendsHere(), aim = useStatecraft.getState().aims[pk], own = !!theirs && asOffered(), span = Math.max(20, tip.asked, tip.most) * 1.15;
  const groups = (from: string) => { const m = new Map<string, TermItem[]>(); for (const t of items) if (t.from === from && t.pid !== undefined) { const k = `${t.kind}|${t.to ?? ''}`; m.set(k, [...(m.get(k) ?? []), t]); } return [...m]; };
  const landWords = (t: TermItem, n: number): string => `${n} ${n === 1 ? 'province' : 'provinces'} ${t.kind === 'demilitarise' ? 'without troops' : t.to === FREE ? 'go free' : t.to ? `for ${N(t.to)?.name}` : t.from === us ? 'for them' : 'for us'}`;
  const colour = (t: TermItem): string => (t.kind === 'demilitarise' ? LAND_COLOR.empty : t.from === us ? LAND_COLOR.given : t.to === FREE ? LAND_COLOR.free : t.to ? LAND_COLOR.ally : LAND_COLOR.keep);
  const Side = ({ from }: { from: string }) => {
    const rest = items.filter((t) => t.from === from && t.pid === undefined), more = asksOf(from), folk = from === foe ? peoplesIn(foe).filter((c) => !items.some((t) => t.kind === 'rights' && t.c === c)).slice(0, 2) : [], land = groups(from);
    return (
      <section data-testid={`gives-${from === us ? 'we' : 'they'}`}>
        <h2><Flag iso2={N(from)?.flag ?? null} className="h-5" />{from === us ? 'We give' : `${N(from)?.name} gives`}</h2>
        {!land.length && !rest.length && <p className="peace-none">{from === us ? 'Nothing' : 'Nothing yet. Click its land on the map.'}</p>}
        <ul className="peace-rows">
          {land.map(([k, l]) => <li key={k}><i className="peace-spot" style={{ background: colour(l[0]) }} /><div className="min-w-0 flex-1"><b>{landWords(l[0], l.length)}</b><p className="peace-names">{l.map((t) => <button key={t.pid} type="button" data-plain data-noorder className={over.has(t) ? 'is-over' : ''} title="Let it go back" onClick={() => drop(t)}>{place(t.pid!)}</button>)}</p></div><button type="button" data-plain data-noorder aria-label={`Take ${landWords(l[0], l.length)} off`} className="peace-x" onClick={() => dropLand(l.map((t) => t.pid!))}>×</button></li>)}
          {rest.map((t) => <li key={`${t.kind}${t.c ?? ''}`} data-term={t.kind} className={over.has(t) ? 'is-over' : ''}><Painted name={LOOK[t.kind]!.icon} size={32} /><div className="min-w-0 flex-1"><b>{t.kind === 'rights' ? `Rights for the ${peopleName(t.c ?? '')} people` : t.kind === 'reparations' ? `${money(reparationsOf(from) * (t.share ?? 1))} over ten years` : t.kind === 'truce' ? `No war for ${Math.round((t.share ?? 1) * TABLE.truceYears)} years` : LOOK[t.kind]!.label}</b>
            {t.kind === 'reparations' && <p className="peace-steps">{[0.25, 0.5, 0.75, 1].map((s) => <button key={s} type="button" data-plain data-noorder aria-pressed={t.share === s} onClick={() => put({ ...t, share: s })}>{money(reparationsOf(from) * s)}</button>)}</p>}
            {t.kind === 'truce' && <p className="peace-steps">{[5, 10, 20].map((y) => <button key={y} type="button" data-plain data-noorder aria-pressed={Math.round((t.share ?? 1) * TABLE.truceYears) === y} onClick={() => put({ ...t, share: y / TABLE.truceYears })}>{y} years</button>)}</p>}
          </div><button type="button" data-plain data-noorder aria-label={`Take ${LOOK[t.kind]!.label} off`} className="peace-x" onClick={() => drop(t)}>×</button></li>)}
        </ul>
        <div className="peace-more">{more.map((t) => <button key={t.kind} type="button" data-plain data-noorder data-ask={t.kind} onClick={() => put(t)}><Painted name={LOOK[t.kind]!.icon} size={20} />{LOOK[t.kind]!.label}</button>)}{folk.map((c) => <button key={c} type="button" data-plain data-noorder data-ask="rights" onClick={() => put({ kind: 'rights', from: foe, c })}><Painted name="people" size={20} />Rights: {peopleName(c)}</button>)}</div>
      </section>
    );
  };
  const brushes: { is: Brush; label: string; color: string; flag?: string }[] = [{ is: 'keep', label: 'Ours', color: LAND_COLOR.keep }, { is: 'free', label: 'Goes free', color: LAND_COLOR.free }, { is: 'empty', label: 'No troops', color: LAND_COLOR.empty }, ...friends.slice(0, 3).map((n) => ({ is: { ally: n }, label: N(n)?.name ?? n, color: LAND_COLOR.ally, flag: n }))];
  const isOn = (b: Brush) => (typeof b === 'object' ? typeof brush === 'object' && brush.ally === b.ally : b === brush);
  return (
    <>
      <div data-hud className="paper peace-key" style={{ zIndex: z.hud }}><b>A click on their land means</b><div className="peace-brush">{brushes.map((b) => <button key={b.label} type="button" data-plain data-noorder aria-pressed={isOn(b.is)} onClick={() => setBrush(b.is)}><i style={{ background: b.color }} />{b.flag && <Flag iso2={N(b.flag)?.flag ?? null} className="h-4" />}{b.label}</button>)}</div>
        <ul><Key color={LAND_COLOR.held}>We hold it, and it goes back</Key><Key color={LAND_COLOR.other}>Theirs</Key><Key color={LAND_COLOR.lost}>Ours, and they hold it</Key><Key color={LAND_COLOR.over}>Too much for them</Key></ul></div>
      <div data-hud data-testid="peace-desk" role="dialog" aria-label={`Peace with ${N(foe)?.name}`} className="paper peace-desk" style={{ zIndex: z.hud }}>
        <header><h1>Peace with</h1><Flag iso2={N(foe)?.flag ?? null} className="h-6" /><h1 className="min-w-0 flex-1 truncate">{N(foe)?.name}</h1><button type="button" data-plain data-noorder className="peace-x" aria-label="Back" onClick={closePeace}>×</button></header>
        <ScoreBar pk={pk} us={us} />
        <div className="peace-body hud-scroll">
          {theirs && <p className="peace-offer">{own ? 'This is what they offer.' : 'Changed from what they offered.'}</p>}
          {aim?.goal && <p className="peace-goal"><Painted name={GOALS[aim.goal].icon} size={20} />{aim.who === us ? 'We went to war to' : 'They went to war to'} {GOALS[aim.goal].label.toLowerCase()}. It costs less here than anything else.</p>}
          <Side from={foe} /><Side from={us} />
        </div>
        <footer>
          <div className="peace-scale" role="img" aria-label={`We ask for ${Math.round(tip.asked)}, they would give ${Math.round(tip.most)}`}><i style={{ width: `${Math.max(0, Math.min(100, (100 * tip.asked) / span))}%`, background: tip.asked > tip.most ? 'var(--th-war)' : 'var(--th-good)' }} /><b style={{ left: `${Math.max(0, Math.min(100, (100 * tip.most) / span))}%` }} /></div>
          <p className="peace-scale-words"><span>We ask for {Math.max(0, Math.round(tip.asked))}</span><span>They would give {Math.max(0, Math.round(tip.most))}</span></p>
          <p role="status" className={`peace-says ${said ? (said.ok ? 'text-th-good' : 'text-th-war') : own ? 'text-th-good' : bad || tip.asked > tip.most ? 'text-th-war' : 'text-th-good'}`}>{signed ? 'Agreed. Both sides at home decide on it now.' : said?.text ?? (own ? 'It is their own offer: sign it and the guns fall silent.' : bad ?? `${tip.says}.`)}</p>
          {vote && <p data-testid="peace-vote" className="peace-says text-th-war">{vote.who === us ? 'At home this would be turned down' : `${N(vote.who)?.name ?? 'Their country'} would turn it down at home`}, and the war would go on. The worse a war goes, the more a country accepts.</p>}
          <div className="flex gap-2">{signed ? <Button kind="primary" className="flex-1" data-noorder onClick={closePeace}>Back to the map</Button> : <><Button data-noorder onClick={askMost}>All they would sign</Button><Button data-noorder disabled={!items.length} onClick={clearDesk}>Clear</Button><Button kind="primary" className="flex-1" data-testid="peace-send" disabled={!!bad && !own} onClick={send}>{own ? 'Sign it' : items.length ? 'Send these terms' : 'Offer peace as it stands'}</Button></>}</div>
        </footer>
      </div>
    </>
  );
}
