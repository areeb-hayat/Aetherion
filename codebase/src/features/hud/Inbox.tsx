/** Bottom left: one place for everything waiting on us (offers, decisions, briefing, log). */
import { useUIStore } from '@/store/uiStore';
import { useBriefingStore } from '@/store/briefingStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useSimStore } from '@/store/simStore';
import { dilemmas, useDilemmas } from '@/store/dilemmas';
import { DecisionsTab } from '@/features/state/DecisionsTab';
import { useSessionStore } from '@/store/sessionStore';
import { Chip, Drawer, IconButton, Section } from '@/ui/kit';
import { offers as tradeOffers } from '@/store/dealDesk';
import { Offers } from '@/features/trade/Offers';
import { useAccount } from '@/store/accountState';
import { usePaperStore } from '@/features/theatre/paperStore';
import { accountMessage } from '@/features/theatre/gameMessages';
import { money } from '@/lib/format';

function useWaiting() {
  useDilemmas((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  return {
    offers: useDialogueStore((s) => s.pending.length),
    decisions: dilemmas().length,
    trade: tradeOffers().length,
    unread: useBriefingStore((s) => (s.seenAt < 0 ? s.history.length : s.history.filter((b) => b.at > s.seenAt).length)),
  };
}

export function InboxButton() {
  const w = useWaiting();
  const active = useUIStore((s) => s.drawer === 'inbox');
  return (
    <div data-hud data-hud-name="inbox" className="pointer-events-auto">
      <IconButton icon="inbox" label="Inbox" tip="Offers, decisions, briefing and log" side="right" showLabel badge={w.offers + w.decisions + w.unread + w.trade} active={active} onClick={() => useUIStore.getState().openDrawer('inbox')} className="h-12 w-14" />
    </div>
  );
}

export function InboxDrawer() {
  const w = useWaiting();
  const ui = useUIStore.getState();
  const open = useUIStore((s) => s.drawer === 'inbox');
  const nation = useSessionStore.getState().playerNation;
  const accounts = useAccount((s) => s.records);
  if (!open || !nation) return null;
  const rows = [
    { label: 'Offers from other countries', n: w.offers, go: ui.togglePost },
    { label: 'Briefing', n: w.unread, go: ui.toggleBriefing },
    { label: 'Event log', n: 0, go: ui.toggleEventLog },
  ];
  return (
    <Drawer title="Inbox" icon="inbox" onClose={() => ui.openDrawer(null)}>
      {w.trade > 0 && (
        <Section id="inbox.trade" title="Trade offers" defaultOpen summary={w.trade}>
          <Offers />
        </Section>
      )}
      <Section id="inbox.decisions" title="Decisions for us" defaultOpen summary={w.decisions || undefined}>
        <DecisionsTab nation={nation} />
      </Section>
      {accounts.length > 0 && (
        <Section id="inbox.turns" title="Turn accounts" summary={`last ${accounts.length}`}>
          {accounts.map((a) => (
            <button key={a.turn} onClick={() => usePaperStore.getState().open(accountMessage(a))} className="flex min-h-8 w-full items-center justify-between border-b border-th-hair px-2.5 text-left text-th-row last:border-b-0 hover:bg-th-header">
              <span>Turn {a.turn}, {a.date}</span>
              <span className={`font-mono ${a.after < a.before ? 'text-th-war' : ''}`}>{a.after < a.before ? '−' : '+'}{money(Math.abs(a.after - a.before))}</span>
            </button>
          ))}
        </Section>
      )}
      {rows.map((r) => (
        <button key={r.label} onClick={r.go} className="flex min-h-10 w-full items-center justify-between border-b border-th-hair px-2.5 text-left text-th-row last:border-b-0 hover:bg-th-header">
          <span>{r.label}</span>
          {r.n > 0 && <Chip tone="war">{r.n}</Chip>}
        </button>
      ))}
    </Drawer>
  );
}
