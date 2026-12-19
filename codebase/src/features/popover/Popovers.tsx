/** Province popover anchored to the picked province (4 icon tabs of numbers) and the top-bar chip panel. No sentences until "Why?" is asked. */
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { PROVINCE_TABS, CHIPS, provinceFacts, chipFacts, type Fact, type ProvinceTab, type Chip } from '@/store/facts';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { Icon, type IconName } from '@/ui/icons';
import { useSimStore } from '@/store/simStore';
import { isForeign } from '@/features/district/foreign';
import { z } from '@/config/tokens';

const TAB_ICON: Record<ProvinceTab, IconName> = { People: 'people', Economy: 'money', Military: 'shield', Politics: 'nation' };
export const useChipPanel = create<{ chip: Chip | null }>(() => ({ chip: null }));
/** The full province card (buildings, ground, stability, resources, defend) is one click away from the popover, not on screen by default. */
export const useMore = create<{ pid: number | null }>(() => ({ pid: null }));
export const openChip = (c: Chip) => useChipPanel.setState((s) => ({ chip: s.chip === c ? null : c }));

function Rows({ facts }: { facts: Fact[] }) {
  const [why, setWhy] = useState<string | null>(null);
  return (
    <div className="space-y-1">
      {facts.map((f) => (
        <div key={f.label} className="flex items-center gap-2 text-th-row">
          <span className="w-20 shrink-0 text-th-muted">{f.label}</span>
          <span className="min-w-0 flex-1 truncate font-mono font-semibold tabular-nums">{f.value}</span>
          {f.share !== undefined && <span className="h-2 w-14 border-th border-th-ink bg-th-header"><span className="block h-full bg-th-action" style={{ width: `${Math.round(Math.max(0, Math.min(1, f.share)) * 100)}%` }} /></span>}
          {f.why && <button className="border-th border-th-ink px-1 text-th-micro font-bold" onClick={() => setWhy(why === f.label ? null : f.label)}>Why?</button>}
        </div>
      ))}
      {why && <p className="border-th border-th-ink bg-th-header p-1 text-th-label">{facts.find((f) => f.label === why)?.why}</p>}
    </div>
  );
}

export function ProvincePopover() {
  const pid = useUIStore((s) => s.selectedProvinceId);
  const unit = useUnitMarkerStore((s) => s.selectedUnit);
  const more = useMore((s) => s.pid);
  const [tab, setTab] = useState<ProvinceTab>('People');
  const el = useRef<HTMLDivElement>(null);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useEffect(() => onMapFrame(() => {
    const node = el.current; const c = pid !== null ? useWorldStore.getState().provinces.get(pid)?.centroid : undefined;
    if (!node) return; const p = { x: 0, y: 0 };
    if (!c || !mapControl.project(c[0], c[1], p)) { node.style.visibility = 'hidden'; return; }
    // kept on screen: clear of the bar above and the map buttons below
    node.style.visibility = ''; node.style.left = `${Math.min(p.x + 16, window.innerWidth - node.offsetWidth - 12)}px`; node.style.top = `${Math.max(120, Math.min(p.y - 16, window.innerHeight - node.offsetHeight - 130))}px`;
  }), [pid]);
  const p = pid !== null ? useWorldStore.getState().provinces.get(pid) : undefined;
  // another nation's ground opens straight on the right-hand panel
  if (!p || unit || p.isSea || isForeign(p.id) || more === p.id) return null;
  return (
    <div ref={el} data-hud data-testid="province-popover" className="pointer-events-auto absolute w-60 text-th-ink border-th border-th-ink bg-th-panel p-1.5 shadow-th-card" style={{ zIndex: z.hud - 1 }}>
      <div className="mb-1 flex items-center gap-1">
        <b className="min-w-0 flex-1 truncate text-th-row">{p.name}</b>
        {PROVINCE_TABS.map((t) => <button key={t} title={t} aria-selected={tab === t} onClick={() => setTab(t)} className={`grid h-7 w-7 place-items-center border-th border-th-ink ${tab === t ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}><Icon name={TAB_ICON[t]} size={14} /></button>)}
      </div>
      <Rows key={tab + p.id} facts={provinceFacts(p.id, tab)} />
      <button className="mt-1 w-full border-th border-th-ink bg-th-header text-th-label font-semibold" onClick={() => useMore.setState({ pid: p.id })}>More</button>
    </div>
  );
}

export function ChipPanel() {
  const chip = useChipPanel((s) => s.chip);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  if (!chip) return null;
  return (
    <div data-hud data-testid="chip-panel" className="pointer-events-auto absolute left-1/2 top-[7rem] w-72 text-th-ink -translate-x-1/2 border-th border-th-ink bg-th-panel p-2 shadow-th-card" style={{ zIndex: z.hud }}>
      <div className="mb-1 flex items-center gap-1">
        {CHIPS.map((c) => <button key={c} onClick={() => useChipPanel.setState({ chip: c })} className={`px-2 text-th-label font-semibold ${chip === c ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}>{c}</button>)}
        <span className="flex-1" /><button aria-label="Close" onClick={() => useChipPanel.setState({ chip: null })}>✕</button>
      </div>
      <Rows key={chip} facts={chipFacts(chip)} />
    </div>
  );
}
