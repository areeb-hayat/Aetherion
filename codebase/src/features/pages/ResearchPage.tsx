/** Research on one page (docs/SPEC_DOMINATION.md 10): what we work on, the base technologies and the nine branches as trees of pictures, and what the picked project asks for, takes and brings. */
import { useState } from 'react';
import { DESIGNS, PLANTS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { modelByCode } from '@/config/models';
import { purposeOf } from '@/config/purpose';
import { BRANCHES, PROJECTS, TECHS, type Branch } from '@/config/research';
import { signOfStudy } from '@/config/signs';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { isRetired } from '@/config/unitSpecs';
import { useDay } from '@/features/state/common';
import { Shot, shotOfBuilding, shotOfUnit } from '@/features/living/Shot';
import { turnsText } from '@/lib/turnText';
import { useBuildingStore } from '@/store/buildings';
import { setStudy, studyBill, studyInFactory, usePlants } from '@/store/plants';
import { prestigeOf } from '@/store/prestige';
import { money } from '@/lib/format';
import { askedOf, computingOf, fameFor, labMoney, nameFor, placesOf, startResearch, stopResearch, techTree, usesOf, useResearchStore, wayTo, type TechView } from '@/store/research';
import { amountOf } from '@/lib/amount';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Tree } from '@/ui/kit/pictures';

const SIGN: Record<Branch, PaintedName> = { Basics: 'machines', Land: 'u_ARMOURED', Infantry: 'soldiers', Air: 'jet', Sea: 'ship', Missiles: 'missile', Industry: 'b_IND01', Power: 'volt', Science: 'research', State: 'council' };
/** The picture of what a project opens. */
export function shotOfTech(unlocks: readonly string[]): string {
  for (const c of unlocks) { const x = modelByCode.get(c), s = BUILDING_BY_CODE.has(c) ? shotOfBuilding(c) : x && !isRetired(c) ? shotOfUnit({ type: x.type, model: c }) : ''; if (s) return s; }
  return '';
}
/** Base technologies whose picture says best what they are for; the others show their own building, or the first thing they lead to. */
const PICTURE: Readonly<Record<string, string>> = { metallurgy: 'IND-01', jetEngines: 'AIR-02', turbofans: 'BMB-02', newRadar: 'MIL-08', fireControl: 'ARM-01', composites: 'ARM-02', stealthShaping: 'AIR-03', turbines: 'NAV-02', sonar: 'SUB-01' };
export function pictureOf(id: string, seen = new Set<string>()): string {
  if (seen.has(id)) return ''; seen.add(id); const own = shotOfTech(PICTURE[id] ? [PICTURE[id]] : TECHS.find((x) => x.id === id)!.unlocks); if (own) return own;
  for (const y of TECHS) if (y.needs.includes(id)) { const s = pictureOf(y.id, seen); if (s) return s; } return '';
}
const nameOf = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const whereOf = (t: TechView): string => (t.at ? BUILDING_BY_CODE.get(PLANTS[t.at].code)!.name.toLowerCase() : t.branch === 'Infantry' ? 'military academy' : 'universities');

const Tick = ({ ok }: { ok: boolean }) => <span role="img" aria-label={ok ? 'We have it' : 'Missing'} className={`research-tick ${ok ? 'ok' : ''}`} />;

