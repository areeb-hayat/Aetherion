/** DEV ONLY (add ?units to the address): the sample models, for approval. */
import { useState } from 'react';
import { IsoModel } from './iso';
import { FAMILIES } from './models';
import { CIVIC } from './civic';
import { FLEET } from './fleet';
import { MORE } from './more';
import { WORKS } from './works';

export function UnitGallery() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div data-hud onClick={() => setOpen(false)} className="pointer-events-auto absolute inset-0 z-50 overflow-auto bg-th-page p-3">
      <div className="mx-auto flex w-max flex-col gap-2">
        {[...FAMILIES, ...[...new Set([...FLEET, ...CIVIC].map((a) => a.group))].map((name) => ({ name, models: [...FLEET, ...CIVIC].filter((a) => a.group === name).map((a) => ({ gen: a.code, name: a.name, parts: a.parts })) })), ...WORKS, ...['Transport', 'Power and fuel', 'Military sites', 'Society', 'Terrain (elevation only)'].map((name) => ({ name, models: MORE.filter((a) => a.group === name).map((a) => ({ gen: a.code, name: a.name, parts: a.parts })) }))].map((f) => (
          <div key={f.name} className="flex flex-wrap items-stretch gap-2">
            <b className="w-20 self-center text-th-row text-th-ink">{f.name}</b>
            {f.models.map((m) => (
              <figure key={m.name} className="border-th border-th-ink bg-th-panel shadow-th-card">
                <IsoModel parts={m.parts} size={176} scale={1.1} />
                <figcaption className="border-t-th border-th-ink px-2 py-0.5 text-th-label font-bold text-th-ink">{m.gen} · {m.name}</figcaption>
              </figure>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
