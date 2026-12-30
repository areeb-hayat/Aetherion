/**
 * The UN and the clubs, bare (the frontend is minimal on purpose): who sits on
 * the Council, what is being voted, what the room will do, and how to found a
 * club. Every number comes from store/orgStore — nothing is derived here.
 */
import { Painted } from '@/ui/icons/Painted';
import { Country, FlagRow } from '@/ui/Country';
import { useMemo, useState } from 'react';
import { Section } from '@/ui/kit';
import { Flag } from '@/ui/Flag';
import { money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { countriesFor, useOrgStore, councilNow, sovereigns, standing, allOrgs } from '@/store/orgStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { BODY_RULES, EFFECTS, KIND_LABEL, PROGRAMME_LABEL, RULE_LABEL, UNSC, VOTING, type Programme, type ResolutionKind } from '@/config/orgs';
import type { Resolution, Vote } from '@/sim/orgs';

const btn = 'btn bg-th-header text-th-row text-th-ink hover:bg-th-panel';
const sel = 'min-h-9 w-full border border-th-hair bg-th-panel px-2 text-th-label text-th-ink';
const head = 'mb-1 mt-4 text-th-row font-semibold text-th-ink';
const SAID: Record<Vote, string> = { YES: 'for', NO: 'against', ABSTAIN: 'undecided' };

export function UnTab() {
  const rev = useOrgStore((s) => s.rev);
  const hours = useSimStore((s) => s.gameHours);
  const me = playerActor();
  const nations = useWorldStore((s) => s.nations);
  const name = (id: string) => nations.get(id)?.name ?? '';
  const warName = (w: string) => w.split('|').map(name).join(' and ');
  const st = useOrgStore.getState();
  const day = Math.floor(hours / 24);
  const council = useMemo(() => councilNow(hours), [Math.floor(hours / (24 * 360))]); // eslint-disable-line react-hooks/exhaustive-deps
  const world = useMemo(() => sovereigns(), [rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const [msg, setMsg] = useState<string | null>(null);
  const [body, setBody] = useState<'UNSC' | 'UNGA'>('UNGA');
  const [kind, setKind] = useState<ResolutionKind>('CONDEMN');
  const [target, setTarget] = useState('');
  const [war, setWar] = useState('');
  const [clubName, setClubName] = useState('');
  const [clubKind, setClubKind] = useState<'DEFENCE' | 'ECONOMIC' | 'POLITICAL'>('ECONOMIC');
  const [rule, setRule] = useState<'MAJORITY' | 'SUPERMAJORITY' | 'CONSENSUS' | 'FOUNDER_VETO'>('FOUNDER_VETO');
  const [progs, setProgs] = useState<Programme[]>(['FREE_TRADE']);
  const [invitees, setInvitees] = useState<string[]>([]);
  const wars = Object.keys(useDiplomacyStore.getState().wars);
  const clubs = allOrgs(st.custom).filter((o) => !o.seeded);
  void day;

  const row = (r: Resolution) => {
    const members = r.body === 'UNSC' ? council : r.body === 'UNGA' ? world : (allOrgs(st.custom).find((o) => o.id === r.org)?.members ?? []);
    const votes = standing(r, members, st.credibility);
    const yes = members.filter((m) => votes[m] === 'YES').length;
    const no = members.filter((m) => votes[m] === 'NO').length;
    const sits = !!me && members.includes(me);
    const subject = r.target ? name(r.target) : r.war ? warName(r.war) : r.programme ? PROGRAMME_LABEL[r.programme].split(':')[0].toLowerCase() : '';
    return (
      <div key={r.id} className="mb-2 border border-th-hair bg-th-header p-2">
        <div className="flex items-start gap-2 text-th-row text-th-ink">
          {r.proposer === 'UN' ? <Painted name="council" size={24} /> : <Flag iso2={nations.get(r.proposer)?.flag ?? null} className="mt-1 h-4" />}<span>
          <span className="text-th-ink">{r.body === 'ORG' ? allOrgs(st.custom).find((o) => o.id === r.org)?.name : r.body === 'UNSC' ? 'Security Council' : 'General Assembly'}</span> · {r.proposer === 'UN' ? 'The Secretary-General' : name(r.proposer)} asks to {KIND_LABEL[r.kind]} {subject}</span>
        </div>
        <div role="img" aria-label={`${yes} yes, ${no} no, ${members.length - yes - no} undecided`} className="my-1 flex h-2 overflow-hidden bg-th-hair"><span className="bg-th-good" style={{ width: `${(yes / Math.max(1, members.length)) * 100}%` }} /><span className="ml-auto bg-th-war" style={{ width: `${(no / Math.max(1, members.length)) * 100}%` }} /></div>
        <div className="text-th-label text-th-muted">
          today: {yes} yes, {no} no, {members.length - yes - no} undecided · the vote closes in {turnWord(Math.max(0, (r.closes - hours) / 24))}
          {r.body === 'UNSC' && UNSC.permanent.some((p) => votes[p] === 'NO') && <span className="flex items-center gap-2 text-th-war">Veto by <FlagRow ids={UNSC.permanent.filter((p) => votes[p] === 'NO')} /></span>}
        </div>
        {sits && me && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {(['YES', 'NO', 'ABSTAIN'] as Vote[]).map((v) => (
              <button key={v} className={`${btn} ${r.cast[me] === v ? 'border-th-ink text-th-ink' : ''}`} onClick={() => st.cast(r.id, me, v)}>
                {v === 'NO' && r.body === 'UNSC' && UNSC.permanent.includes(me) ? 'Veto it' : v === 'YES' ? 'Vote yes' : v === 'NO' ? 'Vote no' : 'Stay out'}
              </button>
            ))}
          </div>
        )}
        {r.body !== 'ORG' && (
          <details className="mt-1">
            <summary className="cursor-pointer text-th-label text-th-muted">win over a member ({money(VOTING.lobbyCost)})</summary>
            <div className="mt-1 flex flex-wrap gap-1">
              {members.filter((m) => m !== me).slice(0, 15).map((m) => (
                <span key={m} className="flex w-full items-center gap-1 text-th-label text-th-muted">
                  <Country id={m} className="flex-1">{name(m)}, {SAID[votes[m]]}</Country>
                  <button className={btn} onClick={() => setMsg(st.lobby(r.id, m, 1))}>For</button>
                  <button className={btn} onClick={() => setMsg(st.lobby(r.id, m, -1))}>Against</button>
                </span>
              ))}
            </div>
          </details>
        )}
      </div>
    );
  };

  const kinds = BODY_RULES[body].kinds;
  // those we get on with worst come first: they are the ones a vote is asked against
  const foes = me ? countriesFor(me).map((w) => ({ id: w.id, v: useDiplomacyStore.getState().opinionOf(me, w.id) })).sort((a, b) => a.v - b.v || (a.id < b.id ? -1 : 1)).slice(0, 6).map((x) => x.id) : [];
  const chips = <T extends string>(label: string, l: readonly (readonly [T, string])[], on: T, pick: (v: T) => void) => <div className="chips" role="group" aria-label={label}>{l.map(([v, says]) => <button key={v} data-plain data-noorder type="button" aria-pressed={v === on} onClick={() => pick(v)}>{says.replace(/^./, (c) => c.toUpperCase())}</button>)}</div>;
  return (
    <div className="space-y-1 text-th-label text-th-ink">
      <div className={head}>Security Council · respected {Math.round(st.credibility * 100)}%</div>
      <div className="flex flex-wrap items-center gap-2" data-picture="council">
        {[...council].sort((x, y) => Number(UNSC.permanent.includes(y)) - Number(UNSC.permanent.includes(x))).map((c) => (
          <span key={c} role="img" aria-label={name(c)} title={`${name(c)}${UNSC.permanent.includes(c) ? ', can veto' : ''}${st.vetoes[c] ? ` (${st.vetoes[c]} so far)` : ''}`} className={UNSC.permanent.includes(c) ? 'ring-2 ring-th-action' : ''}>
            <Flag iso2={nations.get(c)?.flag ?? null} className="h-5" />
          </span>
        ))}
      </div>
      <div className="text-th-label text-th-muted">Five can veto (in gold). {UNSC.votesNeeded} of 15 votes are needed.</div>

      <div className={head}>Votes now</div>
      {st.open.length === 0 && <div className="text-th-label text-th-muted">Nothing is being voted on.</div>}
      {st.open.map(row)}

      <div className={head}>Ask for a vote</div>
      {chips('Where', (['UNGA', 'UNSC'] as const).map((b) => [b, b === 'UNGA' ? 'General Assembly: advice' : 'Security Council: must be obeyed']), body, (b) => { setBody(b); setKind(BODY_RULES[b].kinds[0]); })}
      {chips('To', kinds.map((k) => [k, KIND_LABEL[k]]), kind, setKind)}
      {kind === 'CEASEFIRE' ? (
        <div className="chips" role="group" aria-label="Which war">{wars.map((w) => <button key={w} data-plain data-noorder type="button" aria-pressed={w === war} onClick={() => setWar(w)}><FlagRow ids={w.split('|')} />{warName(w)}</button>)}{!wars.length && <p>The world is at peace.</p>}</div>
      ) : (
        <div className="chips" role="group" aria-label="Against whom">{foes.map((id) => <button key={id} data-plain data-noorder type="button" aria-pressed={id === target} onClick={() => setTarget(id)}><Country id={id} /></button>)}
          <select className={sel} aria-label="Another country" value={foes.includes(target) ? '' : target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Another country…</option>
            {countriesFor(me ?? '').filter((w) => !foes.includes(w.id)).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></div>
      )}
      <button className="page-two" data-plain disabled={kind === 'CEASEFIRE' ? !war : !target} onClick={() => setMsg(st.propose('UN', body, kind, { target: kind === 'CEASEFIRE' ? undefined : target || undefined, war: kind === 'CEASEFIRE' ? war || undefined : undefined }) ?? 'It goes to a vote.')}>
        Ask for it
      </button>

      <div className={head}>Our clubs</div>
      {clubs.length === 0 && <div className="text-th-label text-th-muted">None yet.</div>}
      {clubs.map((o) => (
        <div key={o.id} className="text-th-label text-th-muted">
          <span className="text-th-ink">{o.name}</span> · {o.members.length} members · {RULE_LABEL[o.rule]}<FlagRow ids={o.members} />
          <div>{o.programmes.map((p) => PROGRAMME_LABEL[p].split(':')[0]).join(', ') || 'no joint work'}</div>
          {me && o.members.includes(me) && <button className={btn} onClick={() => st.leave(o.id, me)}>leave</button>}
        </div>
      ))}
      <Section id="council.found" title="Found a club" summary={money(EFFECTS.foundingCost)}><div className="space-y-1">
      <input className={sel} placeholder="Name" value={clubName} onChange={(e) => setClubName(e.target.value)} />
      {chips('What for', [['ECONOMIC', 'Trade'], ['DEFENCE', 'Defence'], ['POLITICAL', 'Politics']] as const, clubKind, setClubKind)}
      {chips('How it decides', (['MAJORITY', 'SUPERMAJORITY', 'CONSENSUS', 'FOUNDER_VETO'] as const).map((r) => [r, RULE_LABEL[r]] as const), rule, setRule)}
      {(Object.keys(PROGRAMME_LABEL) as Programme[]).map((p) => (
        <label key={p} className="flex items-center gap-1 text-th-label text-th-muted">
          <input type="checkbox" checked={progs.includes(p)} onChange={(e) => setProgs(e.target.checked ? [...progs, p] : progs.filter((x) => x !== p))} />
          {PROGRAMME_LABEL[p]}
        </label>
      ))}
      <select className={sel} aria-label="Invite a country" value="" onChange={(e) => { if (e.target.value) setInvitees([...invitees, e.target.value]); }}>
        <option value="">Invite a country…</option>
        {countriesFor(me ?? '').filter((w) => !invitees.includes(w.id)).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
      {invitees.map((i) => <button key={i} className={btn} title="Take it off the list" onClick={() => setInvitees(invitees.filter((x) => x !== i))}><Country id={i}>{name(i)} ×</Country></button>)}
      <button
        className={btn}
        onClick={() => {
          const r = st.found(clubName, clubKind, rule, progs, invitees);
          setMsg(r.error ?? `Founded. Joined: ${r.accepted.map(name).join(', ') || 'nobody'}. Refused: ${r.refused.map(name).join(', ') || 'nobody'}.`);
        }}
      >
        Found it
      </button>
      </div></Section>
      {msg && <div className="text-th-row text-th-ink">{msg}</div>}
    </div>
  );
}
