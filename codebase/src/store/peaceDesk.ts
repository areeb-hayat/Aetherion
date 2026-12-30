/** The terms while they are being written, on the map itself (docs/SPEC_DOMINATION.md 12.2): a click on a province says what becomes of it, the rest stands on the paper beside it. */
import { create } from 'zustand';
import { TABLE } from '@/config/diplomacyDictionary';
import { turnsText } from '@/lib/turnText';
import { capitalProvinceOf } from '@/sim/territory';
import { belligerents } from '@/sim/war';
import { FREE, type TermItem, type TermKind } from '@/sim/peaceTerms';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useMeeting } from '@/store/meeting';
import { mostTerms, propose, tipOf } from '@/store/peaceTable';
import { endPick, repaint, startPick, usePickLand } from '@/store/pickLand';
import { onMap, waysToAnswer } from '@/store/answers';
import { captivesOf } from '@/store/statecraft';
import { controllerOf } from '@/store/unitStore';
import { order } from '@/store/undo';
import { provincesOf, useWorldStore } from '@/store/worldStore';

/** What a click on their land means: ours, a country of its own, without troops, or a friend's. */
export type Brush = 'keep' | 'free' | 'empty' | { ally: string };
interface Desk { pk: string | null; us: string; foe: string; items: TermItem[]; brush: Brush; /** The offer of theirs this began with. */ theirs: string | null; said: { ok: boolean; text: string } | null }
const none = (): Desk => ({ pk: null, us: '', foe: '', items: [], brush: 'keep', theirs: null, said: null });
export const usePeaceDesk = create<Desk>(none);
const S = usePeaceDesk.getState, set = (x: Partial<Desk>): void => { usePeaceDesk.setState(x); repaint(); };
export const same = (a: TermItem, b: TermItem): boolean => a.kind === b.kind && a.pid === b.pid && a.c === b.c && (a.from === b.from || a.kind === 'truce');
/** Their offer for this war that waits for an answer. */
export const offerFor = (pk: string): Proposal | undefined => useDialogueStore.getState().pending.find((p) => p.kind === 'PEACE' && p.war === pk && p.to === playerActor());

export const LAND_COLOR = { held: '#e3cf9d', other: '#efe6cf', keep: '#c8862a', over: '#b23a2b', free: '#6f8f4a', empty: '#8c9a9e', ally: '#3f7480', lost: '#8a6a4f', given: '#5a2d22' } as const;
/** Every province of the two countries in the colour of what becomes of it. */
export function landTint(): Map<number, string> {
  const { pk, us, foe, items } = S(), out = new Map<number, string>(); if (!pk) return out;
  const over = new Set(tipOf(pk, items, us).over.map((t) => t.pid)), by = new Map(items.filter((t) => t.pid !== undefined).map((t) => [t.pid!, t]));
  for (const p of provincesOf(foe)) { const t = by.get(p); out.set(p, !t ? (controllerOf(p) === us ? LAND_COLOR.held : LAND_COLOR.other) : over.has(p) ? LAND_COLOR.over : t.kind === 'demilitarise' ? LAND_COLOR.empty : t.to === FREE ? LAND_COLOR.free : t.to ? LAND_COLOR.ally : LAND_COLOR.keep); }
  for (const p of provincesOf(us)) if (controllerOf(p) === foe) out.set(p, by.has(p) ? LAND_COLOR.given : LAND_COLOR.lost);
  return out;
}
export const friendsHere = (): string[] => { const { pk, us } = S(), w = pk ? useDiplomacyStore.getState().wars[pk] : undefined; return !w ? [] : belligerents(w, w.attacker === us ? 'attacker' : 'defender').filter((n) => n !== us); };
const termFor = (pid: number): TermItem => { const { brush, foe } = S(); return brush === 'empty' ? { kind: 'demilitarise', from: foe, pid } : { kind: 'province', from: foe, pid, ...(brush === 'free' ? { to: FREE } : typeof brush === 'object' ? { to: brush.ally } : {}) }; };
/** A click on the map: this land becomes what the brush says; the same click again lets it go back. */
export function clickLand(pid: number): void {
  const { us, foe, items } = S(), owner = useWorldStore.getState().provinces.get(pid)?.nationId, had = items.find((t) => t.pid === pid), rest = items.filter((t) => t.pid !== pid);
  if (owner === us) { if (controllerOf(pid) === foe) set({ items: had ? rest : [...items, { kind: 'province', from: us, pid }], said: null }); return; }
  if (owner !== foe) return; if (pid === capitalProvinceOf(foe)) return set({ said: { ok: false, text: 'No country signs away its capital' } });
  const next = termFor(pid); set({ items: had && had.kind === next.kind && had.to === next.to ? rest : [...rest, next], said: null });
}
export const put = (t: TermItem): void => set({ items: [...S().items.filter((x) => !same(x, t)), t], said: null });
export const drop = (t: TermItem): void => set({ items: S().items.filter((x) => !same(x, t)), said: null });
export const dropLand = (pids: readonly number[]): void => set({ items: S().items.filter((x) => x.pid === undefined || !pids.includes(x.pid)), said: null });
export const setBrush = (brush: Brush): void => set({ brush });
export const clearDesk = (): void => set({ items: [], said: null });
export const askMost = (): void => { const { pk, us } = S(); if (pk) set({ items: mostTerms(pk, us), said: null }); };
/** What else can be asked of one side, that is not on the paper yet. */
export function asksOf(from: string): TermItem[] {
  const { us, foe, items } = S(), to = from === us ? foe : us, kinds: TermKind[] = ['reparations', 'vassal', 'regime', 'arms', 'bases', 'recognise', ...(captivesOf(from, to) > 0 ? ['prisoners' as const] : []), ...(from === foe ? ['truce' as const] : [])];
  return kinds.map((kind): TermItem => ({ kind, from, ...(kind === 'reparations' ? { share: 0.5 } : kind === 'truce' ? { share: 10 / TABLE.truceYears } : {}) })).filter((t) => (from === foe || (t.kind !== 'vassal' && t.kind !== 'regime')) && !items.some((x) => same(x, t)));
}

