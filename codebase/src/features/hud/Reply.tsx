/** The answer to an order, over the table, at once: what came of it, or why it cannot be done. (Owner, 2026-12-27: "make everything give feedback to the user".) Whatever is written down while no
 *  turn is played answers something we have just done, so every order anywhere in the game is answered here without being told to. */
import { Cure } from '@/ui/Cure';
import { useEffect, useState } from 'react';
import { useNotificationStore } from '@/store/notificationStore';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useTurns } from '@/store/turns';
import { Painted } from '@/ui/icons/Painted';

const SHOWN_MS = 7000;
export function Reply() {
  const [says, setSays] = useState<{ id: string; head: string; tail?: string; bad: boolean; pid?: number } | null>(null), running = useTurns((s) => s.running);
  useEffect(() => useNotificationStore.subscribe((s, o) => {
    if (s.log === o.log || useTurns.getState().running) return;
    const known = new Set(o.log.slice(0, 40).map((e) => e.id)), e = s.log.slice(0, 5).find((x) => !known.has(x.id));
    // (a whole log at once is a campaign that is opened, and a question has a card of its own)
    if (!e || s.log.length - o.log.length > 3 || /^(offer|decide|trade|battle):/.test(e.id)) return;
    setSays({ id: e.id, head: e.headline, tail: e.detail, bad: e.severity === 'HIGH' || e.severity === 'CRITICAL', pid: e.pid });
  }), []);
  useEffect(() => { if (!says) return; const t = window.setTimeout(() => setSays(null), SHOWN_MS); return () => window.clearTimeout(t); }, [says]);
  if (!says || running) return null;
  return (
    <div key={says.id} role="status" data-testid="reply" className={`paper reply ${says.bad ? 'reply-bad' : ''}`} onClick={() => setSays(null)}>
      <Painted name={says.bad ? 'halt' : 'notice'} size={24} />
      <p><b>{says.head}</b>{says.tail && <span>{says.tail}</span>}</p>
      {says.bad && says.tail && <Cure plain="felt-cure" why={says.tail} at={{ pid: says.pid ?? useUIStore.getState().selectedProvinceId, unit: useUnitMarkerStore.getState().selectedUnit }} />}
    </div>
  );
}
