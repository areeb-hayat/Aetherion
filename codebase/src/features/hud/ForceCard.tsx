/** The army, the air force, the navy or the missiles, asked for on the top bar: how many of each kind, and where they live and are made. The map lights the same places. */
import { seen, useHurt } from '@/store/hurt';
import { UNIT_STATE } from '@/config/combatDictionary';
import { INTERCEPTOR, MISSILES, MISSILE_IDS } from '@/config/armsDictionary';
import { purposeOf } from '@/config/purpose';
import { openTopic, showPlace, showWorks } from '@/store/askOrder';
import { pathPage, type PathGroup } from '@/store/weaponPath';
import { money } from '@/lib/format';
import { turnWord } from '@/lib/turnText';
import { playerActor } from '@/store/diplomacyStore';
import { FORCES, forceCounts, forcePlaces, forceTypes, missilesComing, unitsIn, type ForceId } from '@/store/forceBook';
import { build, buildOptions } from '@/store/buildings';
import { orderMissiles, plantsOf, plantView, usePlants } from '@/store/plants';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { roundsOf, useWarfare } from '@/store/warfare';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { unitName, isActive } from '@/sim/units';
import { useEffect, useState } from 'react';
import { mapControl } from '@/map/mapControl';
import { Button, Meter } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { CardFrame } from './CardFrame';

const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const Head = ({ children }: { children: string }) => <h3 className="mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold">{children}</h3>;
const PATH_OF: Record<ForceId, PathGroup> = { LAND: 'LAND', AIR: 'AIR', NAVAL: 'SEA', MISSILES: 'MISSILES' };
const close = () => useUIStore.getState().openSubject(null);

/** One missile factory: what it makes, how far it is, and more to order without leaving the card. */
function Factory({ id, pid }: { id: string; pid: number }) {
  const v = plantView(id); if (!v || !v.order) return null;
  return (
    <div className="border-b border-th-hair py-2 last:border-b-0" data-testid="force-factory">
      <button data-noorder onClick={() => showWorks(pid, id)} className="flex w-full items-baseline justify-between gap-2 bg-transparent text-left text-th-row hover:underline"><b className="min-w-0 truncate">{place(pid)}</b><span className="shrink-0 text-th-label">{v.order.n === null ? 'without end' : v.order.n ? `${v.order.done} of ${v.order.n}` : 'nothing ordered'}</span></button>
      <p className="text-th-label text-th-muted">{v.name}{v.perTurn > 0 ? `, ${Math.round(v.perTurn * 10) / 10} a turn` : ''}{v.order.turns !== null && v.order.n ? `, done in ${v.order.turns} turn${v.order.turns === 1 ? '' : 's'}` : ''}. {v.says}</p>
      {!!v.order.n && <Meter value={v.order.done / v.order.n} />}
      <div className="mt-1 flex gap-1">{[5, 20].map((n) => <Button key={n} onClick={() => orderMissiles(id, n)}>{v.order!.n ? `${n} more` : `Make ${n}`}</Button>)}<Button onClick={() => showWorks(pid, id, true)}>Another type</Button></div>
    </div>
  );
}

function Missiles() {
  const me = playerActor() ?? '', held = roundsOf(me), made = missilesComing(me), plants = plantsOf(me).filter((s) => plantView(s.id)?.kind === 'MISSILE'), batteries = unitsIn('MISSILES', me);
  const spot = plants.length ? undefined : provincesOf(me).map((pid) => ({ pid, o: buildOptions(pid).find((o) => o.code === 'IND-05') })).find((x) => x.o?.ok);
  return (
    <>
      {MISSILE_IDS.filter((m) => held[m] > 0 || made.get(m) || m === 'SRBM' || m === 'CRUISE').map((m) => (
        <p key={m} title={purposeOf(m)} className="flex min-h-8 items-center justify-between gap-2 border-b border-th-hair text-th-row"><span>{MISSILES[m].name}</span><span className="shrink-0"><b className={held[m] ? '' : 'text-th-war'}>{held[m]}</b>{made.get(m) ? <span className="ml-2 text-th-good">+{made.get(m)}</span> : null}</span></p>
      ))}
      <p title={purposeOf(INTERCEPTOR)} className="flex min-h-8 items-center justify-between gap-2 text-th-row"><span>Interceptors, for our air defence</span><span className="shrink-0"><b className={held.interceptor ? '' : 'text-th-war'}>{held.interceptor}</b>{made.get(INTERCEPTOR) ? <span className="ml-2 text-th-good">+{made.get(INTERCEPTOR)}</span> : null}</span></p>
      <p className="mt-1 text-th-label text-th-muted">A missile keeps about {UNIT_STATE.missileYears} years. Once a year the oldest are scrapped.</p>
      <Head>Our missile factories</Head>
      {plants.map((s) => <Factory key={s.id} id={s.id} pid={s.pid} />)}
      {!plants.length && <p className="text-th-row text-th-muted">We have none. {spot ? '' : 'None can be built today.'}</p>}
      {spot && <Button className="mt-1 w-full" onClick={() => { showPlace(spot.pid); useUIStore.getState().setConfirm({ title: `Missile factory in ${place(spot.pid)}`, detail: `${money(spot.o!.cost)}, ready in ${turnWord(spot.o!.days)}`, code: 'IND-05', go: () => { build('IND-05', spot.pid); } }); }}>Build one in {place(spot.pid)}</Button>}
      <Head>Batteries on the ground</Head>
      {batteries.length ? forceTypes('MISSILES', me).map((t) => <TypeRow key={t.type} t={t} id="MISSILES" />) : <p className="text-th-row text-th-muted">We have none.</p>}
    </>
  );
}

