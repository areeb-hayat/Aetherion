/** The chosen design, "Map table": money and stocks top left, End turn top right, and a table at the bottom left with the map and the four views.
 *  The table is only as wide as what lies on it: it grows for a decision, a base, a strike or a building place, and is small again after. */
import { useEffect, useState } from 'react';
import { Flag } from '@/ui/Flag';
import { Icon } from '@/ui/icons';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { groups } from './A';
import { BASE, DATE, FIGURES, GROUNDS, MESSAGES, PEOPLE, STRIKERS, tell, TURN, WEEK, type Mark, type Post } from './content';
import { B, Face, Goods, Mini, Nation, NAV, navOf, ready, Sil, SilAt, strong, Thing, useAsk, useHud, World } from './kit';

/** Which of the messages ask, which report, which only advise. */
const KINDS = ['ask', 'ask', 'war', 'help'] as const, ASKS = [0, 1], READS = [2, 3], READ_ICON: Record<number, PaintedName> = { 2: 'war', 3: 'spy' };
/** What each answer costs or brings, in the game's own words for it. */
const EFFECTS: Record<string, [PaintedName, string, boolean][]> = { tax: [['protest', 'More unrest', false]], cut: [['protest', 'More unrest', false]], both: [['protest', 'More unrest', false]], imf: [['money', '+$3.1B', true], ['prestige', 'Standing −2', false]], yes: [], middle: [['money', '+$3.0M', true]], no: [['talk', 'Regard −8', false]] };
const WAR: { icon: PaintedName; text: string; place: string }[] = [{ icon: 'attack', text: 'India struck our ground', place: 'zone 2 of Sheikhu Pura' }, { icon: 'attack', text: 'India struck our industry', place: 'Southwest Tharparkar' }, { icon: 'war', text: 'India blockades us', place: 'our coast' }];
const HELP = { says: 'They spread disinformation among our people.', ways: ['Step up counter-intelligence', 'Protest to them', 'Expose the operation'] };
const LINE = ['Debt service takes 19% of revenue.', 'The terms suit them.'];
const OFFICE: Record<string, string> = { finance: 'Ministry of Finance', foreign: 'Ministry of Foreign Affairs', army: 'General Staff', interior: 'Ministry of the Interior' };

const Pips = ({ s }: { s: number }) => <i className={`b-pips ${strong(s)}`}>{[0, 1, 2, 3, 4].map((n) => <u key={n} className={s > n * 20 + 8 ? 'on' : ''} />)}</i>;
const Sign = ({ p }: { p: Post }) => { const h = useHud(); return <B className={`b-block ${p.nation === 'PAK' ? 'own' : ''}`} onClick={() => h.scene === 'front' && h.go('base')} title={`${p.label}, ${p.s}% strength`}><span><Nation id={p.nation} h={14} /><b>{p.n > 1 ? p.n : ''}</b></span><Sil piece={p.piece} w={42} /><Pips s={p.s} /></B>; };
const Marker = ({ m }: { m: Mark }) => m.front ? <span className="b-block b-front" title={m.says}><span><Nation id="PAK" h={13} /><b>{m.n.split(' ')[0]}</b></span><Painted name="war" size={16} /><span><b>{m.n.split(' ')[1]}</b><Nation id="IND" h={13} /></span></span> : <span className="b-block" title={m.says}><span><Nation id={m.side === 'own' ? 'PAK' : 'IND'} h={13} /><b>{m.n}</b></span><SilAt pos={m.sil} w={46} /></span>;

/** Top left: the state of the country, and under it every resource. */
const Tape = () => <div className="b-tape"><div><span className="b-us"><Nation id="PAK" h={20} /><b>Pakistan</b></span>
  {FIGURES.map((f) => <span key={f.id} className="b-fig hd-tip"><Painted name={f.id} size={20} /><b>{f.value}</b><small className={f.mood < 0 ? 'bad' : f.mood > 0 ? 'ok' : ''}>{f.change}</small><em className="hd-says b-doc"><b>{f.label}</b>{f.why}</em></span>)}</div><Goods /></div>;
/** Top right: the end of the turn with its date, and what has been ordered. */
function Turn() {
  const h = useHud();
  return <div className="b-turn"><B className="b-go" onClick={() => h.go('week')}><b>End turn</b><small>{DATE}, turn {TURN}</small></B>
    <div className="b-mini"><B disabled={!h.orders} title="Take back the last order" onClick={h.undo}><Icon name="undo" size={17} />{h.orders ? `${h.orders} order${h.orders > 1 ? 's' : ''}` : 'No orders yet'}</B><B title={h.night ? 'Day' : 'Night'} onClick={() => h.setNight(!h.night)}><Icon name={h.night ? 'sun' : 'moon'} size={18} /></B><B title="Menu"><Icon name="menu" size={18} /></B></div></div>;
}
const Title = ({ pic, name, says, back }: { pic: string; name: string; says: string; back: () => void }) => <div className="b-title b-doc"><Thing id={pic} /><h2>{name}</h2><p>{says}</p><B onClick={back}><Icon name="undo" size={16} />Back</B></div>;
const Shut = ({ says }: { says: string }) => { const h = useHud(); return <B className="b-shut" title={`${says} (Esc)`} aria-label={says} onClick={() => h.go('main')}><Icon name="close" size={18} /></B>; };

