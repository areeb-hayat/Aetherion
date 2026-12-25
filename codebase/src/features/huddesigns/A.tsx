/** Design 1, "Cut paper": today's layout and today's paper, made of real sheets that lie in the light of the map. */
import { useState } from 'react';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { BASE, big, DATE, FIGURES, GROUNDS, MESSAGES, PEOPLE, STRIKERS, tell, TURN, WEEK, type Mark, type Post, type Row } from './content';
import { B, Face, Goods, Mini, Nation, NAV, navOf, Person, ready, Sil, SilAt, strong, Thing, useAsk, useHud, World } from './kit';

const Sign = ({ p }: { p: Post }) => { const h = useHud(); return <B className="a-tag" onClick={() => h.scene === 'front' && h.go('base')} title={`${p.label}, ${p.s}% strength`}><Nation id={p.nation} h={13} /><b>{p.n > 1 ? p.n : ''}</b><Sil piece={p.piece} w={34} /><i className={`a-bar ${strong(p.s)}`}><u style={{ width: `${p.s}%` }} /></i></B>; };
const Marker = ({ m }: { m: Mark }) => m.front ? <span className="a-front" title={m.says}><Nation id="PAK" h={12} /><b>{m.n.split(' ')[0]}</b><Painted name="war" size={16} /><b>{m.n.split(' ')[1]}</b><Nation id="IND" h={12} /></span> : <span className="a-tag big" title={m.says}><Nation id={m.side === 'own' ? 'PAK' : 'IND'} h={13} /><SilAt pos={m.sil} w={52} /><b>{m.n}</b></span>;

const Top = () => (
  <div className="a-top">
    <div className="a-sheet a-figs"><span className="a-us"><Nation id="PAK" h={26} /><span><b>Pakistan</b><small>{DATE}, turn {TURN}</small></span></span>
      {FIGURES.map((f) => <span key={f.id} className="a-fig hd-tip"><Painted name={f.id} size={24} /><span><b>{f.value}</b><small className={f.mood < 0 ? 'bad' : f.mood > 0 ? 'ok' : ''}>{f.change}</small></span><em className="hd-says a-sheet"><b>{f.label}</b>{f.why}</em></span>)}
    </div>
    <Goods className="a-sheet" />
  </div>
);
function Corner() {
  const h = useHud();
  return (
    <div className="a-corner">
      <div className="a-tools a-sheet">{NAV.map(([i, n, to]) => <B key={n} className={navOf(h.sit) === to ? 'on' : ''} onClick={() => h.go(to)}><Painted name={i} size={24} /><span>{n}</span></B>)}</div>
      <div className="a-map a-sheet"><Mini kind="paper" w={308} h={186} names={false} /><span className="a-zoom"><B title="Nearer"><Icon name="plus" size={16} /></B><B title="Farther" onClick={() => h.go('far')}><Icon name="minus" size={16} /></B></span></div>
      <div className="a-end"><B className="a-go" onClick={() => h.go('week')}><span><b>End turn</b><small>{h.orders ? `${h.orders} order${h.orders > 1 ? 's' : ''} given` : 'No orders given yet'}</small></span><Icon name="right" size={24} /></B><B className="a-round a-sheet" disabled={!h.orders} title="Take back the last order" onClick={h.undo}><Icon name="undo" size={20} /></B><B className="a-round a-sheet" title={h.night ? 'Day' : 'Night'} onClick={() => h.setNight(!h.night)}><Icon name={h.night ? 'sun' : 'moon'} size={20} /></B></div>
    </div>
  );
}
const Notes = () => { const h = useHud(); return <div className="a-notes">{MESSAGES.map((m, i) => <B key={m.title} className="a-note a-sheet" onClick={() => h.read(i)}><Face who={m.who} size={54} /><span><b>{m.short}</b><small>{PEOPLE[m.who].name}</small></span><i>{m.act}</i></B>)}</div>; };

