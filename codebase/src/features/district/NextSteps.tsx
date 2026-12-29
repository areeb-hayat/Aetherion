/** What to do next (docs/SPEC_REALISM.md 18.1): the best step in one province, and the best over the whole country. It says so; the player says yes. */
import { useEffect, useMemo, useState } from 'react';
import { Shot, shotOfBase, shotOfBuilding } from '@/features/living/Shot';
import { money, signedMoney } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { mapControl } from '@/map/mapControl';
import { useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { lookFurther, sayYes, stepsFor, useAllSteps, within, type Step } from '@/store/nextSteps';
import { useOccupation } from '@/store/occupation';
import { useRoadStore } from '@/store/roadStore';
import { openPage } from '@/store/pages';
import { useSimStore } from '@/store/simStore';
import { freePurse, turnsFor } from '@/store/works';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';

const picture = (s: Step) => (s.shot === 'PORT' ? shotOfBase('NAVAL_YARD') : shotOfBuilding(s.shot));
/** What it costs, takes and brings, in one line. */
export const stepSays = (s: Step): string => [s.cost > 0 ? (s.days > 7 ? `${money(s.cost / turnsFor(s.days))} a turn` : money(s.cost)) : 'No price', s.days > 0 ? turnWord(s.days) : 'at once', s.cost > 0 && s.days > 7 ? `${money(s.cost)} in all` : '', Math.abs(s.gain) >= 52_000 ? `${signedMoney(s.gain / 52)} a turn once it runs` : ''].filter(Boolean).join(', ');

export function useStepsOf(pid: number, most: number): Step[] {
  const sites = useBuildingStore((s) => s.sites), hurt = useBuildingStore((s) => s.hurt), projects = useEconomyStore((s) => s.projects), roads = useRoadStore((s) => s.rev), land = useOccupation((s) => s.land), turn = useSimStore((s) => Math.floor(s.gameHours / 168));
  return useMemo(() => stepsFor(pid, most), [pid, most, sites, hurt, projects, roads, land, turn]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The advice on a province's own paper. */
export function StepsHere({ pid }: { pid: number }) {
  const steps = useStepsOf(pid, 3), treasury = useSimStore((s) => s.treasury), [msg, setMsg] = useState('');
  if (!steps.length) return null;
  return (
    <section data-testid="next-steps" className="mb-2 border-th border-th-line bg-th-header p-2">
      {steps.map((s, i) => (
        <div key={s.id} className={i ? 'mt-2 border-t border-th-hair pt-2' : ''}>
          <div className="flex gap-2">
            {i === 0 && <Shot src={picture(s)} className="h-[4.5rem] w-24 shrink-0" />}
            <div className="min-w-0 flex-1">
              {i === 0 && <p className="text-th-label text-th-muted">Best next step</p>}
              <p className="text-th-row font-semibold">{s.text}</p>
              <p className="text-th-label">{s.why}.{i === 0 && s.also ? ` It brings ${s.also.charAt(0).toLowerCase()}${s.also.slice(1)}.` : ''}</p>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <p className="min-w-0 flex-1 text-th-label text-th-muted">{stepSays(s)}</p>
            <Button className="shrink-0" title={s.cost / turnsFor(s.days) > treasury ? `The first turn costs ${money(s.cost / turnsFor(s.days))}, more than we have` : undefined} disabled={s.cost / turnsFor(s.days) > treasury} onClick={() => { if (s.ask) return openPage({ kind: 'build', pid: s.pid, code: s.ask }); const r = s.go(); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{s.ask ? 'See it' : 'Do it'}</Button>
          </div>
        </div>
      ))}
      {msg && <p role="status" className="pt-1 text-th-label text-th-war">{msg}</p>}
    </section>
  );
}

const SHARES = [0.25, 0.5, 0.75, 1] as const;
/** The whole country's list: a sum, what fits in it, and one yes. */
export function StepsList() {
  const { steps, seen, of } = useAllSteps(), turn = useSimStore((s) => Math.floor(s.gameHours / 168)), running = useTurns((s) => s.running), owners = useWorldStore((s) => s.sovereigntyRev); useSimStore((s) => s.treasury);
  const [share, setShare] = useState<number>(0.5), [off, setOff] = useState<ReadonlySet<string>>(new Set()), [msg, setMsg] = useState('');
  useEffect(() => {
    if (running) return; let id = 0;
    const on = () => { if (!lookFurther(7)) id = requestAnimationFrame(on); }; id = requestAnimationFrame(on);
    return () => cancelAnimationFrame(id);
  }, [turn, running, owners]);
  const sum = freePurse() * share, fits = within(steps.filter((s) => !off.has(s.id)), sum), picked = new Set(fits.map((s) => s.id)), cost = fits.reduce((n, s) => n + s.cost, 0), gain = fits.reduce((n, s) => n + s.gain, 0);
  const shown = [...fits, ...steps.filter((s) => !picked.has(s.id)).slice(0, Math.max(5, 30 - fits.length))];
  const show = (pid: number) => { const c = useWorldStore.getState().provinces.get(pid)?.centroid; useUIStore.getState().select(pid); if (c) mapControl.focus(c[0], c[1]); };
  return (
    <div data-testid="steps-list">
      <p className="text-th-row">What each province needs most, the best first. Set a sum, take out what you do not want, and say yes.</p>
      <div className="my-2 flex items-center gap-2" role="radiogroup" aria-label="How much to spend">
        <span className="text-th-row">Spend up to</span>
        {SHARES.map((x) => <button key={x} role="radio" data-noorder data-plain aria-checked={share === x} style={share === x ? { color: 'var(--th-panel)' } : undefined} onClick={() => setShare(x)} className={`min-h-8 border-th border-th-line px-2 text-th-row ${share === x ? 'bg-th-ink font-semibold text-th-panel' : 'bg-transparent'}`}>{money(freePurse() * x)}</button>)}
      </div>
      {seen < of && <p className="text-th-label text-th-muted">Asking the provinces: {seen} of {of}</p>}
      <div className="sticky top-0 z-[1] flex items-center gap-2 border-y-th border-th-line bg-th-panel py-1">
        <span className="min-w-0 flex-1 text-th-row"><b>{fits.length}</b> {fits.length === 1 ? 'step' : 'steps'}, <b>{money(cost)}</b>{gain >= 52_000 ? <>, brings <b>{money(gain / 52)}</b> a turn</> : null}</span>
        <Button disabled={!fits.length || running} onClick={() => { const r = sayYes(fits); setOff(new Set()); setMsg(`${r.done} begun for ${money(r.spent)}.${r.no.length ? ` ${r.no.length} could not be: ${r.no[0].reason.toLowerCase()}.` : ''}`); }}>Yes to {fits.length === 1 ? 'it' : `these ${fits.length}`}</Button>
      </div>
      {msg && <p role="status" className="pt-1 text-th-label">{msg}</p>}
      {!steps.length && seen >= of && <p className="py-2 text-th-row text-th-muted">Nothing worth its price waits anywhere. Research or materials would open more.</p>}
      {shown.map((s) => (
        <div key={s.id} className={`flex items-start gap-2 border-b border-th-hair py-2 ${picked.has(s.id) ? '' : 'opacity-60'}`}>
          <input type="checkbox" data-noorder aria-label={`${s.text}, ${useWorldStore.getState().provinces.get(s.pid)?.name}`} className="mt-1 h-5 w-5 shrink-0 accent-[var(--th-ink)]" checked={!off.has(s.id)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(s.id)) n.add(s.id); return n; })} />
          <button data-noorder data-plain className="min-w-0 flex-1 bg-transparent text-left hover:underline" title="Show on the map" onClick={() => show(s.pid)}>
            <span className="block text-th-row font-semibold">{s.text}, {useWorldStore.getState().provinces.get(s.pid)?.name}</span>
            <span className="block text-th-label">{s.why}.</span>
            <span className="block text-th-label text-th-muted">{stepSays(s)}{picked.has(s.id) || off.has(s.id) ? '' : '. Does not fit in the sum'}</span>
          </button>
        </div>
      ))}
    </div>
  );
}