/** What wants an answer stands on the table as a photo with a line; what only wants reading lies beside it in one pile. No buttons: the whole note is pressed. */
const Note = ({ i }: { i: number }) => { const h = useHud(), m = MESSAGES[i]; return <B className="b-note" onClick={() => h.read(i)}><Face who={m.who} size={132} room /><span><b>{m.short}</b><p>{LINE[i]}</p><small>{PEOPLE[m.who].name}</small></span></B>; };
const Notes = () => { const h = useHud(); return <>{ASKS.map((i) => <Note key={i} i={i} />)}<div className="b-pile"><h3>To read</h3>{READS.map((i) => <B key={i} onClick={() => h.read(i)}><Painted name={READ_ICON[i]} size={24} />{MESSAGES[i].short}</B>)}</div></>; };

function BaseRow() {
  const h = useHud(), n = ready(h.on);
  return <><Title pic="airBase" name={BASE.name} says={`${BASE.used} of ${BASE.places} places used`} back={() => h.go('signs')} />
    {STRIKERS.map((u, i) => <B key={u.id} className={`b-unit b-doc ${h.on[i] ? 'on' : ''}`} onClick={() => h.toggle(i)}><Thing id={u.piece} /><b>{u.name}</b><small>{u.reach} places in reach</small><small>Best against {u.best[0]}</small><span className="b-foot"><Pips s={u.s} /><em>{u.s}%</em></span><i className="b-stamp">{h.on[i] ? 'Goes' : 'Stays'}</i></B>)}
    <div className="b-guard b-doc"><h3>On guard here</h3>{BASE.units.filter((u) => !u.striker).map((u) => <span key={u.id} title={u.says}><Sil piece={u.piece} w={40} />{u.name}</span>)}</div>
    <span className="b-tell">{n ? <><b>{n} ready to strike.</b> Click a lit place on the map.</> : 'Pick who should strike.'}</span></>;
}
function AskRow() {
  const h = useHud(), a = useAsk();
  return <><div className="b-sheet b-doc"><h2>Strike {a?.where ?? 'this place'}?</h2><div className="b-waves">{a ? tell(a).map((r) => <div key={r.kind} className={r.bad ? 'bad' : ''}><Thing id={r.kind === 'missiles' ? 'cruise' : 'multirole'} /><span><b>{r.head}</b>{r.does.map((d) => <small key={d}>{d}</small>)}<small className={r.bad ? 'bad' : ''}>{r.cost}</small></span></div>) : <p>Pick at least one of them.</p>}</div></div>
    <div className="b-who b-doc"><h3>Who goes</h3>{STRIKERS.map((u, i) => <B key={u.id} className={h.on[i] ? 'on' : ''} onClick={() => h.toggle(i)}><span className="b-tick">{h.on[i] && <Icon name="check" size={16} />}</span>{u.name}</B>)}</div></>;
}
function ZoneRow() {
  const h = useHud(), g = GROUNDS[h.zone], best = g.works ? g.list.find((r) => r[1] === g.works) : null, gs = groups(g.list), [tab, setTab] = useState(''), now = gs.includes(tab) ? tab : 'Industry';
  const order = (r: (typeof g.list)[0]) => { h.build(r[1]); h.say(`${r[1]} ordered: ${r[3]}, ${r[4]} turns`); };
  return <><Title pic={best?.[0] || (g.dep === 'Cotton' ? 'cotton' : 'southCity')} name={`${g.place}, zone ${g.n}`} says={`${g.ground}${g.dep ? `, ${g.dep.toLowerCase()} in the ground` : ''}`} back={() => h.go('main')} />
    {best && <B className="b-best b-doc" onClick={() => order(best)}><h3>Made for this ground</h3><Thing id={best[0]} /><b>{best[1]}</b><small>{best[6][0] ?? best[7]}</small><small>{best[3]}, {best[4]} turns</small><i>Build</i></B>}
    <div className="b-lots"><div className="b-tabs">{gs.map((t) => <B key={t} className={t === now ? 'on' : ''} onClick={() => setTab(t)}>{t}</B>)}</div><div className="b-row">{g.list.filter((r) => r[2] === now && !r[5] && r !== best).map((r) => <B key={r[1]} className="b-doc" title={r[7]} onClick={() => order(r)}><Thing id={r[0]} /><b>{r[1]}</b><small>{r[3]}, {r[4]} turns</small></B>)}</div></div></>;
}
const WeekRow = () => <><div className="b-news b-doc"><h2>The week to {WEEK.date}<Shut says="Put it away" /></h2>{WEEK.news.map((l) => <span key={l.text}><Painted name={l.icon} size={24} /><b>{l.text}</b><em>{l.change}</em></span>)}</div>{ASKS.map((i) => <Note key={i} i={i} />)}</>;

