/** Design 4, "Clear view": no panels. Words stand on the picture as in a documentary, what one can do stands at the place itself, and the keys 1 to 4 answer a minister. */
import { useEffect, useState } from 'react';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { groups } from './A';
import { art, B, Face, Goods, middleOf, Mini, Nation, NAV, navOf, Person, ready, strong, Thing, useAsk, useHud, World } from './kit';
import { BASE, DATE, FIGURES, GROUNDS, MESSAGES, PEOPLE, STRIKERS, tell, TURN, WEEK, type Mark, type Post } from './content';

const Sign = ({ p }: { p: Post }) => { const h = useHud(); return <B className="d-pole" onClick={() => h.scene === 'front' && h.go('base')} title={`${p.label}, ${p.s}% strength`}><span><Nation id={p.nation} h={19} />{p.n > 1 && <b>{p.n}</b>}</span><i className={strong(p.s)}><u style={{ width: `${p.s}%` }} /></i></B>; };
const Marker = ({ m }: { m: Mark }) => m.front ? <span className="d-front" title={m.says}><Nation id="PAK" h={16} /><b>{m.n.split(' ')[0]}</b><i /><b>{m.n.split(' ')[1]}</b><Nation id="IND" h={16} /></span> : <span className="d-pole" title={m.says}><span><Nation id={m.side === 'own' ? 'PAK' : 'IND'} h={17} /><b>{m.n}</b></span></span>;
const Top = () => <div className="d-top"><div><span className="d-us"><Nation id="PAK" h={20} /><b>Pakistan</b></span>{FIGURES.map((f) => <span key={f.id} className="d-fig hd-tip"><Painted name={f.id} size={20} /><b>{f.value}</b><small className={f.mood < 0 ? 'bad' : f.mood > 0 ? 'ok' : ''}>{f.change}</small><em className="hd-says"><b>{f.label}</b>{f.why}</em></span>)}<span className="d-date">{DATE}, turn {TURN}</span></div><Goods /></div>;
/** A line from the words to the place they are about. */
const Lead = ({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) => <svg className="d-lead"><polyline points={`${from.x},${from.y} ${(from.x + to.x) / 2},${from.y} ${to.x},${to.y}`} /><circle cx={to.x} cy={to.y} r="5" /></svg>;
const Corner = () => { const h = useHud(); return <div className="d-corner"><B className="d-globe" onClick={() => h.go('map')} title="The whole map"><img src={art(`maps/globe-${h.night ? 'night' : 'day'}`)} alt="" draggable={false} /></B><nav>{NAV.map(([, n, to]) => <B key={n} className={navOf(h.sit) === to ? 'on' : ''} onClick={() => h.go(to)}>{n}</B>)}</nav></div>; };
const End = () => { const h = useHud(); return <div className="d-end"><B onClick={() => h.setNight(!h.night)} title={h.night ? 'Day' : 'Night'}><Icon name={h.night ? 'sun' : 'moon'} size={20} /></B><B disabled={!h.orders} onClick={h.undo} title="Take back the last order"><Icon name="undo" size={20} /></B><B className="d-go" onClick={() => h.go('week')}>End turn<small>{h.orders ? `${h.orders} order${h.orders > 1 ? 's' : ''} given` : 'No orders given yet'}</small></B></div>; };
function Callers() { const h = useHud(), [i, set] = useState(0), m = MESSAGES[i]; return <div className="d-calls"><B className="d-line" onClick={() => h.read(i)}><small>{PEOPLE[m.who].name}, {PEOPLE[m.who].role}</small><b>{m.short}</b><i>{m.act}</i></B><span>{MESSAGES.map((x, j) => <B key={x.title} className={`round ${i === j ? 'on' : ''}`} onMouseEnter={() => set(j)} onClick={() => h.read(j)} title={x.short}><Face who={x.who} size={66} room className="round" /></B>)}</span></div>; }

function AtBase() {
  const h = useHud(), n = ready(h.on), to = h.at(520, 470);
  return <><Lead from={{ x: 400, y: 214 }} to={to} /><div className="d-at" style={{ left: 28, top: 178, width: 380 }}><h2>{BASE.name}<B onClick={() => h.go('signs')} title="Close"><Icon name="close" size={18} /></B></h2><p>{BASE.used} of {BASE.places} places used</p>
    {STRIKERS.map((u, i) => <B key={u.id} className={`d-unit ${h.on[i] ? 'on' : ''}`} onClick={() => h.toggle(i)}><span className="d-tick">{h.on[i] && <Icon name="check" size={16} />}</span><span><b>{u.name}</b><small>{u.s}% strong, {u.reach} places in reach</small></span></B>)}
    <p className="d-guard">On guard: {BASE.units.filter((u) => !u.striker).map((u) => u.name).join(', ')}</p>
    <p className="d-now">{n ? `${n} ready. Click a lit place.` : 'Pick who should strike.'}</p></div></>;
}
function AtTarget() {
  const h = useHud(), a = useAsk(), m = h.at(...middleOf('front', h.target)), right = m.x + 640 < h.W, p = { x: right ? m.x + 236 : m.x - 636, y: Math.max(140, Math.min(h.H - 500, m.y - 220)) };
  return <><Lead from={{ x: right ? p.x : p.x + 400, y: p.y + 34 }} to={m} /><div className="d-at" style={{ left: p.x, top: p.y, width: 400 }}><h2>Strike {a?.where ?? 'this place'}?</h2>
    {a ? tell(a).map((r) => <div key={r.kind} className="d-wave"><b>{r.head}</b>{r.does.map((d) => <span key={d}>{d}</span>)}<span className={r.bad ? 'bad' : ''}>{r.cost}</span></div>) : <p>Pick at least one of them.</p>}
    {STRIKERS.map((u, i) => <B key={u.id} className={`d-unit thin ${h.on[i] ? 'on' : ''}`} onClick={() => h.toggle(i)}><span className="d-tick">{h.on[i] && <Icon name="check" size={16} />}</span><b>{u.name}</b></B>)}
    <div className="d-two"><B className="d-solid" disabled={!a} onClick={() => { h.order(); h.go('base'); h.say('The strike is ordered. It flies when you end the turn'); }}>Confirm</B><B className="d-open" onClick={() => h.go('base')}>Cancel</B></div></div></>;
}
function AtZone() {
  const h = useHud(), g = GROUNDS[h.zone], best = g.works ? g.list.find((r) => r[1] === g.works) : null; const gs = groups(g.list), [tab, setTab] = useState(''), now = gs.includes(tab) ? tab : 'Industry', m = h.at(...middleOf('hyderabad', h.zone)), right = m.x + 640 < h.W, p = { x: right ? m.x + 236 : m.x - 636, y: Math.max(140, Math.min(h.H - 520, m.y - 220)) };
  const order = (r: (typeof g.list)[0]) => { h.build(r[1]); h.say(`${r[1]} ordered: ${r[3]}, ${r[4]} turns`); };
  return <><Lead from={{ x: right ? p.x : p.x + 400, y: p.y + 34 }} to={m} /><div className="d-at" style={{ left: p.x, top: p.y, width: 400 }}><h2>{g.place}, zone {g.n}<B onClick={() => h.go('main')} title="Close"><Icon name="close" size={18} /></B></h2><p>{g.ground}{g.dep ? `, ${g.dep.toLowerCase()} in the ground` : ''}</p>
    {best && <div className="d-wave"><b>{best[1]}</b><span>{best[6][0] ?? best[7]}</span><span>{best[3]}, {best[4]} turns</span><div className="d-two"><B className="d-solid" onClick={() => order(best)}>Build it</B></div></div>}</div>
    <div className="d-strip"><nav>{gs.map((t) => <B key={t} className={t === now ? 'on' : ''} onClick={() => setTab(t)}>{t}</B>)}</nav><div>{g.list.filter((r) => r[2] === now && !r[5] && r !== best).map((r) => <B key={r[1]} title={r[7]} onClick={() => order(r)}><Thing id={r[0]} /><b>{r[1]}</b><small>{r[3]}, {r[4]} turns</small></B>)}</div></div></>;
}
const Week = () => { const h = useHud(); return <div className="d-week"><small>The week to</small><h1>{WEEK.date}</h1>{WEEK.news.map((l) => <p key={l.text}><Painted name={l.icon} size={24} />{l.text}<em>{l.change}</em></p>)}<h3>Waiting for you</h3>{WEEK.decide.map((l) => <B key={l.text} onClick={() => h.read(l.go!)}><Face who={MESSAGES[l.go!].who} size={58} room className="round" /><b>{l.text}</b><i>{MESSAGES[l.go!].act}</i></B>)}<B className="d-solid" onClick={() => h.go('main')}>Go on to turn {WEEK.turn}</B></div>; };
function Minister() {
  const h = useHud(), m = MESSAGES[h.msg], p = PEOPLE[m.who], answer = (i: number) => { const c = m.choices[i]; if (!c) return; h.order(); h.say(`${c.label}: noted for this turn`); h.go('main'); };
  useEffect(() => { const f = (e: KeyboardEvent) => answer(Number(e.key) - 1); addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  return <div className="d-talk"><Person who={m.who} h={h.H * 0.84} /><div className="d-says"><small>{p.name}, {p.role}</small><h1>{m.title}</h1><p>{m.body}</p>{m.list && <p>{m.list.join('. ')}.</p>}<div>{m.choices.map((c, i) => <B key={c.id} onClick={() => answer(i)}><i>{i + 1}</i><span><b>{c.label}</b>{c.cost && <em>{c.cost}</em>}<small>{c.says}</small></span></B>)}</div><B className="d-later" onClick={() => h.go('main')}>Decide later</B></div></div>;
}
const BigMap = () => { const h = useHud(), H = Math.min(h.H - 210, 820); return <div className="d-map"><Mini kind="clear" big w={H * 1.5} h={H} /><p><span><i className="k-idle" />Forces without an order</span><span><i className="k-view" />What the map shows now</span><B className="d-solid" onClick={() => h.go('main')}>Close</B></p></div>; };

export function Clear() {
  const h = useHud(), s = h.sit, free = s === 'main' || s === 'far' || s === 'signs';
  return (
    <>
      <World ahead sign={(p) => <Sign p={p} />} mark={(m) => <Marker m={m} />} />
      {(s === 'week' || s === 'minister') && <div className="d-dim" />}{s === 'map' && <div className="d-dark" />}
      <Top />
      {s !== 'zone' && s !== 'week' && s !== 'minister' && s !== 'map' && <Corner />}{s !== 'week' && s !== 'minister' && s !== 'map' && <End />}
      {free && <Callers />}{(s === 'base' || s === 'pick') && <AtBase />}{s === 'ask' && <AtTarget />}{s === 'zone' && <AtZone />}{s === 'week' && <Week />}{s === 'minister' && <Minister />}{s === 'map' && <BigMap />}
      {h.note && <div className="d-hint">{h.note}</div>}
    </>
  );
}