let back: { them: string } | null = null;
export function openPeace(pk: string): void {
  const us = playerActor(), w = useDiplomacyStore.getState().wars[pk]; if (!us || !w || (w.attacker !== us && w.defender !== us)) return;
  const foe = w.attacker === us ? w.defender : w.attacker, offer = offerFor(pk); back = useMeeting.getState().them ? { them: foe } : null; useMeeting.setState({ them: null });
  usePeaceDesk.setState({ ...none(), pk, us, foe, items: offer?.items ? [...offer.items] : mostTerms(pk, us), theirs: offer?.id ?? null });
  startPick({ title: '', says: '', panel: 'peace', had: [], can: new Set([...provincesOf(foe), ...provincesOf(us).filter((p) => controllerOf(p) === foe)]), click: clickLand, tint: landTint, facts: () => [], done: closed, cancel: closed });
}
onMap.peace = openPeace;
function closed(): void { usePeaceDesk.setState(none()); if (back) useMeeting.setState({ them: back.them, page: 'acts', group: 'war', act: null }); back = null; }
export const closePeace = (): void => { if (usePickLand.getState().now?.panel === 'peace') endPick(false); };
/** Are these still their own words, unchanged? Then signing is all there is to do. */
export const asOffered = (): boolean => { const { theirs, items } = S(), o = useDialogueStore.getState().pending.find((p) => p.id === theirs); return !!o?.items && o.items.length === items.length && o.items.every((t) => items.some((x) => same(x, t) && x.share === t.share && x.to === t.to)); };
export function send(): void {
  const { pk, items, theirs } = S(); if (!pk) return;
  if (theirs && asOffered()) { const o = useDialogueStore.getState().pending.find((p) => p.id === theirs); order('Sign the peace', () => { if (o) waysToAnswer(o).find((w) => w.id === 'yes')?.run(); return { ok: true }; }); return set({ said: { ok: true, text: 'Signed. Both parliaments vote on it, and the guns are silent.' } }); }
  let r: { ok: boolean; reason?: string } = { ok: false }; order('Send terms of peace', () => (r = propose(pk, items)));
  const counter = r.ok ? undefined : offerFor(pk);
  if (counter?.items) set({ items: [...counter.items], theirs: counter.id, said: { ok: false, text: 'They refuse, and answer with this instead. Sign it, or change it and send it again later.' } });
  else set({ said: { ok: r.ok, text: r.ok ? 'They agree. Both parliaments vote on it, and the guns are silent.' : `${r.reason ?? 'They refuse'}. We can send terms again in ${turnsText(TABLE.restTurns)}.` } });
}