function BaseCard() {
  const h = useHud(), pick = h.sit === 'pick', n = ready(h.on);
  return (
    <div className="a-card a-sheet">
      <header><Thing id="airBase" /><h2>{BASE.name}</h2><p>{BASE.used} of {BASE.places} places used</p><B className="a-x" onClick={() => h.go('signs')} title="Close"><Icon name="close" size={20} /></B></header>
      <h3>Ready to strike</h3>
      {STRIKERS.map((u, i) => <B key={u.id} className={`a-unit ${h.on[i] ? 'on' : ''}`} onClick={() => h.toggle(i)}><Thing id={u.piece} /><span><b>{u.name}</b><small>{u.reach} places in reach. Best against {u.best[0]}</small><i className={`a-bar ${strong(u.s)}`}><u style={{ width: `${u.s}%` }} /></i></span><em>{u.s}%</em><span className="a-tick">{h.on[i] && <Icon name="check" size={16} />}</span></B>)}
      <h3>On guard here</h3>
      <div className="a-guard">{BASE.units.filter((u) => !u.striker).map((u) => <span key={u.id} title={u.says}><Thing id={u.piece} /><small>{u.name}</small></span>)}</div>
      <footer><B className="a-do" disabled={!n} onClick={() => h.go(pick ? 'base' : 'pick')}><Painted name="strike" size={24} />{pick ? 'Choose a lit place on the map' : `Strike with ${n || 'none'}`}</B></footer>
    </div>
  );
}
function AskCard() {
  const h = useHud(), a = useAsk(), rows = a ? tell(a) : [];
  return (
    <div className="a-card a-sheet a-ask">
      <h2>Strike {a?.where ?? 'this place'}?</h2>
      {rows.map((r) => <div key={r.kind} className={`a-wave ${r.bad ? 'bad' : ''}`}><Thing id={r.kind === 'missiles' ? 'cruise' : 'multirole'} /><span><b>{r.head}</b>{r.does.map((d) => <small key={d}>{d}</small>)}<small className={r.bad ? 'bad' : ''}>{r.cost}</small></span></div>)}
      <h3>Who goes</h3>
      <div className="a-who">{STRIKERS.map((u, i) => <B key={u.id} className={h.on[i] ? 'on' : ''} onClick={() => h.toggle(i)}><span className="a-tick">{h.on[i] && <Icon name="check" size={16} />}</span>{u.name}</B>)}</div>
      {!a && <p className="a-empty">Pick at least one of them.</p>}
      <footer className="two"><B className="a-do" disabled={!a} onClick={() => { h.order(); h.go('base'); h.say('The strike is ordered. It flies when you end the turn'); }}>Confirm</B><B className="a-no" onClick={() => h.go('pick')}>Cancel</B></footer>
    </div>
  );
}
export const groups = (l: Row[]) => [...new Set(l.filter((r) => !r[5]).map((r) => r[2]))];
function ZoneCard() {
  const h = useHud(), g = GROUNDS[h.zone], best = g.works ? g.list.find((r) => r[1] === g.works) : null, gs = groups(g.list), [tab, setTab] = useState(''), now = gs.includes(tab) ? tab : 'Industry', later = g.list.filter((r) => r[5]).length;
  return (
    <div className="a-card a-sheet a-zone">
      <header><Thing id={best?.[0] || (g.dep === 'Cotton' ? 'cotton' : 'southCity')} /><h2>{g.place}, zone {g.n}</h2><p>{g.ground}{g.dep ? `, ${g.dep.toLowerCase()} in the ground` : ''}. {big(g.people)} people in the district</p><B className="a-x" onClick={() => h.go('main')} title="Close"><Icon name="close" size={20} /></B></header>
      {best && <><h3>Made for this ground</h3><B className="a-best" onClick={() => h.build(best[1])}><Thing id={best[0]} /><span><b>{best[1]}</b><small>{best[6][0] ?? best[7]}</small><small>{best[3]}, {best[4]} turns</small></span><i>Build</i></B></>}
      <div className="a-tabs">{gs.map((t) => <B key={t} className={t === now ? 'on' : ''} onClick={() => setTab(t)}>{t}</B>)}</div>
      <div className="a-grid">{g.list.filter((r) => r[2] === now && !r[5] && r !== best).map((r) => <B key={r[1]} title={r[7]} onClick={() => { h.build(r[1]); h.say(`${r[1]} ordered: ${r[3]}, ${r[4]} turns`); }}><Thing id={r[0]} /><b>{r[1]}</b><small>{r[3]}, {r[4]} turns</small></B>)}</div>
      <p className="a-empty">{h.queue.length ? `Ordered here: ${h.queue.join(', ')}` : `${later} more need research or a larger town`}</p>
    </div>
  );
}
const Week = () => { const h = useHud(); return (
  <div className="a-week a-sheet"><header><h2>The week to {WEEK.date}</h2><B className="a-x" onClick={() => h.go('main')} title="Close"><Icon name="close" size={20} /></B></header>
    <div className="a-cols"><div><h3>Waiting for you</h3>{WEEK.decide.map((l) => <B key={l.text} className="a-line" onClick={() => h.read(l.go!)}><Face who={MESSAGES[l.go!].who} size={56} /><b>{l.text}</b><i>{MESSAGES[l.go!].act}</i></B>)}</div>
      <div><h3>What changed</h3>{WEEK.news.map((l) => <span key={l.text} className="a-line"><Painted name={l.icon} size={32} /><b>{l.text}</b>{l.change && <em>{l.change}</em>}</span>)}</div></div>
    <footer><B className="a-do" onClick={() => h.go('main')}>Go on to turn {WEEK.turn}</B></footer></div>); };
