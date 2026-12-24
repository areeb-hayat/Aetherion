/** Search: a country, a place, a unit, a building, an action. */
import { useRef, useState } from 'react';
import { find, type Hit } from '@/store/search';
import { Icon } from '@/ui/icons';

export function Search() {
  const [q, setQ] = useState(''), [at, setAt] = useState(0), box = useRef<HTMLInputElement>(null), hits = find(q);
  const take = (h?: Hit) => { if (!h) return; setQ(''); if (box.current) { box.current.value = ''; box.current.blur(); } h.go(); };
  return (
    <div className="relative bg-th-panel">
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-2.5 text-th-muted" />
      <input ref={box} id="hud-search" type="search" autoComplete="off" value={q} placeholder="Search" title="Type a country, a place, a unit, a building or an action like blockade. Press / to come here." aria-label="Search"
        onChange={(e) => { setQ(e.target.value); setAt(0); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') { setQ(''); box.current?.blur(); } else if (e.key === 'Enter') take(hits[at]);
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + Math.max(1, hits.length)) % Math.max(1, hits.length)); }
        }}
        className="block h-9 w-full bg-transparent pl-8 pr-3 text-th-row text-th-ink placeholder:text-th-muted" />
      {q.trim() && (
        <div data-testid="search-results" className="absolute bottom-0 left-full z-10 ml-4 w-80 overflow-hidden border-th border-th-line bg-th-panel p-2 text-th-ink shadow-th-card">
          {hits.map((h, i) => (
            <button key={h.key} data-noorder onClick={() => take(h)} className={`flex min-h-10 w-full flex-col justify-center px-2 py-1 text-left ${i === at ? 'bg-th-header' : 'bg-transparent hover:bg-th-header'}`}>
              <span className="text-th-row font-semibold">{h.label}</span><span className="text-th-micro text-th-muted">{h.what}</span>
            </button>
          ))}
          {!hits.length && <p className="p-2 text-th-row text-th-muted">Nothing is called that.</p>}
        </div>
      )}
    </div>
  );
}
