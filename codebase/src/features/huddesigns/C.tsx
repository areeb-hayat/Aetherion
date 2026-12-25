/** Design 3, "State papers": everything the state prints. The ledger stands at the left, what one opens slides out beside it, news comes as stamps, a minister on a banknote, End turn is the seal. */
import { useState } from 'react';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { groups } from './A';
import { BASE, big, DATE, FIGURES, GROUNDS, MESSAGES, PEOPLE, STRIKERS, tell, TURN, WEEK, type Mark, type Post } from './content';
import { B, band, Face, Goods, Mini, Nation, NAV, navOf, ready, Rosette, Sil, SilAt, strong, Thing, useAsk, useHud, World } from './kit';

const Coin = ({ s, children }: { s: number; children: React.ReactNode }) => <i className={`c-coin round ${strong(s)}`} style={{ '--s': `${s * 3.6}deg` } as React.CSSProperties}><u className="round">{children}</u></i>;
const Sign = ({ p }: { p: Post }) => { const h = useHud(); return <B className="c-sign" onClick={() => h.scene === 'front' && h.go('base')} title={`${p.label}, ${p.s}% strength`}><Coin s={p.s}><Sil piece={p.piece} w={38} /></Coin><span><Nation id={p.nation} h={12} />{p.n > 1 && <b>{p.n}</b>}</span></B>; };
const Marker = ({ m }: { m: Mark }) => m.front ? <span className="c-front" title={m.says}><Nation id="PAK" h={13} /><b>{m.n.split(' ')[0]}</b><i>to</i><b>{m.n.split(' ')[1]}</b><Nation id="IND" h={13} /></span> : <span className="c-sign" title={m.says}><Coin s={100}><SilAt pos={m.sil} w={38} /></Coin><span><Nation id={m.side === 'own' ? 'PAK' : 'IND'} h={12} /><b>{m.n}</b></span></span>;

const Ledger = () => { const h = useHud(); return (
  <div className="c-rail"><header><Rosette size={150} /><Nation id="PAK" h={34} /><h1>Pakistan</h1><p>{DATE}, turn {TURN}</p></header>
    <div className="c-figs">{FIGURES.map((f) => <span key={f.id} className="hd-tip"><Painted name={f.id} size={20} /><i>{f.label}</i><b>{f.value}</b><small className={f.mood < 0 ? 'bad' : f.mood > 0 ? 'ok' : ''}>{f.change}</small><em className="hd-says"><b>{f.label}</b>{f.why}</em></span>)}</div>
    <Goods className="c-goods" />
    <nav>{NAV.map(([i, n, to]) => <B key={n} className={navOf(h.sit) === to ? 'on' : ''} onClick={() => h.go(to)}><Painted name={i} size={20} />{n}</B>)}</nav>
    <footer><B disabled={!h.orders} onClick={h.undo}><Icon name="undo" size={16} />Undo</B><B onClick={() => h.setNight(!h.night)}><Icon name={h.night ? 'sun' : 'moon'} size={16} />{h.night ? 'Day' : 'Night'}</B></footer></div>); };
const Stamps = () => { const h = useHud(); return <div className="c-stamps">{MESSAGES.map((m, i) => <B key={m.title} className="c-stamp" onClick={() => h.read(i)}><span><Face who={m.who} size={126} room /><b>{m.short}</b><i>{m.act}</i></span></B>)}</div>; };
const Corner = () => { const h = useHud(); return <div className="c-corner"><span className="c-stamp c-mapstamp"><span><Mini kind="press" w={286} h={186} names={false} /><span className="c-zoom"><B title="Nearer"><Icon name="plus" size={16} /></B><B title="Farther" onClick={() => h.go('far')}><Icon name="minus" size={16} /></B></span></span></span><B className="c-seal round" onClick={() => h.go('week')}><Rosette size={188} lobes={16} /><span className="round"><b>End turn</b><small>{h.orders ? `${h.orders} order${h.orders > 1 ? 's' : ''}` : 'No orders yet'}</small></span></B></div>; };
const Close = ({ to }: { to: () => void }) => <B className="c-x" onClick={to} title="Close"><Icon name="close" size={18} /></B>;

