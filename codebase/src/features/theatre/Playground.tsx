/** DEV ONLY art playground (/dev/theatre). Not part of the game build. */
import { useState } from 'react';
import { applyTheme } from '@/config/cssVars';
import type { ThemeName } from '@/config/tokens';
import { Button, Slider } from '@/ui/kit';
import { CharacterRenderer } from './CharacterRenderer';
import { CommandBoard } from './CommandBoard';
import { demoMessage } from './demoMessages';
import { FaceBrowser } from './FaceBrowser';
import { DEPARTMENTS } from './DepartmentRegistry';
import { EXPRESSIONS } from './ExpressionResolver';
import { fitScale, MessageStage } from './MessageRenderer';
import { VARIANTS } from './MessageThemeResolver';
import { DEFAULT_PAPER, MATERIALS, type MaterialId } from './PaperMaterialSystem';
import { POSES } from './PoseResolver';
import { generalsOf, roster } from './stubData';
import type { DepartmentId, ExpressionId, PoseId, VariantId } from './types';

const q = new URLSearchParams(location.search);
const Sel = ({ label, value, on, list }: { label: string; value: string; on: (v: string) => void; list: string[] }) => (
  <label className="flex items-center justify-between gap-2 text-th-row">
    <span className="text-th-muted">{label}</span>
    <select value={value} onChange={(e) => on(e.target.value)} className="w-40 border-th border-th-ink bg-th-panel px-1 py-0.5">
      {list.map((v) => <option key={v}>{v}</option>)}
    </select>
  </label>
);

const SAMPLE_UNITS = ['1st Armoured Brigade,Armoured brigade,Lorraine', '2nd Infantry Brigade,Infantry brigade,Brittany', '3rd Artillery Brigade,Artillery brigade,Alsace', '1st Fighter Wing,Fighter wing,Provence', '4th Mechanised Brigade,Mechanised brigade,Normandy', '1st Special Forces Group,Special forces group,Corsica', '5th Infantry Brigade,Infantry brigade,Occitania']
  .map((row, i) => { const [name, type, place] = row.split(','); return { id: `sample${i}`, name, type, place, holderId: null, holderName: 'Junior officer' }; });
const SAMPLE_GENERALS = generalsOf('FRA', 4).map((person) => ({ person, span: 5, count: 0, skills: person.skills ?? [], effects: [], warnings: [] }));

