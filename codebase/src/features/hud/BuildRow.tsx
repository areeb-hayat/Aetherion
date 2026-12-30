/** Building, laid out on the table: a tab for each kind, a tile with its photograph for each building (what it costs, how long it takes, what it gives), then the zones it may stand on. The map lights the same
 *  zones: a click there places it just as well. */
import { Cure } from '@/ui/Cure';
import { useEffect, useState } from 'react';
import { BUILDING_BY_CODE, tabOf, BUILDING_BY_NAME } from '@/config/buildings';
import { onlyOf, ORE_OF_CODE } from '@/config/ores';
import { INSTALLATION_LABEL, INSTALLATIONS, type InstallationKind } from '@/config/installations';
import { RawIcon } from '@/features/paper/RawIcon';
import { useZoneOutline } from '@/features/units3d/WorksLayer';
import { showCover } from '@/store/coverShown';
import { shieldKm } from '@/store/shields';
import { Shot, shot, shotOfBase, shotOfBuilding } from '@/features/living/Shot';
import { baseChoices, useBasePick } from '@/features/district/BasesBlock';
import { amountGoods } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { mapControl } from '@/map/mapControl';
import { isCoastal } from '@/sim/infrastructure';
import { zonesOf, type Zone, zoneName } from '@/sim/zones';
import { afterSays, outlook, priceEach, priceSays, type Price } from '@/store/works';
import { stockToBuild } from '@/sim/developments';
import { buildOptions, priceOfBuild, revenueOf, useBuildingStore, zoneChoices } from '@/store/buildings';
import { openPage } from '@/store/pages';
import { LINKS, type LandTier } from '@/config/roads';
import { drawRoad, dropRoad, roadLeft } from '@/store/roadCrew';
import { useRoadCrew } from '@/store/roadCrewList';
import { useRoadStore } from '@/store/roadStore';
import { useBuildAsk } from '@/store/buildAsk';
import { depositOn, worksFor } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { earningsOf } from '@/store/earnings';
import { useSimStore } from '@/store/simStore';
import { basePrice, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { signOfBase, signOfBuilding } from '@/config/signs';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

/** The build list in a few tabs rather than one per group. */
const TABS: Record<string, string[]> = { Resources: ['Resources'], Energy: ['Power'], Industry: ['Industry'], Military: ['Military'], People: ['Society', 'Settlement', 'Public life'], State: ['State', 'Transport', 'Future'], Roads: [] };
const WAYS: [LandTier, string, string][] = [[1, 'wayRoad', 'Marches 35% faster'], [2, 'wayHighway', 'Marches 90% faster'], [3, 'wayRail', 'Marches three times as fast']];
const BASES: [InstallationKind, string][] = [['ACADEMY', 'Trains brigades'], ['AIR_BASE', 'Aircraft and missiles'], ['NAVAL_YARD', 'Builds ships']];

/** One tile: a photograph, a name, what it costs and gives; greyed with the reason when it cannot be had. */
export function Tile({ src, sign, name, sub, gain, only, why, refused, onClick, order, wide, tip }: { /** The one thing only it does: a wider tile, with room to say it. */ refused?: () => void; only?: string; src: string; /** The sign it has on the map (config/signs). */ sign?: PaintedName; name: string; sub: React.ReactNode; tip?: string; gain?: React.ReactNode; why?: string; onClick: () => void; order?: string; wide?: boolean }) {
  return (
    <button data-plain data-order={order} aria-disabled={!!why} title={why ?? tip} onClick={why ? refused : onClick} className={`paper sheet-press tile ${why ? 'tile-off' : ''} ${wide ? 'tile-wide' : ''} ${only ? 'tile-ore' : ''}`}>
      <Shot src={src} className="tile-shot" />{sign && <i className="tile-sign"><Painted name={sign} size={16} /></i>}
      <b>{name}</b>{why ? <span className="tile-why">{why}</span> : <span>{sub}</span>}{!why && gain ? <span className="tile-gain">{gain}</span> : null}{only && !why ? <span className="tile-only">{only}</span> : null}
    </button>
  );
}

/** What the road crew has to do, in its order. */
function CrewList() {
  const orders = useRoadCrew((s) => s.orders); useRoadStore((s) => s.rev);
  if (!orders.length) return <p className="felt-none">Pick one, press on a zone of the map and drag to another. The crew builds it stretch by stretch.</p>;
  return <>{orders.map((o, i) => { const l = roadLeft(o), w = useWorldStore.getState().provinces, n = (p: number) => w.get(p)?.name; return (
    <div key={o.id} className="paper zone" data-testid="crew-order"><b>{LINKS[o.tier].label}: {n(o.path[0])} to {n(o.path[o.path.length - 1])}</b><span>{l.done} of {l.of} stretches laid</span>
      <span className={o.held ? 'tile-why' : 'tile-gain'}>{o.held ?? (i ? 'Waits its turn' : `${l.at}${l.turns ? `, ${turnsText(l.turns)}` : ''}`)}</span><button data-noorder data-plain type="button" className="felt-link" onClick={() => dropRoad(o.id)}>Take off the list</button></div>); })}</>;
}

export function BuildRow({ pid, at, onDone }: { pid: number; at?: number; onDone: () => void }) {
  useBuildingStore((s) => s.sites); useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  const me = playerActor() ?? '', province = useWorldStore.getState().provinces.get(pid), base = useBasePick((s) => s.kind);
  const [group, setGroup] = useState(''), [code, setCode] = useState<string | null>(null), [msg, setMsg] = useState(''), [asked, setAsked] = useState<string | undefined>();
  const say = (r: { ok: boolean; reason?: string }) => { setMsg(r.ok ? '' : r.reason ?? 'Not possible'); if (r.ok) { setCode(null); useBasePick.setState({ kind: null }); onDone(); } };
  // picked in the search box before the place was (store/buildAsk)
  useEffect(() => { const a = useBuildAsk.getState(); if (a.pid !== pid) return; setCode(a.code || null); setMsg(a.why); useBuildAsk.setState({ pid: null, code: null, why: '' }); }, [pid]);
  useEffect(() => () => useBasePick.setState({ kind: null }), []);
  const zones: { zone: Zone; reason?: string | null }[] = code ? zoneChoices(code, pid) : base ? baseChoices(base, pid) : [];
  const nameNow = code ? BUILDING_BY_CODE.get(code)?.name ?? '' : base ? INSTALLATION_LABEL[base] : '';
  // a click on the map is an order like one on the table: listed, and it can be taken back
  const wayOut = msg ? <Cure plain="felt-cure" why={msg} at={{ pid, code: code ?? asked, name: nameNow || asked }} onSaid={setMsg} /> : null;
  const place = (zone: number) => { const why = zones.find((c) => c.zone.id === zone)?.reason; if (why) return setMsg(why); openPage({ kind: 'build', pid, code: code ?? undefined, base: base ?? undefined, zone, after: say }); };
  const asking = !!code || !!base;
  // the zones light on the map only while there is something to place
  useEffect(() => {
    useZoneOutline.setState({ pid, reasons: asking ? Object.fromEntries(zones.map((c) => [c.zone.id, c.reason ?? null])) : undefined, pick: asking ? place : undefined, cover: code && shieldKm(code) ? { km: shieldKm(code)!, nation: me } : undefined });
    return () => useZoneOutline.setState({ pid: null, reasons: undefined, pick: undefined, cover: undefined });
  });
  // come close enough that the zones and what lies on them can be read
  useEffect(() => { const c = province?.centroid; if (c && mapControl.altitude() > 0.07) mapControl.focus(c[0], c[1], 'close'); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  // a click on a zone that holds something raw, with nothing chosen yet, starts its works right there
  const [first] = useState(at);
  useEffect(() => {
    if (asking || at === undefined || at === first) return;
    const d = depositOn(pid, at), name = d ? worksFor(d.res) : undefined, def = name ? BUILDING_BY_NAME.get(name) : undefined;
    if (def && !(useBuildingStore.getState().sites[pid] ?? []).some((s) => s.zone === at)) openPage({ kind: 'build', pid, code: def.code, zone: at, after: say });
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  if (asking) {
    const name = code ? BUILDING_BY_CODE.get(code)?.name ?? '' : INSTALLATION_LABEL[base!], free = zones.filter((z) => !z.reason), shut = zones.filter((z) => z.reason), all = zonesOf(pid);
    return (
      <div className="lay-col" data-testid="build-where">
        <div className="felt-line"><b>Where should the {name.toLowerCase()} stand?</b><span>{msg || (free.length ? (() => { const p = code ? priceOfBuild(code, pid) : basePrice(base!, pid); return p ? `${priceSays(p)} ${afterSays(p)}` : 'Click a lit zone on the map, or choose it here'; })() : 'No zone here can take it')}</span>{wayOut}<button data-noorder data-plain className="felt-link" onClick={() => { setCode(null); setMsg(''); useBasePick.setState({ kind: null }); }}>Something else</button></div>
        <div className="felt-run hud-run">
          <Shot src={code ? shotOfBuilding(code) : shotOfBase(base!)} className="where-shot" />
          {[...free, ...shut].map(({ zone: z, reason }) => { const raw = depositOn(pid, z.id); return (
            <button key={z.id} data-plain data-order={`Build ${name.toLowerCase()}`} aria-disabled={!!reason} onMouseEnter={() => { if (code && shieldKm(code)) showCover(z.id, shieldKm(code)!, me); }} onMouseLeave={() => showCover(null)} onClick={() => place(z.id)} className={`paper sheet-press zone ${reason ? 'tile-off' : ''}`}>
              <b>{zoneName(z) ?? `Zone ${all.findIndex((x) => x.id === z.id) + 1}`}</b><span>{(z.t.toLowerCase().replace(/_/g, ' ')).replace(/^./, (c) => c.toUpperCase())}{z.g.length ? `, ${z.g.join(', ')}` : ''}</span>
              {raw && <span className="flex items-center gap-1"><RawIcon res={raw.res} size={16} />{reason === 'Already built on' ? '' : worksFor(raw.res) ?? ''}</span>}<span className={reason ? 'tile-why' : 'tile-gain'}>{reason ?? ((g) => (g ? `+${amountGoods(g.id, g.perTurn)} a turn` : 'Free'))(code ? earningsOf(code, pid, z.id).stock.find((x) => x.from !== 'factory' && x.from !== 'saved') : undefined)}</span>
            </button>); })}
        </div>
      </div>
    );
  }
  const sea = !!province?.isSea, every = buildOptions(pid).filter((o) => !!BUILDING_BY_CODE.get(o.code)!.atSea === sea), fits = (c: string) => zoneChoices(c, pid).some((z) => z.zone.id === at && !z.reason);
  // a picked zone that is already used (or the city) is no restriction: the zone is chosen after
  const here = at !== undefined && every.some((o) => fits(o.code)) ? at : undefined, options = here === undefined ? every : every.filter((o) => fits(o.code));
  const has = province?.data.resources ?? {}, found = Object.keys(has).filter((r) => (has as Record<string, number>)[r] > 0), kind = group || 'Earners', earns = (c: string) => { const e = earningsOf(c, pid, here); return revenueOf(c, pid, me).revenue + Math.max(0, e.worth) * 52; };
  // a works on the ground's riches shows only where they are
  const shown = options.filter((o) => { const d = BUILDING_BY_CODE.get(o.code)!; return d.group !== 'Resources' || d.needs!.some((r) => found.includes(r)); });
  const list = kind === 'Earners'
    ? shown.filter((o) => earns(o.code) > 0).sort((x, y) => Number(y.ok) - Number(x.ok) || earns(y.code) / Math.max(1, y.cost) - earns(x.code) / Math.max(1, x.cost))
    : shown.filter((o) => TABS[kind].includes(tabOf(BUILDING_BY_CODE.get(o.code)!))).sort((x, y) => Number(y.ok) - Number(x.ok) || Number(y.group === 'Resources') - Number(x.group === 'Resources'));
  const gain = (c: string) => { const e = earningsOf(c, pid, here); return [...(e.net > 0 ? [`+${money(e.net)}`] : []), ...e.stock.map((s) => `+${amountGoods(s.id, s.perTurn)}`)].slice(0, 2).join(', ').replace(/.$/, '$& a turn'); };
  const store = useUnitStore.getState(), coming = store.building[pid] !== undefined ? store.makes[pid] ?? 'ACADEMY' : null;
  const raise = (k: InstallationKind, level: number) => { if (level > 0) return say(store.buildBase(pid, k, undefined)); const z = at === undefined ? undefined : baseChoices(k, pid).find((c) => c.zone.id === at); if (z && !z.reason) return openPage({ kind: 'build', pid, base: k, zone: at, after: say }); setMsg(''); useBasePick.setState({ kind: k }); };
  const price = (code: string, cost: number, days: number) => priceEach(cost, stockToBuild(code), days), view = outlook();
  const sub = (p: Price) => <>{money(p.money)} a turn, {turnsText(p.turns)}<br />{money(p.cost)} in all</>;
  return (
    <div className="lay-col">
      <div className="felt-line"><div className="felt-tabs" role="tablist" aria-label="Kind of building" data-testid="build-kinds">{['Earners', ...Object.keys(TABS)].map((g) => <button key={g} role="tab" data-noorder data-plain aria-selected={kind === g} onClick={() => setGroup(g)}>{g}</button>)}</div><span className={msg ? 'bad' : ''}>{msg || (here !== undefined ? 'What fits the zone you picked' : '')}</span>{wayOut}</div>
      <div className="felt-run hud-run" key={kind}>
        {kind === 'Military' && !sea && BASES.map(([k, says]) => {
          const level = store.installations.find((i) => i.province === pid && i.kind === k)?.level ?? 0, why = k === 'NAVAL_YARD' && !(province && isCoastal(province)) ? 'Needs a coast' : coming === k ? 'Being built' : level && k !== 'ACADEMY' ? `Here, holds ${INSTALLATIONS.berths}` : undefined;
          return <Tile key={k} src={shotOfBase(k)} sign={signOfBase(k)} name={INSTALLATION_LABEL[k]} sub={sub(basePrice(k, pid))} tip={`${priceSays(basePrice(k, pid))} ${afterSays(basePrice(k, pid), view)}`} gain={level ? `To level ${level + 1}` : says} why={why} refused={() => { setAsked(INSTALLATION_LABEL[k]); setMsg(why ?? ''); }} onClick={() => raise(k, level)} />;
        })}
        {kind === 'Roads' && WAYS.map(([t, pic, says]) => <Tile key={t} src={shot(pic)} name={LINKS[t].label} sub={`About ${money(LINKS[t].costPerKm)} a km`} gain={says} onClick={() => { drawRoad(t); }} />)}
        {kind === 'Roads' && <CrewList />}
        {list.map((o) => <Tile key={o.code} src={shotOfBuilding(o.code)} sign={signOfBuilding(o.code)} name={o.name} sub={sub(price(o.code, o.cost, o.days))} tip={`${priceSays(price(o.code, o.cost, o.days))} ${afterSays(price(o.code, o.cost, o.days), view)}`} gain={gain(o.code)} only={ORE_OF_CODE.has(o.code) ? onlyOf(ORE_OF_CODE.get(o.code)!) : undefined} why={o.ok ? undefined : o.reason} refused={() => { setAsked(o.code); setMsg(`${o.name}: ${o.reason}`); }} order={`Build ${o.name.toLowerCase()}`}
          onClick={() => { setMsg(''); if (here !== undefined) openPage({ kind: 'build', pid, code: o.code, zone: here, after: say }); else if (zoneChoices(o.code, pid).length) setCode(o.code); else openPage({ kind: 'build', pid, code: o.code, after: say }); }} />)}
        {!list.length && kind !== 'Military' && kind !== 'Roads' && <p className="felt-none">{kind === 'Resources' && !found.length ? 'Nothing raw lies under this province.' : 'Nothing of this kind can stand here.'}</p>}
      </div>
    </div>
  );
}
