/** The top-bar chip panel (a province opens straight on the right-hand drawer). No sentences until "Why?" is asked. */
import { useState } from 'react';
import { create } from 'zustand';
import { CHIPS, chipFacts, type Fact, type Chip } from '@/store/facts';
import { useSimStore } from '@/store/simStore';
import { z } from '@/config/tokens';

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
