/** What an alert is about: the named event it belongs to, the one button that
 *  acts on it, and intelligence warnings turned into alerts. */
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { useNotificationStore } from '@/store/notificationStore';
import { useTimeline, type TimelineEntry } from '@/store/timeline';
import { warnings } from '@/store/warnings';
import { dilemmas } from '@/store/dilemmas';
import { playerActor } from '@/store/diplomacyStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { mapControl } from '@/map/mapControl';
import { gameDate } from '@/lib/format';
import type { GameEvent } from '@/types';

/** The battle, war or treaty this alert speaks of: ours, same day, and the other side named in it. */
export function namedEntry(e: GameEvent): TimelineEntry | undefined {
  const me = playerActor();
  if (!me || (e.category !== 'MILITARY' && e.category !== 'DIPLOMATIC')) return;
  const nations = useWorldStore.getState().nations;
  const text = `${e.headline} ${e.detail ?? ''}`;
  return useTimeline.getState().entries.slice(-40).reverse().find((t) => t.record && t.date === e.gameDate && t.nations.includes(me)
    && t.nations.some((n) => n !== me && text.includes(nations.get(n)?.name ?? '\u0000')));
}

export function actionFor(e: GameEvent): { label: string; run: () => void } | null {
  if (e.id.startsWith('warn:') || dilemmas().some((d) => e.headline.endsWith(d.title))) return { label: 'Decide', run: () => useUIStore.getState().openDrawer('inbox') };
  if (e.category === 'DIPLOMATIC' && useDialogueStore.getState().pending.length) return { label: 'Answer', run: () => { if (!useUIStore.getState().postOpen) useUIStore.getState().togglePost(); } };
  const me = playerActor();
  const text = `${e.headline} ${e.detail ?? ''}`;
  let place: { id: number; name: string; centroid: readonly number[] } | undefined;
  for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.nationId === me && p.name.length > 3 && p.name.length > (place?.name.length ?? 0) && text.includes(p.name)) place = p;
  if (place) return { label: 'Show on map', run: () => { useUIStore.getState().select(place!.id); mapControl.focus(place!.centroid[0], place!.centroid[1]); } };
  if (namedEntry(e)) return { label: 'Read the record', run: () => useChronicleUi.getState().show() };
  return null;
}

const told = new Set<string>();

/** Once a game day: a new intelligence warning reaches the desk as an alert. */
export function watchWarnings(): () => void {
  // an offer from another country used to arrive as a silent badge: now it is a notice with its answer on it
  const offers = useDialogueStore.subscribe((s, prev) => {
    for (const p of s.pending) {
      if (prev.pending.some((x) => x.id === p.id)) continue;
      useNotificationStore.getState().push({ id: `offer:${p.id}`, gameDate: gameDate(p.at), category: 'DIPLOMATIC', severity: p.kind === 'ULTIMATUM' ? 'HIGH' : 'MEDIUM', headline: p.headline, detail: `${p.detail} ${p.consequence}` });
    }
  });
  const days = useSimStore.subscribe((s, prev) => {
    if (Math.floor(s.gameHours / 24) === Math.floor(prev.gameHours / 24)) return;
    for (const w of warnings()) {
      if (told.has(w.id) || w.level === 'rumour') continue;
      told.add(w.id);
      useNotificationStore.getState().push({ id: `warn:${w.id}`, gameDate: gameDate(s.gameHours), category: 'DOMESTIC', severity: w.level === 'certain' ? 'HIGH' : 'MEDIUM', headline: `${w.fromRole}: ${w.text}`, detail: w.text });
    }
  });
  return () => { offers(); days(); };
}
