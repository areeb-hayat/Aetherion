/** Slice S7b (war spec 14): a zone leased abroad for a rent and a term; what ends it; berths; moving to a base. Registered from run.ts. */
import { BASES } from '@/config/overseas';
import { REBASE } from '@/config/installations';
import { AIRLIFT_KM } from '@/config/models';
import { RADIUS_KM } from '@/config/air';
import { TURN_DAYS } from '@/config/stockpiles';
import { distanceKm } from '@/sim/movement';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { leaseAt, leaseBill, leasedOut, leasedZones, leasesOf } from '@/sim/leaseChannel';
import { occupationMult } from '@/sim/occupationChannel';
import { portCell } from '@/sim/naval';
import { domainOfType } from '@/sim/units';
import { capitalProvinceOf } from '@/sim/territory';
import { neighbours } from '@/sim/graph';
import { zonesOf } from '@/sim/zones';
import { aiMoney } from '@/store/aiTreasury';
import { baseZones } from '@/store/baseZones';
import { moveTrust } from '@/store/bonds';
import { zoneChoices } from '@/store/buildings';
import { caseOf, foesOf } from '@/store/dealCase';
import { quoteDeal } from '@/store/dealDesk';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { fairRent, siteIn, sitesFor } from '@/store/leaseTerms';
import * as L from '@/store/leases';
import { landWarDay } from '@/store/landWar';
import { airWarDay } from '@/store/airWar';
import { useNotificationStore } from '@/store/notificationStore';
import { baseCost, overseasOpinion, placeBases, setBases, useOverseasStore, type Base, type BaseKind } from '@/store/overseas';
import { raisedUpkeepPerYear } from '@/store/recruit';
import { trustOf } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { berthsFree, controllerOf, movesFor, usableBases, useUnitStore } from '@/store/unitStore';
import { overflightBlocker } from '@/store/warfare';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
/** Words a player must never read: codes, store names, days or distances. */
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b|\bB:/;