/** A letter as it lies on the table: who writes, what about, and beside it the slip with what can be answered. */
function TalkRow() {
  const h = useHud(), m = MESSAGES[h.msg], p = PEOPLE[m.who], [done, setDone] = useState<string | null>(new URLSearchParams(location.search).get('done')), kind = KINDS[h.msg];
  const answer = (id: string) => { if (done) return; setDone(id); h.order(); setTimeout(() => h.go('main'), 1500); };
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') h.go('main'); const c = kind === 'ask' ? m.choices[Number(e.key) - 1] : undefined; if (c) answer(c.id); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  return (
    <>
      <figure className="b-photo"><Face who={m.who} size={214} room /><figcaption><b>{p.name}</b>{p.role}</figcaption></figure>
      <article className={`b-letter ${kind}`}>
        <section className="b-page">
          <header><Nation id="PAK" h={15} /><span>{OFFICE[m.who]}</span><time>{m.date} 2026</time></header>
          <h2>{m.title}</h2>
          <p>{kind === 'help' ? HELP.says : m.body}</p>
          {h.msg === 1 && <div className="b-flags"><Flag iso2="pk" className="h-full" /><i /><Flag iso2="bt" className="h-full" /><small>Pakistan and Bhutan</small></div>}
        </section>
        {kind === 'ask' && <section className="b-slip"><h3>Our answer</h3>
          {m.choices.map((c) => <B key={c.id} className={done === c.id ? 'done' : done ? 'gone' : ''} onClick={() => answer(c.id)}><i className="b-box">{done === c.id && <Icon name="check" size={20} />}</i><b>{c.label}</b><span>{c.says}</span><em>{(EFFECTS[c.id] ?? []).map(([icon, w, good]) => <u key={w} className={good ? 'ok' : 'bad'}><Painted name={icon} size={20} />{w}</u>)}</em></B>)}
          {done && <strong className="b-seal">Decided<small>turn {TURN}</small></strong>}</section>}
        {kind === 'war' && <section className="b-lines">{WAR.map((l) => <B key={l.text} onClick={() => { h.go('signs'); h.say(`The map goes to ${l.place}`); }}><Painted name={l.icon} size={24} /><b>{l.text}</b><small>{l.place}</small></B>)}<p>4 more, further down</p></section>}
        {kind === 'help' && <section className="b-lines help"><h3>What would help</h3>{HELP.ways.map((w) => <p key={w}>{w}</p>)}<B className="b-do" onClick={() => { h.go('main'); h.say('The security panel opens'); }}>Open security</B></section>}
        <Shut says={kind === 'ask' ? 'Decide later' : 'Put it away'} />
      </article>
    </>
  );
}

export function Table() {
  const h = useHud(), s = h.sit, a = useAsk(), far = s === 'map', H = Math.min(h.H - 370, 700), full = !(s === 'far' || s === 'signs' || s === 'map' || (s === 'main' && h.calm));
  return (
    <>
      <World ahead sign={(p) => <Sign p={p} />} mark={(m) => <Marker m={m} />} />
      {far && <div className="b-big b-doc"><header><h2>Pakistan and the front with India</h2><span><i className="k-idle" />Forces without an order</span><span><i className="k-view" />What the map shows now</span><B onClick={() => h.go('main')}><Icon name="close" size={18} />Close</B></header><Mini kind="staff" big w={H * 1.5} h={H} /></div>}
      <Tape /><Turn />
      <div className="b-deck">
        <div className={`b-felt ${full ? 'open' : ''}`}>
          <div className="b-left"><div className="b-chart"><Mini kind="staff" w={270} h={178} names={false} /></div><div className="b-tools">{NAV.map(([i, n, to]) => <B key={n} className={navOf(h.sit) === to ? 'on' : ''} onClick={() => h.go(to)}><Painted name={i} size={24} /><span>{n}</span></B>)}</div></div>
          {full && <div className="b-mid">{s === 'base' || s === 'pick' ? <BaseRow /> : s === 'ask' ? <AskRow /> : s === 'zone' ? <ZoneRow /> : s === 'week' ? <WeekRow /> : s === 'minister' ? <TalkRow /> : <Notes />}</div>}
          {s === 'ask' && <div className="b-right"><B className="b-go" disabled={!a} onClick={() => { h.order(); h.go('base'); h.say('The strike is ordered. It flies when you end the turn'); }}><b>Confirm</b><small>Flies when you end the turn</small></B><B className="b-side wide" onClick={() => h.go('base')}>Cancel</B></div>}
        </div>
        {h.note && <div className="b-hint b-doc">{h.note}</div>}
      </div>
    </>
  );
}
