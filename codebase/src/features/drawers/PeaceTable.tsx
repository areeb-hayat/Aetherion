/** The peace table (S7): choose terms for a war of ours, see how the other side reads them, send them. Bare on purpose (screens: S13). */
import { useState } from 'react';
import { Flag } from '@/ui/Flag';
import { Button } from '@/ui/kit';
import { canSettle, handOf, propose, readTerms, settle, termsProblem } from '@/store/peaceTable';
import { aimsHeld, callAlly, callOdds, captivesOf, termWords, useStatecraft } from '@/store/statecraft';
import { askIn, priceOf } from '@/store/allies';
import { bindsToFight } from '@/config/diplomacy';
import { pactPartnersOf } from '@/sim/diplomacy';
import { sideOf } from '@/sim/war';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { valueOf } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import type { TermItem, TermKind } from '@/sim/peaceTerms';

const same = (a: TermItem, b: TermItem) => a.kind === b.kind && a.from === b.from && a.pid === b.pid && a.share === b.share;

export function PeaceTable({ pk, us }: { pk: string; us: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TermItem[]>([]);
  const [said, setSaid] = useState('');
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useUnitStore((s) => s.control);
  useStatecraft((s) => s.aims);
  const war = useDiplomacyStore((s) => s.wars[pk]);
  const hand = war ? handOf(pk, us) : null;
  if (!war || !hand) return null;
  const { foe } = hand, name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id, land = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '?';
  if (!open) return <div className="mb-3 mt-1 flex flex-wrap gap-2"><Button onClick={() => setOpen(true)}>Peace table</Button>{canSettle(pk, us) && <Button onClick={() => { const r = settle(pk); setSaid(r.ok ? 'They agree to stop' : r.reason ?? ''); }}>We have what we came for: offer to stop</Button>}{said && <span className="text-th-label">{said}</span>}</div>;
  const has = (t: TermItem) => items.some((x) => same(x, t));
  const flip = (t: TermItem) => setItems((l) => (l.some((x) => same(x, t)) ? l.filter((x) => !same(x, t)) : [...l.filter((x) => !(t.kind === 'reparations' && x.kind === 'reparations')), t]));
  const heldBy = (owner: string, holder: string) => provincesOf(owner).filter((p) => controllerOf(p) === holder).sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 24);
  const Tick = ({ t, label }: { t: TermItem; label: string }) => <label className="mr-2 inline-flex items-center gap-1"><input type="checkbox" checked={has(t)} onChange={() => flip(t)} />{label}</label>;
  const simple: [TermKind, string][] = [['arms', 'keep a smaller army'], ['recognise', 'accept the new border for good']];
  const ours = heldBy(foe, us), theirs = heldBy(us, foe), read = readTerms(pk, items, false, us), bad = termsProblem(pk, items);
  return (
    <div className="mt-1 border-t border-th-hair pt-1 text-th-label" data-testid="peace-table">
      <p><b>{hand.says}.</b> War score: ours {Math.round(hand.ours)}, theirs {Math.round(hand.theirs)}. Worn out: we {Math.round(hand.ourWear * 100)}%, they {Math.round(hand.theirWear * 100)}%.</p>
      {useStatecraft.getState().aims[pk]?.who === us && <p>We hold {Math.round(aimsHeld(pk, war.attacker === us ? 'attacker' : 'defender') * 100)}% of the land we demanded.</p>}
      <p className="mt-1 font-semibold">{name(foe)} gives</p>
      {ours.length > 1 && <label className="mr-2 inline-flex items-center gap-1 font-semibold"><input type="checkbox" checked={ours.every((pid) => has({ kind: 'province', from: foe, pid }))} onChange={(e) => { const all = e.target.checked; setItems((l) => [...l.filter((x) => !(x.kind === 'province' && x.from === foe)), ...(all ? ours.map((pid): TermItem => ({ kind: 'province', from: foe, pid })) : [])]); }} />all {ours.length} provinces we hold</label>}
      {ours.map((pid) => <Tick key={pid} t={{ kind: 'province', from: foe, pid }} label={land(pid)} />)}
      {ours.length === 0 && <p className="text-th-muted">We hold none of its land.</p>}
      <Tick t={{ kind: 'reparations', from: foe, share: 0.5 }} label="half reparations" /><Tick t={{ kind: 'reparations', from: foe, share: 1 }} label="full reparations" />
      {simple.map(([kind, label]) => <Tick key={kind} t={{ kind, from: foe }} label={label} />)}
      <Tick t={{ kind: 'regime', from: foe }} label="change its government" /><Tick t={{ kind: 'vassal', from: foe }} label="become our vassal" />
      {captivesOf(foe, us) > 0 && <Tick t={{ kind: 'prisoners', from: foe }} label="send our prisoners home" />}
      <p className="mt-1 font-semibold">We give</p>
      {theirs.map((pid) => <Tick key={pid} t={{ kind: 'province', from: us, pid }} label={land(pid)} />)}
      <Tick t={{ kind: 'reparations', from: us, share: 0.5 }} label="half reparations" /><Tick t={{ kind: 'reparations', from: us, share: 1 }} label="full reparations" />
      {simple.map(([kind, label]) => <Tick key={kind} t={{ kind, from: us }} label={label} />)}
      {captivesOf(us, foe) > 0 && <Tick t={{ kind: 'prisoners', from: us }} label="send their prisoners home" />}
      {items.length > 0 && <ul className="mt-1 list-disc pl-4">{items.map((t, i) => <li key={i}>{termWords(t, t.from === us ? foe : us)}</li>)}</ul>}
      <p className="mt-1">{bad ?? `${read.says}.`}</p>
      <div className="flex gap-1">
        <Button disabled={!!bad} onClick={() => { const r = propose(pk, items); setSaid(r.ok ? 'Agreed: it goes to be ratified' : r.reason ?? ''); if (r.ok) setItems([]); }}>Send these terms</Button>
        <Button kind="secondary" onClick={() => setOpen(false)}>Close</Button>
      </div>
      {said && <p>{said}</p>}
    </div>
  );
}

