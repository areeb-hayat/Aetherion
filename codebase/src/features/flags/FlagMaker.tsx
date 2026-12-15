/** Flag and insignia maker (docs/FLAGS_AND_FX_SPEC.md §1): fields, patterns, up to 8 multi-colour emblems,
 *  free colour picker, saved designs. Applying to a nation/unit goes through the approval rules later. */
import { useState } from 'react';
import { Modal, Tabs, Button } from '@/ui/kit';
import {
  EMBLEMS, EMBLEM_GROUPS, FIELDS, MAX_EMBLEMS, PATTERNS, RATIOS, newEmblem,
  type EmblemPlacement, type FlagDesign, type RatioId,
} from '@/config/flagParts';
import { FlagSvg, EmblemShape } from './FlagSvg';
import { ColorPicker } from './ColorPicker';
import { blankFlag, useFlagStore } from './flagStore';

type Tab = 'field' | 'emblems' | 'saved';
type Mode = 'flag' | 'insignia';

const Slide = ({ label, v, min, max, step = 1, on }: { label: string; v: number; min: number; max: number; step?: number; on: (n: number) => void }) => (
  <label className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-th-label text-th-muted">
    {label}
    <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} className="accent-[var(--th-action)]" />
    <span className="text-right font-mono text-th-ink">{Math.round(v * 100) / 100}</span>
  </label>
);

const Swatch = ({ c, on, active, label }: { c: string; on: () => void; active: boolean; label: string }) => (
  <button onClick={on} aria-label={label} className={`h-8 w-8 border-2 ${active ? 'border-th-action outline outline-2 outline-th-ink' : 'border-th-ink'}`} style={{ background: c }} />
);

