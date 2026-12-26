/** Those who fight beside us (docs/SPEC_REALISM.md 15.5; rules: store/allies): what each sent, does and lost; one request at a time; and places at each other's bases. */
import { useState } from 'react';
import { ALLIES, WISHES, type WishKind } from '@/config/allies';
import { alliesIn, askAlly, askLeave, endLeave, keepAll, leaveOdds, wishOdds } from '@/store/allies';
import { useAllies, wishOf, type LeaveKind } from '@/store/allyState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { coBelligerents, controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { sideOf } from '@/sim/war';
import { Country } from '@/ui/Country';
import { Flag } from '@/ui/Flag';
import { Painted } from '@/ui/icons/Painted';
import { Button, Meter } from '@/ui/kit';

const nation = (id: string) => useWorldStore.getState().nations.get(id), n1 = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const FlagOf = ({ id }: { id: string }) => <Flag iso2={nation(id)?.flag ?? null} className="h-4 w-6 shrink-0" />;
/** Countries on our side of a war of ours, those the computer plays. */
const besideUs = (): string[] => { const us = playerActor() ?? ''; return [...new Set(Object.values(useDiplomacyStore.getState().wars).flatMap((w) => { const s = sideOf(w, us); return s === 'attacker' ? [w.attacker, ...w.attackerAllies] : s === 'defender' ? [w.defender, ...w.defenderAllies] : []; }))].filter((n) => n !== us && coBelligerents(n, us)).sort(); };