function BaseCard() {
  const h = useHud(), pick = h.sit === 'pick', n = ready(h.on);
  return <div className="c-card"><Close to={() => h.go('signs')} /><h2>{BASE.name}</h2><p>{BASE.used} of {BASE.places} places used</p>
    <h3>Ready to strike</h3>{STRIKERS.map((u, i) => <B key={u.id} className={`c-unit ${h.on[i] ? 'on' : ''}`} onClick={() => h.toggle(i)}><Thing id={u.piece} /><span><b>{u.name}</b><small>{u.reach} places in reach, best against {u.best[0]}</small></span><Coin s={u.s}><em>{u.s}</em></Coin><span className="c-tick">{h.on[i] && <Icon name="check" size={16} />}</span></B>)}
    <h3>On guard here</h3><div className="c-guard">{BASE.units.filter((u) => !u.striker).map((u) => <span key={u.id} title={u.says}><Sil piece={u.piece} w={44} />{u.name}</span>)}</div>
    <B className="c-do" disabled={!n} onClick={() => h.go(pick ? 'base' : 'pick')}>{pick ? 'Choose a lit place on the map' : `Strike with ${n || 'none'}`}</B></div>;
}
function AskCard() {
  const h = useHud(), a = useAsk();
  return <div className="c-card"><h2>Order to strike</h2><p>{a ? `${a.where[0].toUpperCase()}${a.where.slice(1)}` : 'No strikers picked'}</p>
    {a && tell(a).map((r) => <div key={r.kind} className={`c-wave ${r.bad ? 'bad' : ''}`}><Thing id={r.kind === 'missiles' ? 'cruise' : 'multirole'} /><span><b>{r.head}</b>{r.does.map((d) => <small key={d}>{d}</small>)}<small className={r.bad ? 'bad' : ''}>{r.cost}</small></span></div>)}
    <h3>Who goes</h3><div className="c-who">{STRIKERS.map((u, i) => <B key={u.id} className={h.on[i] ? 'on' : ''} onClick={() => h.toggle(i)}><span className="c-tick">{h.on[i] && <Icon name="check" size={16} />}</span>{u.name}</B>)}</div>
    <div className="c-two"><B className="c-do" disabled={!a} onClick={() => { h.order(); h.go('base'); h.say('The strike is ordered. It flies when you end the turn'); }}>Confirm</B><B className="c-no" onClick={() => h.go('pick')}>Cancel</B></div></div>;
}
function ZoneCard() {
  const h = useHud(), g = GROUNDS[h.zone], best = g.works ? g.list.find((r) => r[1] === g.works) : null, gs = groups(g.list), [tab, setTab] = useState(''), now = gs.includes(tab) ? tab : 'Industry';
  const order = (r: (typeof g.list)[0]) => { h.build(r[1]); h.say(`${r[1]} ordered: ${r[3]}, ${r[4]} turns`); };
  return <div className="c-card c-zone"><Close to={() => h.go('main')} /><h2>{g.place}, zone {g.n}</h2><p>{g.ground}{g.dep ? `, ${g.dep.toLowerCase()} in the ground` : ''}. {big(g.people)} people in the district</p>
    {best && <B className="c-best" onClick={() => order(best)}><Rosette size={210} lobes={18} /><Thing id={best[0]} /><span><small>Made for this ground</small><b>{best[1]}</b><small>{best[6][0] ?? best[7]}</small><small>{best[3]}, {best[4]} turns</small></span><i>Build</i></B>}
    <div className="c-tabs">{gs.map((t) => <B key={t} className={t === now ? 'on' : ''} onClick={() => setTab(t)}>{t}</B>)}</div>
    <div className="c-list">{g.list.filter((r) => r[2] === now && !r[5] && r !== best).map((r) => <B key={r[1]} title={r[7]} onClick={() => order(r)}><Thing id={r[0]} /><b>{r[1]}</b><span>{r[3]}</span><small>{r[4]} turns</small></B>)}</div></div>;
}
const Gazette = () => { const h = useHud(); return <div className="c-gazette"><Close to={() => h.go('main')} /><h2>The State Gazette</h2><p>The week to {WEEK.date}</p><div className="c-cols"><div><h3>Waiting for you</h3>{WEEK.decide.map((l) => <B key={l.text} onClick={() => h.read(l.go!)}><Face who={MESSAGES[l.go!].who} size={84} room /><span><b>{l.text}</b><small>{PEOPLE[MESSAGES[l.go!].who].name}</small></span><i>{MESSAGES[l.go!].act}</i></B>)}</div><div><h3>What changed</h3>{WEEK.news.map((l) => <span key={l.text}><Painted name={l.icon} size={24} /><b>{l.text}</b><em>{l.change}</em></span>)}</div></div><B className="c-do" onClick={() => h.go('main')}>Go on to turn {WEEK.turn}</B></div>; };
const Note = () => { const h = useHud(), m = MESSAGES[h.msg], p = PEOPLE[m.who]; return <div className="c-note"><Close to={() => h.go('main')} /><Rosette size={560} lobes={22} rings={14} className="c-r1" /><Rosette size={300} lobes={9} rings={10} className="c-r2" />
  <div className="c-oval"><Face who={m.who} size={300} room /></div><div className="c-sign2"><b>{p.name}</b><small>{p.role}</small></div>
  <div className="c-words"><h2>{m.title}</h2><p>{m.body}</p>{m.list && <p>{m.list.join('. ')}.</p>}<span><Nation id="PAK" h={20} />{DATE}</span></div>
  <div className="c-coupons">{m.choices.map((c) => <B key={c.id} onClick={() => { h.order(); h.say(`${c.label}: noted for this turn`); h.go('main'); }}><b>{c.label}</b><small>{c.says}</small>{c.cost && <em>{c.cost}</em>}</B>)}</div></div>; };
const BigMap = () => { const h = useHud(), H = Math.min(h.H - 190, 800), w = Math.min(H * 1.5, h.W - 330); return <div className="c-stamp c-bigmap"><span><header><h2>Pakistan and its neighbours</h2><span><i className="k-idle" />Forces without an order</span><span><i className="k-view" />What the map shows now</span><Close to={() => h.go('main')} /></header><Mini kind="press" big w={w} h={w / 1.5} /></span></div>; };

export function Papers() {
  const h = useHud(), s = h.sit, free = s === 'main' || s === 'far' || s === 'signs', ink = h.night ? '#9fc4a8' : '#2d7355';
  return (
    <div style={{ '--band': band(ink), '--bandv': band(ink, false) } as React.CSSProperties}>
      <World sign={(p) => <Sign p={p} />} mark={(m) => <Marker m={m} />} />
      <Ledger />
      {free && <Stamps />}{!(s === 'minister' || s === 'map') && <Corner />}
      {(s === 'base' || s === 'pick') && <BaseCard />}{s === 'ask' && <AskCard />}{s === 'zone' && <ZoneCard />}{s === 'week' && <Gazette />}{s === 'minister' && <Note />}{s === 'map' && <BigMap />}
      {(h.note || s === 'pick') && <div className="c-hint">{h.note || `${ready(h.on)} ready. Click a lit place to see what the strike would do`}</div>}
    </div>
  );
}
