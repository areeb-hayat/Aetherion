/** THE FACTORY'S BOARD (docs/SPEC_CLEAR_PLAY.md 8; the owner's pick of three, 2026-12-28): a wide sheet over the map. What it does now stands on top; under it every design of its kind is a photograph, and lines show what leads to what.
 *  Build and Research are the same board. At the right the picked one, large, with one button. The list of all factories is the same sheet. */
import { Cure } from '@/ui/Cure';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { money } from '@/lib/format';
import { BOARD, DESIGNS, PLANTS } from '@/config/armsDictionary';
import { drawsGw } from '@/config/grid';
import { gwText } from '@/store/grid';
import { turnsText } from '@/lib/turnText';
import { pathShot } from '@/features/hud/PathCard';
import { Shot, shotOfBuilding } from '@/features/living/Shot';
import { Paused } from '@/features/money/Money';
import { usePaperStore } from '@/features/theatre/paperStore';
import { showWorks } from '@/store/askOrder';
import { useBuildingStore } from '@/store/buildings';
import { allFactories, boardOf, buildAfter, doing, factoryName, onLeave, pickedOf, restOf, techOf, thenOf, type Bar, type Button as Act } from '@/store/factoryBoard';
import { closeFactory, openFactories, openFactory, useFactory, type FactoryTab } from '@/store/factoryOpen';
import { addLine, plantView, setBomb, setMore, usePlants } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { openMarket } from '@/store/marketOpen';
import { Flag } from '@/ui/Flag';
import { STATION } from '@/store/atom';
import './factory.css';
import { signOfBuilding, signOfDesign, signOfStudy } from '@/config/signs';
import { Painted } from '@/ui/icons/Painted';
import { TECHS } from '@/config/research';

onLeave(closeFactory);
const Track = ({ bar, label, thin }: { bar: Bar; label?: string; thin?: boolean }) => (
  <span className={`fac-bar ${thin ? 'fac-thin' : ''}`} role="meter" aria-label={label ?? 'How far it is'} aria-valuemin={0} aria-valuemax={bar.all} aria-valuenow={bar.done}><i style={{ width: `${Math.round(bar.share * 100)}%` }} className={bar.share >= 1 ? 'fac-full' : ''} /></span>
);
/** What it makes by its own sign; a step that is only studied by that of the study. */
const signFor = (id: string) => signOfDesign(id) ?? signOfStudy(id, TECHS.find((t) => t.id === id)?.unlocks ?? []);
const shotFor = (id: string): string => (id in DESIGNS ? pathShot(id) : shotOfBuilding(STATION));

function Go({ act, say, kind = 'fac-go' }: { act: Act; say: (s: string) => void; kind?: string }) {
  return <button data-plain className={kind} title={act.hint} onClick={() => { const r = act.run(); say(r.ok ? '' : r.reason ?? 'Not possible'); }}>{act.label}{act.hint && kind === 'fac-go' ? <small>{act.hint}</small> : null}</button>;
}

/** What comes after: another one, a number, without end, or rest; after research: build one. */
function Then({ id }: { id: string }) {
  const job = plantView(id)?.job, own = job && doing(id, job.own).what;
  if (job) return <div className="fac-then" data-testid="factory-job"><span>Then {own ? `goes on with ${own}` : 'rests'}</span><button data-noorder data-plain onClick={() => { closeFactory(); openMarket('orders'); }}>The order</button></div>;
  const t = thenOf(id); if (!t) return null;
  if (t.kind === 'research') return t.what ? (
    <div className="fac-then" data-testid="factory-then"><span>Then</span>
      <button data-plain aria-pressed={t.build} onClick={() => buildAfter(id, true)}>Build it</button><button data-plain aria-pressed={!t.build} onClick={() => buildAfter(id, false)}>Rest</button></div>
  ) : null;
  const n = t.more;
  return (
    <div className="fac-then" data-testid="factory-then"><span>Then</span>
      <button data-plain aria-pressed={n === 0} onClick={() => setMore(id, 0)}>Rest</button>
      <span className={`fac-count ${n ? 'fac-count-on' : ''}`}><button data-plain aria-label="One fewer" disabled={!n} onClick={() => setMore(id, (n ?? 1) - 1)}>−</button><b>{n === null ? 'any' : n} more</b><button data-plain aria-label="One more" disabled={n === null} onClick={() => setMore(id, (n ?? 0) + 1)}>+</button></span>
      <button data-plain aria-pressed={n === null} onClick={() => setMore(id, null)}>Without end</button></div>
  );
}