const named = (n: string, says: string) => `${useWorldStore.getState().nations.get(n)?.name ?? n}: ${says}`;
/** Our friends and what each would do in this war: who fights beside us, and for what; who sends supplies; who neither. The ones that come stand first. */
export function CallFriends({ pk, us }: { pk: string; us: string }) {
  const [said, setSaid] = useState(''), [all, setAll] = useState(false);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const war = useDiplomacyStore((s) => s.wars[pk]);
  if (!war || !sideOf(war, us)) return null;
  const sworn = [...new Set([...pactPartnersOf(us), ...Object.entries(useDiplomacyStore.getState().treaties).filter(([k, l]) => k.split('|').includes(us) && bindsToFight(l)).map(([k]) => k.split('|').find((n) => n !== us)!)])].filter((n) => !sideOf(war, n));
  const rows = sworn.map((n) => ({ n, o: callOdds(pk, n, us) })).sort((a, b) => Number(b.o.join) - Number(a.o.join) || Number(b.o.supplies) - Number(a.o.supplies) || b.o.score - a.o.score);
  if (!rows.length) return null;
  return (
    <div className="mb-3" data-testid="call-friends">
      <h3 className="mb-1 text-th-row font-semibold">Call on a friend</h3>
      {said && <p className="mb-2 text-th-row font-semibold">{said}</p>}
      <ul>
        {rows.slice(0, all ? undefined : 4).map(({ n, o }) => { const price = o.join ? priceOf(pk, n) : null; return (
          <li key={n} className="flex items-center gap-2 border-b border-th-hair py-2">
            <Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} className="h-5 w-8 shrink-0" />
            <p className="min-w-0 flex-1 text-th-label"><b className="block text-th-row">{useWorldStore.getState().nations.get(n)?.name ?? n}</b>{o.says}{price ? `, but it ${price.says}` : ''}</p>
            {o.join ? <Button onClick={() => { const r = askIn(pk, n); setSaid(r.ok ? r.says : named(n, r.says)); }}>{price ? 'Agree' : 'Ask to join'}</Button> : o.supplies ? <Button kind="secondary" onClick={() => setSaid(named(n, callAlly(pk, n, 'supplies').reason ?? 'It sends supplies'))}>Ask for supplies</Button> : null}
          </li>); })}
      </ul>
      {rows.length > 4 && <button className="mt-2 text-th-label font-semibold underline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </div>
  );
}
