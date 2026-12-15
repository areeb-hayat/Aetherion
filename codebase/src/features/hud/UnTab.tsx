/**
 * The UN and the clubs, bare (the frontend is minimal on purpose): who sits on
 * the Council, what is being voted, what the room will do, and how to found a
 * club. Every number comes from store/orgStore — nothing is derived here.
 */
import { useMemo, useState } from 'react';
import { useOrgStore, councilNow, sovereigns, standing, allOrgs } from '@/store/orgStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { BODY_RULES, EFFECTS, KIND_LABEL, PROGRAMME_LABEL, RULE_LABEL, UNSC, VOTING, type Programme, type ResolutionKind } from '@/config/orgs';
import type { Resolution, Vote } from '@/sim/orgs';

const btn = 'rounded-[3px] border border-steel/50 px-1.5 py-0.5 font-sans text-[10px] uppercase tracking-[0.08em] text-off-white hover:border-gold/60 hover:text-gold-light';
const sel = 'w-full rounded-[3px] border border-steel/50 bg-ink/60 px-1 py-0.5 font-mono text-[10px] text-off-white';
const head = 'mb-1 mt-2 font-display text-[9px] uppercase tracking-[0.2em] text-gold-light';

export function UnTab() {
  const rev = useOrgStore((s) => s.rev);
  const hours = useSimStore((s) => s.gameHours);
  const me = playerActor();
  const nations = useWorldStore((s) => s.nations);
  const name = (id: string) => nations.get(id)?.name ?? id;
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
  const [invitees, setInvitees] = useState('');
  const wars = Object.keys(useDiplomacyStore.getState().wars);
  const clubs = allOrgs(st.custom).filter((o) => !o.seeded);
  void day;

  const row = (r: Resolution) => {
    const members = r.body === 'UNSC' ? council : r.body === 'UNGA' ? world : (allOrgs(st.custom).find((o) => o.id === r.org)?.members ?? []);
    const votes = standing(r, members, st.credibility);
    const yes = members.filter((m) => votes[m] === 'YES').length;
    const no = members.filter((m) => votes[m] === 'NO').length;
    const sits = !!me && members.includes(me);
    const subject = r.target ? name(r.target) : r.war ? r.war.replace('|', ' / ') : (r.programme ?? '');
    return (
      <div key={r.id} className="mb-1.5 rounded-sm border border-steel/40 bg-ink/40 p-1.5">
        <div className="font-sans text-[11px] text-off-white">
          <span className="text-gold-light">{r.body === 'ORG' ? r.org : r.body}</span> · {r.proposer === 'UN' ? 'Secretary-General' : name(r.proposer)} asks to {KIND_LABEL[r.kind]} {subject}
        </div>
        <div className="font-mono text-[10px] text-slate">
          room today: {yes} yes · {no} no · {members.length - yes - no} abstain · closes in {Math.max(0, Math.ceil((r.closes - hours) / 24))}d
          {r.body === 'UNSC' && UNSC.permanent.some((p) => votes[p] === 'NO') ? ` · veto by ${UNSC.permanent.filter((p) => votes[p] === 'NO').map(name).join(', ')}` : ''}
        </div>
        {sits && me && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {(['YES', 'NO', 'ABSTAIN'] as Vote[]).map((v) => (
              <button key={v} className={`${btn} ${r.cast[me] === v ? 'border-gold text-gold-light' : ''}`} onClick={() => st.cast(r.id, me, v)}>
                {v === 'NO' && r.body === 'UNSC' && UNSC.permanent.includes(me) ? 'veto' : v.toLowerCase()}
              </button>
            ))}
          </div>
        )}
        {r.body !== 'ORG' && (
          <details className="mt-1">
            <summary className="cursor-pointer font-mono text-[10px] text-slate">lobby a member (${VOTING.lobbyCost / 1e6}M)</summary>
            <div className="mt-1 flex flex-wrap gap-1">
              {members.filter((m) => m !== me).slice(0, 15).map((m) => (
                <span key={m} className="flex items-center gap-0.5 font-mono text-[10px] text-slate">
                  {name(m)} ({votes[m][0]})
                  <button className={btn} onClick={() => setMsg(st.lobby(r.id, m, 1))}>+</button>
                  <button className={btn} onClick={() => setMsg(st.lobby(r.id, m, -1))}>−</button>
                </span>
              ))}
            </div>
          </details>
        )}
      </div>
    );
  };

  const kinds = BODY_RULES[body].kinds;
  return (
    <div className="space-y-1 font-sans text-[11px] text-off-white">
      <div className={head}>Security Council · credibility {Math.round(st.credibility * 100)}%</div>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate">
        {council.map((c) => (
          <span key={c} className={UNSC.permanent.includes(c) ? 'text-gold-light' : ''}>
            {name(c)}{UNSC.permanent.includes(c) ? ' ★' : ''}{st.vetoes[c] ? ` (${st.vetoes[c]} vetoes)` : ''}
          </span>
        ))}
      </div>
      <div className="font-mono text-[10px] text-slate">★ holds a veto · {UNSC.votesNeeded} of 15 votes needed</div>

      <div className={head}>Before the bodies</div>
      {st.open.length === 0 && <div className="font-mono text-[10px] text-slate">Nothing is being voted on.</div>}
      {st.open.map(row)}

      <div className={head}>Table a motion</div>
      <div className="grid grid-cols-2 gap-1">
        <select className={sel} value={body} onChange={(e) => { const b = e.target.value as 'UNSC' | 'UNGA'; setBody(b); setKind(BODY_RULES[b].kinds[0]); }}>
          <option value="UNGA">General Assembly (advisory)</option>
          <option value="UNSC">Security Council (binding)</option>
        </select>
        <select className={sel} value={kind} onChange={(e) => setKind(e.target.value as ResolutionKind)}>
          {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
      </div>
      {kind === 'CEASEFIRE' ? (
        <select className={sel} value={war} onChange={(e) => setWar(e.target.value)}>
          <option value="">— which war —</option>
          {wars.map((w) => <option key={w} value={w}>{w.replace('|', ' / ')}</option>)}
        </select>
      ) : (
        <select className={sel} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="">— aimed at —</option>
          {world.filter((w) => w !== me).map((w) => <option key={w} value={w}>{name(w)}</option>)}
        </select>
      )}
      <button className={btn} onClick={() => setMsg(st.propose('UN', body, kind, { target: kind === 'CEASEFIRE' ? undefined : target || undefined, war: kind === 'CEASEFIRE' ? war || undefined : undefined }) ?? 'Tabled.')}>
        Table it
      </button>

      <div className={head}>Your clubs</div>
      {clubs.length === 0 && <div className="font-mono text-[10px] text-slate">None founded.</div>}
      {clubs.map((o) => (
        <div key={o.id} className="font-mono text-[10px] text-slate">
          <span className="text-off-white">{o.name}</span> · {o.members.length} members · {RULE_LABEL[o.rule]}
          <div>{o.programmes.map((p) => PROGRAMME_LABEL[p].split(':')[0]).join(', ') || 'no programmes'}</div>
          {me && o.members.includes(me) && <button className={btn} onClick={() => st.leave(o.id, me)}>leave</button>}
        </div>
      ))}
      <div className={head}>Found a club (${EFFECTS.foundingCost / 1e6}M)</div>
      <input className={sel} placeholder="Name" value={clubName} onChange={(e) => setClubName(e.target.value)} />
      <div className="grid grid-cols-2 gap-1">
        <select className={sel} value={clubKind} onChange={(e) => setClubKind(e.target.value as typeof clubKind)}>
          <option value="ECONOMIC">economic</option><option value="DEFENCE">defence</option><option value="POLITICAL">political</option>
        </select>
        <select className={sel} value={rule} onChange={(e) => setRule(e.target.value as typeof rule)}>
          {(['MAJORITY', 'SUPERMAJORITY', 'CONSENSUS', 'FOUNDER_VETO'] as const).map((r) => <option key={r} value={r}>{RULE_LABEL[r]}</option>)}
        </select>
      </div>
      {(Object.keys(PROGRAMME_LABEL) as Programme[]).map((p) => (
        <label key={p} className="flex items-center gap-1 font-mono text-[10px] text-slate">
          <input type="checkbox" checked={progs.includes(p)} onChange={(e) => setProgs(e.target.checked ? [...progs, p] : progs.filter((x) => x !== p))} />
          {PROGRAMME_LABEL[p]}
        </label>
      ))}
      <input className={sel} placeholder="Invite (country codes: DEU, FRA …)" value={invitees} onChange={(e) => setInvitees(e.target.value)} />
      <button
        className={btn}
        onClick={() => {
          const r = st.found(clubName, clubKind, rule, progs, invitees.split(/[ ,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean));
          setMsg(r.error ?? `Founded. Accepted: ${r.accepted.join(', ') || 'none'}. Refused: ${r.refused.join(', ') || 'none'}.`);
        }}
      >
        Found it
      </button>
      {msg && <div className="font-mono text-[10px] text-gold-light">{msg}</div>}
    </div>
  );
}