export function FlagMaker({ onClose }: { onClose: () => void }) {
  const [d, setD] = useState<FlagDesign>(blankFlag);
  const [tab, setTab] = useState<Tab>('field');
  const [mode, setMode] = useState<Mode>('flag');
  const [slot, setSlot] = useState(0);
  const [sel, setSel] = useState(0);
  const [eslot, setEslot] = useState(0);
  const [group, setGroup] = useState(EMBLEM_GROUPS[0]);
  const { designs, save, remove } = useFlagStore();

  const field = FIELDS.find((f) => f.id === d.field) ?? FIELDS[0];
  const e = d.emblems[sel];
  const setE = (p: Partial<EmblemPlacement>) => setD({ ...d, emblems: d.emblems.map((x, i) => (i === sel ? { ...x, ...p } : x)) });
  const setColor = (i: number, hex: string) => setD({ ...d, colors: d.colors.map((c, j) => (j === i ? hex : c)) as FlagDesign['colors'] });
  const add = (id: string) => {
    if (d.emblems.length >= MAX_EMBLEMS) return;
    setD({ ...d, emblems: [...d.emblems, newEmblem(id)] });
    setSel(d.emblems.length);
  };
  const switchMode = (m: Mode) => {
    setMode(m);
    if (m === 'insignia') setD({ ...d, ratio: '1:1', field: 'plain' });
    else setD({ ...d, ratio: '2:3' });
  };

  return (
    <Modal title="Flag and insignia maker" onClose={onClose} width="58rem">
      <div className="grid gap-3 md:grid-cols-[16rem_minmax(0,1fr)]">
        {/* preview column */}
        <div className="flex flex-col gap-2">
          <div className="grid place-items-center border-2 border-th-ink bg-th-header p-3">
            <FlagSvg design={d} className="max-h-48 w-full" />
          </div>
          <div className="flex gap-1">
            <Button kind={mode === 'flag' ? 'primary' : 'secondary'} onClick={() => switchMode('flag')}>Flag</Button>
            <Button kind={mode === 'insignia' ? 'primary' : 'secondary'} onClick={() => switchMode('insignia')}>Insignia</Button>
          </div>
          <input value={d.name} onChange={(ev) => setD({ ...d, name: ev.target.value })} aria-label="Design name" className="border-2 border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink" />
          <div className="flex gap-1">
            <Button kind="primary" onClick={() => save(d)}>Save design</Button>
            <Button onClick={() => { setD(blankFlag()); setSel(0); }}>New</Button>
          </div>
          <div className="text-th-label text-th-muted">
            Insignia show on a unit while hovered or selected. Changing a nation flag needs a decree, assembly or referendum once the sim supports it.
          </div>
        </div>

        {/* editor column */}
        <div className="min-w-0">
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: 'field', label: 'Field' }, { id: 'emblems', label: `Emblems (${d.emblems.length}/${MAX_EMBLEMS})` }, { id: 'saved', label: `Saved (${designs.length})` }]} />
          <div className="mt-2 max-h-[56vh] overflow-y-auto pr-1">
            {tab === 'field' && (
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_14rem]">
                <div className="flex min-w-0 flex-col gap-3">
                  {mode === 'flag' && (
                    <>
                      <div>
                        <div className="mb-1 text-th-label text-th-muted">Layout ({FIELDS.length})</div>
                        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                          {FIELDS.map((f) => (
                            <button key={f.id} onClick={() => setD({ ...d, field: f.id })} title={f.label} className={`border-2 p-0.5 ${f.id === d.field ? 'border-th-action bg-th-header' : 'border-th-hair'}`}>
                              <FlagSvg frame={false} className="h-9 w-full" design={{ ...d, field: f.id, emblems: [], pattern: { ...d.pattern, id: 'none' }, ratio: '2:3' }} />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 text-th-label text-th-muted">Shape</div>
                        <div className="flex gap-1">
                          {RATIOS.map((r) => <Button key={r.id} kind={r.id === d.ratio ? 'primary' : 'secondary'} onClick={() => setD({ ...d, ratio: r.id as RatioId })}>{r.id}</Button>)}
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 text-th-label text-th-muted">Pattern over the field</div>
                        <div className="flex flex-wrap gap-1">
                          {PATTERNS.map((p) => <Button key={p.id} kind={p.id === d.pattern.id ? 'primary' : 'secondary'} onClick={() => setD({ ...d, pattern: { ...d.pattern, id: p.id } })}>{p.label}</Button>)}
                        </div>
                        {d.pattern.id !== 'none' && (
                          <div className="mt-2 flex flex-col gap-2">
                            <Slide label="Opacity" v={d.pattern.opacity} min={0.05} max={0.8} step={0.01} on={(n) => setD({ ...d, pattern: { ...d.pattern, opacity: n } })} />
                            <ColorPicker label="Pattern colour" value={d.pattern.color} onChange={(c) => setD({ ...d, pattern: { ...d.pattern, color: c } })} />
                          </div>
                        )}
                      </div>
                    </>
                  )}
                  {mode === 'insignia' && <div className="text-th-row text-th-muted">Insignia use the Emblems tab: pick a shield, rank mark or any emblem. The field colour is the badge background.</div>}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-th-label text-th-muted">Field colours</div>
                  <div className="flex gap-1">
                    {d.colors.slice(0, Math.max(1, mode === 'insignia' ? 1 : field.slots)).map((c, i) => <Swatch key={i} c={c} on={() => setSlot(i)} active={slot === i} label={`Field colour ${i + 1}`} />)}
                  </div>
                  <ColorPicker value={d.colors[Math.min(slot, d.colors.length - 1)]} onChange={(c) => setColor(Math.min(slot, d.colors.length - 1), c)} />
                </div>
              </div>
            )}

            {tab === 'emblems' && (
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_14rem]">
                <div className="flex min-w-0 flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {d.emblems.map((x, i) => (
                      <button key={i} onClick={() => setSel(i)} className={`border-2 p-0.5 ${i === sel ? 'border-th-action bg-th-header' : 'border-th-hair'}`} aria-label={`Emblem ${i + 1}`}>
                        <svg viewBox="0 0 100 100" className="h-8 w-8"><EmblemShape e={{ ...x, x: 0.5, y: 0.5, rot: 0, repeat: 'one', shadow: false }} scale={100} x={50} y={50} /></svg>
                      </button>
                    ))}
                    {d.emblems.length === 0 && <span className="text-th-row text-th-muted">No emblems yet. Pick one below.</span>}
                  </div>

                  <div>
                    <div className="mb-1 flex flex-wrap gap-1">
                      {EMBLEM_GROUPS.map((g) => <Button key={g} kind={g === group ? 'primary' : 'secondary'} onClick={() => setGroup(g)}>{g}</Button>)}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">
                      {EMBLEMS.filter((x) => x.group === group).map((x) => (
                        <button key={x.id} title={x.label} onClick={() => add(x.id)} disabled={d.emblems.length >= MAX_EMBLEMS} className="border-2 border-th-hair p-1 hover:border-th-ink disabled:opacity-40">
                          <svg viewBox="0 0 100 100" className="h-9 w-full"><EmblemShape e={{ ...newEmblem(x.id), colors: ['var(--th-ink)', 'var(--th-muted)', 'var(--th-ink)'], outline: 0 }} scale={92} x={50} y={50} /></svg>
                        </button>
                      ))}
                    </div>
                  </div>

                  {e && (
                    <div className="flex flex-col gap-1.5 border-2 border-th-hair p-2">
                      <Slide label="Across" v={e.x} min={0} max={1} step={0.01} on={(n) => setE({ x: n })} />
                      <Slide label="Down" v={e.y} min={0} max={1} step={0.01} on={(n) => setE({ y: n })} />
                      <Slide label="Size" v={e.size} min={0.1} max={1.2} step={0.01} on={(n) => setE({ size: n })} />
                      <Slide label="Rotate" v={e.rot} min={-180} max={180} on={(n) => setE({ rot: n })} />
                      <Slide label="Outline" v={e.outline} min={0} max={6} step={0.5} on={(n) => setE({ outline: n })} />
                      <div className="flex flex-wrap gap-1">
                        <Button kind={e.mirror ? 'primary' : 'secondary'} onClick={() => setE({ mirror: !e.mirror })}>Mirror</Button>
                        <Button kind={e.shadow ? 'primary' : 'secondary'} onClick={() => setE({ shadow: !e.shadow })}>Shadow</Button>
                        {(['one', 'row3', 'ring6', 'grid2x2'] as const).map((r) => <Button key={r} kind={e.repeat === r ? 'primary' : 'secondary'} onClick={() => setE({ repeat: r })}>{{ one: 'Single', row3: 'Row of 3', ring6: 'Ring of 6', grid2x2: 'Grid 2×2' }[r]}</Button>)}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Button onClick={() => { if (d.emblems.length < MAX_EMBLEMS) { setD({ ...d, emblems: [...d.emblems, { ...e, x: Math.min(1, e.x + 0.08), y: Math.min(1, e.y + 0.08) }] }); setSel(d.emblems.length); } }}>Duplicate</Button>
                        <Button onClick={() => { if (sel > 0) { const a = [...d.emblems]; [a[sel - 1], a[sel]] = [a[sel], a[sel - 1]]; setD({ ...d, emblems: a }); setSel(sel - 1); } }}>Send back</Button>
                        <Button onClick={() => { if (sel < d.emblems.length - 1) { const a = [...d.emblems]; [a[sel + 1], a[sel]] = [a[sel], a[sel + 1]]; setD({ ...d, emblems: a }); setSel(sel + 1); } }}>Bring forward</Button>
                        <Button onClick={() => { setD({ ...d, emblems: d.emblems.filter((_, i) => i !== sel) }); setSel(Math.max(0, sel - 1)); }}>Delete</Button>
                      </div>
                    </div>
                  )}
                </div>
                {e && (
                  <div className="flex flex-col gap-2">
                    <div className="text-th-label text-th-muted">Emblem colours</div>
                    <div className="flex gap-1">
                      {['Body', 'Detail', 'Outline'].map((n, i) => <Swatch key={n} c={e.colors[i]} on={() => setEslot(i)} active={eslot === i} label={n} />)}
                      <span className="ml-1 self-center text-th-label text-th-muted">{['Body', 'Detail', 'Outline'][eslot]}</span>
                    </div>
                    <ColorPicker value={e.colors[eslot]} onChange={(c) => setE({ colors: e.colors.map((x, i) => (i === eslot ? c : x)) as EmblemPlacement['colors'] })} />
                  </div>
                )}
              </div>
            )}

            {tab === 'saved' && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {designs.length === 0 && <div className="col-span-full text-th-row text-th-muted">Nothing saved yet.</div>}
                {designs.map((x) => (
                  <div key={x.name} className="flex flex-col gap-1 border-2 border-th-hair p-1.5">
                    <FlagSvg design={x} className="h-20 w-full" />
                    <div className="truncate text-th-row text-th-ink">{x.name}</div>
                    <div className="flex gap-1">
                      <Button onClick={() => { setD(structuredClone(x)); setMode(x.ratio === '1:1' && x.field === 'plain' ? 'insignia' : 'flag'); setTab('field'); setSel(0); }}>Edit</Button>
                      <Button onClick={() => remove(x.name)}>Delete</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
