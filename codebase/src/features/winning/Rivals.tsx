/** Our rivals and the races with them (docs/SPEC_SHIP.md 9): a face, an aim, and two lanes for each race, with what we can do about it. */
import { useState } from 'react';
import { RACES, VICTORIES } from '@/config/victories';
import type { TopicId } from '@/config/hud';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { asPersonality } from '@/features/theatre/people';
import { openTopic, showNation } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { officeHolder } from '@/store/peopleViews';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { expose, hinder, hinderCost, lanes, progressOf, raceGo, raceSays, share, useVictories, whyNotHinder, whyNotShare, type Race } from '@/store/victories';
import { Button, Section } from '@/ui/kit';
import { FlagOf, nameOf } from './Winning';

type Mood = 'neutral' | 'worried' | 'smug';
const Leader = ({ n, mood = 'neutral' }: { n: string; mood?: Mood }) => <CharacterRenderer person={asPersonality(officeHolder(n, 'head'))} bust expression={mood} className="h-14 w-12 shrink-0 rounded-th border border-th-hair bg-th-header" />;

function RaceCard({ r }: { r: Race }) {
  const [said, setSaid] = useState<string | null>(null), l = lanes(r), me = playerActor() ?? '', go = raceGo(r), left = Math.max(1, Math.ceil((r.until - useSimStore.getState().gameHours) / 168));
  const act = (label: string, f: () => { ok: boolean; reason?: string; says?: string }) => { let x: ReturnType<typeof f> = { ok: false }; order(label, () => { x = f(); return x; }); setSaid(x.says ?? x.reason ?? null); };
  const lane = (n: string, v: number, us: boolean) => (
    <div className="flex items-center gap-2" role="img" aria-label={`${us ? 'We' : nameOf(n)}: ${Math.round(v * 100)} of 100`}>
      <span className="relative h-6 min-w-0 flex-1 rounded-full bg-th-hair">
        <span className={`absolute inset-y-0 left-0 rounded-full transition-all duration-th ${us ? 'bg-th-good' : 'bg-th-war'}`} style={{ width: `calc(${v * 100}% + ${(1 - v) * 24}px)`, opacity: 0.75 }} />
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-all duration-th" style={{ left: `calc(${v * 100}% + ${(0.5 - v) * 28}px)` }}><FlagOf n={n} className="h-4" /></span>
      </span>
      <b className="w-9 text-right text-th-label tabular-nums">{Math.round(v * 100)}%</b>
    </div>
  );
  const no = whyNotHinder(r), ask = r.offer !== undefined ? null : whyNotShare(r);
  return (
    <div data-testid="race" className={`rounded-th p-3 ${r.offer !== undefined || (r.cheat && !r.cheat.tried) ? 'border border-th-action' : 'bg-th-header'}`}>
      <div className="flex gap-3">
        <Leader n={r.rival} mood={l.them > l.us + 0.15 ? 'smug' : l.us > l.them + 0.15 ? 'worried' : 'neutral'} />
        <div className="min-w-0 flex-1 leading-tight"><p className="text-th-label text-th-muted">{RACES[r.kind].label} · {turnsText(left)} left</p><p className="mt-1 text-th-row font-semibold">{raceSays(r)}</p><p className="mt-1 text-th-label">Against {nameOf(r.rival)}</p></div>
      </div>
      <div className="mt-3 space-y-2">{lane(me, l.us, true)}{lane(r.rival, l.them, false)}</div>
      {r.offer !== undefined && <p className="mt-2 text-th-label"><b>They offer to share it.</b> Half the prize for each of us.</p>}
      {r.cheat && !r.cheat.tried && <p className="mt-2 text-th-label text-th-war"><b>Their figures are too good to be true.</b></p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button data-noorder kind="primary" onClick={() => (go.nation ? showNation(go.nation) : openTopic(go.topic as TopicId))}>{go.nation ? `Win over ${nameOf(go.nation)}` : 'Go there'}</Button>
        {r.cheat && !r.cheat.tried && <Button title="Look into it. Proof ends the race in our favour." onClick={() => act('Look into their figures', () => expose(r.id))}>Expose them</Button>}
        <Button disabled={!!no} title={no ?? `${money(hinderCost())}. It sets them back some weeks. One time in three they catch us at it.`} onClick={() => act(`Get in the way of ${nameOf(r.rival)}`, () => hinder(r.id))}>Hinder</Button>
        <Button disabled={!!ask} title={ask ?? 'Half the prize for each, and they think better of us. They refuse when they are well ahead.'} onClick={() => act(`Share the race with ${nameOf(r.rival)}`, () => share(r.id))}>{r.offer !== undefined ? 'Accept' : 'Ask to share'}</Button>
      </div>
      {said && <p role="status" className="mt-2 text-th-label">{said}</p>}
    </div>
  );
}

const END = { won: 'We won', lost: 'They won', shared: 'Shared', even: 'Nobody won', caught: 'We caught them cheating' } as const;
export function Rivals() {
  useSimStore((s) => Math.floor(s.gameHours / 24)); const s = useVictories();
  if (!s.start) return <p className="text-th-row text-th-muted">Our rivals show themselves after our first turn.</p>;
  return (
    <div data-testid="rivals">
      {s.races.length > 0 ? <div className="space-y-2">{s.races.map((r) => <RaceCard key={r.id} r={r} />)}</div> : <p className="text-th-row text-th-muted">No race is on. The next one will not be long.</p>}
      <p className="mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">Who races us</p>
      {s.rivals.map((r) => {
        const p = progressOf(r.id, r.aim), won = s.past.filter((x) => x.rival === r.id), us = won.filter((x) => x.end === 'won' || x.end === 'caught').length, them = won.filter((x) => x.end === 'lost').length;
        return (
          <button key={r.id} data-noorder data-plain onClick={() => showNation(r.id)} className="flex w-full items-center gap-3 border-b border-th-hair py-2 text-left last:border-b-0">
            <Leader n={r.id} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-2 text-th-row"><FlagOf n={r.id} className="h-3" /><b className="truncate">{nameOf(r.id)}</b></span>
              <span className="mt-1 block text-th-label">Wants to win {VICTORIES[r.aim].won}</span>
              <span className="mt-1 block h-1 rounded-full bg-th-hair" role="img" aria-label={`${Math.round(p * 100)} of 100`}><span className={`block h-full rounded-full ${p >= 0.8 ? 'bg-th-war' : 'bg-th-muted'}`} style={{ width: `${p * 100}%` }} /></span>
              {won.length > 0 && <span className="mt-1 block text-th-label text-th-muted">Races: we won {us}, they won {them}</span>}
            </span>
          </button>
        );
      })}
      {s.past.length > 0 && <Section id="rivals.past" title="Races before this" summary={`${s.past.filter((x) => x.end === 'won' || x.end === 'caught').length} of ${s.past.length} won`}>{s.past.slice(0, 12).map((x) => <p key={x.id} className="flex items-baseline justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="min-w-0">{x.says}</span><b className={`shrink-0 text-th-label ${x.end === 'lost' ? 'text-th-war' : x.end === 'even' ? '' : 'text-th-good'}`}>{END[x.end]}</b></p>)}</Section>}
    </div>
  );
}
