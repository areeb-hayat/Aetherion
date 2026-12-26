/** Flag and insignia maker (docs/FLAGS_AND_FX_SPEC.md §1): 97 field layouts, patterns, up to 8 multi-colour
 *  emblems from 250 shapes, motto text, decorative borders, free colour picker, saved designs.
 *  Saving keeps a design in the local flag store; adopting one for a nation goes through the
 *  approval rules in store/emblemStore (not offered from this screen). */
import { useState } from 'react';
import { Modal, Tabs, Button } from '@/ui/kit';
import {
  BORDER_STYLES, EMBLEMS, EMBLEM_GROUPS, FIELDS, FIELD_GROUPS, MAX_EMBLEMS, MOTTO_FONTS, PATTERNS, RATIOS,
  contrastRatio, newEmblem, normalizeFlag,
  type BorderStyle, type EmblemPlacement, type FlagDesign, type MottoFont, type RatioId,
} from '@/config/flagParts';
import { FlagSvg, EmblemShape } from './FlagSvg';
import { ColorPicker } from './ColorPicker';
import { blankFlag, useFlagAsk, useFlagStore } from './flagStore';

type Tab = 'field' | 'emblems' | 'text' | 'saved';
type Mode = 'flag' | 'insignia';

const Slide = ({ label, v, min, max, step = 1, on }: { label: string; v: number; min: number; max: number; step?: number; on: (n: number) => void }) => (
  <label className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-th-label text-th-muted">
    {label}
    <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} className="accent-[var(--th-action)]" />
    <span className="text-right text-th-ink">{Math.round(v * 1000) / 1000}</span>
  </label>
);

const Swatch = ({ c, on, active, label }: { c: string; on: () => void; active: boolean; label: string }) => (
  <button onClick={on} aria-label={label} className={`h-8 w-8 border-2 ${active ? 'border-th-action outline outline-2 outline-th-ink' : 'border-th-ink'}`} style={{ background: c }} />
);

const listNames = (nums: number[]) => (nums.length === 1 ? `emblem ${nums[0]}` : `emblems ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`);

