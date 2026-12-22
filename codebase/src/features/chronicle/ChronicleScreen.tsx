/** Timeline and wars: what has happened, to the world and to us (store/timeline). */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Button, Chip, Modal, Tabs } from '@/ui/kit';
import { gameDate, compact } from '@/lib/format';
import { useTimeline, timeline, type TimelineCategory, type TimelineEntry, type WarRecord, type BattleRecord } from '@/store/timeline';
import { useWorldStore } from '@/store/worldStore';

export const useChronicleUi = create<{ open: boolean; show: () => void; hide: () => void }>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

const KINDS: (TimelineCategory | 'all')[] = ['all', 'war', 'diplomacy', 'politics', 'economy', 'people', 'disaster', 'tech'];
const PAGE = 60;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export function ChronicleScreen() {
  const { open, hide } = useChronicleUi();
  const [tab, setTab] = useState<'mine' | 'world' | 'wars'>('mine');
  const [kind, setKind] = useState<TimelineCategory | 'all'>('all');
  const [limit, setLimit] = useState(PAGE);
  const all = useTimeline((s) => s.entries);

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
  const wars = all.filter((e) => e.record?.kind === 'war').reverse();
  const { entries, next } = timeline({ scope: tab === 'mine' ? 'mine' : 'world', category: kind === 'all' ? undefined : kind, limit });
  return (
    <Modal title="Chronicle" onClose={hide} width="44rem">
      <Tabs value={tab} onChange={(t) => { setTab(t); setLimit(PAGE); }} tabs={[{ id: 'mine', label: 'Our history' }, { id: 'world', label: 'World history' }, { id: 'wars', label: `Wars (${wars.length})` }]} />
      {tab === 'wars' ? (
        <div className="hud-scroll mt-2 flex max-h-[56vh] flex-col gap-2">
          {wars.length === 0 && <p className="text-th-row text-th-muted">No wars yet.</p>}
          {wars.map((w) => <War key={w.id} e={w} w={w.record as WarRecord} all={all} />)}
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-1">
            {KINDS.map((k) => (
              <button key={k} onClick={() => { setKind(k); setLimit(PAGE); }} aria-pressed={kind === k}
                className={`rounded-th-chip border-th border-th-ink px-2 py-0.5 text-th-label font-bold capitalize ${kind === k ? 'bg-th-action text-th-onAction' : 'bg-th-panel text-th-ink'}`}>
                {k}
              </button>
            ))}
          </div>
          <ol className="hud-scroll mt-2 max-h-[52vh]">
            {entries.length === 0 && <li className="text-th-row text-th-muted">Nothing recorded yet. Let time run.</li>}
            {entries.map((e, i) => (
              <li key={e.id}>
                {(i === 0 || month(entries[i - 1].at) !== month(e.at)) && (
                  <h3 className="mb-1 mt-2 border-b border-th-hair text-th-label font-bold uppercase tracking-widest text-th-muted">{month(e.at)}</h3>
                )}
                <Item e={e} />
              </li>
            ))}
            {next !== null && <li><Button onClick={() => setLimit(limit + PAGE)}>Older</Button></li>}
          </ol>
        </>
      )}
    </Modal>
  );
}

const month = (at: number) => gameDate(at).split(' ').slice(1).join(' ');

function Item({ e }: { e: TimelineEntry }) {
  return (
    <details className={`mb-1 border-th border-th-ink bg-th-panel px-2 py-1 ${e.importance === 3 ? 'shadow-th-card' : ''}`}>
      <summary className="cursor-pointer list-none">
        <span className="flex items-baseline justify-between gap-2">
          <b className="text-th-row text-th-ink">{e.name}</b>
          <span className="shrink-0 font-mono text-th-micro text-th-muted">{gameDate(e.at)}</span>
        </span>
        <span className="block text-th-label text-th-muted">{e.summary}</span>
      </summary>
      <p className="mt-1 text-th-label">{e.detail}</p>
      {e.record?.kind === 'battle' && (e.record.report
        ? e.record.report.map((s) => <div key={s.title} className="mt-1 text-th-label"><b>{s.title}</b>{s.lines.map((l, i) => <p key={i}>{l}</p>)}</div>)
        : <Battle b={e.record} />)}
    </details>
  );
}

function Battle({ b }: { b: BattleRecord }) {
  const c = b.casualties;
  return (
    <p className="text-th-label">
      {nationName(b.attacker)}{b.commanders.attacker ? ` (${b.commanders.attacker})` : ''} against {nationName(b.defender)}{b.commanders.defender ? ` (${b.commanders.defender})` : ''}.
      {' '}{b.resolution}. Dead: {compact(c.attackerMilitary)} attacking, {compact(c.defenderMilitary)} defending, {compact(c.civilian)} civilians.
    </p>
  );
}

function War({ e, w, all }: { e: TimelineEntry; w: WarRecord; all: TimelineEntry[] }) {
  const over = w.until !== undefined;
  const lead = Math.abs(w.front) < 10 ? 'neither side' : nationName(w.front > 0 ? w.attacker : w.defender);
  const side = (main: string, allies: string[]) => [main, ...allies].map(nationName).join(', ');
  const battles = all.filter((x) => w.battles.includes(x.id));
  return (
    <article className="border-th border-th-ink bg-th-panel p-2 shadow-th-card">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-th-title font-bold text-th-ink">{e.name}</h3>
        <Chip tone={over ? 'neutral' : 'war'}>{over ? w.resolution ?? 'Over' : 'Being fought'}</Chip>
      </div>
      <p className="text-th-label text-th-muted">{gameDate(w.since)}{over ? ` to ${gameDate(w.until!)}` : ' until now'}</p>
      <p className="mt-1 text-th-row text-th-ink"><b>Attackers:</b> {side(w.attacker, w.attackerAllies)}</p>
      <p className="text-th-row text-th-ink"><b>Defenders:</b> {side(w.defender, w.defenderAllies)}</p>
      <p className="mt-1 text-th-row text-th-ink">{over ? `When it ended, ${lead} held the upper hand.` : `Right now, ${lead} holds the upper hand.`}</p>
      <p className="text-th-label text-th-muted">Dead: {compact(w.casualties.military)} soldiers, {compact(w.casualties.civilian)} civilians. Districts changed hands: {w.districtsChanged}.</p>
      {battles.map((b) => <Item key={b.id} e={b} />)}
    </article>
  );
}