function TypeRow({ t, id }: { t: ReturnType<typeof forceTypes>[number]; id: ForceId }) {
  useHurt((s) => s.n);
  const [open, setOpen] = useState(false), list = open ? unitsIn(id).filter((u) => u.type === t.type) : [];
  return (
    <div className="border-b border-th-hair last:border-b-0">
      <button data-noorder aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent text-left text-th-row hover:bg-th-header"><span>{t.label}{open ? ' ▾' : ' ▸'}</span><span className="shrink-0"><b>{t.n}</b>{t.coming > 0 && <span className="ml-2 text-th-good">+{t.coming}</span>}</span></button>
      {list.map((u) => <button key={u.id} data-noorder onClick={() => { useUnitMarkerStore.getState().selectUnit(u.id); showPlace(u.location); useUnitMarkerStore.getState().selectUnit(u.id); }} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent pl-4 pr-2 text-left text-th-label hover:bg-th-header"><span className="min-w-0 truncate">{unitName(u)}</span><span className="shrink-0 text-th-muted">{isActive(u) ? `${Math.round(seen(u) * 100)}%, ` : 'forming, '}{place(u.location)}</span></button>)}
    </div>
  );
}

/** On the open map: not behind the bar above, the table below or the card at the right. */
const inSight = (p: { x: number; y: number }): boolean => p.x > 20 && p.x < window.innerWidth - 360 && p.y > 150 && p.y < window.innerHeight * 0.72;

export function ForceCard({ id }: { id: ForceId }) {
  useUnitStore((s) => s.rev); usePlants((s) => s.lines); useWarfare((s) => s.stocks);
  const F = FORCES[id], c = forceCounts().find((x) => x.id === id)!, places = forcePlaces(id), bases = places.filter((p) => p.kind === 'base'), plants = places.filter((p) => p.kind === 'factory');
  // the map goes to its bases when most of them are out of sight
  useEffect(() => {
    const W = useWorldStore.getState().provinces, at = forcePlaces(id).filter((p) => p.text !== 'taken').flatMap((p) => { const c = W.get(p.pid)?.centroid; return c ? [c] : []; }), spot = { x: 0, y: 0 };
    if (!at.length || at.filter((c) => mapControl.project(c[0], c[1], spot) && inSight(spot)).length * 2 >= at.length) return;
    const mid = [0, 1].map((k) => at.reduce((s, c) => s + c[k], 0) / at.length), best = at.reduce((a, b) => (Math.hypot(b[0] - mid[0], b[1] - mid[1]) < Math.hypot(a[0] - mid[0], a[1] - mid[1]) ? b : a));
    mapControl.focus(best[0], best[1], 'keep');
  }, [id]);
  return (
    <CardFrame title={F.label} icon={<Painted name={F.icon} size={32} />} onClose={close}>
      <p className="mb-3 text-th-row"><b className="text-th-title">{c.n}</b> {c.n === 1 ? F.one : F.many}{c.coming > 0 && <span className="text-th-good">, {id === 'MISSILES' ? `${c.coming} more next turn` : `${c.coming} more forming`}</span>}</p>
      {id === 'MISSILES' ? <Missiles /> : <>
        {forceTypes(id).map((t) => <TypeRow key={t.type} t={t} id={id} />)}
        {!c.n && !c.coming && <p className="text-th-row text-th-muted">We have none.</p>}
        <Head>{`Their bases (${bases.length})`}</Head>
        {bases.map((b) => <button key={b.pid} data-noorder onClick={() => showPlace(b.pid)} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent px-2 text-left text-th-row hover:bg-th-header"><span className="min-w-0 truncate">{place(b.pid)}</span><b className="shrink-0">{b.text === '0' ? 'empty' : b.text === 'taken' ? <span className="text-th-war">in enemy hands</span> : `${b.text} here`}</b></button>)}
        <Head>Factories that make for them</Head>
        {plants.map((b, i) => <button key={`${b.pid}${i}`} title={b.says} data-noorder onClick={() => showPlace(b.pid)} className="flex min-h-8 w-full items-center justify-between gap-2 bg-transparent px-2 text-left text-th-row hover:bg-th-header"><span className="min-w-0 truncate">{place(b.pid)}</span><b className="shrink-0">{b.text}</b></button>)}
        {!plants.length && <p className="text-th-row text-th-muted">We have none.</p>}
      </>}
      <Button className="mt-3 w-full" onClick={() => { pathPage.group = PATH_OF[id]; openTopic('army.paths'); }}>How to get more, step by step</Button>
    </CardFrame>
  );
}
