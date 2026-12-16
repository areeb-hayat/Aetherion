/** Timeline and wars: what has happened, to the world and to us. */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Chip, Meter, Modal, Tabs } from '@/ui/kit';
import { gameDate } from '@/lib/format';
import { record, useChronicle, nationName, type Kind, type WarRecord } from './data';

export const useChronicleUi = create<{ open: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  show: () => { record(); set({ open: true }); },
  hide: () => set({ open: false }),
}));

const KINDS: { id: Kind | 'all'; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'war', label: 'War' }, { id: 'diplomacy', label: 'Diplomacy' },
  { id: 'politics', label: 'Politics' }, { id: 'economy', label: 'Economy' }, { id: 'people', label: 'People' },
];

export function ChronicleScreen() {
  const { open, hide } = useChronicleUi();
  const [tab, setTab] = useState<'mine' | 'world' | 'wars'>('mine');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const entries = useChronicle((s) => s.entries);
  const wars = useChronicle((s) => s.wars);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape') hide();
      if (e.code !== 'Tab') e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, hide]);

  if (!open) return null;
  const list = entries.filter((e) => (tab !== 'mine' || e.mine) && (kind === 'all' || e.kind === kind));
  return (
    <Modal title="Chronicle" onClose={hide} width="44rem">
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'mine', label: 'Our history' }, { id: 'world', label: 'World history' }, { id: 'wars', label: `Wars (${wars.length})` }]} />
      {tab === 'wars' ? (
        <div className="hud-scroll mt-2 flex max-h-[56vh] flex-col gap-2">
          {wars.length === 0 && <p className="text-th-row text-th-muted">No wars yet.</p>}
          {wars.map((w) => <War key={w.id} w={w} />)}
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-1">
            {KINDS.map((k) => (
              <button key={k.id} onClick={() => setKind(k.id)} aria-pressed={kind === k.id}
                className={`rounded-th-chip border-th border-th-ink px-2 py-0.5 text-th-label font-bold ${kind === k.id ? 'bg-th-action text-th-onAction' : 'bg-th-panel text-th-ink'}`}>
                {k.label}
              </button>
            ))}
          </div>
          <ol className="hud-scroll mt-2 max-h-[52vh]">
            {list.length === 0 && <li className="text-th-row text-th-muted">Nothing recorded yet. Let time run.</li>}
            {list.map((e, i) => (
              <li key={e.id}>
                {(i === 0 || month(list[i - 1].at) !== month(e.at)) && (
                  <h3 className="mb-1 mt-2 border-b border-th-hair text-th-label font-bold uppercase tracking-widest text-th-muted">{month(e.at)}</h3>
                )}
                <div className={`mb-1 border-th border-th-ink bg-th-panel px-2 py-1 ${e.big ? 'shadow-th-card' : ''}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <b className="text-th-row text-th-ink">{e.title}</b>
                    <span className="shrink-0 font-mono text-th-micro text-th-muted">{gameDate(e.at)}</span>
                  </div>
                  {e.detail && <p className="text-th-label text-th-muted">{e.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Modal>
  );
}

const month = (at: number) => gameDate(at).split(' ').slice(1).join(' ');

function War({ w }: { w: WarRecord }) {
  const over = w.ended !== undefined;
  const lead = Math.abs(w.front) < 10 ? 'neither side' : nationName(w.front > 0 ? w.attacker : w.defender);
  const side = (main: string, allies: string[]) => [main, ...allies].map(nationName).join(', ');
  return (
    <article className="border-th border-th-ink bg-th-panel p-2 shadow-th-card">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-th-title font-bold text-th-ink">{w.name}</h3>
        <Chip tone={over ? 'neutral' : 'war'}>{over ? 'Over' : 'Being fought'}</Chip>
      </div>
      <p className="text-th-label text-th-muted">
        {gameDate(w.since)}{over ? ` to ${gameDate(w.ended!)}` : ' until now'}
      </p>
      <p className="mt-1 text-th-row text-th-ink"><b>Attackers:</b> {side(w.attacker, w.allies[0])}</p>
      <p className="text-th-row text-th-ink"><b>Defenders:</b> {side(w.defender, w.allies[1])}</p>
      <p className="mt-1 text-th-row text-th-ink">{over ? `When it ended, ${lead} held the upper hand.` : `Right now, ${lead} holds the upper hand.`}</p>
      <Meter label="Attacker weariness" value={w.weariness[0]} tone="war" />
      <Meter label="Defender weariness" value={w.weariness[1]} tone="war" />
    </article>
  );
}
