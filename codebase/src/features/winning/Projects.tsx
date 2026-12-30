/** National projects (docs/SPEC_SHIP.md 9): what is being built, in stages, and what we could begin; each stage fast, cheap or safe. */
import { useState } from 'react';
import { PROJECT, PROJECTS, WAYS, type ProjectId, type Way } from '@/config/projects';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { playerActor } from '@/store/diplomacyStore';
import { openTopic, showPlace } from '@/store/askOrder';
import { doneBy, dropProject, headOf, nextStage, offered, partOf, runsOf, stageOf, startProject, useProjects, type Run } from '@/store/projects';
import { afterSays, outlook, priceEach, priceSays } from '@/store/works';
import { Paused } from '@/features/money/Money';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Shot, shot } from '@/features/living/Shot';
import { Painted } from '@/ui/icons/Painted';
import { Button, Section } from '@/ui/kit';
import { OurWonder, OurWonders } from './OurWonder';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
/** What a finished project brings, in a few words. */
export function brings(what: ProjectId): string {
  const d = PROJECTS[what], out: string[] = [];
  if (d.always) out.push(d.always);
  if (d.growth) out.push(`growth +${(d.growth[0] * 100).toFixed(1)}% a year for ${d.growth[1]} years`);
  if (d.support) out.push(`support\u00a0+${d.support}`);
  if (d.fame) out.push(`standing\u00a0+${d.fame}`);
  if (d.calm) out.push(`unrest\u00a0−${d.calm}`);
  return out.join(', ');
}
export function Ways({ what, onPick, blocked }: { what: ProjectId; onPick: (w: Way) => void; blocked?: string | null }) {
  const me = playerActor() ?? '', treasury = useSimStore((s) => s.treasury), view = outlook();
  return (
    <div className="grid grid-cols-3 gap-2" data-testid="ways">
      {(Object.keys(WAYS) as Way[]).map((w) => { const { cost, turns } = stageOf(me, what, w), short = treasury < cost / turns, p = priceEach(cost, {}, turns * 7); return (
        <button key={w} disabled={!!blocked || short} title={blocked ?? (short ? `The first turn costs ${money(cost / turns)}` : `${WAYS[w].says} ${priceSays(p)} ${afterSays(p, view)}`)} onClick={() => onPick(w)} className="border border-th-line bg-th-panel p-2 text-left leading-tight enabled:hover:border-th-action disabled:opacity-50">
          <b className="block text-th-row">{WAYS[w].label}</b><span className="block text-th-label">{turnsText(turns)}</span><span className="block text-th-label tabular-nums">{money(cost / turns)} a turn</span><span className="block text-th-label tabular-nums text-th-muted">{money(cost)} in all</span><span className={`block text-th-label ${WAYS[w].risk ? 'text-th-war' : 'text-th-good'}`}>{WAYS[w].risk ? `${Math.round(WAYS[w].risk * 100)}% risk` : 'No risk'}</span>
        </button>); })}
    </div>
  );
}
function RunCard({ r }: { r: Run }) {
  const d = PROJECTS[r.what], [msg, setMsg] = useState<string | null>(null), [sure, setSure] = useState(false), left = Math.max(1, Math.ceil((r.until - useSimStore.getState().gameHours) / 168));
  return (
    <div data-testid="project" className={`p-3 ${r.waits !== undefined ? 'border border-th-action' : 'bg-th-header'}`}>
      <button data-noorder data-plain onClick={() => showPlace(r.pid)} title="Show it on the map" className="flex w-full items-center gap-3 text-left">{r.own ? <Shot src={shot(`lm-${r.own.piece}`)} className="h-14 w-14 shrink-0 object-cover" /> : <Painted name={d.icon} size={32} />}<span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{headOf(r)}</b><span className="block text-th-label text-th-muted">{place(r.pid)}</span></span></button>
      <ol className="mt-3 flex gap-1" aria-label={`Stage ${r.stage + 1} of ${d.stages.length}`}>{d.stages.map((s, i) => <li key={s} title={s} className="h-2 flex-1 overflow-hidden bg-th-hair"><span className="block h-full bg-th-good transition-all duration-th" style={{ width: `${i < r.stage ? 100 : i === r.stage ? partOf(r) * 100 : 0}%` }} /></li>)}</ol>
      <p className="mt-2 flex justify-between gap-2 text-th-label"><span><b>{d.stages[r.stage]}</b>{r.hitch ? ', after a setback' : ''}</span><span className="text-th-muted">{r.waits !== undefined ? 'Waits for our word' : `${turnsText(left)} left`}</span></p>
      {r.waits !== undefined && <div className="mt-2"><Ways what={r.what} onPick={(w) => order(`${headOf(r)}: ${WAYS[w].label.toLowerCase()}`, () => { const x = nextStage(r.id, w); setMsg(x.ok ? null : x.reason ?? null); return x; })} /><p className="mt-1 text-th-label text-th-muted">Say nothing for {PROJECT.waits} turns, and it goes on the safe way.</p></div>}
      <Paused id={r.id} />
      <div className="mt-2 flex gap-2"><Button data-noorder={!sure || undefined} kind={sure ? 'danger' : 'secondary'} title="Half of what we paid for this stage comes back. People remember it." onClick={() => (sure ? order(`Give up ${headOf(r)}`, () => dropProject(r.id)) : setSure(true))}>{sure ? 'Yes, give it up' : 'Give it up'}</Button></div>
      {msg && <p role="status" className="mt-1 text-th-label text-th-war">{msg}</p>}
    </div>
  );
}
export function Projects() {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useProjects();
  const me = playerActor() ?? '', runs = runsOf(me), list = offered(me).filter((o) => o.why !== 'Under way'), done = Object.keys(doneBy(me)) as ProjectId[], [open, setOpen] = useState<ProjectId | null>(null), [msg, setMsg] = useState<string | null>(null);
  const row = (o: (typeof list)[number]) => {
    const d = PROJECTS[o.what], on = open === o.what, cheap = stageOf(me, o.what, 'safe');
    return (
      <div key={o.what} data-testid={`offer-${o.what}`} className="border-b border-th-hair py-2 last:border-b-0">
        <button data-noorder data-plain aria-expanded={on} onClick={() => { setOpen(on ? null : o.what); setMsg(null); }} className="flex min-h-11 w-full items-center gap-3 text-left"><Painted name={d.icon} size={32} /><span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{d.label}</b><span className="block text-th-label text-th-muted">{brings(o.what)}</span></span><span className="shrink-0 text-right text-th-label tabular-nums">{money(cheap.cost)}<span className="block text-th-muted">a stage</span></span></button>
        {on && <div className="mt-2 space-y-2"><p className="text-th-label">{d.says} {d.stages.length} stages, at {place(o.at.id)}.</p>{o.why?.startsWith('Needs research') ? <Button data-noorder onClick={() => openTopic('build.research')}>{o.why}</Button> : <Ways what={o.what} blocked={o.why} onPick={(w) => order(`Begin ${d.label}`, () => { const x = startProject(o.what, w); setMsg(x.ok ? null : x.reason ?? null); if (x.ok) setOpen(null); return x; })} />}{o.why && !o.why.startsWith('Needs research') && <p className="text-th-label text-th-war">{o.why}.</p>}{msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}</div>}
      </div>
    );
  };
  return (
    <div data-testid="projects">
      <p className="mb-2 flex items-baseline justify-between text-th-row font-semibold"><span>Under way</span><span className="text-th-label text-th-muted">{runs.length} of {PROJECT.atOnce}</span></p>
      {runs.length ? <div className="space-y-2">{runs.map((r) => <RunCard key={r.id} r={r} />)}</div> : <p className="text-th-row text-th-muted">Nothing yet. Two can be built at once.</p>}
      <p className="mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">The three great works</p><p className="text-th-label text-th-muted">All three, and we win by progress.</p>
      {list.filter((o) => PROJECTS[o.what].great).map(row)}
      <OurWonders />
      <OurWonder />
      <Section id="projects.all" title="For the country" summary={`${list.filter((o) => !PROJECTS[o.what].great).length}`} defaultOpen>{list.filter((o) => !PROJECTS[o.what].great).map(row)}</Section>
      {done.length > 0 && <Section id="projects.done" title="Finished" summary={`${done.length}`}>{done.map((w) => <p key={w} className="flex items-center gap-2 py-1 text-th-row"><Painted name={PROJECTS[w].icon} size={20} />{PROJECTS[w].label}</p>)}</Section>}
    </div>
  );
}