export function leaseChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury;
  const U = () => useUnitStore.getState(), bases = () => useOverseasStore.getState().bases, unitOf = (id: string) => U().units.find((x) => x.id === id);
  const said = (re: RegExp) => useNotificationStore.getState().log.some((n) => re.test(n.headline));
  const TURN = TURN_DAYS * 24;
  /** Turns of the leases alone: the rest of the world stands still. */
  const pass = (turns: number, each?: () => void) => { for (let i = 0; i < turns; i++) { const h = hours() + TURN; useSimStore.setState({ gameHours: h }); L.leasesTurn(h); each?.(); } };
  const near = (them: string, me: string, regard: number, trust = 90) => {
    for (let i = 0; i < 6 && Math.abs(trustOf(them, me) - trust) > 1; i++) moveTrust(them, me, trust - trustOf(them, me));
    for (let i = 0; i < 12 && Math.abs(D().opinionOf(them, me) - regard) > 0.5; i++) useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, me)]: (s.deltas[dirKey(them, me)] ?? 0) + regard - s.opinionOf(them, me) }, rev: s.rev + 1 }));
  };
  const turnsLeft = (b: Base) => L.turnsTo(b.until!, hours());
  const hold = (pid: number, by: string) => useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: by }, rev: s.rev + 1 }));
  const put = (id: string, to: object) => useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: undefined, ...to } : x)), rev: s.rev + 1 }));
  const land = (id: string) => { const u = unitOf(id)!; if (u.order?.kind === 'TRANSFER') { const h = Math.max(hours(), u.order.until); useSimStore.setState({ gameHours: h }); U().tickUnits(h); } };
  const own = (n: string, dom: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === dom && u.strength > 0 && !u.carrier).sort((a, b) => (a.id < b.id ? -1 : 1));
  /** A campaign with money and one host that would lease us anything. */
  const begin = (me = 'IND', host = 'OMN') => { freshCampaign(me); useSimStore.setState({ gameHours: 169, treasury: 5e11 }); useOverseasStore.getState().tick(169); L.leasesTurn(169); near(host, me, 85); return host; };
  const sign = (host: string, kind: BaseKind, size: 1 | 2 | 3 = 2): Base => { const r = L.requestBase(host, kind, size); if (!r.ok || !r.id) throw new Error(`${host} ${kind} ${size}: ${r.reason} ${r.waits ?? ''}`); return bases().find((b) => b.id === r.id)!; };

  run('leases: a zone changes hands for a rent, and the host has the use of it no more', () => {
    const host = begin(), t0 = cash(), mult = occupationMult(host), bill = raisedUpkeepPerYear('IND'), n = U().installations.length;
    const b = sign(host, 'AIR', 2);
    ok(Math.abs(t0 - cash() - baseCost('AIR', 2)) < 1 && (b.rent ?? 0) >= BASES.lease.least * 2 && b.until! - hours() === BASES.lease.standard * TURN, `we pay to build it and sign for ${BASES.lease.standard} turns at $${((b.rent ?? 0) / 1e6).toFixed(1)}M a year`);
    ok(b.zone !== undefined && leasedZones(b.province).includes(b.zone), 'it is one zone of a province');
    ok(zoneChoices('CIV-01', b.province).find((z) => z.zone.id === b.zone)?.reason === 'A foreign base stands on it', 'the host cannot build on it');
    ok(!zonesOf(b.province).find((z) => z.id === b.zone)!.g.includes('urban'), 'never the city');
    ok(baseZones(b.province).some((x) => x.zone === b.zone && x.nation === 'IND') && baseZones(b.province).filter((x) => x.zone === b.zone).length === 1, 'nobody else is based on it');
    ok(leasedOut(host) > 0 && occupationMult(host) < mult && Math.abs(mult - occupationMult(host) - leasedOut(host)) < 1e-12, `and the host loses what it earned there (${(leasedOut(host) * 100).toFixed(3)}% of its output)`);
    ok(U().installations.length === n + 1 && usableBases('IND', 'AIR_BASE').some((i) => i.province === b.province) && !usableBases(host, 'AIR_BASE').some((i) => i.lease), 'it is an air base only we may use');
    ok(Math.abs(raisedUpkeepPerYear('IND') - bill - leaseBill('IND')) < 1 && leaseBill('IND') > b.rent!, 'rent and running costs are in our yearly spending');
    ok(!U().raise('FIGHTER', b.province).ok && /not raise them there/.test(U().raise('FIGHTER', b.province).reason ?? ''), 'units are stationed there, not raised there');
    ok(!L.requestBase(host, 'AIR', 1).ok, 'one of a kind in a country');
    const theirs = aiMoney(host); pass(1);
    ok(aiMoney(host) - theirs > 0 && Math.abs(aiMoney(host) - theirs - b.rent! * TURN_DAYS / 360) < 1, `a turn's rent reaches their treasury ($${((aiMoney(host) - theirs) / 1e6).toFixed(2)}M)`);
  });

  run('leases: what they ask, and what they refuse', () => {
    const host = begin();
    const c = () => { const x = caseOf(host); if (typeof x === 'string') throw new Error(x); return x; };
    const item = (rent: number, over = {}) => ({ partner: host, turns: 1, give: [], get: [{ kind: 'base' as const, base: 'AIR' as const, size: 2 as const, province: sitesFor(host, 'AIR')[0].province, rent, turns: 104, ...over }] });
    const low = quoteDeal(item(1e6)), at = low.counters.flatMap((x) => x.deal.get).find((i) => i.kind === 'base');
    ok(!low.ok && at?.kind === 'base' && quoteDeal(item(at.rent!)).ok, `too little rent is refused, and the rent they name instead is one they sign for ($${(((at?.kind === 'base' && at.rent) || 0) / 1e6).toFixed(1)}M a year)`);
    const rentAt = (regard: number) => { near(host, 'IND', regard); return fairRent(item(0).get[0], c(), 0); };
    const warm = rentAt(85), cool = rentAt(20);
    ok(cool > warm, `the less they like us the more they ask ($${(warm / 1e6).toFixed(1)}M at 85, $${(cool / 1e6).toFixed(1)}M at 20)`);
    near(host, 'IND', 20);
    ok(!quoteDeal(item(1e9)).ok && /must be close to us first/.test(quoteDeal(item(1e9)).says), `no rent buys what closeness does not allow: ${quoteDeal(item(1e9)).says}`);
    near(host, 'IND', 52);
    ok(!quoteDeal(item(1e9, { size: 3 })).ok, 'a large base takes an ally');
    const long = quoteDeal(item(1e9, { turns: 520 }));
    ok(!long.ok && /208 turns at most/.test(long.says), `and so does a long term: ${long.says}`);
    near(host, 'IND', 85);
    const inland = provincesOf('IND').length ? provincesOf(host).find((p) => portCell(p) === null) : undefined;
    ok(inland === undefined || /no coast/.test(String(siteIn(inland, host, 'NAVAL'))), 'a naval base needs a coast');
    const p = sitesFor(host, 'AIR')[0], urban = zonesOf(p.province).find((z) => z.g.includes('urban'));
    ok(!urban || typeof siteIn(p.province, host, 'AIR', urban.id) === 'string', 'the city is not for lease');
    const chosen = zonesOf(p.province).find((z) => typeof siteIn(p.province, host, 'AIR', z.id) !== 'string' && z.id !== p.zone);
    if (chosen) { const s = siteIn(p.province, host, 'AIR', chosen.id); ok(typeof s !== 'string' && s.zone === chosen.id, 'any other free zone may be picked by hand'); }
    hold(p.province, 'SAU'); ok(typeof siteIn(p.province, host, 'AIR') === 'string', 'ground they do not hold is not theirs to lease');
    useSimStore.setState({ treasury: 1e6 });
    ok(!L.requestBase(host, 'GARRISON', 1).ok && /Building it costs/.test(L.baseOptions(host).map((o) => o.reason).join()), 'and we must be able to pay for building it');
  });

  run('leases: the term runs out, or is renewed', () => {
    const host = begin(), b = sign(host, 'NAVAL', 1);
    const ship = own('IND', 'naval')[0]; put(ship.id, { location: b.province });
    pass(BASES.lease.standard - BASES.lease.warn - 1);
    ok(!said(/runs out in/), 'no word of the end until it is near');
    pass(1);
    ok(said(/runs out in 4 turns/), 'a warning four turns before');
    const r = L.renewal(b.id)!, end = b.until!;
    ok(r.ok && r.rent > 0, `they would sign again: ${r.turns} turns at $${(r.rent / 1e6).toFixed(1)}M a year`);
    const paid = cash(), x = L.renewLease(b.id), now = bases().find((y) => y.id === b.id)!;
    ok(x.ok && now.until === end + r.turns * TURN && now.province === b.province && now.zone === b.zone && cash() === paid && !now.warned, 'the new term follows the old one, on the same ground, and nothing is built twice');
    pass(turnsLeft(now) - 1); ok(bases().some((y) => y.id === b.id), 'it stands to the last turn');
    pass(1);
    ok(!bases().some((y) => y.id === b.id) && !leaseAt(b.province, 'IND') && leasedOut(host) === 0 && said(/has run out/), 'then the ground is theirs again');
    ok(unitOf(ship.id)!.location === portCell(b.province), 'and the ship there has put to sea');
    near(host, 'IND', 53); const longest = sign(host, 'AIR', 1); let times = 0; while (times < 5 && L.renewLease(longest.id).ok) times++;
    ok(times === 1 && turnsLeft(bases().find((y) => y.id === longest.id)!) === BASES.lease.mostTurns[3] && /longest term/.test(L.renewal(longest.id)?.reason ?? ''), `renewing early never stacks past the longest term (${turnsLeft(bases().find((y) => y.id === longest.id)!)} turns; ${L.renewal(longest.id)?.reason})`);
    near(host, 'IND', 85); const c = sign(host, 'NAVAL', 1), before = cash(), q = L.quitCost(c);
    ok(q > 0 && L.closeBase(c.id).ok && Math.abs(before - cash() - q) < 1, `leaving before the term is up costs up to ${BASES.lease.quit} turns of rent`);
  });

  run('leases: a host that has had enough tells us to go, and what staying costs', () => {
    const host = begin(), b = sign(host, 'AIR', 2), now = () => bases().find((x) => x.id === b.id);
    near(host, 'IND', BASES.ejectBelow - 5); pass(1);
    ok(now()?.leaveBy === hours() + BASES.lease.leave * TURN && said(/tells us to leave/), `below ${BASES.ejectBelow} regard they give us ${BASES.lease.leave} turns`);
    near(host, 'IND', BASES.ejectBelow + BASES.easesBy + 2); pass(1);
    ok(now() && now()!.leaveBy === undefined && said(/lets us stay/), 'and think again when we have mended it');
    near(host, 'IND', BASES.ejectBelow - 8); pass(1);
    const trust = trustOf(host, 'IND'), cb = JSON.stringify(D()).includes('defiedLease'), op = overseasOpinion(host, 'IND');
    pass(BASES.lease.leave);
    ok(now()?.defied === true && trustOf(host, 'IND') < trust && !cb && JSON.stringify(D()).includes('defiedLease'), 'staying past that costs their trust and gives them a reason for war');
    ok(overseasOpinion(host, 'IND') <= op + BASES.lease.defied.regard + 1, 'and their regard, for as long as we stay');
    // their sworn friend calls it an occupation, once we stay and not before
    const friend = 'SAU', view = () => { setBases((l) => [...l]); return overseasOpinion(friend, 'IND'); }, free = view();
    useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey(host, friend)]: [...(s.treaties[pairKey(host, friend)] ?? []), 'DEFENCE' as const] }, rev: s.rev + 1 }));
    const sworn = view();
    setBases((l) => l.map((x) => (x.id === b.id ? { ...x, defied: undefined } : x)));
    ok(Math.abs(sworn - overseasOpinion(friend, 'IND') - BASES.lease.defied.friends) < 1e-9 && sworn <= free, `and that of the countries sworn to them, who minded nothing before`);
    ok(L.closeBase(b.id).ok && overseasOpinion(host, 'IND') > op, 'leaving ends it');
    ok(L.quitCost({ ...b, leaveBy: 1 }) === 0, 'and being told to go costs no rent');
    // the empty treasury
    begin(); near(host, 'IND', 85); const p = sign(host, 'AIR', 1);
    useEconomyStore.setState((s) => ({ books: s.books }) as never);
    const fin = useEconomyStore.getState().financing;
    useEconomyStore.setState({ financing: { ...(fin ?? {}), mode: 'reserves' } as never }); useSimStore.setState({ treasury: -1e9 });
    pass(BASES.lease.missed);
    const m = bases().find((x) => x.id === p.id);
    ok(m?.missed === BASES.lease.missed && m.leaveBy !== undefined && said(/wants us out/), `${BASES.lease.missed} turns of rent unpaid end the same way`);
    useEconomyStore.setState({ financing: fin });
  });

  run('leases: a rival next door is alarmed by every unit there', () => {
    begin(); const s = sitesFor('AFG', 'AIR')[0], alarm = () => { setBases((l) => [...l]); return overseasOpinion('PAK', 'IND'); }, none = alarm();
    setBases((l) => [...l, { id: 'B:IND>AFG:AIR', owner: 'IND', host: 'AFG', province: s.province, zone: s.zone, kind: 'AIR', tier: 1, since: 0, rent: 1e7, until: 1e9 }]);
    const empty = alarm(); put(own('IND', 'air')[0].id, { location: s.province }); const manned = alarm();
    ok(empty < none && Math.abs(empty - manned - BASES.threatPerUnit) < 1e-9, `Pakistan minds our base in Afghanistan (${(empty - none).toFixed(1)}), and more with aircraft at it`);
  });

  run('leases: war with the host, and new owners of the land', () => {
    let host = begin(), b = sign(host, 'AIR', 2), n = sign(host, 'NAVAL', 2), g = sign(host, 'GARRISON', 2);
    const [f1] = own('IND', 'air').filter((u) => RADIUS_KM[u.type] !== undefined), ship = own('IND', 'naval')[0], inf = own('IND', 'land')[0];
    put(f1.id, { location: b.province }); put(ship.id, { location: n.province }); put(inf.id, { location: g.province });
    D().addCasusBelli('IND', host, 'testing'); D().act('declare_war', host);
    ok(foesOf('IND').includes(host), 'we go to war with our own host');
    pass(1);
    ok(!leasesOf('IND').length && !U().installations.some((i) => i.lease === host && i.nation === 'IND') && said(/We lose our/), 'every lease there is over');
    ok(unitOf(ship.id)!.location === portCell(n.province) && unitOf(inf.id)!.location === g.province, 'the ship is at sea and the brigade stands and fights');
    const f = unitOf(f1.id); ok(!f || f.order?.kind === 'TRANSFER', f ? 'the aircraft make for the nearest base of ours in reach' : 'the aircraft had nowhere to go');
    host = begin(); b = sign(host, 'AIR', 2);
    near('SAU', 'IND', BASES.lease.honourAt + 10); hold(b.province, 'SAU'); pass(1);
    ok(bases().find((x) => x.id === b.id)?.host === 'SAU' && said(/keeps our lease/) && usableBases('IND', 'AIR_BASE').some((i) => i.province === b.province), 'a friendly new owner keeps the lease');
    host = begin(); b = sign(host, 'AIR', 2);
    near('SAU', 'IND', BASES.lease.honourAt - 10); hold(b.province, 'SAU'); pass(1);
    ok(!bases().some((x) => x.id === b.id) && said(/does not want us there|We lose our/), 'one that does not care for us ends it');
    host = begin(); g = sign(host, 'GARRISON', 2); hold(g.province, 'IND'); pass(1);
    ok(!bases().some((x) => x.id === g.id) && !leaseAt(g.province, 'IND'), 'and ground we take ourselves is leased no more');
  });

  run('leases: a base struck on neutral soil is an attack on its owner', () => {
    const host = begin(), b = sign(host, 'AIR', 2);
    void b;
    // Pakistan has a base there too; we are at war with it and strike it from the air and with a missile
    const far = (t: string) => U().units.find((u) => u.nation === 'IND' && u.type === t && u.strength > 0)!, jet = far('STRIKE'), gun = far('CRUISE');
    const site = sitesFor(host, 'AIR').find((s) => s.province !== b.province) ?? sitesFor(host, 'AIR')[0];
    setBases((l) => [...l, { id: `B:PAK>${host}:AIR`, owner: 'PAK', host, province: site.province, zone: site.zone, kind: 'AIR', tier: 2, since: 0, rent: 1e7, until: 1e9 }]);
    ok(!U().fly(jet.id, 'STRIKE', site.province, 'AIRBASE').ok, 'in peace there is nothing there to strike');
    D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK');
    const by = (id: string) => {
      put(id, { location: b.province, strength: 1, salvos: 10 }); useOverseasStore.setState({ struck: [] });
      const o = U().fly(id, 'STRIKE', site.province, 'AIRBASE');
      for (let i = 0; i < 3 && !useOverseasStore.getState().struck.length; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); airWarDay(h); }
      const x = useOverseasStore.getState().struck; return o.ok && x.length === 1 && x[0].by === 'IND' && x[0].host === host ? '' : `${o.reason} ${JSON.stringify(x)}`;
    };
    const fromAir = by(jet.id); put(jet.id, {}); const byMissile = by(gun.id);
    ok(!fromAir, `aircraft may strike an enemy's base on neutral land, and it is noted${fromAir && `: ${fromAir}`}`);
    ok(!byMissile, `so may missiles${byMissile && `: ${byMissile}`}`);
    const r0 = D().opinionOf(host, 'IND'); ok(leaseAt(site.province, 'PAK') !== undefined, 'what it does to us with them waits for the turn'); pass(1);
    ok(D().opinionOf(host, 'IND') < r0 && said(/is outraged/), 'and then they are outraged');
    useOverseasStore.setState({ struck: [{ by: 'PAK', host, pid: b.province }] });
    const op = D().opinionOf(host, 'PAK'), tr = trustOf(host, 'PAK'); pass(1);
    ok(D().opinionOf(host, 'PAK') < op && trustOf(host, 'PAK') < tr && JSON.stringify(D()).includes('struckBase') && !useOverseasStore.getState().struck.length, 'the host holds it against the attacker, and has a reason for war');
  });

  run('leases: a garrison abroad is a depot, the host lets us fly, and only so many fit', () => {
    const host = begin(), g = sign(host, 'GARRISON', 1), inf = own('IND', 'land').slice(0, 4), inst = () => usableBases('IND', 'ACADEMY').find((i) => i.province === g.province)!;
    ok(g.zone !== undefined && U().capacity(inst()) === BASES.lease.berths.ACADEMY[0], `a post holds ${BASES.lease.berths.ACADEMY[0]} brigades`);
    put(inf[0].id, { location: g.province, zone: g.zone, supply: 1, cutDays: 0 });
    ok(berthsFree(inst(), 'IND') === BASES.lease.berths.ACADEMY[0] - 1, 'one place is taken');
    D().addCasusBelli('IND', 'PAK', 'testing'); D().act('declare_war', 'PAK');
    for (let i = 0; i < 12; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); }
    const u = unitOf(inf[0].id);
    ok(!!u && (u.supply ?? 1) >= 0.99 && (u.cutDays ?? 0) === 0, `in a war elsewhere the brigade there is fully supplied (${u?.supply})`);
    ok(overflightBlocker('IND', g.province, neighbours(g.province).find((p) => controllerOf(p) === host) ?? g.province) === null, 'the host lets us over its land');
    ok(U().exercisePartners(inf[0].id).includes(host), 'and trains with the units we keep there');
    put(inf[1].id, { location: g.province });
    ok(berthsFree(inst(), 'IND') <= 0 && movesFor(inf[2].id).find((m) => m.province === g.province)?.reason?.includes('No free berth') === true, 'a full base takes nobody else');
  });

  run('leases: moving to a base takes the time the way takes, and every refusal says why', () => {
    const host = begin(), b = sign(host, 'AIR', 2);
    const wings = own('IND', 'air').filter((u) => RADIUS_KM[u.type] !== undefined && !u.order);
    const goes = wings.find((u) => { const m = movesFor(u.id).find((x) => x.province === b.province); return m && !m.reason; })!;
    const m = movesFor(goes.id).find((x) => x.province === b.province)!, r = U().rebase(goes.id, b.province);
    ok(r.ok && unitOf(goes.id)!.location !== b.province && unitOf(goes.id)!.order?.kind === 'TRANSFER' && m.days! >= REBASE.pack + REBASE.hop, `aircraft are on their way (${m.days} days, ${m.days! - REBASE.pack} hops)`);
    ok(!U().rebase(goes.id, b.province).ok, 'under orders they take no second one');
    ok(berthsFree(usableBases('IND', 'AIR_BASE').find((i) => i.province === b.province)!, 'IND') === BASES.lease.berths.AIR_BASE[1] - 1, 'their place is kept for them');
    land(goes.id); ok(unitOf(goes.id)!.location === b.province && !unitOf(goes.id)!.order, 'and they arrive');
    const far = movesFor(goes.id).concat(wings.flatMap((u) => movesFor(u.id))), bad = far.filter((x) => x.reason);
    ok(bad.every((x) => !WORDS.test(x.reason!)), `every refusal is in plain words (${new Set(bad.map((x) => x.reason)).size} kinds)`);
    for (const u of wings.slice(0, 6)) for (const x of movesFor(u.id)) if (!x.reason && x.days === REBASE.pack + REBASE.hop) ok(distanceKm(u.location, x.province) <= Math.max(AIRLIFT_KM, RADIUS_KM[u.type]! * REBASE.ferry * 1.5), 'one hop is within ferry range');
    // the base goes while they are on the way
    const next = wings.find((u) => u.id !== goes.id && movesFor(u.id).some((x) => x.province === b.province && !x.reason));
    if (next) { const from = next.location; U().rebase(next.id, b.province); L.endLease(bases().find((x) => x.id === b.id)!, 'peace'); land(next.id); ok(unitOf(next.id)!.location === from && !unitOf(next.id)!.order, 'if the base is gone when they get there, they turn back'); }
    // ships and brigades
    const y = sign(host, 'NAVAL', 2), ship = own('IND', 'naval').find((u) => !u.order)!, s = U().rebase(ship.id, y.province);
    ok(s.ok && unitOf(ship.id)!.order?.kind === 'SAIL', `a ship sails there${s.ok ? '' : `: ${s.reason}`}`);
    const g = sign(host, 'GARRISON', 2);
    if (portCell(g.province) !== null) {
      const inland = own('IND', 'land').find((u) => portCell(u.location) === null && !u.order), coast = own('IND', 'land').find((u) => portCell(u.location) !== null && !u.order)!;
      const go = U().rebase(coast.id, g.province);
      ok(go.ok && unitOf(coast.id)!.order?.kind === 'LANDING', `a brigade on the coast is shipped there${go.ok ? '' : `: ${go.reason}`}`);
      ok(!inland || /inland/.test(U().rebase(inland.id, g.province).reason ?? ''), 'one inland is told to march to the coast first');
      let docked = false;
      for (let i = 0; i < 40 && !docked; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); docked = unitOf(coast.id)!.location === g.province; }
      ok(docked && unitOf(coast.id)!.zone === g.zone, 'and comes ashore at our own zone');
      L.closeBase(g.id); ok(unitOf(coast.id)!.order?.kind === 'TRANSFER', 'closing the base brings it home');
      land(coast.id); ok(controllerOf(unitOf(coast.id)!.location) === 'IND', 'where it arrives');
    }
  });

  run('leases: a foreign base on our land pays us, and we may tell it to go', () => {
    freshCampaign('DEU'); useSimStore.setState({ gameHours: 169, treasury: 1e11 }); useOverseasStore.getState().tick(169); L.leasesTurn(169);
    const seed = bases().find((b) => b.host === 'DEU' && b.owner === 'USA')!;
    ok(seed.zone !== undefined && seed.seed === true && !seed.rent && leasedOut('DEU') === 0, 'the bases the world opened with have their ground, and cost nobody anything new');
    const op = D().opinionOf('USA', 'DEU');
    setBases((l) => l.map((b) => (b.id === seed.id ? { ...b, rent: 3.6e9, until: hours() + 100 * TURN } : b)));
    const t = cash(); pass(1);
    ok(Math.abs(cash() - t - 3.6e9 * TURN_DAYS / 360) < 1, 'a guest that pays rent pays it to us');
    ok(L.tellToLeave(seed.id).ok && D().opinionOf('USA', 'DEU') < op && !L.tellToLeave(seed.id).ok, 'told to go, it holds it against us');
    pass(BASES.lease.leave); ok(!bases().some((b) => b.id === seed.id), 'and it goes');
    ok(!L.closeBase(bases().find((b) => b.owner !== 'DEU')!.id).ok, 'what is not ours we cannot close');
  });

  run('leases: saved with the game, and gone with a new one', () => {
    const host = begin(), b = sign(host, 'AIR', 2); sign(host, 'GARRISON', 1);
    const look = () => JSON.stringify([bases(), U().installations.filter((i) => i.lease), leasedOut(host), leaseBill('IND'), usableBases('IND', 'AIR_BASE').length]);
    const store = useOverseasStore as unknown as { persist: { getOptions: () => { partialize: (x: unknown) => unknown } } };
    const before = look(), save = JSON.stringify(store.persist.getOptions().partialize(useOverseasStore.getState())), units = U().installations;
    useOverseasStore.getState().reset(); placeBases();
    ok(!leasesOf('IND').length && leasedOut(host) === 0, 'a reset clears them');
    useOverseasStore.setState(JSON.parse(save)); useUnitStore.setState({ installations: units });
    ok(look() === before && leaseAt(b.province, 'IND') !== undefined, 'and a loaded save reads the same from its first hour');
    freshCampaign('IND'); ok(!bases().some((x) => x.owner === 'IND') && !U().installations.some((i) => i.lease && i.nation === 'IND'), 'a new campaign starts without them');
  });

  run('leases: every word a player reads', () => {
    const host = begin(), words: string[] = [];
    for (const h of [host, 'RUS', 'PAK', 'DEU', 'KEN', 'MNG']) for (const o of L.baseOptions(h)) words.push(o.label, o.says, o.reason ?? '');
    sign(host, 'AIR', 1); sign(host, 'NAVAL', 2); sign(host, 'GARRISON', 3); pass(BASES.lease.standard - 3); near(host, 'IND', -40); pass(1); pass(4);
    for (const b of bases()) words.push(L.baseTitle(b));
    for (const n of useNotificationStore.getState().log) words.push(n.headline, n.detail ?? '');
    const bad = words.find((x) => WORDS.test(x)); ok(words.length > 60 && !bad, `${words.length} lines read as plain words${bad ? `: "${bad}"` : ''}`);
  });

  run('leases: a year of the world with bases in it, the same twice', () => {
    const go = () => { const host = begin(); sign(host, 'AIR', 2); sign(host, 'NAVAL', 1); play(1); return JSON.stringify([bases(), Math.round(cash()), U().units.length, U().installations.length]); };
    const a = go(), b = go();
    ok(a === b, 'the same campaign played twice ends the same');
    ok(bases().every((x) => useWorldStore.getState().provinces.get(x.province)?.isSea !== true && x.zone !== undefined) && bases().some((x) => x.owner === 'IND'), `${bases().length} bases stand, each on its own zone`);
    void capitalProvinceOf;
  });
}
