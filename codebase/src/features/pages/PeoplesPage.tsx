/** Peoples and faiths on one page (docs/SPEC_DOMINATION.md 14A): who lives in the country, what each of them wants and why, and what we do about it: for a people, for a faith, everywhere or in one province. */
import { openPage } from '@/store/pages';
import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { ACTS, FAITH_LAWS, FAITHS, KIND_WORDS, type ActId, type ActKind, type FaithLaw } from '@/config/peoples';
import { compact, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { faithColor, faithName, familyOf, peopleColor, peopleName } from '@/sim/peoples';
import { openTopic, showPlace } from '@/store/askOrder';
import { useUIStore } from '@/store/uiStore';
import { actPrice, actsAt, actsOn, actWhyNot, faithLaw, folkOf, homeSupport, isHarsh, mixOf, setAct, setFaithLaw, usePeoples, wantsOf, wishOf, wishWords, type Cause } from '@/store/peoples';
import { landName, useAsks } from '@/store/peoplesTurn';
import { peopleOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { Country } from '@/ui/Country';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

/** What the page is opened at: a people or a faith, and one province if it is about that alone. */
export const usePeopleView = create<{ target: string | null; pid: number | null }>(() => ({ target: null, pid: null }));
export const openPeoples = (target: string | null = null, pid: number | null = null): void => { usePeopleView.setState({ target, pid }); openTopic('nation.peoples'); };
export const labelOf = (t: string): string => (t.startsWith('f:') ? faithName(t.slice(2)) : peopleName(t));
export const colorOf = (t: string): string => (t.startsWith('f:') ? faithColor(t.slice(2)) : peopleColor(t));
const part = (v: number): string => (v >= 0.1 ? `${Math.round(v * 100)}%` : v >= 0.001 ? `${(v * 100).toFixed(1)}%` : 'Under 0.1%');
const KIND: ActKind[] = ['rights', 'peace', 'press'], ICON: Record<ActKind, PaintedName> = { rights: 'support', peace: 'b_LIF01', press: 'b_GOV04' };

/** One bar of everyone, each in the colour the map gives them. */
export function MixBar({ parts, onPick, on }: { parts: readonly { t: string; share: number }[]; onPick?: (t: string) => void; on?: string | null }) {
  const l = parts.filter((x) => x.share >= 0.004), rest = 1 - l.reduce((n, x) => n + x.share, 0);
  return (
    <div className="mix-bar">
      {l.map((x) => { const inside = x.share >= 0.09 ? labelOf(x.t) : '', tip = `${labelOf(x.t)}: ${part(x.share)}`, style = { width: `${x.share * 100}%`, backgroundColor: colorOf(x.t) }; return onPick ? <button key={x.t} data-plain data-noorder type="button" title={tip} aria-label={tip} aria-pressed={on === x.t} style={style} onClick={() => onPick(x.t)}><span>{inside}</span></button> : <i key={x.t} title={tip} style={style}><span>{inside}</span></i>; })}
      {rest > 0.002 && <i style={{ width: `${rest * 100}%` }} title="Others" />}
    </div>
  );
}
/** What a people or a faith wants, over all the land where they live. */
interface Row { t: string; share: number; wish: number; own: boolean; people: number; where: { pid: number; n: number }[]; causes: Cause[] }
function rowsOf(me: string): Row[] {
  const f = folkOf(me); if (!f) return []; const out = new Map<string, Row>(); const row = (t: string, share: number, own: boolean) => out.set(t, { t, share, wish: 0, own, people: 0, where: [], causes: [] });
  for (const [c, s] of f.cultures) row(c, s, c === f.c); for (const [x, s] of f.faiths) row(`f:${x}`, s, x === f.f);
  const sums = new Map<string, Map<string, number>>();
  for (const pid of provincesOf(me)) { const p = useWorldStore.getState().provinces.get(pid); if (!p || p.isSea || !(p.data.population > 0)) continue; const all = peopleOf(pid), at = new Map<string, number>(); for (const w of wantsOf(pid)) { const n = all * w.share; for (const t of [w.c, `f:${w.f}`]) { const r = out.get(t); if (!r) continue; r.people += n; r.wish += n * w.wish; at.set(t, (at.get(t) ?? 0) + n); const m = sums.get(t) ?? sums.set(t, new Map()).get(t)!; for (const c of w.causes) m.set(c.label, (m.get(c.label) ?? 0) + n * c.points); } } for (const [t, n] of at) out.get(t)!.where.push({ pid, n }); }
  for (const r of out.values()) { r.wish = r.people ? r.wish / r.people : 0; r.where.sort((a, b) => b.n - a.n || a.pid - b.pid); r.causes = [...(sums.get(r.t) ?? [])].map(([label, v]) => ({ label, points: v / Math.max(1, r.people) })).filter((c) => Math.abs(c.points) >= 0.5).sort((a, b) => Math.abs(b.points) - Math.abs(a.points)); }
  return [...out.values()];
}
export function Wish({ v }: { v: number }) { return <span className="wish" title={`Wish to leave: ${Math.round(v)} of 100`}><i className={v >= 70 ? 'is-high' : v >= 45 ? 'is-mid' : ''} style={{ width: `${v}%` }} /></span>; }

function List({ title, rows, on, pick }: { title: string; rows: Row[]; on: string; pick: (t: string) => void }) {
  const [all, setAll] = useState(false), shown = all ? rows : rows.slice(0, 8);
  return (
    <section><h2>{title}</h2>
      <ul className="folk">{shown.map((r) => <li key={r.t}><button data-plain data-noorder type="button" data-people={r.t} aria-pressed={r.t === on} onClick={() => pick(r.t)}><i style={{ backgroundColor: colorOf(r.t) }} /><span><b>{labelOf(r.t)}</b><small>{r.own ? 'The greater part of the country' : wishWords(r.wish)}</small></span>{!r.own && <Wish v={r.wish} />}<strong>{part(r.share)}</strong></button></li>)}</ul>
      {rows.length > 8 && <button data-plain data-noorder type="button" className="page-link" onClick={() => setAll(!all)}>{all ? 'Fewer' : `All ${rows.length}`}</button>}
    </section>
  );
}

const effect = (a: (typeof ACTS)[number]): string[] => [a.wish ? `Wish to leave ${a.wish > 0 ? '+' : '−'}${Math.abs(a.wish)}` : '', a.anger > 0 ? `Unrest +${a.anger}` : '', a.speed ? `${Math.round(a.speed * 100)}% of them a year become like us` : '', a.flee ? 'Some flee abroad' : '', a.regard ? `Their kin abroad ${a.regard > 0 ? '+' : '−'}${Math.abs(a.regard)}` : ''].filter(Boolean);

export function Peoples({ me }: { me: string }) {
  const rev = usePeoples((s) => s.rev), week = useSimStore((s) => Math.floor(s.gameHours / 168)), owners = useWorldStore((s) => s.sovereigntyRev), view = usePeopleView(), asks = useAsks((s) => s.asks), [msg, setMsg] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => rowsOf(me), [me, rev, week, owners]), f = folkOf(me), cs = rows.filter((r) => !r.t.startsWith('f:')), fs = rows.filter((r) => r.t.startsWith('f:')); if (!f || !rows.length) return null;
  const at = view.pid !== null && useWorldStore.getState().provinces.get(view.pid)?.nationId === me ? view.pid : null, on = rows.find((r) => r.t === view.target) ?? [...cs].filter((r) => !r.own).sort((a, b) => b.wish * Math.sqrt(b.share) - a.wish * Math.sqrt(a.share))[0] ?? cs[0];
  const pick = (t: string) => { setMsg(''); usePeopleView.setState({ target: t }); }, place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '', acts = at !== null ? actsAt(at, me, on.t) : actsOn(me, on.t), faith = on.t.startsWith('f:');
  const kin = [...useWorldStore.getState().nations.keys()].filter((n) => { if (n === me || !provincesOf(n).length) return false; const y = folkOf(n); return !!y && (faith ? `f:${y.f}` === on.t : y.c === on.t); }), law = faithLaw(me), going = usePeoples.getState().lawTo[me], home = homeSupport(me);
  const toggle = (id: ActId) => { const was = id in acts; order(`${was ? 'Ended' : 'Began'}: ${ACTS.find((a) => a.id === id)!.label.toLowerCase()}`, () => { const r = setAct(me, on.t, id, !was, at ?? undefined); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }); };
  const mine = Object.values(asks).filter((a) => a.nation === me);
  return (
    <div className="peoples" data-testid="peoples">
      {mine.map((a) => <button key={a.c} data-plain data-noorder type="button" className="peoples-ask" onClick={() => pick(a.c)}><Painted name="protest" size={24} /><span><b>{landName(a.c)}</b> {a.stage === 'wish' ? `They will ask for a vote in ${turnsText(Math.max(1, Math.ceil((a.at - week * 168) / 168)))}` : a.stage === 'asked' ? 'They ask for a vote. Your answer is awaited' : a.stage === 'vote' ? `They vote in ${turnsText(Math.max(1, Math.ceil((a.at - week * 168) / 168)))}` : 'They have risen against us'}</span></button>)}
      <MixBar parts={cs.map((r) => ({ t: r.t, share: r.share }))} on={on.t} onPick={pick} /><MixBar parts={fs.map((r) => ({ t: r.t, share: r.share }))} on={on.t} onPick={pick} />
      <div className="peoples-two">
        <div><List title="Peoples" rows={cs} on={on.t} pick={pick} /><List title="Faiths" rows={fs} on={on.t} pick={pick} /></div>
        <section className="peoples-one" data-testid="people-one">
          <header><i style={{ backgroundColor: colorOf(on.t) }} /><div><h2>{labelOf(on.t)}</h2><p>{faith ? FAITHS[on.t.slice(2)]?.of : familyOf(on.t)}. {compact(on.people)} people, {part(on.share)} of the country</p></div>{!on.own && <strong>{wishWords(on.wish)}</strong>}</header>
          {on.own ? <p className="raise-says">{faith ? 'Most of the country is of this faith. The law on religion below says what place it has.' : 'They are the greater part of the country. They want to leave only when everything falls apart.'}</p> : <>
            <div className="peoples-why"><div><h3>What moves them</h3><ul className="raise-list">{on.causes.slice(0, 7).map((c) => <li key={c.label}><span>{c.label}</span><b className={c.points > 0 ? 'text-th-war' : 'text-th-good'}>{c.points > 0 ? '+' : '−'}{Math.abs(c.points).toFixed(0)}</b></li>)}</ul></div>
              <div><h3>Where most of them live</h3><ul className="raise-list">{on.where.slice(0, 5).map((w) => <li key={w.pid}><button data-plain data-noorder type="button" onClick={() => { useUIStore.getState().openTopic(null); showPlace(w.pid); }}>{place(w.pid)}</button><b>{compact(w.n)}</b></li>)}</ul>{kin.length > 0 && <><h3>{faith ? 'The same faith rules' : 'Their kin rule'}</h3><p className="peoples-kin">{kin.slice(0, 4).map((n) => <Country key={n} id={n} />)}{kin.length > 4 && <span>and {kin.length - 4} more</span>}</p></>}</div></div>
            <div className="peoples-scope" role="group" aria-label="Where it holds"><b>What we do</b><button data-plain data-noorder type="button" aria-pressed={at === null} onClick={() => usePeopleView.setState({ pid: null })}>In the whole country</button>{(at !== null || on.where[0]) && <select aria-label="Only in one province" value={at ?? ''} onChange={(e) => usePeopleView.setState({ pid: e.target.value ? Number(e.target.value) : null })}><option value="">Only in one province</option>{[...(at !== null && !on.where.slice(0, 30).some((w) => w.pid === at) ? [at] : []), ...on.where.slice(0, 30).map((w) => w.pid)].map((p) => <option key={p} value={p}>{place(p)}</option>)}</select>}</div>
            {at !== null && <button data-plain data-noorder type="button" className="page-two self-start" data-testid="drive-out" onClick={() => openPage({ kind: 'raze', pid: at, target: on.t })}>Make them leave {place(at)}…</button>}
            {msg && <p role="alert" className="text-th-war">{msg}</p>}
            <div className="peoples-acts">{KIND.map((k) => <div key={k}><h3><Painted name={ICON[k]} size={20} />{KIND_WORDS[k].label}</h3><p>{KIND_WORDS[k].says}</p>{ACTS.filter((a) => a.kind === k && a.on === (faith ? 'faith' : 'culture')).map((a) => { const has = a.id in acts, no = has ? null : actWhyNot(me, on.t, a.id), price = actPrice(me, on.t, a.id) / 52; return (
              <button key={a.id} data-plain type="button" data-act={a.id} aria-pressed={has} disabled={!!no} className={`peoples-act ${k}`} onClick={() => toggle(a.id)}><span><b>{a.label}</b><small>{a.says}</small><small>{no ?? effect(a).join(' · ')}</small></span><em>{at !== null ? '' : Math.abs(price) < 1 ? 'Free' : `${price < 0 ? '+' : ''}${money(Math.abs(price))} a turn`}</em></button>); })}</div>)}</div>
          </>}
          <div className="peoples-law"><h3><Painted name="law" size={20} />The place of religion</h3><p>{FAITH_LAWS[law].says}{going ? ` We are moving to: ${FAITH_LAWS[going.to].label.toLowerCase()}.` : ''}</p>
            <div role="group" aria-label="The place of religion">{FAITH_LAWS.map((l, i) => <button key={l.label} data-plain type="button" data-law-step={i} aria-pressed={i === law} className={going?.to === i ? 'is-next' : ''} title={l.says} onClick={() => order(`Law on religion: ${l.label.toLowerCase()}`, () => { setFaithLaw(me, i as FaithLaw); })}>{l.label}</button>)}</div>
            <p>One step takes half a year. {isHarsh(me) ? 'Our government rules by force: it may ban a language or a faith, and pressing a minority wins it support from the greater part for a while.' : 'Our government answers to its people: it cannot ban a language or a faith.'}{home >= 1 ? ` Support won that way now: +${home.toFixed(0)}.` : ''}</p></div>
        </section>
      </div>
    </div>
  );
}

/** The peoples of one province, for its page. */
export function PeoplesHere({ pid, ours }: { pid: number; ours: boolean }) {
  usePeoples((s) => s.rev); const l = wantsOf(pid), cs = new Map<string, number>(), fs = new Map<string, number>(); for (const x of mixOf(pid)) { cs.set(x.c, (cs.get(x.c) ?? 0) + x.share); fs.set(x.f, (fs.get(x.f) ?? 0) + x.share); }
  const parts = (m: Map<string, number>, pre: string) => [...m].map(([k, share]) => ({ t: `${pre}${k}`, share })).sort((a, b) => b.share - a.share), go = (t: string) => openPeoples(t, pid); if (!l.length) return null;
  return (
    <div data-testid="peoples-here" className="peoples-here">
      <MixBar parts={parts(cs, '')} onPick={ours ? go : undefined} /><MixBar parts={parts(fs, 'f:')} onPick={ours ? go : undefined} />
      <p>{parts(cs, '').slice(0, 3).map((x) => <span key={x.t}><i style={{ backgroundColor: colorOf(x.t) }} />{labelOf(x.t)} {part(x.share)}</span>)}</p><p>{parts(fs, 'f:').slice(0, 3).map((x) => <span key={x.t}><i style={{ backgroundColor: colorOf(x.t) }} />{labelOf(x.t)} {part(x.share)}</span>)}</p>
      {wishOf(pid) >= 1 && <p className="peoples-here-wish"><b>{wishWords(wishOf(pid))}</b><Wish v={wishOf(pid)} /></p>}
    </div>
  );
}
