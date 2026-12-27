/** Find on the map: everything there is to look for, ticked on or off (store/mapFind). The map lights what is ticked while this is open. */
import { FIND_GROUPS, foundPlaces, tick, tickAll, useFind, type FindItem, type FindWhose } from '@/store/mapFind';
import { useBuildingStore } from '@/store/buildings';
import { useUIStore } from '@/store/uiStore';
import { RawIcon } from '@/features/paper/RawIcon';
import { Painted } from '@/ui/icons/Painted';
import { MAP_LIGHT } from '@/config/mapLook';
import { useSettingsStore } from '@/store/settingsStore';
import { useMemo } from 'react';
import { CardFrame } from './CardFrame';

export const Sign = ({ it, size = 16 }: { it: FindItem; size?: 16 | 20 }) => (it.raw ? <RawIcon res={it.raw} size={size} /> : <Painted name={it.icon!} size={size} />);
const WHOSE: [FindWhose, string][] = [['ours', 'Ours'], ['enemies', 'Our enemies'], ['all', 'Everyone']];

export function FindCard() {
  const { ticks, whose } = useFind(), sites = useBuildingStore((s) => s.sites), A = MAP_LIGHT[useSettingsStore((s) => s.light)].asked;
  const counts = useMemo(() => { const n = new Map<string, number>(); for (const f of foundPlaces(FIND_GROUPS.flatMap((g) => g.items.map((i) => i.id)), whose)) for (const i of f.items) n.set(i.id, (n.get(i.id) ?? 0) + 1); return n; }, [whose, sites]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (color: string, text: string) => <span className="flex items-center gap-2 text-th-label"><span aria-hidden className="h-4 w-4 shrink-0 border-th border-th-line" style={{ background: color }} />{text}</span>;
  return (
    <CardFrame title="Find on the map" icon={<Painted name="map" size={32} />} onClose={() => useUIStore.getState().openSubject(null)}>
      <div role="radiogroup" aria-label="Whose" className="mb-3 grid grid-cols-3 border-th border-th-line">
        {WHOSE.map(([id, label]) => <button key={id} role="radio" aria-checked={whose === id} data-noorder onClick={() => useFind.setState({ whose: id })} className={`min-h-8 px-1 text-th-label ${whose === id ? 'bg-th-ink font-semibold text-th-panel' : 'bg-transparent hover:bg-th-header'}`}>{label}</button>)}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">{key(A.made, 'worked or built')}{key(A.could, 'raw, or not working')}</div>
      {ticks.length > 0 && <button data-noorder onClick={() => useFind.setState({ ticks: [] })} className="mb-1 bg-transparent text-th-row underline">Untick everything</button>}
      {FIND_GROUPS.map((g) => {
        const there = g.items.filter((i) => counts.get(i.id) || ticks.includes(i.id)), ids = there.map((i) => i.id), full = ids.length > 0 && ids.every((i) => ticks.includes(i));
        return there.length ? (
          <fieldset key={g.name} className="mt-3 border-t border-th-hair pt-2">
            <legend className="sr-only">{g.name}</legend>
            <div className="mb-1 flex items-center justify-between"><b className="text-th-row">{g.name}</b><button data-noorder onClick={() => tickAll(ids, !full)} className="bg-transparent text-th-label underline">{full ? 'None' : 'All'}</button></div>
            {there.map((i) => (
              <label key={i.id} className="flex min-h-8 cursor-pointer items-center gap-2 px-1 text-th-row hover:bg-th-header">
                <input type="checkbox" checked={ticks.includes(i.id)} onChange={(e) => tick(i.id, e.target.checked)} className="h-4 w-4 accent-[var(--th-action)]" /><Sign it={i} size={20} /><span className="min-w-0 flex-1 truncate">{i.label}</span><span className="text-th-label text-th-muted">{counts.get(i.id) ?? 0}</span>
              </label>
            ))}
          </fieldset>
        ) : null;
      })}
    </CardFrame>
  );
}