const Minister = () => { const h = useHud(), m = MESSAGES[h.msg], p = PEOPLE[m.who]; return (
  <div className="a-talk"><Person who={m.who} h={h.H * 0.66} /><div className="a-say a-sheet"><span className="a-name"><b>{p.name}</b>{p.role}</span><h2>{m.title}</h2><p>{m.body}</p>{m.list && <ul>{m.list.map((l) => <li key={l}>{l}</li>)}</ul>}
    <div className={`a-choices n${m.choices.length}`}>{m.choices.map((c) => <B key={c.id} onClick={() => { h.order(); h.say(`${c.label}: noted for this turn`); h.go('main'); }}><b>{c.label}</b><small>{c.says}</small>{c.cost && <em>{c.cost}</em>}</B>)}</div></div>
    <B className="a-x a-sheet" onClick={() => h.go('main')} title="Later"><Icon name="close" size={20} /></B></div>); };
const BigMap = () => { const h = useHud(), H = Math.min(h.H - 246, 760); return <div className="a-bigmap a-sheet"><header><h2>Pakistan and its neighbours</h2><span><i className="k-idle" />Forces without an order</span><span><i className="k-view" />What the map shows now</span><B className="a-x" onClick={() => h.go('main')} title="Close"><Icon name="close" size={20} /></B></header><Mini kind="paper" big w={H * 1.5} h={H} /></div>; };

export function A() {
  const h = useHud(), s = h.sit, quiet = s === 'week' || s === 'minister' || s === 'map';
  return (
    <>
      <World sign={(p) => <Sign p={p} />} mark={(m) => <Marker m={m} />} />
      <Top />{!(s === 'minister' || s === 'map') && <Corner />}
      {!quiet && s !== 'base' && s !== 'pick' && s !== 'ask' && s !== 'zone' && <Notes />}
      {(s === 'base' || s === 'pick') && <BaseCard />}{s === 'ask' && <AskCard />}{s === 'zone' && <ZoneCard />}{s === 'week' && <Week />}{s === 'minister' && <Minister />}{s === 'map' && <BigMap />}
      {(h.note || s === 'pick') && <div className="a-hint a-sheet">{h.note || `${ready(h.on)} ready. Click a lit place to see what the strike would do`}</div>}
    </>
  );
}
