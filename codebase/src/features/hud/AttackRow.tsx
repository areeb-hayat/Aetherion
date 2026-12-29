/** An attack being put together (docs/SPEC_CLEAR_PLAY.md 6): who attacks, which of ours go, how it is likely to end, and the word. The odds move with every unit put in or left out. */
import { Cure } from '@/ui/Cure';
import { useState } from 'react';
import { floodIf } from '@/store/dams';
import { whenWord } from '@/lib/turnText';
import { confirmNow } from '@/store/askOrder';
import { ARM_WORDS, chooseArm, daysOf, toggleGoer } from '@/store/attackFlow';
import { ARMS_OF_ATTACK, type Attack } from '@/store/attackOpen';
import { scout, scoutPlan } from '@/store/baseSight';
import { knownAt } from '@/store/sight';
import { playerActor } from '@/store/diplomacyStore';
import { launcherById } from '@/store/silos';
import { forgetOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { lostSpan } from '@/store/strikeWords';
import type { StrikePlan } from '@/store/zoneStrike';
import { bagWords } from './bagWords';
import { OddsBar } from '@/ui/kit/pictures';
import { Flag } from '@/ui/Flag';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { colorsOf } from './sides';
import { Dealt, UnitSheet } from './rows';

const FACE: Record<(typeof ARMS_OF_ATTACK)[number], PaintedName> = { land: 'infantry', air: 'jet', naval: 'ship' };
const flagOf = (id: string) => useWorldStore.getState().nations.get(id)?.flag ?? null;
const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase()).replace(/\.$/, '');

/** We do not see all of it: a flight can look, from here. */
function Unseen({ f }: { f: Attack }) {
  const [msg, setMsg] = useState(''), me = playerActor() ?? '', p = scoutPlan(f.pid);
  if (msg) return <p role="status" data-testid="attack-scout-says">{msg}</p>;
  if (f.zone === null || knownAt(f.pid, me).sure) return null;
  return <button data-noorder data-plain data-testid="attack-scout" className="plain" disabled={!p.ok} title={p.why ?? 'It looks at once. What it finds changes the odds.'} onClick={() => { const r = scout(f.pid); forgetOrders(); setMsg(r.says ?? r.reason ?? ''); }}>Send a scout flight</button>;
}

/** What a strike does, costs and meets, in four short columns. */
function StrikeSums({ plans, sea, zone }: { plans: readonly Omit<StrikePlan, 'zone'>[]; sea: boolean; zone: number | null }) {
  const wave = zone === null ? null : floodIf(zone), breaks = plans.some((p) => p.building && (p.building.next === 'destroyed' || p.building.next === 'lost'));
  const pct = (x: number) => Math.round(x * 100), list = (l: readonly string[], none: string) => (l.length ? [...l.slice(0, 2), ...(l.length > 2 ? [`and ${l.length - 2} more`] : [])] : [none]);
  const hit = plans.flatMap((p) => [...p.units.map((u) => `${u.name}: ${pct(u.lo)} to ${pct(u.hi)}%`), ...[p.base, p.building, ...(p.shares ?? [])].filter((x) => !!x).map((x) => `${cap(x.name)}: ${x.next === 'destroyed' || x.next === 'lost' ? 'gone' : 'out of work'}`), ...(p.ground ? [`The ground stops giving ${p.ground}`] : [])]).filter((x, i, l) => l.indexOf(x) === i);
  const ours = plans.flatMap((p) => { const [lo, hi] = p.aircraft ? lostSpan(p.aircraft.lost, p.aircraft.of) : [0, 0]; return [...(p.aircraft ? [hi < 1 ? 'No aircraft' : `${lo === hi ? lo : `${lo} to ${hi}`} of ${p.aircraft.of} aircraft`] : []), ...(p.missiles ? [`${p.missiles.stopped} of ${p.missiles.fired} missiles are stopped`] : []), ...(p.answer ? ['Their guns will answer'] : [])]; });
  const meets = plans.flatMap((p) => p.meets ?? []).filter((m, i, l) => l.findIndex((x) => x.id === m.id) === i), of = (w: string) => meets.filter((m) => m.what === w).length, word = (n: number, a: string, b: string) => (n ? [`${n} ${n === 1 ? a : b}`] : []);
  const people = [Math.max(0, ...plans.map((p) => p.civilians?.[0] ?? 0)), Math.max(0, ...plans.map((p) => p.civilians?.[1] ?? 0))], uses = plans.map((p) => bagWords(p.bag)).filter(Boolean);
  const cell = (icon: PaintedName, title: string, rows: readonly string[], war?: boolean) => <div><h3><Painted name={icon} size={16} />{title}</h3>{rows.map((r) => <p key={r} title={r} className={war ? 'text-th-war' : ''}>{r}</p>)}</div>;
  return (
    <div className="strike-sums" data-testid="strike-sums">
      {cell('aim', 'They lose', list(hit, sea ? 'No ship we know of' : 'Nothing we know of stands there'))}
      {cell(plans.some((p) => p.missiles) ? 'missile' : plans.some((p) => p.aircraft) ? 'jet' : 'gun', 'We lose', list(ours, 'Nothing'))}
      {cell('airdef', 'In the way', list([...word(of('fighter'), 'fighter squadron', 'fighter squadrons'), ...word(of('site'), 'air defence site', 'air defence sites'), ...word(of('ship'), 'ship', 'ships')], 'Nothing we know of'), meets.length > 0)}
      {!sea && cell('people', 'Civilians at risk', [people[1] ? `${people[0].toLocaleString('en-US')} to ${people[1].toLocaleString('en-US')} may die` : 'Hardly any'])}
      {wave && wave.people > 0 && <p className="strike-uses text-th-war" data-testid="strike-flood">{breaks ? 'This breaks the dam' : 'This knocks the dam out, and the next hit breaks it'}: a flood over {wave.zones.length} zone{wave.zones.length === 1 ? '' : 's'}, about {wave.dead.toLocaleString('en-US')} dead</p>}
      {uses.length > 0 && <p className="strike-uses">It uses {uses.join(', ')}</p>}
    </div>
  );
}

