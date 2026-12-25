/** DEV ONLY art playground (/dev/theatre). Not part of the game build. */
import { useState } from 'react';
import { Button } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import { CommandBoard } from './CommandBoard';
import { demoMessage } from './demoMessages';
import { FaceBrowser } from './FaceBrowser';
import { DEPARTMENTS } from './DepartmentRegistry';
import { EXPRESSIONS } from './ExpressionResolver';
import { MessageStage } from './MessageRenderer';
import { VARIANTS } from './MessageThemeResolver';
import type { Light } from './PaperMaterialSystem';
import { POSES } from './PoseResolver';
import { generalsOf, roster } from './stubData';
import type { DepartmentId, ExpressionId, PoseId, VariantId } from './types';

const q = new URLSearchParams(location.search);
const Sel = ({ label, value, on, list }: { label: string; value: string; on: (v: string) => void; list: string[] }) => (
  <label className="flex items-center justify-between gap-2 text-th-row">
    <span className="text-th-muted">{label}</span>
    <select value={value} onChange={(e) => on(e.target.value)} className="w-40 border border-th-line bg-th-panel px-1 py-1">
      {list.map((v) => <option key={v}>{v}</option>)}
    </select>
  </label>
);

const SAMPLE_UNITS = ['1st Armoured Brigade,Armoured brigade,Lorraine', '2nd Infantry Brigade,Infantry brigade,Brittany', '3rd Artillery Brigade,Artillery brigade,Alsace', '1st Fighter Wing,Fighter wing,Provence', '4th Mechanised Brigade,Mechanised brigade,Normandy', '1st Special Forces Group,Special forces group,Corsica', '5th Infantry Brigade,Infantry brigade,Occitania']
  .map((row, i) => { const [name, type, place] = row.split(','); return { id: `sample${i}`, name, type, place, holderId: null, holderName: 'Junior officer' }; });
const SAMPLE_GENERALS = generalsOf('FRA', 4).map((person) => ({ person, span: 5, count: 0, skills: person.skills ?? [], effects: [], warnings: [] }));

export function Playground() {
  const [theme, setThemeState] = useState<Light>((q.get('theme') as Light) || 'day');
  const [dept, setDept] = useState((q.get('dept') as DepartmentId) || 'military');
  const [variant, setVariant] = useState((q.get('variant') as VariantId) || 'briefing');
  const [person, setPerson] = useState(0);
  const [expression, setExpression] = useState(q.get('expression') ?? 'auto');
  const [pose, setPose] = useState(q.get('pose') ?? 'auto');
  const [replay, setReplay] = useState(0);
  const [view, setView] = useState(q.get('view') ?? 'stage');

  const people = roster(dept);
  const speaker = people[person % people.length];
  const demo = demoMessage(variant, dept);
  const message = {
    ...demo,
    id: `${demo.id}-${replay}-${person}`,
    speaker,
    expression: expression === 'auto' ? demo.expression : (expression as ExpressionId),
    pose: pose === 'auto' ? demo.pose : (pose as PoseId),
  };
  const bare = q.get('ui') === '0';
  const scale = Math.min((window.innerWidth - (bare ? 0 : 300)) / 1920, window.innerHeight / 1080);

  return (
    <div className="flex h-screen w-screen bg-th-page text-th-ink" style={{ cursor: 'auto' }}>
      <style>{'body, button, select { cursor: auto !important; }'}</style>
      {/* ?still=1: skip the entrance, for screenshots */}
      {q.get('still') === '1' && <style>{'.pt-root, .pt-root * { animation: none !important; }'}</style>}
      {!bare && (
        <aside className="flex w-[280px] shrink-0 flex-col gap-2 overflow-y-auto border-r-2 border-th-ink bg-th-panel p-3">
          <h1 className="text-th-title font-semibold">Paper theatre</h1>
          <div className="flex gap-2">
            {(['day', 'night'] as const).map((t) => <Button key={t} kind={theme === t ? 'primary' : 'secondary'} onClick={() => setThemeState(t)}>{t}</Button>)}
            <Button onClick={() => setReplay((r) => r + 1)}>Replay</Button>
          </div>
          <Sel label="View" value={view} on={setView} list={['stage', 'sheet', 'faces', 'command']} />
          <Sel label="Department" value={dept} on={(v) => setDept(v as DepartmentId)} list={Object.keys(DEPARTMENTS)} />
          <Sel label="Person" value={String(person)} on={(v) => setPerson(Number(v))} list={['0', '1', '2', '3', '4', '5']} />
          <Sel label="Variant" value={variant} on={(v) => setVariant(v as VariantId)} list={Object.keys(VARIANTS)} />
          <Sel label="Expression" value={expression} on={setExpression} list={['auto', ...Object.keys(EXPRESSIONS)]} />
          <Sel label="Pose" value={pose} on={setPose} list={['auto', ...Object.keys(POSES)]} />
        </aside>
      )}
      <main className="min-w-0 flex-1 overflow-auto">
        {view === 'command' ? <div className="p-4"><CommandBoard generals={SAMPLE_GENERALS} units={SAMPLE_UNITS} onAssign={() => {}} /></div> : view === 'faces' ? <FaceBrowser department={dept} /> : view === 'sheet' ? (
          <div className="p-4">
            <h2 className="mb-2 text-th-title font-semibold">Expressions</h2>
            <div className="grid grid-cols-5 gap-3">
              {Object.keys(EXPRESSIONS).map((e) => (
                <figure key={e} className="border border-th-line bg-th-header">
                  <CharacterRenderer person={speaker} expression={e as ExpressionId} bust className="h-44 w-full" />
                  <figcaption className="text-center text-th-label">{e}</figcaption>
                </figure>
              ))}
            </div>
            <h2 className="mb-2 mt-4 text-th-title font-semibold">Poses</h2>
            <div className="grid grid-cols-4 gap-3">
              {Object.keys(POSES).map((p) => (
                <figure key={p} className="border border-th-line bg-th-header">
                  <CharacterRenderer person={speaker} pose={p as PoseId} className="h-52 w-full" />
                  <figcaption className="text-center text-th-label">{p}</figcaption>
                </figure>
              ))}
            </div>
            <h2 className="mb-2 mt-4 text-th-title font-semibold">People and departments</h2>
            <div className="grid grid-cols-6 gap-3">
              {(Object.keys(DEPARTMENTS) as DepartmentId[]).flatMap((d) => roster(d, d === dept ? 6 : 2)).map((p) => (
                <figure key={p.id} className="border border-th-line bg-th-header">
                  <CharacterRenderer person={p} bust expression="neutral" className="h-36 w-full" />
                  <figcaption className="truncate px-1 text-center text-th-label">{p.name}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid min-h-full place-items-center">
            <MessageStage
              message={message}
              scale={scale}
              onClose={() => setReplay((r) => r + 1)}
              light={theme}
            />
          </div>
        )}
      </main>
    </div>
  );
}
