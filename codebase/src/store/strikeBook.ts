/** The strikes we flew and those that hit us, kept for the report of the next turn (owner, 2026-12-27: "give me reports in the next turn about the air strikes we conducted"). Kept with the turn account. */
import { shownKind } from '@/config/buildings';
import { ACCOUNT_TURNS } from '@/config/notices';
import { useAccount } from '@/store/accountState';
import { playerActor } from '@/store/diplomacyStore';
import { developmentsAt } from '@/store/buildings';
import { groundBack, groundHurt } from '@/store/groundHurt';
import { baseState } from '@/store/baseHealth';
import { baseZones } from '@/store/baseZones';
import { useWorldStore } from '@/store/worldStore';
import { turnWord } from '@/lib/turnText';
import type { StrikeKind, StrikeOutcome } from '@/store/strikeStore';

export interface StrikeNote {
  side: string; foe: string; pid: number; zone: number; /** "the air base in Amritsar" */ where: string; kind: StrikeKind; /** Who struck, by name. */ with: string[];
  /** Game hours. */ at: number; outcome: StrikeOutcome; says: string; /** Aircraft the striker lost, and those it met. */ lost: number; downed: number; notes: string[];
}
const TURN = 168, KEEP = 80;
const turnOf = (h: number) => Math.floor(h / TURN);
export const strikeNotes = (): readonly StrikeNote[] => useAccount.getState().strikes ?? [];

export function noteStrike(n: StrikeNote): void {
  const me = playerActor(); if (!me || (n.side !== me && n.foe !== me)) return;
  const from = turnOf(n.at) - ACCOUNT_TURNS;
  useAccount.setState((s) => ({ strikes: [...(s.strikes ?? []).filter((x) => turnOf(x.at) > from), n].slice(-KEEP) }));
}
/** The strikes of the turn that `hours` lies in, ours or theirs, in the order they were flown. */
export const strikesOf = (hours: number, ours: boolean): StrikeNote[] => { const me = playerActor(); return strikeNotes().filter((n) => turnOf(n.at) === turnOf(hours) && (n.side === me) === ours); };

/** How the target stands today: what our cameras show of it a week later. */
export function targetNow(n: StrikeNote): string {
  const works = developmentsAt(n.pid).filter((d) => d.zone === n.zone), base = baseZones(n.pid).find((b) => b.zone === n.zone), raw = groundHurt(n.zone);
  const out = [
    ...works.map((d) => (d.state === 'building' ? '' : `${shownKind(d.kind)}: ${d.state === 'intact' ? 'working' : d.state === 'repairing' ? 'under repair' : 'still out of work'}`)),
    base ? (() => { const s = baseState(n.pid, base.kind); return `the base: ${s.out ? (s.turns === null ? 'still out of work' : `under repair, about ${turnWord(s.turns * 7)} left`) : 'working'}`; })() : '',
    raw ? `the ground gives nothing for ${turnWord(groundBack(raw) * 7)} more` : '',
  ].filter(Boolean);
  return out.length ? `Now: ${out.join('; ')}.` : '';
}
/** One line a strike: "The air base in Amritsar: a hit. ..." */
export const strikeLine = (n: StrikeNote): string => `${n.where.replace(/^./, (c) => c.toUpperCase())}: ${n.says}${n.kind === 'air' ? ` ${n.lost ? `${n.lost} aircraft lost` : 'No aircraft lost'}${n.downed ? `, ${n.downed} of theirs shot down` : ''}.` : ''}`;
/** "7 strikes: 5 hit, 2 aircraft lost" */
export function strikeSum(l: readonly StrikeNote[]): string {
  const hit = l.filter((n) => n.outcome === 'hit').length, lost = l.reduce((n, x) => n + x.lost, 0);
  return `${hit === l.length ? (l.length === 1 ? 'it hit' : 'all hit') : hit ? `${hit} hit` : 'none hit'}${lost ? `, ${lost} aircraft lost` : ''}`;
}
export const nationSays = (id: string): string => useWorldStore.getState().nations.get(id)?.name ?? 'They';