export function ResearchPage({ me }: { me: string }) {
  useDay(); useResearchStore((s) => s.current); useResearchStore((s) => s.kept); usePlants((s) => s.lines); usePlants((s) => s.studies); useBuildingStore((s) => s.sites);
  const leaks = useResearchStore((s) => s.leaks), tree = techTree(me), by = new Map(tree.map((t) => [t.id, t])), going = tree.filter((t) => t.state === 'researching'), places = placesOf(me), computing = computingOf(me);
  const [at, setAt] = useState<string | null>(null), [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const pick = (at && by.get(at)) || going[0] || tree.find((t) => t.state === 'available') || tree[0], choose = (id: string) => { setAt(id); setMsg(null); };
  const asked = askedOf(me, pick.id), uses = Object.entries(usesOf(pick.id)) as [StockId, number][], thinks = PROJECTS[pick.id]?.thinks ?? 0, src = pictureOf(pick.id), way = wayTo(by, pick.id), ready = way.steps.filter((k) => by.get(k)!.state === 'available'), spec = TECHS.find((x) => x.id === pick.id)!, fame = fameFor(me, spec), name = nameFor(spec), each = pick.at ? studyBill(pick.id, me).money : labMoney(me, spec), opens = [...new Set([...pick.unlocks, ...Object.keys(DESIGNS).filter((d) => DESIGNS[d].tech === pick.id)])];
  const start = () => order(`Began ${pick.name}`, () => { const r: { ok: boolean; reason?: string; where?: string } = pick.at ? studyInFactory(pick.id, me) : startResearch(pick.id, me); setMsg(r.ok ? { text: r.where ? `The factory in ${r.where} starts on it.` : 'Our people start on it.', bad: false } : { text: r.reason ?? 'Not possible', bad: true }); });
  const firstSteps = () => order(`Began the way to ${pick.name}`, () => { let n = 0, no = ''; for (const k of ready) { const t = by.get(k)!, r = t.at ? studyInFactory(k, me) : startResearch(k, me); if (r.ok) n++; else no ||= r.reason ?? ''; } setMsg(n ? { text: `${n === 1 ? 'One step begins' : `${n} steps begin`}.${no ? ` The rest: ${no}.` : ''}`, bad: false } : { text: no || 'Nothing can begin yet', bad: true }); });
  const stop = () => order(`Laid ${pick.name} aside`, () => { if (pick.at) for (const [id, l] of Object.entries(usePlants.getState().lines)) { if (l.study === pick.id) setStudy(id, null); } else stopResearch(pick.id, me); setMsg({ text: 'Laid aside. Nothing done so far is lost.', bad: false }); });
  const wait = (t: TechView) => (t.state === 'known' ? 'known' : t.waits ? `waits: ${t.waits}` : t.state === 'locked' ? 'not yet' : turnsText(t.left));
  return (
    <div className="research" data-testid="research">
      <div className="min-w-0">
        <ul className="research-places" aria-label="Our projects">
          {going.map((t) => (
            <li key={t.id}><button data-plain data-noorder type="button" aria-pressed={pick.id === t.id} onClick={() => choose(t.id)}><Shot src={pictureOf(t.id)} /><span><b>{t.name}</b><small className={t.waits ? 'text-th-war' : ''}>{t.waits ? `Waits for ${t.waits}` : `${turnsText(t.left)} to go`}</small><i><i style={{ width: `${t.progress * 100}%` }} /></i></span></button></li>
          ))}
          <li className="shut" data-testid="load"><p><b className={places.pace < 1 ? 'text-th-war' : ''}>{places.used} of {places.all} at full speed</b><small>{places.pace < 1 ? `Our universities cannot carry more: everything goes at ${Math.round(places.pace * 100)}% of its speed.` : 'Any number may run. Beyond this, all of them go slower.'} With {places.next} universities they carry one more (we have {places.has}).</small></p></li>
        </ul>
        {BRANCHES.map((b) => { const mine = tree.filter((t) => t.branch === b), known = mine.filter((t) => t.state === 'known').length; return (
          <section key={b} className="research-branch" data-branch={b}>
            <h2><Painted name={SIGN[b]} size={32} />{b}<small>{known} of {mine.length} known</small></h2>
            <Tree nodes={mine.map((t) => ({ id: t.id, name: t.name, icon: signOfStudy(t.id, t.unlocks), needs: t.needs, state: t.state, progress: t.progress, sub: wait(t), src: pictureOf(t.id) }))} picked={pick.id} onPick={choose} />
          </section>); })}
      </div>
      <aside className="laws-sum" data-testid="tech">
        {src && <Shot src={src} className="research-shot" />}
        <h2>{pick.name}</h2>
        <p>{pick.says}</p>
        {opens.length > 0 && <ul className="research-opens">{opens.flatMap((c) => { const x = modelByCode.get(c), d = BUILDING_BY_CODE.get(c); return d ? [<li key={c}><b>{d.name}.</b> {d.says}</li>] : x && !isRetired(c) ? [<li key={c}><b>{x.name}.</b> {purposeOf(c)}</li>] : DESIGNS[c] ? [<li key={c}><b>{DESIGNS[c].name}.</b> {purposeOf(c)}</li>] : []; })}</ul>}
        {pick.leads.length > 0 && <div data-testid="leads"><h3>It leads to</h3><p className="research-leads">{pick.leads.map((k) => <button key={k} data-plain data-noorder type="button" onClick={() => choose(k)}>{by.get(k)!.name}</button>)}</p></div>}
        {pick.state !== 'known' && <>
          {way.steps.length > 0 && <div data-testid="way"><h3>The way there</h3><p>{way.steps.length === 1 ? 'One step' : `${way.steps.length} steps`} first. With this one, about {turnsText(way.turns)} at full speed.</p>
            <ul className="raise-list">{way.steps.map((k) => { const t = by.get(k)!; return <li key={k}><button data-plain data-noorder type="button" className="underline" onClick={() => choose(k)}>{t.name}</button><b>{t.state === 'researching' ? `${turnsText(t.left)} to go` : turnsText(t.left)}</b></li>; })}</ul>
            {ready.length > 0 && <button type="button" className="page-two" data-order={`Begin the way to ${pick.name}`} onClick={firstSteps}>{ready.length === 1 ? 'Begin the first step' : `Begin the first ${ready.length} steps`}</button>}</div>}
          {(asked.length > 0 || pick.needs.length > 0) && <><h3>To begin</h3>
            <ul className="raise-list">
              {pick.needs.map((n) => { const k = by.get(n)!, ok = k.state === 'known'; return <li key={n}><span className="flex items-center gap-2"><Tick ok={ok} />{k.name} known</span>{!ok && <button data-plain data-noorder type="button" className="underline" onClick={() => choose(n)}>Show</button>}</li>; })}
              {asked.map((a) => <li key={a.says}><span className="flex items-center gap-2"><Tick ok={a.ok} />{a.says}</span><b className={a.ok ? '' : 'text-th-war'}>{a.ok ? 'yes' : `${Math.floor(a.have)} of ${a.need}`}</b></li>)}
            </ul></>}
          {pick.state !== 'researching' && pick.progress === 0 && <ul className="raise-list"><li><span className="flex items-center gap-2"><Painted name="council" size={20} />Prestige to begin</span><b className={prestigeOf() < name ? 'text-th-war' : ''}>{name}</b></li></ul>}
          {fame > 0 && <p className="raise-says">Few in the world can do this. Among the first, we get {fame} prestige.</p>}
          <h3>While it runs</h3>
          <ul className="raise-list">
            <li><span className="flex items-center gap-2"><Painted name="money" size={20} />Money</span><b>{money(each)} a turn</b></li>
            <li><span className="flex items-center gap-2"><Painted name="clock" size={20} />{pick.state === 'researching' ? 'Still to go' : 'It takes'}</span><b>{turnsText(pick.left)}</b></li>
            <li><span className="flex items-center gap-2"><Painted name="research" size={20} />Worked on in</span><b>{pick.at ? `a ${whereOf(pick)}`.replace(/^a (?=[aeiou])/, 'an ') : `our ${whereOf(pick)}`}</b></li>
            {uses.map(([id, n]) => <li key={id}><span className="flex items-center gap-2"><Painted name={id as PaintedName} size={20} />{STOCKS[id].label}</span><b>{amountOf(id, n)} a turn</b></li>)}
            {thinks > 0 && <li><span className="flex items-center gap-2"><Painted name="b_NXT06" size={20} />Computing</span><b className={computing.made - computing.used < thinks && pick.state !== 'researching' ? 'text-th-war' : ''}>{thinks} ({Math.max(0, computing.made - computing.used)} free)</b></li>}
          </ul>
          {pick.at && <p className="raise-says">The factory makes nothing else meanwhile, and builds prototypes out of our stores.</p>}
          {pick.progress > 0 && <div className="research-bar"><i style={{ width: `${pick.progress * 100}%` }} /><span>{Math.round(pick.progress * 100)}% done</span></div>}
          {pick.state === 'researching' ? <button type="button" className="page-two" data-order={`Lay ${pick.name} aside`} onClick={stop}>Lay it aside</button> : pick.state !== 'locked' && <button type="button" className="page-go" data-order={`Study ${pick.name}`} onClick={start}>Begin</button>}
          {pick.why && <p className="text-th-war">{pick.why}.</p>}
        </>}
        {pick.state === 'known' && <p className="raise-says">We know this.</p>}
        {msg && <p role="status" className={msg.bad ? 'text-th-war' : ''}>{msg.text}</p>}
        {leaks.length > 0 && <><h3>Secrets on the move</h3><ul className="research-opens">{leaks.slice(0, 4).map((l, i) => <li key={i}>{l.ours ? <span className="text-th-war">{nameOf(l.who)} went after our {by.get(l.id)?.name.toLowerCase()}.</span> : <>We took {Math.round(l.share * 100)}% of {by.get(l.id)?.name.toLowerCase()} from {nameOf(l.who)}.</>}</li>)}</ul></>}
      </aside>
    </div>
  );
}