export function Playground() {
  const [theme, setThemeState] = useState<ThemeName>((q.get('theme') as ThemeName) || 'day');
  const [dept, setDept] = useState((q.get('dept') as DepartmentId) || 'military');
  const [variant, setVariant] = useState((q.get('variant') as VariantId) || 'briefing');
  const [person, setPerson] = useState(0);
  const [expression, setExpression] = useState(q.get('expression') ?? 'auto');
  const [pose, setPose] = useState(q.get('pose') ?? 'auto');
  const [material, setMaterial] = useState('auto');
  const [figureScale, setFigureScale] = useState(1);
  const [figureX, setFigureX] = useState(0);
  const [depth, setDepth] = useState(1);
  const [shadow, setShadow] = useState(DEFAULT_PAPER.shadow);
  const [grain, setGrain] = useState(DEFAULT_PAPER.grain);
  const [speed, setSpeed] = useState(1);
  const [board, setBoard] = useState('');
  const [sheet, setSheet] = useState('');
  const [replay, setReplay] = useState(0);
  const [view, setView] = useState(q.get('view') ?? 'stage');
  applyTheme(theme);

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
  const staging = VARIANTS[variant];
  const bare = q.get('ui') === '0';
  const scale = Math.min(fitScale(staging.w, staging.h), bare ? 9 : (window.innerWidth - 300) / staging.w);

  return (
    <div className="flex h-screen w-screen bg-th-page text-th-ink" style={{ cursor: 'auto' }}>
      <style>{'body, button, select { cursor: auto !important; }'}</style>
      {/* ?still=1: skip the entrance, for screenshots */}
      {q.get('still') === '1' && <style>{'.pt-root, .pt-root * { animation: none !important; }'}</style>}
      {!bare && (
        <aside className="flex w-[280px] shrink-0 flex-col gap-2 overflow-y-auto border-r-2 border-th-ink bg-th-panel p-3">
          <h1 className="text-th-title font-semibold">Paper theatre</h1>
          <div className="flex gap-1.5">
            {(['day', 'night'] as const).map((t) => <Button key={t} kind={theme === t ? 'primary' : 'secondary'} onClick={() => setThemeState(t)}>{t}</Button>)}
            <Button onClick={() => setReplay((r) => r + 1)}>Replay</Button>
          </div>
          <Sel label="View" value={view} on={setView} list={['stage', 'sheet', 'faces', 'command']} />
          <Sel label="Department" value={dept} on={(v) => setDept(v as DepartmentId)} list={Object.keys(DEPARTMENTS)} />
          <Sel label="Person" value={String(person)} on={(v) => setPerson(Number(v))} list={['0', '1', '2', '3', '4', '5']} />
          <Sel label="Variant" value={variant} on={(v) => setVariant(v as VariantId)} list={Object.keys(VARIANTS)} />
          <Sel label="Expression" value={expression} on={setExpression} list={['auto', ...Object.keys(EXPRESSIONS)]} />
          <Sel label="Pose" value={pose} on={setPose} list={['auto', ...Object.keys(POSES)]} />
          <Sel label="Paper" value={material} on={setMaterial} list={['auto', ...Object.keys(MATERIALS)]} />
          <Slider label="Figure size" value={figureScale} onChange={setFigureScale} min={0.6} max={1.3} />
          <Slider label="Figure x" value={figureX} onChange={setFigureX} min={-120} max={120} step={4} show={(v) => v} />
          <Slider label="Layer depth" value={depth} onChange={setDepth} min={0} max={2.5} />
          <Slider label="Shadow" value={shadow} onChange={setShadow} />
          <Slider label="Grain" value={grain} onChange={setGrain} />
          <Slider label="Speed" value={speed} onChange={setSpeed} min={0.25} max={3} step={0.25} show={(v) => `${v}x`} />
          {([['Board', board, setBoard], ['Sheet', sheet, setSheet]] as const).map(([label, v, on]) => (
            <label key={label} className="flex items-center justify-between text-th-row">
              <span className="text-th-muted">{label} colour</span>
              <span className="flex gap-1"><input type="color" value={v || '#888888'} onChange={(e) => on(e.target.value)} /><button onClick={() => on('')}>auto</button></span>
            </label>
          ))}
        </aside>
      )}
      <main className="min-w-0 flex-1 overflow-auto">
        {view === 'command' ? <div className="p-4"><CommandBoard generals={SAMPLE_GENERALS} units={SAMPLE_UNITS} onAssign={() => {}} /></div> : view === 'faces' ? <FaceBrowser department={dept} /> : view === 'sheet' ? (
          <div className="p-4">
            <h2 className="mb-2 text-th-title font-semibold">Expressions</h2>
            <div className="grid grid-cols-5 gap-3">
              {Object.keys(EXPRESSIONS).map((e) => (
                <figure key={e} className="border-th border-th-ink bg-th-header">
                  <CharacterRenderer person={speaker} expression={e as ExpressionId} bust className="h-44 w-full" />
                  <figcaption className="text-center text-th-label">{e}</figcaption>
                </figure>
              ))}
            </div>
            <h2 className="mb-2 mt-4 text-th-title font-semibold">Poses</h2>
            <div className="grid grid-cols-4 gap-3">
              {Object.keys(POSES).map((p) => (
                <figure key={p} className="border-th border-th-ink bg-th-header">
                  <CharacterRenderer person={speaker} pose={p as PoseId} className="h-52 w-full" />
                  <figcaption className="text-center text-th-label">{p}</figcaption>
                </figure>
              ))}
            </div>
            <h2 className="mb-2 mt-4 text-th-title font-semibold">People and departments</h2>
            <div className="grid grid-cols-6 gap-3">
              {(Object.keys(DEPARTMENTS) as DepartmentId[]).flatMap((d) => roster(d, d === dept ? 6 : 2)).map((p) => (
                <figure key={p.id} className="border-th border-th-ink bg-th-header">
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
              options={{
                theme, speed, figureScale, figureX,
                material: material === 'auto' ? undefined : (material as MaterialId),
                paper: { depth, shadow, grain },
                tint: { board: board || undefined, sheet: sheet || undefined },
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}