export function FlagMaker({ onClose: shut }: { onClose: () => void }) {
  const [ask] = useState(() => useFlagAsk.getState().ask), onClose = () => { useFlagAsk.setState({ ask: null }); shut(); };
  const [d, setD] = useState<FlagDesign>(() => (ask?.start ? normalizeFlag(ask.start) : ask?.square ? { ...blankFlag(), ratio: '1:1', field: 'plain' } : blankFlag()));
  const [tab, setTab] = useState<Tab>('field');
  const [mode, setMode] = useState<Mode>(d.ratio === '1:1' && d.field === 'plain' ? 'insignia' : 'flag');
  const [slot, setSlot] = useState(0);
  const [sel, setSel] = useState(0);
  const [eslot, setEslot] = useState(0);
  const [group, setGroup] = useState(EMBLEM_GROUPS[0]);
  const [fg, setFg] = useState('All');
  const [q, setQ] = useState('');
  const { designs, save, remove } = useFlagStore();

  const field = FIELDS.find((f) => f.id === d.field) ?? FIELDS[0];
  const e = d.emblems[sel];
  const motto = d.motto!;
  const border = d.border!;
  const patch = (p: Partial<FlagDesign>) => setD((cur) => normalizeFlag({ ...cur, ...p }));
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

  // plain-language contrast check: emblem body colour against the field colours it sits on
  const fieldColorCount = Math.max(1, mode === 'insignia' ? 1 : field.slots);
  const lowEmblems = d.emblems.flatMap((em, i) => {
    const body = em.colors?.[0];
    if (!body) return [];
    return d.colors.slice(0, fieldColorCount).some((fc) => contrastRatio(body, fc) < 2) ? [i + 1] : [];
  });
  const lowMotto = !!motto.text.trim() && d.colors.slice(0, fieldColorCount).every((fc) => contrastRatio(motto.color, fc) < 2);

  const shownFields = fg === 'All' ? FIELDS : FIELDS.filter((f) => f.group === fg);
  const query = q.trim().toLowerCase();
  const shownEmblems = query
    ? EMBLEMS.filter((x) => x.label.toLowerCase().includes(query) || x.group.toLowerCase().includes(query))
    : EMBLEMS.filter((x) => x.group === group);

  return (
    <Modal title="Flag and insignia maker" onClose={onClose} width="58rem">
      <div className="grid gap-3 md:grid-cols-[16rem_minmax(0,1fr)]">
        {/* preview column */}
        <div className="flex flex-col gap-2">
          <div className="grid place-items-center border-2 border-th-ink bg-th-header p-3">
            <FlagSvg design={d} className="max-h-48 w-full" />
          </div>
          {(lowEmblems.length > 0 || lowMotto) && (
            <div className="border-2 border-th-ink bg-th-header px-2 py-2 text-th-label text-th-ink" role="status">
              <span className="font-semibold">Hard to see: </span>
              {lowEmblems.length > 0 && <>the body colour of {listNames(lowEmblems)} is close to a field colour. </>}
              {lowMotto && <>the motto colour is close to the field colours. </>}
              Try another colour or a stronger outline.
            </div>
          )}
          <div className="flex gap-1">
            <Button kind={mode === 'flag' ? 'primary' : 'secondary'} onClick={() => switchMode('flag')}>Flag</Button>
            <Button kind={mode === 'insignia' ? 'primary' : 'secondary'} onClick={() => switchMode('insignia')}>Insignia</Button>
          </div>
          <input value={d.name} onChange={(ev) => setD({ ...d, name: ev.target.value })} aria-label="Design name" className="border-2 border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink" />
          <div className="flex gap-1">
            <Button kind={ask ? 'secondary' : 'primary'} onClick={() => save(normalizeFlag(d))}>Save design</Button>
            <Button onClick={() => { setD(blankFlag()); setSel(0); }}>New</Button>
          </div>
          <div className="text-th-label text-th-muted">
            {ask?.note ?? 'A saved design is there for every unit, ship and country of ours.'}
          </div>
          {ask && <Button kind="primary" onClick={() => { ask.use(normalizeFlag(d)); onClose(); }}>{ask.label}</Button>}
        </div>

        {/* editor column */}
        <div className="min-w-0">
          <Tabs<Tab>
            value={tab} onChange={setTab}
            tabs={[
              { id: 'field', label: 'Field' },
              { id: 'emblems', label: `Emblems (${d.emblems.length}/${MAX_EMBLEMS})` },
              { id: 'text', label: 'Motto & border' },
              { id: 'saved', label: `Saved (${designs.length})` },
            ]}
          />
          <div className="mt-2 max-h-[56vh] overflow-y-auto pr-1">
            {tab === 'field' && (
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_14rem]">
                <div className="flex min-w-0 flex-col gap-3">
                  {mode === 'flag' && (
                    <>
                      <div>
                        <div className="mb-1 text-th-label text-th-muted">Layout ({FIELDS.length})</div>
                        <div className="mb-2 flex flex-wrap gap-1">
                          {['All', ...FIELD_GROUPS].map((g) => <Button key={g} kind={fg === g ? 'primary' : 'secondary'} onClick={() => setFg(g)}>{g}</Button>)}
                        </div>
                        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                          {shownFields.map((f) => (
                            <button key={f.id} onClick={() => setD({ ...d, field: f.id })} title={`${f.label} (${f.group})`} aria-label={`Layout: ${f.label}`} className={`border-2 p-1 ${f.id === d.field ? 'border-th-action bg-th-header' : 'border-th-hair'}`}>
                              <FlagSvg frame={false} className="h-9 w-full" design={{ ...d, field: f.id, emblems: [], motto: { ...motto, text: '' }, border: { ...border, style: 'none' }, pattern: { ...d.pattern, id: 'none' }, ratio: '2:3' }} />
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
                      <button key={i} onClick={() => setSel(i)} className={`border-2 p-1 ${i === sel ? 'border-th-action bg-th-header' : 'border-th-hair'}`} aria-label={`Emblem ${i + 1}`}>
                        <svg viewBox="0 0 100 100" className="h-8 w-8"><EmblemShape e={{ ...x, x: 0.5, y: 0.5, rot: 0, repeat: 'one', shadow: false }} scale={100} x={50} y={50} /></svg>
                      </button>
                    ))}
                    {d.emblems.length === 0 && <span className="text-th-row text-th-muted">No emblems yet. Pick one below.</span>}
                  </div>

                  <div>
                    <div className="mb-1 flex flex-wrap items-center gap-1">
                      <input
                        value={q} onChange={(ev) => setQ(ev.target.value)} placeholder={`Search ${EMBLEMS.length} emblems`} aria-label="Search emblems"
                        className="w-44 border-2 border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink"
                      />
                      {EMBLEM_GROUPS.map((g) => <Button key={g} kind={!query && g === group ? 'primary' : 'secondary'} onClick={() => { setGroup(g); setQ(''); }}>{g}</Button>)}
                    </div>
                    <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                      {shownEmblems.map((x) => (
                        <button key={x.id} title={x.label} aria-label={x.label} onClick={() => add(x.id)} disabled={d.emblems.length >= MAX_EMBLEMS} className="border-2 border-th-hair p-1 hover:border-th-ink disabled:opacity-40">
                          <svg viewBox="0 0 100 100" className="h-9 w-full"><EmblemShape e={{ ...newEmblem(x.id), colors: ['var(--th-ink)', 'var(--th-muted)', 'var(--th-ink)'], outline: 0 }} scale={92} x={50} y={50} /></svg>
                        </button>
                      ))}
                    </div>
                    {shownEmblems.length === 0 && <div className="mt-1 text-th-row text-th-muted">No emblems match “{q}”.</div>}
                  </div>

                  {e && (
                    <div className="flex flex-col gap-2 border-2 border-th-hair p-2">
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

            {tab === 'text' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <div className="text-th-label text-th-muted">Motto text</div>
                  <input
                    value={motto.text} maxLength={40} placeholder="Leave empty for no motto" aria-label="Motto text"
                    onChange={(ev) => patch({ motto: { ...motto, text: ev.target.value } })}
                    className="border-2 border-th-ink bg-th-panel px-2 py-1 text-th-row text-th-ink"
                  />
                  <Slide label="Across" v={motto.x} min={0} max={1} step={0.01} on={(n) => patch({ motto: { ...motto, x: n } })} />
                  <Slide label="Down" v={motto.y} min={0} max={1} step={0.01} on={(n) => patch({ motto: { ...motto, y: n } })} />
                  <Slide label="Size" v={motto.size} min={0.05} max={0.3} step={0.005} on={(n) => patch({ motto: { ...motto, size: n } })} />
                  <div>
                    <div className="mb-1 text-th-label text-th-muted">Typeface</div>
                    <div className="flex flex-wrap gap-1">
                      {MOTTO_FONTS.map((f) => <Button key={f.id} kind={motto.font === f.id ? 'primary' : 'secondary'} onClick={() => patch({ motto: { ...motto, font: f.id as MottoFont } })}>{f.label}</Button>)}
                    </div>
                  </div>
                  <ColorPicker label="Motto colour" value={motto.color} onChange={(c) => patch({ motto: { ...motto, color: c } })} />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-th-label text-th-muted">Border</div>
                  <div className="flex flex-wrap gap-1">
                    {BORDER_STYLES.map((b) => <Button key={b.id} kind={border.style === b.id ? 'primary' : 'secondary'} onClick={() => patch({ border: { ...border, style: b.id as BorderStyle } })}>{b.label}</Button>)}
                  </div>
                  {border.style !== 'none' && (
                    <>
                      <Slide label="Width" v={border.width} min={0.01} max={0.12} step={0.005} on={(n) => patch({ border: { ...border, width: n } })} />
                      <ColorPicker label="Border colour" value={border.color} onChange={(c) => patch({ border: { ...border, color: c } })} />
                    </>
                  )}
                  <div className="text-th-label text-th-muted">The border sits under the motto, so a bottom motto can rest on a band.</div>
                </div>
              </div>
            )}

            {tab === 'saved' && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {designs.length === 0 && <div className="col-span-full text-th-row text-th-muted">Nothing saved yet.</div>}
                {designs.map((x) => (
                  <div key={x.name} className="flex flex-col gap-1 border-2 border-th-hair p-2">
                    <FlagSvg design={x} className="h-20 w-full" />
                    <div className="truncate text-th-row text-th-ink">{x.name}</div>
                    <div className="flex gap-1">
                      <Button onClick={() => { setD(normalizeFlag(x)); setMode(x.ratio === '1:1' && x.field === 'plain' ? 'insignia' : 'flag'); setTab('field'); setSel(0); setSlot(0); setEslot(0); }}>Edit</Button>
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