function Top({ id, tab, say }: { id: string; tab: FactoryTab; say: (s: string) => void }) {
  const v = plantView(id)!, now = doing(id), rest = restOf(id), all = allFactories().length;
  return (
    <header className="fac-top">
      <div className="fac-name fac-name-sign"><Painted name={signOfBuilding(PLANTS[v.kind].code)!} size={32} /><h2>{factoryName(id)}</h2><p>{v.job && <Flag iso2={useWorldStore.getState().nations.get(v.job.buyer)?.flag ?? null} className="mr-1 h-4" />}{now.word}{now.what ? `: ${now.what}` : ''}{v.job ? ` for ${useWorldStore.getState().nations.get(v.job.buyer)?.name ?? v.job.buyer}` : ''}</p></div>
      <div className="fac-now">
        {v.bar && v.level > 0 ? <><p><span>{turnsText(v.bar.left)} left</span><b>{v.bar.done} of {v.bar.all}</b></p><Track bar={v.bar} /></> : <p className="fac-none">{rest?.says ?? v.says}</p>}
        <div className="fac-costs"><span>{v.study ? `${money(v.study.cost)} a turn` : v.perTurn > 0 ? `${money(v.cost)} a turn` : v.rest === 'setting' ? `Setting up, ${money(v.tool.cost / v.tool.turns)} a turn` : 'Costs nothing now'}, {gwText(drawsGw(PLANTS[v.kind].code))} GW of Power</span><Then id={id} /></div>
      </div>
      <div role="tablist" aria-label="The board" className="fac-tabs">{(['build', 'research'] as const).map((t) => <button key={t} role="tab" data-noorder data-plain aria-selected={tab === t} onClick={() => useFactory.setState({ tab: t })}>{t === 'build' ? 'Build' : 'Research'}</button>)}</div>
      {all > 1 && <button data-noorder data-plain className="fac-all" onClick={openFactories}>All {all}</button>}
      <button data-noorder data-plain className="fac-x" aria-label="Close" title="Close (Esc)" onClick={closeFactory}>×</button>
      {rest && v.rest !== 'order' && <p className="fac-rest" role="status"><span>{rest.says}</span>{rest.act && <Go act={rest.act} say={say} kind="fac-two" />}<Paused id={`line:${id}`} /></p>}
    </header>
  );
}

