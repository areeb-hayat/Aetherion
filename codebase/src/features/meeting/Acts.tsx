/** The paper of the talks: where we stand, what can be done in four groups, and the act that lies on it with its price and what it changes on both sides (docs/SPEC_CLEAR_PLAY.md 9). */
import { friendsIf } from '@/store/warFriends';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TREATY_LABEL } from '@/config/diplomacy';
import { money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { pairKey, stance } from '@/sim/diplomacy';
import { unitName } from '@/sim/units';
import { defendersOf, relationView } from '@/store/diplomacyViews';
import { aidShare, foresee, playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { sendAid } from '@/store/countryActs';
import { useInfluence } from '@/store/influence';
import { drillUnits, meetingTiles, MEET_GROUPS, type Tile } from '@/store/meetingActs';
import { noteDone, openTable, useMeeting, type MeetGroup } from '@/store/meeting';
import { portsOf } from '@/store/blockades';
import { useNuclearStore } from '@/store/nuclearStore';
import { startPretext, pretextOptions, PRETEXT, usePretexts } from '@/store/pretexts';
import { useSimStore } from '@/store/simStore';
import { breakPact, giveNotice, goals, helpFree, lordOf, mediateWar, pactsWith, releasePrisoners } from '@/store/statecraft';
import { deals, touchStockpiles } from '@/store/stockpiles';
import { beginDrill, drillPrice, drillWatchers } from '@/store/training';
import { lastOrder, order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { goalWhyNot, planFor, usePlan } from '@/store/warGoals';
import { WarGoals } from './WarGoals';
import { BlockadeMaker } from '@/features/hud/Cards';
import { ActiveWars } from '@/features/war/WarCards';
import { dealTerms } from '@/features/trade/Deals';
import { SanctionAims } from '@/features/diplomacy/SanctionAims';
import { IntelCard } from '@/features/intel/IntelCard';
import { Button } from '@/ui/kit';
import { FlagRow } from '@/ui/Country';
import { Painted } from '@/ui/icons/Painted';
import { DemandPaper } from './Demand';
import { CalmPaper, EmbargoList, PathPaper, QuarrelTrack } from './Quarrel';
import { Num } from './Num';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const sign = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n))}`;
type Went = { ok: boolean; reason?: string; reply?: string };
export type Heard = { text: string; by?: number };

const priceWords = (influence = 0, cash = 0, standing = 0): string => [influence ? `${influence} Influence` : '', cash > 0 ? money(cash) : '', standing ? `${standing} standing` : ''].filter(Boolean).join(' and ') || 'nothing';

/** Aid for a country in trouble: we name the sum, and see what it changes before it goes. */
/** Whose friends would do what (12.4b), before the war begins. */
function WarFriends({ them }: { them: string }) {
  const f = friendsIf(playerActor() ?? '', them), row = (l: typeof f.ours, does: 'shuts out' | 'cools', words: string) => { const ids = l.filter((x) => x.does === does).map((x) => x.who); return ids.length > 0 && <p className="flex flex-wrap items-center gap-2">{words} <FlagRow ids={ids} most={8} /></p>; };
  return <div data-testid="war-friends">{row(f.theirs, 'shuts out', 'Would stop trading with us, sell us no weapons and let nobody through:')}{row(f.theirs, 'cools', 'Would turn cooler to us:')}{row(f.ours, 'shuts out', `Our friends who would shut out ${nameOf(them)}:`)}{row(f.ours, 'cools', `Our friends who would turn cooler to ${nameOf(them)}:`)}</div>;
}

function AidPaper({ them, usual, price, blurb, run }: { them: string; usual: number; price: number; blurb: string; run: (says: string, go: () => Went) => void }) {
  const M = 1e6, cash = useSimStore((s) => s.treasury), [sum, setSum] = useState(() => Math.max(M, Math.round(Math.min(usual, cash / 4) / M) * M)), f = foresee('crisis_aid', them, aidShare(sum, usual));
  return (<>
    <p>{blurb} More warms them more, up to {money(usual * 4)}.</p>
    <p className="flex items-center gap-2">We send <Num label="Sum" start before="$" after="M" value={sum / M} onChange={(n) => setSum(Math.max(0, Math.round(n * M)))} /></p>
    <p>It costs <b>{priceWords(price, sum)}</b>.</p>
    {f && <Changes rows={[[`${nameOf(them)} sees us`, ...f.theirs], [`We see ${nameOf(them)}`, ...f.ours]]} />}
    <div className="flex justify-end pt-1"><Button data-do="crisis_aid" kind="primary" disabled={sum <= 0 || sum > cash} title={sum > cash ? 'More than we have' : undefined} onClick={() => run(`Aid of ${money(sum)}`, () => sendAid(them, sum))}>Send it</Button></div>
  </>);
}

/** From here to there, on both sides. */
function Changes({ rows }: { rows: [string, number, number][] }) {
  return <div className="meet-changes">{rows.map(([label, a, b]) => <p key={label}><span className="text-th-muted">{label}</span><b className="tabular-nums">{sign(a)} → <span className={b > a ? 'text-th-good' : b < a ? 'text-th-war' : ''}>{sign(b)}</span></b></p>)}</div>;
}

function Laid({ t, me, them, run, drop }: { t: Tile; me: string; them: string; run: (says: string, go: () => Went) => void; drop: () => void }) {
  const name = nameOf(them); usePlan();
  let title = t.label, body: ReactNode = null, go: ReactNode = null;
  const box = useRef<HTMLElement>(null); useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, []);
  if (t.paper === 'act' && t.act) {
    const a = t.act, d = a.def, f = foresee(d.id, them), refuse = !!a.signs && !a.signs.yes, joins = d.effect.war ? defendersOf(them, me) : [];
    const cost = priceWords(a.influence, a.cost, a.prestige);
    body = (<>
      <p>{d.blurb}{a.note ? ` ${a.note}` : ''}</p>
      {a.signs && <p className={refuse ? 'text-th-war' : 'text-th-good'}><b>{refuse ? 'They would refuse' : 'They would sign'}:</b> {a.signs.why}.{refuse ? ' Asking all the same costs some of their regard.' : ''}</p>}
      {d.effect.war && <WarGoals us={me} them={them} />}
      {d.effect.war && <p className="flex flex-wrap items-center gap-2">{joins.length ? <>May join against us: <FlagRow ids={joins} most={8} /></> : 'No country is bound to help it.'} A war ends only by talks.</p>}
      {d.effect.war && <WarFriends them={them} />}
      {d.id === 'embargo' && <EmbargoList them={them} />}
      <p>It costs <b>{cost}</b>{f && Math.abs(f.prestige) >= 0.5 && !d.effect.war ? <> and brings <b>{sign(f.prestige)} standing</b></> : null}{d.cooldownDays > 0 && !d.effect.war ? <>. Again in {turnWord(d.cooldownDays)}</> : null}.</p>
      {f && !refuse && <Changes rows={[[`${name} sees us`, ...f.theirs], [`We see ${name}`, ...f.ours]]} />}
    </>);
    go = <Button data-do={d.id} kind={d.effect.war ? 'danger' : 'primary'} disabled={!!d.effect.war && !!goalWhyNot(them, planFor(me, them))} onClick={() => run(d.label, () => { if (d.effect.war) goals.named = { by: me, on: them, goal: planFor(me, them) }; const r = useDiplomacyStore.getState().act(d.id, them); return r.ok && a.signs ? { ok: true, reply: '“Agreed.” Both names are under it.' } : r; })}>{d.effect.war ? 'Begin the war' : refuse ? 'Ask all the same' : 'Do it'}</Button>;
  } else if (t.paper === 'aid' && t.act) {
    title = t.label; body = <AidPaper them={them} usual={t.act.cost} price={t.act.influence ?? 0} blurb={t.act.def.blurb} run={run} />;
  } else if (t.paper === 'exercise') {
    const list = drillUnits(them), watch = drillWatchers(me, them);
    body = (<><p>A unit of ours trains with one of theirs for 2 turns. It learns, and they trust us more. It costs <b>{t.price} Influence</b>, and what stands beside the unit.</p>
      {watch.length > 0 && <p className="flex flex-wrap items-center gap-2">Will take it as a threat: <FlagRow ids={watch} most={8} /></p>}
      <div className="hud-scroll max-h-44 overflow-y-auto">{list.slice(0, 30).map((u) => <button key={u.id} type="button" data-unit={u.id} className="meet-line" onClick={() => run(`Exercise: ${unitName(u)}`, () => beginDrill(u.id, them))}><Painted name="soldiers" size={24} /><span className="min-w-0 flex-1 truncate">{unitName(u)}</span><small>{drillPrice(u)}</small></button>)}</div></>);
  } else if (t.paper === 'prisoners') {
    body = <p>{t.says} go home. They will remember it, and the men will fill their ranks again.</p>;
    go = <Button data-do="prisoners" kind="primary" onClick={() => run('Prisoners sent home', () => releasePrisoners(them))}>Do it</Button>;
  } else if (t.paper === 'aims') {
    title = 'Sanctions'; body = <SanctionAims key={them} target={them} run={(go2) => run('Changed our sanctions', go2)} />;
  } else if (t.paper === 'calm') { body = <CalmPaper them={them} run={run} />;
  } else if (t.paper === 'path') { body = <PathPaper them={them} run={run} />;
  } else if (t.paper === 'demand') { title = `We demand that ${name}`; body = <DemandPaper us={me} them={them} run={run} />;
  } else if (t.paper === 'programme') {
    body = <p>They may give up their weapons, freeze the work, or refuse. A no is a reason for war. It costs <b>{t.price} Influence</b>.</p>;
    go = <Button data-do="programme" kind="danger" onClick={() => run('Demanded an end to their bomb', () => { const r = useNuclearStore.getState().demandHalt(them); return r.ok ? { ok: true, reply: r.outcome === 'comply' ? '“We will take it apart.”' : r.outcome === 'negotiate' ? '“We stop here, and keep what we built.”' : '“Never.” They refuse.' } : r; })}>Demand it</Button>;
  } else if (t.paper === 'leave') {
    const p = pactsWith(them).find((x) => x.type === t.treaty); if (!p) return null;
    title = TREATY_LABEL[p.type]; body = <><p>{p.oblige} {p.runs}.</p><p className="text-th-muted">{p.notice}. {p.breaking}.</p></>;
    go = <><Button data-do="notice" onClick={() => run('Gave notice', () => giveNotice(me, them, p.type))}>Give notice</Button><Button data-do="break" kind="danger" onClick={() => run('Tore up a treaty', () => breakPact(me, them, p.type))}>Tear it up now</Button></>;
  } else if (t.paper === 'reasons') {
    const mine = usePretexts.getState().list.filter((p) => p.by === me && p.target === them);
    body = <>{mine.map((p) => <p key={p.id}>{PRETEXT[p.kind].label}: under way, ready in {turnWord(Math.max(7, (p.readyAt - useSimStore.getState().gameHours) / 24))}.</p>)}
      {pretextOptions(them).map((o) => <button key={o.kind} type="button" data-reason={o.kind} disabled={!o.ok} title={o.ok ? o.says : o.reason} className="meet-line" onClick={() => run(o.label, () => startPretext(o.kind, them))}><Painted name={o.kind === 'border' ? 'borderShut' : o.kind === 'claim' ? 'map' : 'strike'} size={24} /><span className="min-w-0 flex-1"><b>{o.label}</b><small className="text-th-muted">{o.ok ? o.says : o.reason}</small></span><small>{o.influence} Influence, {turnWord(o.days)}, {Math.round(o.chance * 100)}%</small></button>)}</>;
  } else if (t.paper === 'blockade') {
    const port = portsOf(them)[0]; body = port ? <BlockadeMaker cell={port[1]} target={them} title={`Off ${useWorldStore.getState().provinces.get(port[0])?.name ?? name}`} run={(go2) => run('Sent ships to blockade them', go2)} /> : null;
  } else if (t.paper === 'free') {
    const lord = lordOf(them) ?? '';
    body = <p className="flex flex-wrap items-center gap-2">It tears up its pact today, with us behind it. It pays no more tribute to <FlagRow ids={[lord]} most={1} /> and goes its own way. Its lord will hate us for it, and has a reason for war. It costs <b>{t.price} Influence</b>.</p>;
    go = <Button data-do="free" kind="danger" onClick={() => run('Helped it break free', () => helpFree(them))}>Stand behind it</Button>;
  } else if (t.paper === 'host' && t.war) {
    body = <p>Both sides come to our capital. While they talk, the guns stop, and our name gains by it. It costs <b>{t.price} Influence</b>.</p>;
    go = <Button data-do="host" kind="primary" onClick={() => run('Offered to host talks', () => mediateWar(t.war!))}>Invite them</Button>;
  }
  return (
    <section ref={box} data-testid="laid" data-laid={t.id} className="meet-laid">
      <header className="flex items-center gap-3"><Painted name={t.icon} size={32} /><b className="flex-1 text-th-title">{title}</b><button type="button" className="meet-x" aria-label="Put it away" onClick={drop}>×</button></header>
      <div className="flex flex-col gap-2 pt-2 text-th-row">{body}</div>
      {go && <div className="flex justify-end gap-2 pt-3">{go}</div>}
    </section>
  );
}

/** What runs between us by the turn. */
function Between({ them }: { them: string }) {
  const list = deals().filter((x) => x.partner === them);
  if (!list.length) return <p className="py-2 text-th-row text-th-muted">No deal runs between us.</p>;
  return <div data-testid="between" className="pt-3"><p className="text-th-row font-semibold">Runs between us</p>{list.map((x) => { const t = dealTerms(x); return <p key={x.id} className="border-b border-th-hair py-2 text-th-row last:border-b-0">Each turn we get <b>{t.get}</b> for <b>{t.send}</b>. {x.turnsLeft} turn{x.turnsLeft === 1 ? '' : 's'} left.</p>; })}</div>;
}

export function Acts({ them, says, onSay }: { them: string; says: string; onSay: (s: Heard) => void }) {
  const me = playerActor() ?? '', group = useMeeting((s) => s.group), act = useMeeting((s) => s.act), done = useMeeting((s) => s.done).filter((x) => x.them === them).slice(0, 4), [more, setMore] = useState(false);
  useDiplomacyStore((s) => s.rev); useSimStore((s) => s.treasury); useSimStore((s) => Math.floor(s.gameHours / 24)); usePretexts((s) => s.list); useInfluence((s) => s.points);
  const d = useDiplomacyStore.getState(), ours = d.opinionOf(me, them), war = !!d.wars[pairKey(me, them)], m = d.pairMods(me, them);
  const { tiles, more: over, shut } = meetingTiles(them, group), laid = [...tiles, ...over].find((t) => t.id === act);
  const view = group === 'war' ? relationView(me, them) : null;
  const set = (g: MeetGroup) => { setMore(false); useMeeting.setState({ group: g, act: null }); };
  const lay = (t: Tile) => {
    if (t.paper === 'table') return openTable(them);
    if (t.paper === 'gift') return openTable(them, { partner: them, turns: 1, give: [{ kind: 'money', amount: Math.max(1e6, Math.round((d.availability('gift', them).cost || 1e8) / 1e6) * 1e6) }], get: [] });
    setMore(false); useMeeting.setState({ act: act === t.id ? null : t.id });
  };
  const run = (label: string, go: () => Went) => {
    const D = useDiplomacyStore.getState, before = D().opinionOf(them, me), r = order(`${label} (${nameOf(them)})`, go), by = D().opinionOf(them, me) - before;
    touchStockpiles();
    if (r.ok) { noteDone({ them, says: label, by: Math.round(by), turn: Math.floor(useSimStore.getState().gameHours / 168), at: lastOrder() }); useMeeting.setState({ act: null }); }
    onSay(r.ok ? { text: r.reply ?? '', by } : { text: `${r.reason ?? 'That is not possible now'}.`.replace('..', '.'), ...(Math.abs(by) >= 0.5 ? { by } : {}) });
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="acts">
      <h2 className="meet-head">Talks between {nameOf(me)} and {nameOf(them)}</h2>
      <p className="pt-1 text-center text-th-row text-th-muted">{war ? <b className="text-th-war">We are at war. </b> : m.severed ? <b className="text-th-war">Ties are cut. </b> : null}We see them as <b className="text-th-ink">{stance(ours).label.toLowerCase()} ({sign(ours)})</b></p>
      <div role="tablist" className="meet-groups">{MEET_GROUPS.map((g) => <button key={g.id} type="button" role="tab" aria-selected={group === g.id} data-group={g.id} className="meet-tab" onClick={() => set(g.id)}><Painted name={g.icon} size={24} />{g.label}</button>)}</div>
      <div className="hud-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        {group === 'spies' ? <div data-testid="meet-spies"><IntelCard targetNationId={them} /></div>
          : more ? (
            <div data-testid="acts-closed" className="pt-2">
              {over.map((t) => <button key={t.id} type="button" className="meet-line" onClick={() => lay(t)}><Painted name={t.icon} size={24} /><span className="min-w-0 flex-1"><b>{t.label}</b></span><small>{t.says}{t.price ? `, ${t.price} Influence` : ''}</small></button>)}
              {shut.map((x) => <p key={x.id} data-shut={x.id} className="flex items-baseline gap-3 border-b border-th-hair py-2 text-th-row last:border-b-0"><b className="shrink-0">{x.label}</b><span className="min-w-0 flex-1 text-right text-th-muted">{x.why}</span></p>)}
            </div>
          ) : (<>
            {group === 'war' && !war && <div className="pt-3"><QuarrelTrack them={them} always /></div>}
            {group === 'war' && !war && view && <p className="pt-3 text-th-row text-th-muted">{view.casusBelli.forUs ? <>Our reason for war: <b className="text-th-ink">{view.casusBelli.forUs}</b></> : 'We have no reason for war that the world would accept.'}</p>}
            {group === 'war' && war && <div data-testid="meet-war" className="pt-2"><ActiveWars playerNation={me} only={them} /></div>}
            {tiles.length > 0 && <div className="meet-tiles">{tiles.map((t) => <button key={t.id} type="button" data-act={t.id} aria-pressed={act === t.id} onClick={() => lay(t)} className="meet-tile"><Painted name={t.icon} size={32} /><b>{t.label}</b>{t.price ? <span className="meet-price" title={`${t.price} Influence`}><Painted name="influence" size={16} />{t.price}</span> : null}<small className={t.tone === 'good' ? 'text-th-good' : t.tone === 'war' ? 'text-th-war' : 'text-th-muted'}>{t.says}</small></button>)}</div>}
            {!tiles.length && !(group === 'war' && war) && <p className="py-6 text-center text-th-row text-th-muted">{war ? 'Not while we fight. War and peace is where we talk now.' : 'Nothing to do here today.'}</p>}
            {group === 'trade' && !war && !laid && <Between them={them} />}
            {laid && <Laid key={laid.id} t={laid} me={me} them={them} run={run} drop={() => useMeeting.setState({ act: null })} />}
          </>)}
      </div>
      <p data-testid="they-say" role="status" className="meet-says">{says}</p>
      <footer className="flex min-h-9 items-center gap-3 pt-3 text-th-label">
        <span className="min-w-0 flex-1 truncate text-th-muted">{done.length > 0 && <>Done here: {done.map((x, k) => <span key={k}>{k ? ', ' : ''}<b className="text-th-ink">{x.says}</b>{x.by ? <b className={x.by > 0 ? 'text-th-good' : 'text-th-war'}> {sign(x.by)}</b> : null}</span>)}</>}</span>
        {(shut.length + over.length > 0 || more) && group !== 'spies' && <button type="button" data-testid="not-now" className="meet-small" onClick={() => setMore(!more)}>{more ? 'Back to what we can do' : over.length ? `${over.length + shut.length} more` : `${shut.length} more, not now`}</button>}
      </footer>
    </div>
  );
}
