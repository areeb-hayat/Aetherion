/**
 * The attack, step by step (docs/SPEC_CLEAR_PLAY.md 6): the target, the arm, who goes, the odds, the word. Whichever way it was begun (the target first, a unit or a box first), it ends in the
 * same bar: the order waits in uiStore `confirm`, this fills it. One plan holds one arm. Shots land at once and are final; a land attack is fought when the turn ends and can be taken back until then.
 */
import { roleOf } from '@/config/unitJobs';
import { ROLES } from '@/config/combat';
import { ZONE_WAR } from '@/config/zoneWar';
import { ZONE_CAP } from '@/config/combatDictionary';
import { plotCourse } from '@/sim/naval';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { landWorth } from '@/sim/worth';
import { turnWord } from '@/lib/turnText';
import { assaultPlan, launchAssault, lossWords, oddsWords, partWords, type AssaultPlan } from '@/store/assault';
import { ARMS_OF_ATTACK, useAttack, type Arm, type Attack, type Choice } from '@/store/attackOpen';
import { attackZone, clickStrike } from '@/store/clickStrike';
import { helpFor } from '@/store/battles';
import { playerActor } from '@/store/diplomacyStore';
import { holdingFire } from '@/store/landWar';
import { seaOdds } from '@/store/navalWar';
import { planSea } from '@/store/seaStrike';
import { knownAt, weSee } from '@/store/sight';
import { launcherById, siloUnits } from '@/store/silos';
import { useTurns } from '@/store/turns';
import { useUIStore, type Confirm } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { controllerOf, hoursTo, mapEnemies, marchLeft, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { mainZone, standsOn } from '@/store/zonePlace';
import { escortFor, planStrike, strikerOf, strikerWhyNot, waves, zonesFor, type StrikePlan } from '@/store/zoneStrike';
import { strikeSays } from '@/store/strikeWords';

const FLOW = { /** Who is there later than this is not asked. */ days: 21, /** So many brigades are looked at. */ most: 14, /** The strength against theirs that wins about nine times in ten (OFFENSIVE.ratio wins eight): enough is as good as more. */ enough: 1.6, /** A strike more likely to miss than this gets a second one along. */ strike: 0.6, /** So much likelier must a missile be than a squadron. */ spare: 0.15 };
export const ARM_WORDS: Record<Arm, string> = { land: 'Land', air: 'Air', naval: 'Naval' };

const world = (pid: number) => useWorldStore.getState().provinces.get(pid);
const unitOf = (id: string): Unit | undefined => launcherById(id);
const armOf = (u: Unit): Arm => { const d = domainOfType(u.type); return d === 'land' ? 'land' : d === 'naval' ? 'naval' : 'air'; };
const isGun = (u: Unit | undefined) => !!u && !!ROLES[u.type]?.support;

/* ---- who can go -------------------------------------------------------------------------------------------------------------------------- */

function landChoice(pid: number, me: string): Choice {
  if (world(pid)?.isSea) return { goers: [], why: 'Brigades do not fight at sea' };
  const there = useUnitStore.getState().units.filter((u) => u.nation === me && u.location === pid && isActive(u) && u.strength > 0 && !u.order && domainOfType(u.type) === 'land').map((u) => ({ id: u.id, days: 0 }));
  const goers = [...there, ...helpFor(pid, me, FLOW.most).filter((x) => x.days <= FLOW.days).map((x) => ({ id: x.u.id, days: x.days }))].slice(0, FLOW.most);
  return goers.some((g) => !isGun(unitOf(g.id))) ? { goers } : goers.length ? { goers, why: undefined } : { goers, why: 'No brigade of ours is free and near enough' };
}
/** Squadrons, missiles and ships that reach it and have not struck yet. */
function strikeChoice(arm: 'air' | 'naval', pid: number, zone: number | null, me: string): Choice {
  const all = [...useUnitStore.getState().units, ...(arm === 'air' ? siloUnits(me) : [])].filter((u) => u.nation === me && u.strength > 0 && armOf(u) === arm && !!strikerOf(u)), what = arm === 'air' ? 'squadron or missile' : 'warship';
  if (!all.length) return { goers: [], why: `We have no ${what} that can strike` };
  const near = all.filter((u) => (zone === null ? planSea([u.id], pid).ok : !strikerWhyNot(u) && zonesFor(u, pid).some((z) => z.id === zone)));
  if (near.length) return { goers: near.map((u) => ({ id: u.id, days: 0 })) };
  const spent = all.map((u) => strikerWhyNot(u, zone === null)).filter((x): x is string => !!x);
  return { goers: [], why: spent.length === all.length ? spent[0] : `No ${what} of ours reaches it` };
}
/** Warships that can sail in and fight the ships there. */
function sailChoice(cell: number, me: string): Choice {
  const goers = useUnitStore.getState().units.filter((u) => u.nation === me && domainOfType(u.type) === 'naval' && isActive(u) && u.strength > 0 && !u.order && u.type !== 'CARRIER' && u.type !== 'AMPHIBIOUS')
    .flatMap((u) => { const c = plotCourse(u, cell); return c ? [{ id: u.id, days: Math.max(0, c.hours - marchLeft(u)) / 24 }] : []; }).filter((x) => x.days <= FLOW.days).sort((a, b) => a.days - b.days).slice(0, FLOW.most);
  return goers.length ? { goers } : { goers, why: 'No warship of ours is free and near enough' };
}
const choicesFor = (pid: number, zone: number | null, me: string): Attack['choices'] => ({ land: landChoice(pid, me), air: strikeChoice('air', pid, zone, me), naval: zone === null ? sailChoice(pid, me) : strikeChoice('naval', pid, zone, me) });

/* ---- who had best go ------------------------------------------------------------------------------------------------------------------------- */

const foesAt = (cell: number, me: string) => useUnitStore.getState().units.filter((u) => u.location === cell && u.strength > 0 && mapEnemies(u.nation, me) && domainOfType(u.type) === 'naval' && weSee(u, me));
const chanceOf = (ids: readonly string[], f: Pick<Attack, 'pid' | 'zone'>): { chance: number; fighters: number } => { const p = f.zone === null ? planSea(ids, f.pid) : planStrike(ids, f.zone); return p.ok ? p : { chance: 0, fighters: 0 }; };
/** Enough for a good chance and no more: those who are there first, the strongest of them before the others. */
function best(arm: Arm, f: Pick<Attack, 'pid' | 'zone' | 'choices'>, me: string): string[] {
  const goers = f.choices[arm].goers, us = goers.map((g) => ({ ...g, u: unitOf(g.id)! })).filter((g) => g.u);
  if (!us.length) return [];
  if (arm === 'land') {
    const fire = (u: Unit) => landWorth(u) * (roleOf(u)?.attack ?? 0), turns = (d: number) => Math.ceil(d / 7);
    const zone = f.zone!, need = FLOW.enough * holdingFire(f.pid, knownAt(f.pid, me).seen.filter((u) => standsOn(u, zone)), zone), line = us.filter((g) => !isGun(g.u)).sort((a, b) => turns(a.days) - turns(b.days) || fire(b.u) - fire(a.u) || (a.id < b.id ? -1 : 1)), guns = us.filter((g) => isGun(g.u) && turns(g.days) <= 0);
    const out: string[] = []; let sum = 0;
    for (const g of line) { if (out.length && (sum >= need || out.length >= ZONE_WAR.width.OPEN)) break; out.push(g.id); sum += fire(g.u); }
    for (const g of guns.slice(0, ZONE_CAP)) { if (sum >= need) break; out.push(g.id); sum += fire(g.u); }
    return out;
  }
  if (f.zone === null && arm === 'naval') {
    const theirs = foesAt(f.pid, me), out: Unit[] = [];
    for (const g of us) { if (out.length && seaOdds(out, theirs) >= FLOW.enough) break; out.push(g.u); }
    return out.map((u) => u.id);
  }
  // (a missile fired is gone, a squadron comes back: it goes where it hits about as well)
  const worthOf = (x: { g: { u: Unit }; c: { chance: number } }) => x.c.chance - (strikerOf(x.g.u) === 'missile' ? FLOW.spare : 0);
  // the one that is likeliest to hit; a second of its kind where that is not enough; fighters along where some of theirs are up
  const bombers = us.filter((g) => strikerOf(g.u) !== 'fighter'), row = (bombers.length ? bombers : us).slice(0, FLOW.most).map((g) => ({ g, c: chanceOf([g.id], f) })).sort((a, b) => worthOf(b) - worthOf(a) || (a.g.id < b.g.id ? -1 : 1));
  const out = [row[0].g.id], mate = row[0].c.chance < FLOW.strike ? row.slice(1).find((x) => strikerOf(x.g.u) === strikerOf(row[0].g.u)) : undefined;
  if (mate) out.push(mate.g.id);
  if (f.zone !== null && row[0].c.fighters > 0 && !['missile', 'guns'].includes(strikerOf(row[0].g.u)!)) { const may = new Set(goers.map((g) => g.id)), z = planStrike(out, f.zone).zone; out.push(...escortFor(out, z).filter((id) => may.has(id))); }
  return out;
}

/* ---- the words, and the word ------------------------------------------------------------------------------------------------------------------ */

const lower = (l: readonly string[]) => l.map((x) => x.replace(/^[A-Z](?=[a-z ])/, (c) => c.toLowerCase())).join(', ');
const nameOf = (f: Pick<Attack, 'pid' | 'zone'>): string => { const p = world(f.pid)?.name ?? 'there'; return f.zone === null ? `the ships off ${p}` : f.zone === mainZone(f.pid) ? p : `a zone of ${p}`; };
/** What the plan of the brigades says, line by line. */
export function landSays(p: AssaultPlan): string {
  const parts = [lossWords(p).replace(' of our strength', ' of ours')];
  if (p.forUs.length) parts.push(`For us: ${lower(p.forUs)}`);
  if (p.against.length) parts.push(`Against us: ${lower(p.against)}`);
  parts.push(p.says);
  return parts.join(' · ');
}
/** An order that lands at once: which of them go, and what it does. */
function shots(f: Attack, ids: readonly string[]): Pick<Confirm, 'detail' | 'why' | 'go' | 'final' | 'zone' | 'also' | 'strikes'> {
  const zone = f.zone, plans: { p: Omit<StrikePlan, 'zone'>; }[] = waves(ids).map((w) => ({ p: zone === null ? planSea(w, f.pid) : planStrike(w, zone) })), ok = plans.filter((x) => x.p.ok);
  const says = ok.map(({ p }, i) => `${ok.length > 1 ? `${i ? 'Then the' : 'First the'} ${p.missiles ? 'missiles' : p.aircraft ? 'aircraft' : 'guns'}. ` : ''}${strikeSays(p, zone === null)}`).join(' · ');
  // fighters to go with it, when some of theirs are in the way and we have some to spare
  const guard = zone !== null && ok.some(({ p }) => p.aircraft && p.fighters > 0 && !p.escorts.length) ? escortFor(ids, planStrike(ids, zone).zone).filter((id) => f.choices.air.goers.some((g) => g.id === id)) : [];
  return { also: guard.length ? { label: `Take ${guard.length === 1 ? 'a fighter squadron' : `${guard.length} fighter squadrons`} along`, go: () => lay({ ...f, picked: [...f.picked, ...guard] }) } : undefined, strikes: ok.map((x) => x.p), detail: ok.length ? `${says} · It lands at once and cannot be taken back` : undefined, why: ok.length ? undefined : plans[0]?.p.reason ?? 'They cannot strike there', final: true, zone: zone ?? undefined, go: () => { clickStrike(ids, f.pid, zone ?? undefined); } };
}
function orderOf(f: Attack, me: string): Confirm {
  const title = `Attack ${nameOf(f)}`, none = { title, go: () => {}, zone: f.zone ?? undefined };
  if (!f.arm) return { ...none, why: 'Choose who attacks: land, air or naval' };
  const ids = [...f.picked], us = ids.map(unitOf).filter((u): u is Unit => !!u);
  if (!us.length) return { ...none, why: f.choices[f.arm].why ?? 'Pick at least one of ours' };
  if (f.arm === 'land' && !us.every(isGun)) {
    const p = assaultPlan(ids, f.pid, undefined, f.zone ?? undefined);
    if (!p.ok) return { ...none, why: p.reason };
    return { title, who: `${p.brigades} ${p.brigades === 1 ? 'unit' : 'units'} against ${p.facing}`, zone: p.zone, detail: landSays(p), odds: { us: me, them: p.foe ?? controllerOf(f.pid), share: p.sure ? p.win : (p.win + p.worst) / 2, says: p.empty ? oddsWords(p) : `${oddsWords(p)} · we lose ${partWords(p.us.mean)}` }, go: () => { launchAssault(ids, f.pid, p.zone); } };
  }
  if (f.arm === 'naval' && f.zone === null) {
    const theirs = foesAt(f.pid, me), k = seaOdds(us, theirs), late = Math.max(0, ...us.map((u) => { const c = plotCourse(u, f.pid); return c ? Math.max(0, c.hours - marchLeft(u)) / 24 : 0; }));
    return { title, detail: `${us.length} ${us.length === 1 ? 'ship sails' : 'ships sail'} in to fight ${theirs.length} we can see · ${late > 0 ? `The last is there in ${turnWord(late)}` : 'They are there this turn'}`, odds: { us: me, them: theirs[0]?.nation ?? '', share: k / (1 + k), says: k >= 1.5 ? 'We are much the stronger' : k >= 1.1 ? 'We are the stronger' : k > 0.9 ? 'An even fight' : k > 0.65 ? 'They are the stronger' : 'They are much the stronger' }, go: () => { for (const id of ids) useUnitStore.getState().sail(id, f.pid); } };
  }
  return { title, ...shots(f, ids) };
}

/* ---- the steps ---------------------------------------------------------------------------------------------------------------------------------- */

let busy = false;
/** Lay it down: the units light up on the map, the order waits for the word. */
function lay(f: Attack): void {
  const me = playerActor(); if (!me) return;
  busy = true;
  try {
    const m = useUnitMarkerStore.getState(), ids = f.picked.filter((id) => !id.startsWith('silo:'));
    if (ids.length > 1) m.setGroup(ids); else if (m.selectedUnit !== (ids[0] ?? f.picked[0] ?? null) || m.group.length) m.selectUnit(ids[0] ?? f.picked[0] ?? null);
    useAttack.setState({ now: f });
    const c = orderOf(f, me);
    useUIStore.setState({ pick: null, topic: null, thing: null, subject: null, confirm: { ...c, attack: true, yes: 'Confirm attack' } });
  } finally { busy = false; }
}
/** Whoever goes lies first; put in or left out later, nobody changes his place. */
const goersFirst = (f: Attack): Attack => { if (!f.arm) return f; const c = f.choices[f.arm], goes = (g: { id: string }) => (f.picked.includes(g.id) ? 0 : 1); return { ...f, choices: { ...f.choices, [f.arm]: { ...c, goers: [...c.goers].sort((a, b) => goes(a) - goes(b)) } } }; };
/** May this be attacked at all? Its zone, or null for the ships in a sea cell; undefined: nothing to attack. */
export function targetAt(pid: number): number | null | undefined {
  const me = playerActor(), p = world(pid); if (!me || !p) return undefined;
  if (p.isSea) return foesAt(pid, me).length ? null : undefined;
  return attackZone(pid, me) ?? undefined;
}
/** Begin: the target is known. `ids`: they were picked before it. */
export function openAttack(pid: number, o: { zone?: number | null; arm?: Arm; ids?: readonly string[] } = {}): boolean {
  const me = playerActor(), zone = o.zone === undefined ? targetAt(pid) : o.zone; if (!me || zone === undefined) return false;
  watch();
  const choices = choicesFor(pid, zone, me), first = o.ids?.map(unitOf).find((u) => !!u), able = ARMS_OF_ATTACK.filter((a) => choices[a].goers.length);
  const arm = first ? armOf(first) : o.arm && choices[o.arm].goers.length ? o.arm : able.length === 1 ? able[0] : null, base = { pid, zone, choices };
  const picked = first && arm ? o.ids!.filter((id) => { const u = unitOf(id); return !!u && armOf(u) === arm; }) : arm ? best(arm, base, me) : [];
  if (first && arm) { const had = new Set(choices[arm].goers.map((g) => g.id)); choices[arm] = { goers: [...picked.filter((id) => !had.has(id)).map((id) => ({ id, days: 0 })), ...choices[arm].goers] }; }
  lay(goersFirst({ ...base, arm, picked, brought: !!first }));
  return true;
}
export function chooseArm(arm: Arm): void {
  const f = useAttack.getState().now, me = playerActor(); if (!f || !me || !f.choices[arm].goers.length) return;
  lay(goersFirst({ ...f, arm, picked: best(arm, f, me), brought: false }));
}
/** Put one in, or leave him out. False: he is not among those who can go. */
export function toggleGoer(id: string): boolean {
  const f = useAttack.getState().now; if (!f?.arm || !f.choices[f.arm].goers.some((g) => g.id === id)) return false;
  lay({ ...f, picked: f.picked.includes(id) ? f.picked.filter((x) => x !== id) : [...f.picked, id] });
  return true;
}
/** Days to the target, for his sheet. */
export const daysOf = (u: Unit, pid: number): number => { const r = useUnitStore.getState().routeTo(u.id, pid)?.route; return r ? Math.max(0, hoursTo(u, r.path) - marchLeft(u)) / 24 : 0; };
export const goerName = (id: string): string => { const u = unitOf(id); return u ? unitName(u) : id; };

let watching = false;
/** Begun with the first attack: it listens for as long as we play. */
function watch(): void {
if (watching) return; watching = true;
// the bar was put away, or the word was given: the plan goes with it, and so do units that were only picked for it
useUIStore.subscribe((s, p) => {
  const f = useAttack.getState().now; if (busy || !f || !p.confirm?.attack || s.confirm?.attack) return;
  useAttack.setState({ now: null });
  if (!f.brought || f.picked.length > 1) { const m = useUnitMarkerStore.getState(); if (m.selectedUnit || m.group.length) { busy = true; try { m.setGroup([]); m.selectUnit(null); } finally { busy = false; } } }
});
// something moved while it lay open (a scout came back, an order was undone): who can go and at what odds is asked again
useUnitStore.subscribe((s, p) => {
  const f = useAttack.getState().now, me = playerActor(); if (busy || !f || !me || (s.units === p.units && s.control === p.control)) return;
  if (useTurns.getState().running || targetAt(f.pid) === undefined) { useUIStore.getState().setConfirm(null); return; }
  const choices = choicesFor(f.pid, f.zone, me), may = new Set(f.arm ? choices[f.arm].goers.map((g) => g.id) : []);
  lay({ ...f, choices, picked: f.picked.filter((id) => may.has(id)) });
});
}