const CELL = { gx: 66, gy: 24 };
function Tree({ id, tab, pick }: { id: string; tab: FactoryTab; pick: string }) {
  const nodes = boardOf(id), by = new Map(nodes.map((n) => [n.id, n])), cols = Math.max(...nodes.map((n) => n.col)) + 1, rows = Math.max(...nodes.map((n) => n.row)) + 1, box = useRef<HTMLDivElement>(null), [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { const el = box.current!, see = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); see.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight }); return () => see.disconnect(); }, []);
  // the pictures keep a size that can be read: they grow into the room there is, and the board scrolls where there is too little
  const least = cols > 4 ? 40 : CELL.gx, gy = rows > 3 ? 14 : CELL.gy, wide = size.w - 50, w = Math.floor(Math.max(180, Math.min(300, (wide - (cols - 1) * least) / cols))), h = Math.floor(Math.max(112, Math.min(206, (size.h - 46 - (rows - 1) * gy) / rows))), gx = Math.floor(Math.min(130, Math.max(least, cols > 1 ? (wide - cols * w) / (cols - 1) : 0)));
  const x = (c: number) => 24 + c * (w + gx), y = (r: number) => 22 + r * (h + gy);
  useEffect(() => { box.current?.querySelector<HTMLElement>(`[data-node="${pick}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [pick, id]);
  return (
    <div ref={box} className="fac-tree hud-scroll" data-testid="factory-tree">
      <div style={{ position: 'relative', width: x(cols - 1) + w + 24, height: y(rows - 1) + h + 22 }}>
        <svg aria-hidden width="100%" height="100%">{[...nodes].sort((a, b) => Number(a.open) - Number(b.open)).flatMap((n) => n.from.map((f) => { const p = by.get(f)!, x1 = x(p.col) + w, y1 = y(p.row) + h / 2, x2 = x(n.col), y2 = y(n.row) + h / 2, m = x2 - gx / 2; return <polyline key={`${f}${n.id}`} points={`${x1},${y1} ${m},${y1} ${m},${y2} ${x2},${y2}`} className={n.open ? 'fac-line fac-line-open' : 'fac-line'} />; }))}</svg>
        {nodes.map((n) => { const s = n[tab]; return (
          <button key={n.id} data-noorder data-plain data-node={n.id} aria-pressed={pick === n.id} className={`fac-node ${s.lit ? '' : 'fac-dark'}`} style={{ left: x(n.col), top: y(n.row), width: w, height: h }} onClick={() => useFactory.setState({ pick: n.id })}>
            <Shot src={shotFor(n.id)} className="fac-shot" /><i className="fac-sign"><Painted name={signFor(n.id)} size={20} /></i><b>{n.name}</b>{s.bar ? <Track bar={s.bar} thin label={s.says} /> : <span>{s.says}</span>}
          </button>); })}
      </div>
    </div>
  );
}

function Picked({ id, pick, tab, say, msg }: { id: string; pick: string; tab: FactoryTab; say: (s: string) => void; msg: string }) {
  const p = pickedOf(id, pick, tab), v = plantView(id)!;
  return (
    <aside className="fac-side" data-testid="factory-picked">
      <Shot src={shotFor(pick)} className="fac-large" />
      <h3>{p.name}</h3>
      <div className="fac-mid hud-scroll"><p>{p.says}</p>
      {p.facts.length > 0 && <dl>{p.facts.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>}
      {p.note && <p className="fac-note">{p.note}</p>}</div>
      {msg && <p role="alert" className="fac-bad">{msg} <Cure plain="fac-two" why={msg} onGo={closeFactory} /></p>}
      {p.state && <p className="fac-state">{p.state}</p>}
      {p.act && <Go act={p.act} say={say} kind={p.state ? 'fac-two' : 'fac-go'} />}
      <div className="fac-more">
        {v.bomb && <Go act={{ label: v.bomb.on ? 'Go back to missiles' : v.bomb.made ? 'Build nuclear warheads' : 'Work on the nuclear warhead', run: () => setBomb(id, !v.bomb!.on) }} say={say} kind="fac-two" />}
        {!v.growing && v.level > 0 && v.level < v.most && <Go act={{ label: `Add a line, ${money(v.growCost)}`, hint: `It has ${v.level} of ${v.most}. Each works as fast as the first.`, run: () => addLine(id) }} say={say} kind="fac-two" />}
        {v.growing && <p>One more line in {v.growing}</p>}
        <button data-noorder data-plain className="fac-two" onClick={() => { closeFactory(); showWorks(v.pid, id); }}>The building</button>
      </div>
    </aside>
  );
}

function Board({ id }: { id: string }) {
  const tab = useFactory((s) => s.tab), chosen = useFactory((s) => s.pick), [msg, setMsg] = useState(''), v = plantView(id);
  useEffect(() => setMsg(''), [id, tab, chosen]);
  const gone = !v; useEffect(() => { if (gone) closeFactory(); }, [gone]);
  if (!v) return null;
  const ids = Object.keys(BOARD[v.kind]), now = v.studyId ? ids.find((d) => techOf(d) === v.studyId) : undefined, first = tab === 'research' ? now ?? boardOf(id).find((n) => n.research.lit && n.research.says !== 'Known')?.id : undefined;
  const pick = chosen && ids.includes(chosen) ? chosen : first ?? (ids.includes(v.design) ? v.design : ids[0]);
  return (<>
    <Top id={id} tab={tab} say={setMsg} />
    {v.level === 0 ? <div className="fac-grow"><Shot src={shotOfBuilding(PLANTS[v.kind].code)} className="fac-large" /><div><h3>It makes ammunition</h3><p>{v.growing ? `It grows into a weapons factory: ${v.growing}.` : 'Grown into a weapons factory it goes on making ammunition, and makes what the infantry carries as well.'}</p>{!v.growing && <Go act={{ label: 'Grow it into a weapons factory', hint: money(v.growCost), run: () => addLine(id) }} say={setMsg} />}{msg && <p role="alert" className="fac-bad">{msg}</p>}</div></div>
      : <div className="fac-body"><Tree id={id} tab={tab} pick={pick} /><Picked id={id} pick={pick} tab={tab} say={setMsg} msg={msg} /></div>}
  </>);
}

/** Every factory of ours, the idle first. */
function All() {
  const all = allFactories(), [msg, setMsg] = useState(''), idle = all.filter((f) => plantView(f.id)!.rest === 'order').length;
  return (<>
    <header className="fac-top"><div className="fac-name"><h2>All factories</h2><p>{all.length ? idle ? `${idle} of ${all.length} rest${idle === 1 ? 's' : ''}` : `All ${all.length} have work` : 'We have none'}</p></div><div className="fac-now">{msg && <p role="alert" className="fac-bad">{msg}</p>}</div>
      <button data-noorder data-plain className="fac-x" aria-label="Close" title="Close (Esc)" onClick={closeFactory}>×</button></header>
    <div className="fac-list hud-scroll" data-testid="all-factories">
      {!all.length && <p className="p-4 text-th-row">We have no factory for arms yet. Build one on the map: Build, then Factories.</p>}
      {all.map((f) => { const v = plantView(f.id)!, now = doing(f.id), rest = restOf(f.id); return (
        <div key={f.id} className="fac-row" data-factory={f.id}>
          <button data-noorder data-plain className="fac-row-open" onClick={() => openFactory(f.id)}>
            <Shot src={!v.study && v.rest !== null && v.rest !== 'setting' ? shotOfBuilding(PLANTS[v.kind].code) : shotFor(v.study ? Object.keys(BOARD[v.kind]).find((d) => techOf(d) === v.studyId) ?? v.design : v.design)} className="fac-row-shot" />
            <span className="fac-row-name"><b>{f.name}</b><small>{now.word}{now.what ? `: ${now.what}` : ''}</small></span>
          </button>
          <span className="fac-row-bar">{v.bar && v.level > 0 ? <><small>{turnsText(v.bar.left)} left</small><Track bar={v.bar} thin /></> : null}{rest && <small className={v.rest === 'order' ? '' : 'fac-bad'}>{rest.says}</small>}</span>
          {rest?.act ? <Go act={rest.act} say={setMsg} kind="fac-two" /> : <span />}
        </div>); })}
    </div>
  </>);
}

export function FactoryHost() {
  const at = useFactory((s) => s.at), list = useFactory((s) => s.list), up = at !== null || list, box = useRef<HTMLDivElement>(null);
  usePlants((s) => s.lines); usePlants((s) => s.studies); usePlants((s) => s.made); useStockpiles((s) => s.rev); useBuildingStore((s) => s.hurt); useSimStore((s) => Math.floor(s.gameHours / 24)); useSimStore((s) => Math.round(s.treasury / 1e6));
  // whatever is asked for on the map takes its place
  const asked = useUIStore((s) => s.pick !== null || s.confirm !== null || s.topic !== null || s.thing !== null || s.subject !== null), was = useRef(asked);
  useEffect(() => { if (asked && !was.current) closeFactory(); was.current = asked; }, [asked]);
  useEffect(() => { if (up && asked) useUIStore.setState({ topic: null, thing: null, subject: null, confirm: null, pick: null }); }, [up]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!up) return;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.code !== 'Escape' || usePaperStore.getState().message) return; e.stopImmediatePropagation(); e.preventDefault(); closeFactory(); };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [up]);
  return (
    <AnimatePresence>
      {up && (
        <motion.section ref={box} tabIndex={-1} key="factory" data-hud data-testid="factory-board" data-card-title={at ? factoryName(at) : 'All factories'} role="dialog" aria-label={at ? factoryName(at) : 'All factories'} className="paper fac pointer-events-auto" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: M.duration.base, ease: [0.2, 0.7, 0.3, 1] }}>
          {at ? <Board key={at} id={at} /> : <All />}
        </motion.section>
      )}
    </AnimatePresence>
  );
}
