/** Bottom left: one place for everything waiting on us (offers, decisions, briefing, log). */
import { useUIStore } from '@/store/uiStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useSimStore } from '@/store/simStore';
import { dilemmas, useDilemmas } from '@/store/dilemmas';
import { useStateUi } from '@/features/state/StateScreen';
import { Chip, Drawer, IconButton } from '@/ui/kit';

function useWaiting() {
  useDilemmas((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  return {
    offers: useDialogueStore((s) => s.pending.length),
    decisions: dilemmas().length,
    unread: useBriefingStore((s) => (s.seenAt < 0 ? s.history.length : s.history.filter((b) => b.at > s.seenAt).length)),
  };
}

export function InboxButton() {
  const w = useWaiting();
  const active = useUIStore((s) => s.drawer === 'inbox');
  return (
    <div data-hud data-hud-name="inbox" className="pointer-events-auto">
      <IconButton icon="inbox" label="Inbox" tip="Offers, decisions, briefing and log" side="right" showLabel badge={w.offers + w.decisions + w.unread} active={active} onClick={() => useUIStore.getState().openDrawer('inbox')} className="h-12 w-14" />
    </div>
  );
}

export function InboxDrawer() {
  const w = useWaiting();
  const ui = useUIStore.getState();
  const open = useUIStore((s) => s.drawer === 'inbox');
  if (!open) return null;
  const rows = [
    { label: 'Offers from other countries', n: w.offers, go: ui.togglePost },
    { label: 'Decisions for us', n: w.decisions, go: () => { ui.openDrawer(null); useStateUi.getState().show('decisions'); } },
    { label: 'Briefing', n: w.unread, go: ui.toggleBriefing },
    { label: 'Event log', n: 0, go: ui.toggleEventLog },
  ];
  return (
    <Drawer title="Inbox" icon="inbox" onClose={() => ui.openDrawer(null)}>
      {rows.map((r) => (
        <button key={r.label} onClick={r.go} className="flex min-h-10 w-full items-center justify-between border-b border-th-hair px-2.5 text-left text-th-row last:border-b-0 hover:bg-th-header">
          <span>{r.label}</span>
          {r.n > 0 && <Chip tone="war">{r.n}</Chip>}
        </button>
      ))}
    </Drawer>
  );
}
