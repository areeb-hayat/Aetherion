/** What an alert is about: the named event it belongs to, the one button that
 *  acts on it, and intelligence warnings turned into alerts. */
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { useNotificationStore } from '@/store/notificationStore';
import { useTimeline, type TimelineEntry } from '@/store/timeline';
import { warnings } from '@/store/warnings';
import { dilemmaNotice, dilemmas, useDilemmas } from '@/store/dilemmas';
import { PLEA_NOTICE } from '@/store/placeNeeds';
import { usePleas } from '@/store/pleaState';
import { offers, tellOffer } from '@/store/dealDesk';
import { useDeals } from '@/store/dealState';
import { MADE_NOTICE, readyMade, tellMade, usePlants } from '@/store/plants';
import { tellWorn, WORN_NOTICE, wornOut } from '@/store/aging';
import { playerActor } from '@/store/diplomacyStore';
import { BELOW_ZERO, tellHole, useWorks } from '@/store/works';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { openTopic, showPlace } from '@/store/askOrder';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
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
  if (e.id.startsWith('warn:')) return { label: 'Open our country', run: () => openTopic('nation.summary') };
  if (e.id.startsWith(PLEA_NOTICE)) return { label: 'Answer', run: () => openTopic('waiting') };
  if (e.id.startsWith('decide:')) return { label: 'Decide', run: () => openTopic('waiting') };
  if (e.category === 'DIPLOMATIC' && useDialogueStore.getState().pending.length) return { label: 'Answer', run: () => openTopic('waiting') };
  const me = playerActor();
  const text = `${e.headline} ${e.detail ?? ''}`;
  let place: { id: number; name: string } | undefined;
  for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.nationId === me && p.name.length > 3 && p.name.length > (place?.name.length ?? 0) && text.includes(p.name)) place = p;
  if (place) return { label: 'Show on map', run: () => showPlace(place!.id) };
  if (namedEntry(e)) return { label: 'Read the record', run: () => useChronicleUi.getState().show() };
  return null;
}

/** The turn each warning was last given: one that goes away and comes back, or simply stays, is said again after a while. */
const told = new Map<string, number>();
const AGAIN = 12;

const offerNotice = (p: Proposal) => useNotificationStore.getState().push({ id: `offer:${p.id}`, gameDate: gameDate(p.at), category: 'DIPLOMATIC', severity: p.kind === 'ULTIMATUM' ? 'HIGH' : 'MEDIUM', headline: p.headline, detail: `${p.detail} ${p.consequence}` });
/** Every question still open, by the id of its notice. */
const waiting = () => new Set([...useDialogueStore.getState().pending.map((p) => `offer:${p.id}`), ...dilemmas().map((d) => `decide:${d.id}`), ...offers().map((o) => `trade:${o.id}`), ...usePleas.getState().list.filter((p) => !p.promised).map((p) => `${PLEA_NOTICE}${p.id}`), ...readyMade(playerActor() ?? '').map((d) => `${MADE_NOTICE}${d}`), ...[...wornOut(playerActor()).keys()].map((t) => `${WORN_NOTICE}${t}`)]);
const settle = () => useNotificationStore.getState().settle(waiting());

function putBack(): void {
  const up = new Set(useNotificationStore.getState().toasts.flatMap((t) => t.items.map((x) => x.id)));
  if (useWorks.getState().hole && !up.has(BELOW_ZERO)) tellHole();
  for (const p of useDialogueStore.getState().pending) if (!up.has(`offer:${p.id}`)) offerNotice(p);
  for (const d of dilemmas()) if (!up.has(`decide:${d.id}`)) dilemmaNotice(d);
  for (const o of offers()) if (!up.has(`trade:${o.id}`)) tellOffer(o);
  for (const d of readyMade(playerActor() ?? '')) if (!up.has(`${MADE_NOTICE}${d}`)) tellMade(d);
  for (const [t, l] of wornOut(playerActor())) if (!up.has(`${WORN_NOTICE}${t}`)) tellWorn(t, l);
}

/** Offers and warnings reach the desk as notices, and leave it once they are answered or lapse. */
export function watchWarnings(): () => void {
  // a campaign just loaded has no cards: what is still open is put back, once the engine has set the clock (its effect runs after this one)
  const back = setTimeout(putBack, 0);
  const off = [
    useDialogueStore.subscribe((s, prev) => {
      if (s.pending === prev.pending) return;
      for (const p of s.pending) if (!prev.pending.some((x) => x.id === p.id)) offerNotice(p);
      settle();
    }),
    useDilemmas.subscribe(settle),
    useDeals.subscribe((s, prev) => { if (s.offers !== prev.offers) settle(); }),
    usePlants.subscribe((s, prev) => { if (s.made !== prev.made) settle(); }),
    useSimStore.subscribe((s, prev) => {
      // once a turn, when the week is over: nobody can act in the middle of it
      const turn = Math.floor(s.gameHours / 168); if (turn === Math.floor(prev.gameHours / 168)) return;
      if (s.gameHours < prev.gameHours) told.clear(); // another campaign
      for (const w of warnings()) {
        if (w.level === 'rumour' || turn - (told.get(w.id) ?? -AGAIN) < AGAIN) continue;
        told.set(w.id, turn);
        useNotificationStore.getState().push({ id: `warn:${w.id}:${turn}`, gameDate: gameDate(s.gameHours), category: 'DOMESTIC', severity: w.level === 'certain' ? 'HIGH' : 'MEDIUM', headline: `${w.fromRole}: ${w.text}`, detail: `What would help: ${w.actions.map((x) => x[0].toLowerCase() + x.slice(1)).join('; ')}.` });
      }
    }),
  ];
  return () => { clearTimeout(back); off.forEach((f) => f()); };
}