/** On the war sheet: who is with us. */
export function AlliesAtWar({ pk, us }: { pk: string; us: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useAllies(); useUnitStore((s) => s.rev);
  const war = useDiplomacyStore((s) => s.wars[pk]), rows = alliesIn(pk, us), guests = useAllies.getState().leaves.filter((l) => l.host === us && l.until === undefined), mine = war && (war.attacker === us || war.defender === us);
  if (!war || !rows.length) return null;
  const keep = !!useAllies.getState().keep[pk];
  return (
    <div className="mt-3 border-t border-th-hair pt-3" data-testid="allies-at-war">
      <p className="text-th-label font-semibold">With us in this war</p>
      {rows.map((r) => (
        <div key={r.id} className="border-b border-th-hair py-2 text-th-row last:border-b-0">
          <p className="flex items-center gap-2"><b className="min-w-0 flex-1 truncate"><Country id={r.id}>{nation(r.id)?.name}</Country></b>{r.owner && <span className="text-th-label text-th-muted">its war</span>}</p>
          <p>{[r.sent.brigades && n1(r.sent.brigades, 'brigade', 'brigades'), r.sent.squadrons && n1(r.sent.squadrons, 'squadron', 'squadrons'), r.sent.ships && n1(r.sent.ships, 'warship', 'warships')].filter(Boolean).join(', ') || 'No forces at the front'}{r.lost ? `, lost the strength of ${r.lost}` : ''}</p>
          <p className="text-th-label text-th-muted">{r.doing}</p>
          {!r.owner && r.worn > 0.05 && <Meter label="Worn out" value={r.worn} tone={r.worn >= ALLIES.worn.says ? 'war' : 'neutral'} />}
          {r.says && <p className="text-th-label text-th-war">{r.says}</p>}
        </div>
      ))}
      <p className="mt-1 text-th-label text-th-muted">Pick a place on the map to ask one of them to attack, hold or cover it. Ground taken goes to the country whose war it is.</p>
      {mine && <label className="mt-1 flex items-center gap-2 text-th-row"><input type="checkbox" checked={!keep} onChange={(e) => keepAll(pk, !e.target.checked)} />Share {Math.round(ALLIES.share * 100)}% of the war money with them</label>}
      {guests.map((l) => <p key={l.guest + l.kind} className="mt-1 flex items-center gap-2 text-th-row"><FlagOf id={l.guest} /><span className="min-w-0 flex-1">{nation(l.guest)?.name} uses our {l.kind === 'AIR_BASE' ? 'air bases' : 'ports'}</span><Button onClick={() => endLeave(us, l.guest, l.kind, '')}>Ask it to leave</Button></p>)}
    </div>
  );
}

/** Wars of others in which we fight: whose they are, and how they stand. */
export function WarsWeHelp({ us }: { us: string }) {
  const wars = useDiplomacyStore((s) => s.wars), list = Object.entries(wars).filter(([, w]) => sideOf(w, us) && w.attacker !== us && w.defender !== us);
  if (!list.length) return null;
  return (
    <div data-testid="wars-we-help">
      {list.map(([pk, w]) => { const side = sideOf(w, us)!, ours = w[side], foe = side === 'attacker' ? w.defender : w.attacker, front = side === 'attacker' ? w.front : -w.front; return (
        <div key={pk} className="py-2">
          <p className="flex items-center gap-2 text-th-row font-semibold"><FlagOf id={ours} />We help {nation(ours)?.name} against {nation(foe)?.name}<FlagOf id={foe} /></p>
          <p className="text-th-label text-th-muted">{front > 15 ? 'The war goes well.' : front < -15 ? 'The war goes badly.' : 'Neither side is winning.'} It is their war: they sign the peace, and the ground we take is theirs.</p>
          <AlliesAtWar pk={pk} us={us} />
        </div>); })}
    </div>
  );
}

/** On a place: ask an ally to attack, hold or cover it. */
export function AskAlly({ pid }: { pid: number }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useAllies();
  const [who, setWho] = useState<string | null>(null), [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const us = playerActor() ?? '', friends = besideUs(), p = useWorldStore.getState().provinces.get(pid); if (!friends.length || !p || p.isSea) return null;
  const holder = controllerOf(pid), kinds: WishKind[] = mapEnemies(holder, us) ? ['attack', 'cover'] : holder === us || coBelligerents(holder, us) ? ['hold', 'cover'] : []; if (!kinds.length) return null;
  const to = who && friends.includes(who) ? who : friends[0], busy = wishOf(to);
  return (
    <div className="mt-2 border-t border-th-hair pt-2" data-testid="ask-ally">
      <p className="text-th-label font-semibold">Ask an ally</p>
      <div className="mt-1 flex flex-wrap gap-1">{friends.map((n) => <button key={n} data-plain aria-pressed={n === to} onClick={() => { setWho(n); setSaid(null); }} className={`flex min-h-9 items-center gap-2 border px-2 text-th-row ${n === to ? 'border-th-ink font-semibold' : 'border-th-hair'}`}><FlagOf id={n} />{nation(n)?.name}</button>)}</div>
      {kinds.map((k) => { const o = wishOdds(to, k, pid, us); return (
        <div key={k} className="mt-1">
          <Button className="w-full" disabled={!o.ok} onClick={() => { const r = askAlly(to, k, pid); setSaid({ text: r.says, bad: !r.ok }); }}><span className="flex items-center gap-2"><Painted name={WISHES[k].icon} size={20} />{WISHES[k].label}</span></Button>
          {!said && <p className="text-th-label text-th-muted">{o.says}</p>}
        </div>); })}
      {said && <p role="status" className={`mt-1 text-th-label ${said.bad ? 'text-th-war' : ''}`}>{said.text}</p>}
      {busy && !said && busy.pid === pid && <p className="mt-1 text-th-label">{busy.state === 'doing' ? 'It is at it now.' : 'It has promised, and is gathering for it.'}</p>}
    </div>
  );
}

/** With a squadron or a ship: ask an ally for places at its bases. */
export function AskBases({ kind }: { kind: LeaveKind }) {
  useAllies(); const [said, setSaid] = useState('');
  const us = playerActor() ?? '', hosts = besideUs(); if (!hosts.length) return null;
  return (
    <div className="mt-1" data-testid="ask-bases">
      <p className="text-th-label font-semibold">{kind === 'AIR_BASE' ? 'Air bases of our allies' : 'Ports of our allies'}</p>
      {hosts.map((n) => { const o = leaveOdds(n, us, kind); return (
        <div key={n} className="flex min-h-9 items-center gap-2 border-b border-th-hair py-1 text-th-row"><FlagOf id={n} /><span className="min-w-0 flex-1">{nation(n)?.name}<span className="block text-th-label text-th-muted">{o.says}</span></span>{o.ok && <Button onClick={() => setSaid(askLeave(n, kind).says)}>Ask</Button>}</div>); })}
      {said && <p role="status" className="text-th-label">{said}</p>}
    </div>
  );
}
