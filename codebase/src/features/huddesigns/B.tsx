/** Design 2, "Map table": everything lies on one table at the bottom, the whole sky of the map is free. What is in hand lies in the middle, End turn is always at the right. */
import { useState } from 'react';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { groups } from './A';
import { BASE, DATE, FIGURES, GROUNDS, MESSAGES, PEOPLE, STRIKERS, tell, TURN, WEEK, type Mark, type Post } from './content';
import { B, Face, Goods, Mini, Nation, NAV, navOf, ready, Sil, SilAt, strong, Thing, useAsk, useHud, World } from './kit';

const Pips = ({ s }: { s: number }) => <i className={`b-pips ${strong(s)}`}>{[0, 1, 2, 3, 4].map((n) => <u key={n} className={s > n * 20 + 8 ? 'on' : ''} />)}</i>;
const Sign = ({ p }: { p: Post }) => { const h = useHud(); return <B className={`b-block ${p.nation === 'PAK' ? 'own' : ''}`} onClick={() => h.scene === 'front' && h.go('base')} title={`${p.label}, ${p.s}% strength`}><span><Nation id={p.nation} h={14} /><b>{p.n > 1 ? p.n : ''}</b></span><Sil piece={p.piece} w={42} /><Pips s={p.s} /></B>; };
const Marker = ({ m }: { m: Mark }) => m.front ? <span className="b-block b-front" title={m.says}><span><Nation id="PAK" h={13} /><b>{m.n.split(' ')[0]}</b></span><Painted name="war" size={16} /><span><b>{m.n.split(' ')[1]}</b><Nation id="IND" h={13} /></span></span> : <span className="b-block" title={m.says}><span><Nation id={m.side === 'own' ? 'PAK' : 'IND'} h={13} /><b>{m.n}</b></span><SilAt pos={m.sil} w={46} /></span>;

const Tape = () => <div className="b-tape"><div><span className="b-us"><Nation id="PAK" h={20} /><b>Pakistan</b></span>
  {FIGURES.map((f) => <span key={f.id} className="b-fig hd-tip"><Painted name={f.id} size={20} /><b>{f.value}</b><small className={f.mood < 0 ? 'bad' : f.mood > 0 ? 'ok' : ''}>{f.change}</small><em className="hd-says b-doc"><b>{f.label}</b>{f.why}</em></span>)}
  <span className="b-date">{DATE}, turn {TURN}</span></div><Goods /></div>;
const Title = ({ pic, name, says, back }: { pic: string; name: string; says: string; back: () => void }) => <div className="b-title b-doc"><Thing id={pic} /><h2>{name}</h2><p>{says}</p><B onClick={back}><Icon name="undo" size={16} />Back</B></div>;
const Notes = () => { const h = useHud(); return <>{MESSAGES.map((m, i) => <B key={m.title} className="b-note b-doc" onClick={() => h.read(i)}><Face who={m.who} size={112} room /><span><b>{m.short}</b><small>{PEOPLE[m.who].name}</small><i>{m.act}</i></span></B>)}</>; };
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
const WeekRow = () => { const h = useHud(); return <>{WEEK.decide.map((l) => <B key={l.text} className="b-note b-doc" onClick={() => h.read(l.go!)}><Face who={MESSAGES[l.go!].who} size={112} room /><span><b>{l.text}</b><small>{PEOPLE[MESSAGES[l.go!].who].name}</small><i>{MESSAGES[l.go!].act}</i></span></B>)}<div className="b-news b-doc"><h2>The week to {WEEK.date}</h2>{WEEK.news.map((l) => <span key={l.text}><Painted name={l.icon} size={24} /><b>{l.text}</b><em>{l.change}</em></span>)}</div></>; };
const TalkRow = () => { const h = useHud(), m = MESSAGES[h.msg], p = PEOPLE[m.who]; return <><div className="b-letter b-doc"><h2>{m.title}<B onClick={() => h.go('main')}>Decide later</B></h2><p>{m.body}</p>{m.list && <p>{m.list.join('. ')}.</p>}<div className={`b-choices n${m.choices.length}`}>{m.choices.map((c) => <B key={c.id} onClick={() => { h.order(); h.say(`${c.label}: noted for this turn`); h.go('main'); }}><b>{c.label}</b><small>{c.says}</small>{c.cost && <em>{c.cost}</em>}</B>)}</div></div><div className="b-photo"><Face who={m.who} size={282} room /><b>{p.name}</b><small>{p.role}</small></div></>; };

export function Table() {
  const h = useHud(), s = h.sit, a = useAsk(), far = s === 'map', H = Math.min(h.H - 330, 740);
  return (
    <>
      <World ahead sign={(p) => <Sign p={p} />} mark={(m) => <Marker m={m} />} />
      {far && <div className="b-big b-doc"><header><h2>Pakistan and the front with India</h2><span><i className="k-idle" />Forces without an order</span><span><i className="k-view" />What the map shows now</span><B onClick={() => h.go('main')}><Icon name="close" size={18} />Close</B></header><Mini kind="staff" big w={H * 1.5} h={H} /></div>}
      <div className="b-deck"><Tape />
        <div className="b-felt">
          <div className="b-left"><div className="b-chart"><Mini kind="staff" w={270} h={178} names={false} /></div><div className="b-tools">{NAV.map(([i, n, to]) => <B key={n} className={navOf(h.sit) === to ? 'on' : ''} onClick={() => h.go(to)}><Painted name={i} size={24} /><span>{n}</span></B>)}</div></div>
          <div className="b-mid">{s === 'base' || s === 'pick' ? <BaseRow /> : s === 'ask' ? <AskRow /> : s === 'zone' ? <ZoneRow /> : s === 'week' ? <WeekRow /> : s === 'minister' ? <TalkRow /> : <Notes />}</div>
          {s !== 'minister' && <div className="b-right">{s === 'ask' ? <><B className="b-go" disabled={!a} onClick={() => { h.order(); h.go('base'); h.say('The strike is ordered. It flies when you end the turn'); }}><b>Confirm</b><small>Flies when you end the turn</small></B><B className="b-side wide" onClick={() => h.go('base')}>Cancel</B></>
            : s === 'week' ? <B className="b-go tall" onClick={() => h.go('main')}><b>Go on</b><small>to turn {WEEK.turn}</small></B>
            : <><B className="b-go" onClick={() => h.go('week')}><b>End turn</b><small>{h.orders ? `${h.orders} order${h.orders > 1 ? 's' : ''} given` : 'No orders given yet'}</small></B><span className="b-pair"><B className="b-side" disabled={!h.orders} title="Take back the last order" onClick={h.undo}><Icon name="undo" size={20} /></B><B className="b-side" title={h.night ? 'Day' : 'Night'} onClick={() => h.setNight(!h.night)}><Icon name={h.night ? 'sun' : 'moon'} size={20} /></B><B className="b-side" title="Farther" onClick={() => h.go('far')}><Icon name="minus" size={20} /></B></span></>}</div>}
        </div>
        {h.note && <div className="b-hint b-doc">{h.note}</div>}
      </div>
    </>
  );
}