export function AttackRow({ f, refuse }: { f: Attack; refuse: () => void }) {
  useUnitStore((s) => s.rev);
  const c = useUIStore((s) => s.confirm); if (!c) return null;
  const goers = f.arm ? f.choices[f.arm].goers : [], said = (c.detail ?? '').split(' · ').filter(Boolean);
  // (of a single strike the chance stands beside the title; that it cannot be taken back stands under the button)
  const chance = /% chance to hit$/.test(said[0] ?? '') ? said[0] : undefined, lines = said.slice(chance ? 1 : 0).filter((x) => !(c.final && x.startsWith('It lands at once')));
  return (
    <>
      <Dealt className="views jobs arms">{ARMS_OF_ATTACK.map((a) => { const x = f.choices[a], n = x.goers.length; return (
        <button key={a} data-noorder data-plain data-testid={`arm-${a}`} aria-pressed={f.arm === a} disabled={!n} title={n ? `${n} of ours can go` : x.why} onClick={() => chooseArm(a)}>
          {f.arm === a && <span className="paper views-on" />}<Painted name={FACE[a]} size={24} /><span className="arm-says"><b>{ARM_WORDS[a]}</b><small>{n ? `${n} can go` : x.why}</small></span>
        </button>); })}</Dealt>
      <Dealt i={1}><div role="status" data-testid="attack-bar" className="paper order attack">
        <div className="order-says"><h2>{c.title}{(c.who ?? chance) && <small className={chance ? 'chance' : ''}>{c.who ?? chance}</small>}</h2>{c.why && <p data-testid="confirm-why" className={f.arm ? '!text-th-war font-semibold' : ''}>{c.why}</p>}
          {c.odds && <OddsBar share={c.odds.share} colors={colorsOf(c.odds.us, c.odds.them)} says={c.odds.says} left={<Flag iso2={flagOf(c.odds.us)} className="h-4" />} right={<Flag iso2={flagOf(c.odds.them)} className="h-4" />} />}
          {c.strikes?.length ? <StrikeSums plans={c.strikes} sea={f.zone === null} zone={f.zone} /> : lines.length > 0 && <ul data-testid="attack-says" className={f.arm === 'land' ? 'one' : chance ? 'even' : ''}>{lines.map((x, i) => <li key={i} title={cap(x)}>{cap(x)}</li>)}</ul>}</div>
        <div className="order-do">
          <button data-noorder data-plain data-testid="confirm-go" className="gold" title={c.why ?? 'Enter'} disabled={!!c.why} onClick={confirmNow}>{c.why ? 'Not yet' : c.yes}</button>
          {c.why && f.arm && <Cure plain="plain" why={c.why} at={{ pid: f.pid, unit: f.picked[0] ?? null }} />}
          {c.final && !c.why && <p data-testid="attack-final">Lands at once, cannot be undone</p>}
          {c.also && <button data-noorder data-plain data-testid="confirm-also" className="plain" onClick={c.also.go}>{c.also.label}</button>}
          <button data-noorder data-plain className="plain" title="Esc" onClick={refuse}>Cancel</button>
          <Unseen key={f.pid} f={f} />
        </div>
      </div></Dealt>
      {goers.length > 0 && <div className="felt-run hud-run felt-tall goers" data-testid="goers">{goers.map((g, i) => { const u = launcherById(g.id); if (!u) return null; const days = g.days || (f.arm === 'land' ? daysOf(u, f.pid) : 0); return (
        <Dealt key={g.id} i={i + 2}><UnitSheet u={u} on={f.picked.includes(g.id)} says={`${f.picked.includes(g.id) ? 'Goes' : 'Stays'}${f.arm === 'land' || f.zone === null ? `, there ${whenWord(days)}` : ''}`} onClick={() => toggleGoer(g.id)} /></Dealt>); })}</div>}
    </>
  );
}
