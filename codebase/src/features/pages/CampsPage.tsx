/** People without a home (docs/SPEC_DOMINATION.md 14D): who needs a place, by when, and where it could stand; and the camps we have, how they are run, and what they grow into. */
import { useMemo, useState, type ReactNode } from 'react';
import { CAMP, HOMES, RUNS } from '@/config/camps';
import { shotOfBuilding, Shot } from '@/features/living/Shot';
import { compact, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { faithName, peopleName } from '@/sim/peoples';
import { zoneById, zoneName } from '@/sim/zones';
import { showPlace } from '@/store/askOrder';
import { priceOfBuild, siteById } from '@/store/buildings';
import { askCamp } from '@/store/campPick';
import { admit, bestPlace, billOf, campFor, campsOf, CAUSE_SAYS, groupsOf, heads, isOpen, nextOf, placesFor, raiseCamp, refusalOf, refuse, roomIn, setRun } from '@/store/camps';
import { livesIn, useCamps, type Camp, type Roofless } from '@/store/campState';
import { mixOf } from '@/store/peoples';
import { closePage, openPage } from '@/store/pages';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { useWorldStore } from '@/store/worldStore';
import { FlagRow } from '@/ui/Country';
import { Meter } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { Place } from '@/ui/Place';
import { ProvinceSketch } from './ProvinceSketch';
import { Sheet } from './PageHost';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '', nation = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const left = (due: number, h: number) => Math.ceil((due - h) / 168);
const coming = (group: string) => Object.values(useCamps.getState().camps).some((c) => c.meant === group && !isOpen(c));
const titleOf = (c: Camp) => `${cap(HOMES[c.code].word)} at ${zoneName(zoneById(c.zone)!) ?? place(c.pid)}`;

export function CampsPage({ at, said: first }: { at?: string; said?: string }) {
  const groups = useCamps((s) => s.groups), camps = useCamps((s) => s.camps), h = useSimStore((s) => s.gameHours), need = useMemo(() => groupsOf(), [groups]), have = useMemo(() => campsOf().sort((a, b) => livesIn(b) - livesIn(a)), [camps]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<string | null>(at ?? null), [said, setSaid] = useState(first ?? ''), id = (picked && (groups[picked] || camps[picked]) ? picked : need[0]?.id ?? have[0]?.id) ?? null, g = id ? groups[id] : undefined, c = id ? camps[id] : undefined, here = g?.pid ?? c?.pid;
  return (
    <Sheet title="People without a home" sub={need.length ? `${compact(need.reduce((t, x) => t + x.n, 0))} need a roof` : 'Everybody has a roof'} foot={<><p role="status">{said}</p>{here !== undefined && <button data-plain data-noorder type="button" className="page-two" onClick={() => { closePage(); showPlace(here); }}>Show it on the map</button>}<button data-plain data-noorder type="button" className="page-two" onClick={closePage}>Close</button></>}>
      <div className="deed" data-testid="camps">
        <div className="deed-fates" role="radiogroup" aria-label="Who and where">
          {need.length > 0 && <h2>They need a place</h2>}
          {need.map((x) => { const n = left(x.due, h); return <button key={x.id} data-plain data-noorder type="button" role="radio" aria-checked={x.id === id} className="deed-fate" onClick={() => { setPicked(x.id); setSaid(''); }}><Painted name={x.border ? 'borderShut' : 'refugees'} size={32} /><span><b>{compact(x.n)} {x.border ? 'at the border' : `in ${place(x.pid)}`}</b><small className={n <= 1 && !coming(x.id) ? 'text-th-war' : ''}>{coming(x.id) ? 'A camp is being built' : n > 0 ? `${turnsText(n)} left` : 'The time is up: they are dying'}</small></span></button>; })}
          {have.length > 0 && <h2 className={need.length ? 'mt-4' : ''}>Our camps and settlements</h2>}
          {have.map((x) => <button key={x.id} data-plain data-noorder type="button" role="radio" aria-checked={x.id === id} className="deed-fate" onClick={() => { setPicked(x.id); setSaid(''); }}><Shot src={shotOfBuilding(x.code)} className="h-12 w-16 shrink-0" /><span><b>{titleOf(x)}</b><small>{isOpen(x) ? `${compact(heads(x))} people, ${RUNS[x.run].label.toLowerCase()}` : 'Being built'}</small></span></button>)}
          {!need.length && !have.length && <p className="raise-says">Nobody of ours sleeps outside, and we run no camp. When a flood, a quake, a war or a border brings people without a roof, they are listed here.</p>}
        </div>
        {g && (g.border ? <Border key={g.id} g={g} onSay={setSaid} /> : <Need key={g.id} g={g} h={h} onSay={setSaid} />)}{c && <Running key={c.id} c={c} onSay={setSaid} />}
      </div>
    </Sheet>
  );
}
const Row = ({ name, value, bad }: { name: string; value: ReactNode; bad?: boolean }) => <li><span>{name}</span><b className={bad ? 'text-th-war' : ''}>{value}</b></li>;

function Need({ g, h, onSay }: { g: Roofless; h: number; onSay: (s: string) => void }) {
  const places = useMemo(() => placesFor(g), [g]), best = useMemo(() => bestPlace(places, g.pid), [places, g.pid]), [zone, setZone] = useState(best?.id ?? -1), pid = zoneById(zone)?.p ?? g.pid, price = priceOfBuild(CAMP.code, pid, zone), n = left(g.due, h), soon = coming(g.id), poor = !!price && price.cost > useSimStore.getState().treasury;
  const go = () => { const r = order('Build a camp', () => campFor(g.id, zone)); onSay(r.ok ? `The camp in ${place(pid)} is being built.` : r.reason ?? 'Not possible'); };
  return <>
    <section><h2>Who they are</h2><ul className="raise-list"><Row name="Without a roof" value={compact(g.n)} bad /><Row name={CAUSE_SAYS[g.cause]} value={g.from === g.pid ? <Place pid={g.pid} /> : <>from <Place pid={g.from} /></>} />{g.dead >= 1 && <Row name="Have died outside" value={compact(g.dead)} bad />}{g.sick > 0.2 && <Row name="Sickness among them" value={g.sick > 0.6 ? 'Spreading' : 'Growing'} bad />}</ul>
      <p className={`raise-says mt-4 ${n <= 1 && !soon ? 'text-th-war' : ''}`}>{soon ? 'A camp for them is being built.' : n > 0 ? `They hold out for ${turnsText(n)}. After that people die each turn, more in the cold, and sickness spreads to those who live there.` : 'The time is up. Every turn costs lives, support and our good name.'}</p></section>
    <section><h2>Where the camp shall stand</h2>
      {best ? <><div className="deed-names mb-3">{[...places.keys()].slice(0, 5).map((q) => <button key={q} data-plain data-noorder type="button" aria-pressed={q === pid} onClick={() => setZone(places.get(q)![0].id)}>{place(q)}</button>)}</div>
        <ProvinceSketch pid={pid} zone={zone} add="refugees" label={`Click a free zone in ${place(pid)}`} w={340} h={240} picks={{ can: new Set((places.get(pid) ?? []).map((z) => z.id)), on: [zone], pick: setZone }} />
        <p className={`raise-says mt-3 ${poor ? 'text-th-war' : ''}`}>{poor ? 'The treasury cannot pay for it. ' : ''}{money(price?.cost ?? 0)}, stands in {turnsText(price?.turns ?? 1)}. Room for {compact(HOMES[CAMP.code].room)}.</p>
        <div className="mt-4 flex gap-3"><button data-plain type="button" className="page-go" data-testid="camp-build" disabled={soon || poor} onClick={go}>Build it here</button><button data-plain data-noorder type="button" className="page-two" data-testid="camp-map" disabled={soon} onClick={() => askCamp(g.id)}>Choose on the map</button></div></>
        : <p className="raise-says">There is no free ground anywhere near. Tear something down, or they stay outside.</p>}
    </section></>;
}

function Border({ g, onSay }: { g: Roofless; onSay: (s: string) => void }) {
  const r = useMemo(() => refusalOf(g), [g]), mix = mixOf(g.from).slice(0, 3), go = (yes: boolean) => { const d = order(yes ? 'Let them in' : 'Turn them away', () => (yes ? admit(g.id) : refuse(g.id))); onSay(d.ok ? (yes ? 'They are in. Now they need a camp.' : 'The border stays shut.') : d.reason ?? 'Not possible'); };
  return <>
    <section><h2>Who they are</h2><div className="mb-3 flex items-center gap-3"><FlagRow ids={[g.home]} /><b className="text-th-row">{nation(g.home)}</b></div><ul className="raise-list"><Row name="They stand at the border" value={compact(g.n)} /><Row name="They want into" value={<Place pid={g.pid} />} />{mix.map((m) => <Row key={m.c + m.f} name={`${peopleName(m.c)}, ${faithName(m.f)}`} value={`${Math.round(m.share * 100)}%`} />)}</ul><p className="raise-says mt-4">If they stay, they bring their people and their faith into the province. Most go home when it is safe there.</p></section>
    <section><h2>What we do</h2><div className="calamity-acts">
      <button data-plain type="button" className="deed-fate" data-testid="border-in" onClick={() => go(true)}><Painted name="asylum" size={32} /><span><b>Let them in</b><small>They need a camp within {turnsText(CAMP.due.usual)}. {nation(g.home)} will remember it well.</small></span></button>
      <button data-plain type="button" className="deed-fate" data-testid="border-out" onClick={() => go(false)}><Painted name="borderShut" size={32} /><span><b>Turn them away</b><small>About {compact(r.dead)} will die there. {r.onward.length ? `The others try ${r.onward.length === 1 ? 'the next country' : 'other countries'}. ` : 'They have nowhere else to go. '}We lose {r.prestige} prestige, and the goodwill of {r.kin.length ? `${r.kin.length} kindred ${r.kin.length === 1 ? 'country' : 'countries'}` : 'their country'}. Those at home who fear strangers approve.</small></span></button></div></section></>;
}

function Running({ c, onSay }: { c: Camp; onSay: (s: string) => void }) {
  const open = isOpen(c), n = livesIn(c), room = roomIn(c), next = nextOf(c), site = siteById(c.id), raise = () => { const r = order(`Raise the ${HOMES[c.code].word}`, () => raiseCamp(c.id)); onSay(r.ok ? 'It is done next turn.' : r.reason ?? 'Not possible'); };
  return <>
    <section><h2>{titleOf(c)}</h2><ProvinceSketch pid={c.pid} zone={c.zone} label={place(c.pid)} w={340} h={180} />
      {open ? <><ul className="raise-list mt-4"><Row name="People" value={compact(heads(c))} /><Row name="Guests who may go home" value={compact(c.who.reduce((t, x) => t + x.n, 0))} /><Row name="Have taken root" value={compact(c.settled)} />{c.dead >= 1 && <Row name="Have died here" value={compact(c.dead)} bad />}<Row name="Sickness" value={c.sick > 0.6 ? 'Spreading' : c.sick > 0.25 ? 'Growing' : 'None to speak of'} bad={c.sick > 0.25} /></ul>
        <div className="mt-3"><Meter value={Math.min(1, n / room)} /><p className={`raise-says ${n > room ? 'text-th-war' : ''}`}>{n > room ? 'Too full: sickness feeds on it' : `Room for ${compact(room - n)} more`}</p></div></>
        : <p className="raise-says mt-4">It stands in {turnsText(Math.max(1, Math.ceil(((site?.doneAt ?? 0) - useSimStore.getState().gameHours) / 168)))}.</p>}</section>
    <section><h2>How it is run</h2><div className="deed-fates" role="radiogroup" aria-label="How it is run">{RUNS.map((r, i) => { const b = billOf(c, i); return <button key={r.id} data-plain type="button" role="radio" aria-checked={i === c.run} data-run={r.id} className="deed-fate" onClick={() => { order(`Run it: ${r.label.toLowerCase()}`, () => setRun(c.id, i)); onSay(''); }}><Painted name={r.icon} size={32} /><span><b>{r.label}</b><small>{r.says}</small><small>{money(b.money)} a turn{b.food > 0 ? ` and ${compact(b.food * 1000)} tonnes of food` : ''}</small></span></button>; })}</div>
      {open && <><h2 className="mt-6">What it becomes</h2><p className="raise-says">{next.why ? `${cap(next.word)}: ${next.why}.` : c.raise ? `Next turn it is ${/^[aeiou]/.test(next.word) ? 'an' : 'a'} ${next.word}.` : c.run === 3 ? `In ${turnsText(next.left)} it is ${/^[aeiou]/.test(next.word) ? 'an' : 'a'} ${next.word}, if it stays very good.` : `Run very well for ${turnsText(CAMP.ripe)}, it becomes ${/^[aeiou]/.test(next.word) ? 'an' : 'a'} ${next.word}.`}</p>
        <div className="mt-3 flex gap-3">{!next.why && !c.raise && <button data-plain type="button" className="page-two" data-testid="camp-raise" onClick={raise}>Do it now for {money(next.cost)}</button>}<button data-plain data-noorder type="button" className="page-two" onClick={() => openPage({ kind: 'tear', id: c.id })}>Take it down</button></div></>}
    </section></>;
}
