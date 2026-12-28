/** A figure that is typed: whole while it is read, free while it is written. */
import { useEffect, useRef, useState } from 'react';

const show = (n: number) => String(Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 100) / 100);
export function Num({ label, value, onChange, before = '', after = '', wide = false, few = false, start = false, least = 0 }: { label: string; value: number; onChange: (n: number) => void; before?: string; after?: string; wide?: boolean; few?: boolean; /** The cursor goes here when it appears. */ start?: boolean; least?: number }) {
  const [text, setText] = useState<string | null>(null), box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (start) { box.current?.focus({ preventScroll: true }); box.current?.select(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label className={`num ${wide ? 'num-wide' : few ? 'num-few' : ''}`}>
      {before && <i>{before}</i>}
      <input ref={box} aria-label={label} inputMode="decimal" value={text ?? show(value)} onFocus={(e) => { setText(show(value)); const t = e.currentTarget; requestAnimationFrame(() => t.select()); }} onBlur={() => setText(null)}
        onChange={(e) => { const v = e.target.value.replace(/[^0-9.]/g, ''); setText(v); const n = Number(v); if (Number.isFinite(n)) onChange(Math.max(least, n)); }} />
      {after && <i>{after}</i>}
    </label>
  );
}
