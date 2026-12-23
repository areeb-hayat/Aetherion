/** DEV ONLY (add ?units to the address): every development and every unit type in the paper style, for approval. */
import { useState } from 'react';
import { DevGlyph, STAGES, StandeeSvg } from '@/features/paper/paper';
import { UNIT_TYPES } from '@/config/units';
import { CIVIC } from './civic';
import { MORE } from './more';
import { WORKS } from './works';

const NAMES = [...new Set([...WORKS.flatMap((f) => f.models.map((m) => m.name)), ...MORE.filter((a) => !a.code.startsWith('TER')).map((a) => a.name), ...CIVIC.map((a) => a.name)])];

export function UnitGallery() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div data-hud onClick={() => setOpen(false)} className="pointer-events-auto absolute inset-0 z-50 overflow-auto bg-th-page p-3">
      <div className="mb-2 flex flex-wrap gap-2">
        {Object.values(UNIT_TYPES).map((u) => (
          <figure key={u.label} className="rounded-th border border-th-hair bg-th-panel p-1 shadow-th-card"><StandeeSvg glyph={u.icon} /><figcaption className="text-th-label text-th-ink">{u.label}</figcaption></figure>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {NAMES.map((n) => (
          <figure key={n} className="rounded-th border border-th-hair bg-th-panel shadow-th-card"><DevGlyph name={n} size={150} /><figcaption className="border-t border-th-line px-2 py-1 text-th-label font-semibold text-th-ink">{n}</figcaption></figure>
        ))}
        {STAGES.filter(Boolean).map((s) => <figure key={s} className="rounded-th border border-th-hair bg-th-panel shadow-th-card"><DevGlyph name="Industry" size={150} stage={s} /><figcaption className="border-t border-th-line px-2 py-1 text-th-label font-semibold text-th-ink">stage {s}</figcaption></figure>)}
      </div>
    </div>
  );
}
