/** Our own wonder (docs/SPEC_REALISM.md 18.7): choose what, in which city, and its name; then it is built in stages like any great work. */
import { useState } from 'react';
import { OUR_WONDER, WONDER_FORMS, WONDER_FORM_IDS, type WonderForm } from '@/config/ourWonder';
import { PROJECTS } from '@/config/projects';
import { LANDMARK_GIVES } from '@/config/landmarks';
import { givesWords } from '@/features/district/Landmarks';
import { lookOf } from '@/features/living/world/stands';
import { Shot, shot } from '@/features/living/Shot';
import { compact } from '@/lib/format';
import { showPlace } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { beginWonder, formTaken, wonderBrings, wonderCities, wonderName } from '@/store/ourWonder';
import { useProjects, whyNotProject } from '@/store/projects';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { Button, Section } from '@/ui/kit';
import { brings, Ways } from './Projects';

const SHOWN = 6;
export function OurWonder() {
  const me = playerActor() ?? '', [form, setForm] = useState<WonderForm | null>(null), [at, setAt] = useState<number | null>(null), [name, setName] = useState<string | null>(null), [all, setAll] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const wait = whyNotProject(me, 'wonder'), D = PROJECTS.wonder;
  if (!me || wait === 'Under way') return null;
  const cities = wonderCities(me), city = cities.find((c) => c.pid === at) ?? cities[0];
  if (!city) return null;
  const faith = lookOf(me, useWorldStore.getState().provinces.get(city.pid)!.centroid).faith, called = form ? name ?? wonderName(city.name, form, faith) : '';
  return (
    <Section id="projects.wonder" title={D.label} summary={wait ?? 'One in ten years'}>
      <p className="mb-2 text-th-label">{D.says} It takes years and much money, and it stands for good.</p>
      <div className="grid grid-cols-2 gap-2" data-testid="wonder-forms">{WONDER_FORM_IDS.map((f) => { const s = WONDER_FORMS[f].shape(faith), taken = formTaken(f); return (
        <button key={f} data-noorder disabled={taken} aria-pressed={form === f} title={taken ? 'We have one of these' : s.says} onClick={() => { setForm(form === f ? null : f); setName(null); setMsg(null); }} className={`border p-1 text-left leading-tight disabled:opacity-50 ${form === f ? 'border-th-action bg-th-header' : 'border-th-line bg-th-panel enabled:hover:border-th-action'}`}>
          <Shot src={shot(`lm-${s.piece}`)} className="h-28 w-full object-cover" /><b className="mt-1 block px-1 text-th-row">{WONDER_FORMS[f].label}</b><span className="block px-1 pb-1 text-th-label text-th-muted">{taken ? 'We have one' : LANDMARK_GIVES[WONDER_FORMS[f].kind].label}</span>
        </button>); })}</div>
      {form && <div className="mt-3 space-y-3" data-testid="wonder-plan">
        <div><p className="mb-1 text-th-label text-th-muted">In which city</p><div className="flex flex-wrap gap-1">{(all ? cities.slice(0, 40) : cities.slice(0, SHOWN)).map((c) => <button key={c.pid} data-noorder aria-pressed={c.pid === city.pid} title={`${compact(c.people)} people`} onClick={() => { setAt(c.pid); setName(null); showPlace(c.pid); }} className={`min-h-8 border px-2 text-th-label ${c.pid === city.pid ? 'border-th-action bg-th-header font-semibold' : 'border-th-line'}`}>{c.name}</button>)}{!all && cities.length > SHOWN && <button data-noorder onClick={() => setAll(true)} className="min-h-8 px-2 text-th-label underline">More cities</button>}</div></div>
        <label className="block text-th-label text-th-muted">Its name<input value={called} maxLength={OUR_WONDER.nameLength} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} className="mt-1 block min-h-9 w-full border border-th-line bg-th-panel px-2 text-th-row text-th-ink" /></label>
        <ul className="text-th-label">{givesWords({ holder: me, shut: null, taken: false, ...wonderBrings(form, city.pid) }, city.name).map((w) => <li key={w}>{w}</li>)}<li>When it stands: {brings('wonder')}</li></ul>
        <p className="text-th-label text-th-muted">{D.stages.length} stages. The price is for the first; each stage is paid when it begins.</p>
        <Ways what="wonder" blocked={wait} onPick={(w) => order(`Begin ${called}`, () => { const x = beginWonder(form, city, called, faith, w); setMsg(x.ok ? null : x.reason ?? null); if (x.ok) { setForm(null); setName(null); document.querySelector('[data-testid="projects"]')?.scrollIntoView({ block: 'start' }); } return x; })} />
        {msg && <p role="status" className="text-th-label text-th-war">{msg}.</p>}
      </div>}
    </Section>
  );
}
/** The ones that stand. */
export function OurWonders() {
  const me = playerActor(), list = useProjects((s) => s.wonders).filter((w) => w.nation === me);
  return list.length ? <div className="mt-3 space-y-2" data-testid="our-wonders">{list.map((w) => (
    <div key={w.name} className="flex items-center gap-3 bg-th-header p-2"><Shot src={shot(`lm-${w.piece}`)} className="h-16 w-16 shrink-0 object-cover" /><p className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{w.name}</b><span className="text-th-label text-th-muted">{w.says}</span></p><Button data-noorder onClick={() => showPlace(w.pid)}>Show</Button></div>))}</div> : null;
}
