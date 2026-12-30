/** The pieces the pages of the arms market share: a card with a picture, a list of facts, and a price that is stepped or typed. */
import { useEffect, useState } from 'react';
import { money } from '@/lib/format';
import { Shot } from '@/features/living/Shot';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';

export const flagOf = (n: string) => useWorldStore.getState().nations.get(n)?.flag ?? null;

export function Card({ id, shot, name, under, flag, price, on, dim, pick }: { id: string; shot: string; name: string; under: string; flag?: string | null; price: string; on: boolean; dim?: boolean; pick: () => void }) {
  return (
    <button type="button" data-noorder data-plain data-lot={id} aria-pressed={on} onClick={pick} className={`mk-card ${dim ? 'fac-dark' : ''}`}>
      <Shot src={shot} className="mk-shot" /><b>{name}</b><small>{under}</small><span>{flag !== undefined && <Flag iso2={flag} className="h-4" />}<b>{price}</b></span>
    </button>
  );
}
export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;

/** Millions, typed or stepped; the fair price stands under it. */
export function Price({ value, fair, set }: { value: number; fair: number; set: (v: number) => void }) {
  const [draft, setDraft] = useState(String(Math.round(value / 1e5) / 10)); useEffect(() => setDraft(String(Math.round(value / 1e5) / 10)), [value]);
  const put = (v: number) => set(Math.max(1e5, Math.round(v / 1e5) * 1e5)), typed = () => { const n = parseFloat(draft.replace(/,/g, '')); if (n > 0) put(n * 1e6); else setDraft(String(value / 1e6)); };
  return (
    <div className="mk-price"><span><button type="button" data-noorder data-plain aria-label="Ask less" onClick={() => put(value * 0.95)}>−</button>
      <label>$<input aria-label="Price in millions" inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={typed} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') typed(); }} />M</label>
      <button type="button" data-noorder data-plain aria-label="Ask more" onClick={() => put(value * 1.05)}>+</button></span>
      <small>{value > fair * 1.15 ? 'Dear: few will want it' : value < fair * 0.85 ? 'Cheap: it goes quickly' : 'About what it is worth'}. Fair is {money(fair)}.</small></div>
  );
}
/** How many: stepped by a unit's worth. */
export const Count = ({ n, least = false, most = false, step, says }: { n: number; least?: boolean; most?: boolean; step: (by: 1 | -1) => void; says?: string }) => <div className="mk-price"><span><button type="button" data-noorder data-plain aria-label="Fewer" disabled={least} onClick={() => step(-1)}>−</button><label>{n}</label><button type="button" data-noorder data-plain aria-label="More" disabled={most} onClick={() => step(1)}>+</button></span>{says && <small>{says}</small>}</div>;
/** A flag and a name, that lead to the country. */
export const Who = ({ id, name }: { id: string; name: string }) => <span className="mk-who"><Flag iso2={flagOf(id)} className="h-4" />{name}</span>;
