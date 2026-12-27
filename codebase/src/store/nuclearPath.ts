/** The way to a nuclear weapon, step by step (owner, 2026-12-27; docs/SPEC_WORKFLOWS.md 3): uranium, a station, the fuel, the warhead, a missile factory, the missile; then more warheads, something to carry them, and the test, which is our choice.
 *  It fills the steps of store/weaponPath; what the world has found out stands under them on the card. */
import { PLANTS } from '@/config/armsDictionary';
import { NUCLEAR, STAGES, type NuclearStage } from '@/config/nuclear';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { atomPlaces, atomPace, atomWaits, bombFactories, buysFuel, fuelNeed, STATION, stationsOf } from '@/store/atom';
import { closeTo, TURN_H, TURNS_A_YEAR } from '@/store/dealCase';
import { playerActor } from '@/store/diplomacyStore';
import { warheadCarriers } from '@/store/nukeBlast';
import { useNuclearStore } from '@/store/nuclearStore';
import { lineOf, plantsOf, setBomb, stopped } from '@/store/plants';
import { listingsFor } from '@/store/stockTrade';
import { stockOf } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { forcesOf } from '@/sim/military';
import { stockToBuild } from '@/sim/developments';
import { build, sitesCoded } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { buildStep, nuclear, spotFor, type Act, type PathStep } from '@/store/weaponPath';

const MINE = 'RES-12';
const N = () => useNuclearStore.getState(), me = () => playerActor() ?? '';
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');

/** Uranium: under our own ground, or bought from a close friend. */
function uraniumStep(stage: number): PathStep {
  const title = 'Have uranium', none = { id: 'uranium', title, turns: 0, cost: 0 };
  if (stage > 1) return { ...none, state: 'done', says: 'The fuel is made. Each further warhead takes 5 t.' };
  const held = Math.floor(stockOf(me(), 'URANIUM')), first = stationsOf(me()).length || sitesCoded(STATION).some((s) => s.nation === me()) ? 0 : stockToBuild(STATION).URANIUM ?? 0;
  if (!buysFuel(me())) {
    if (held >= first) return { ...none, state: 'done', says: 'It lies in our own ground.' };
    const pit = sitesCoded(MINE).find((s) => s.nation === me()), at = pit ? null : spotFor(MINE), says = `It lies in our own ground. The station takes ${first} t to begin with; we hold ${held} t.`;
    if (pit) return { ...none, state: 'going', lacks: ['URANIUM'], says: `${says} Our mine in ${place(pit.pid)} ${pit.doneAt > useSimStore.getState().gameHours ? 'is going up' : 'brings it up'}.`, turns: Math.max(1, Math.ceil((pit.doneAt - useSimStore.getState().gameHours) / TURN_H)) };
    return { ...none, state: 'now', lacks: ['URANIUM'], says: at ? `${says} A mine in ${place(at.pid)} brings it up: ${money(at.cost)}, ${turnsText(at.turns)}. Or a close friend sells it.` : says, turns: at?.turns ?? 0, cost: at?.cost ?? 0,
      act: at ? { label: 'Build a uranium mine', hint: `In ${place(at.pid)}, for ${money(at.cost)}`, run: () => { const r = build(MINE, at.pid); return r.ok ? `Going up in ${place(at.pid)}.` : r.reason ?? 'Not possible'; } } : undefined };
  }
  const  use = Math.max(NUCLEAR.fuel.perTurn, fuelNeed(me())), F = NUCLEAR.fuel, enough = held >= (stage === 1 ? use * 4 : Math.max(first, F.start));
  const have = `Our ground has none. We hold ${held} t; ${stage === 1 ? `the work takes ${use} t a turn` : `it takes ${first ? `${first} t to start the station` : `${F.start} t to begin`}, then ${F.perTurn} t a turn for each station at work`}.`;
  if (enough) return { ...none, state: 'done', says: `${have} If the supply stops, the work stops.` };
  const offers = listingsFor(me(), 'URANIUM'), yes = offers.filter((l) => l.ok).slice(0, 3).map((l) => nameOf(l.seller));
  const near = yes.length ? null : offers.map((l) => ({ id: l.seller, c: closeTo(l.seller).close.regard })).sort((a, b) => b.c - a.c).slice(0, 3).map((x) => x.id);
  return { ...none, state: 'now', lacks: ['URANIUM'], friends: near ?? undefined, says: `${have} ${yes.length ? `${list(yes)} would sell it to us.` : near?.length ? `Only a close friend sells it, and none of ours has any. The nearest to it: ${list(near.map(nameOf))}.` : 'Nobody has any for sale today.'}` };
}

/** A stage of work: the fuel, the warhead, the missile. */
function workStep(id: string, title: string, n: 1 | 2 | 3, stage: number, begin: () => Pick<PathStep, 'state' | 'says' | 'act'>): PathStep {
  const p = N().programmes[me()], places = Math.max(1, atomPlaces(me(), n)), left = stage > n ? 0 : (1 - (stage === n ? p?.progress ?? 0 : 0)) * STAGES[n].years, turns = Math.ceil((left * TURNS_A_YEAR) / Math.max(0.05, stage === n && atomPace(me(), n) > 0 ? atomPace(me(), n) : places) - 1e-6);
  const base = { id, title, turns, cost: (left * N().costPerYear(me())) / places };
  if (stage > n) return { ...base, state: 'done', says: STAGES[n].about };
  if (stage < n || !p) return { ...base, ...begin() };
  const bar = p.progress;
  if (p.halted) return { ...base, bar, state: 'now', says: 'The work is halted. It goes on where it stopped.', act: { label: 'Go on', run: () => { N().setHalted(false); return 'The work goes on.'; } } };
  const waits = atomWaits(me(), n);
  if (waits) return { ...base, bar, ...(n === 3 ? begin() : { state: 'now' as const, says: waits }) };
  const at = atomPlaces(me(), n), what = n === 3 ? 'missile factor' : 'station', many = n === 3 ? `${at} ${what}ies` : `${at} ${what}s`;
  return { ...base, bar, state: 'going', says: `${at === 1 ? `One ${what}${n === 3 ? 'y' : ''} works` : `${many} work`} on it. ${at < NUCLEAR.mostPlaces ? `Up to ${NUCLEAR.mostPlaces} can, each as fast again.` : 'More would not make it faster.'}`,
    act: { label: 'Halt the work', hint: 'What is done stays done, and the spending stops. What the world has seen it keeps', run: () => { N().setHalted(true); return 'The work is halted.'; } } };
}

const later = (says: string) => ({ state: 'later' as const, says });
/** Set a missile factory to the warhead: the one that has least to do. */
function bombAct(label: string): { act?: Act; says: string } {
  const free = plantsOf(me()).filter((s) => s.code === PLANTS.MISSILE.code && !lineOf(s.id).bomb && !stopped(s)), at = free.find((s) => !lineOf(s.id).order?.n && !lineOf(s.id).study) ?? free[0];
  if (!at) return { says: 'It waits for a missile factory of ours.' };
  return { says: `The missile factory in ${place(at.pid)} can. It makes no missiles meanwhile.`, act: { label, run: () => { const r = setBomb(at.id, true); return r.ok ? `The factory in ${place(at.pid)} is on it.` : r.reason ?? 'Not possible'; } } };
}

function steps(): PathStep[] {
  const nation = me(), p = N().programmes[nation], stage = p?.stage ?? 0, seeded = !p && forcesOf(nation).warheads > 0, W = NUCLEAR.warhead;
  const carriers = warheadCarriers(nation).length, carry: PathStep = { id: 'launcher', title: 'Have something to carry it', state: carriers ? 'done' : 'now', turns: 0, cost: 0, says: carriers ? `${carriers} of ours can.` : 'We have nothing that can: a bomber, a strike aircraft, a missile launcher, a silo, or a ship or submarine with missiles.' };
  if (seeded) return [{ id: 'ready', title: 'Have nuclear weapons', state: 'done', says: `We hold ${forcesOf(nation).warheads.toLocaleString('en-US')} warheads. More would frighten nobody more.`, turns: 0, cost: 0 }, carry];
  const stations = stationsOf(nation), plants = plantsOf(nation).filter((s) => s.code === PLANTS.MISSILE.code && !stopped(s));
  const station = buildStep('station', STATION, 'Have a nuclear power station', stage > 2 ? stations[0] ?? ({} as never) : stations[0], stations.length > 1 ? `We have ${stations.length}.` : stations[0] ? `Ours stands in ${place(stations[0].pid)}.` : 'Not needed any more.');
  const factory = buildStep('factory', PLANTS.MISSILE.code, 'Have a missile factory', plants[0], plants.length > 1 ? `We have ${plants.length}.` : plants[0] ? `Ours stands in ${place(plants[0].pid)}.` : '');
  const can = N().canStart(), perTurn = N().costPerYear(nation) / TURNS_A_YEAR;
  const fuel = workStep('fuel', 'Make the fuel', 1, stage, () => can.ok
    ? { state: 'now', says: `The station can begin: about ${money(perTurn)} a turn until the weapon is ready. Spies will find it out in time, and the world answers each step it sees.`, act: { label: 'Begin the work', hint: `${money(perTurn)} a turn`, run: () => { const r = N().start(); return r.ok ? 'The work has begun.' : r.reason ?? 'Not possible'; } } }
    : later('The station turns uranium into fuel for a weapon.'));
  const warhead = workStep('warhead', 'Build the warhead', 2, stage, () => later('The same station works it out once the fuel is made. Those who see it, and like us little, put sanctions on us.'));
  const missile = workStep('missile', 'Fit it to a missile', 3, stage, () => { if (stage !== 3) return later('A missile factory does it and makes no missiles meanwhile. Its test launches are seen from far: a great power may demand that we stop.'); const b = bombAct('Put a factory on it'); return { state: 'now', ...b }; });
  const out = [uraniumStep(stage), station, fuel, warhead, factory, missile];
  if (stage < 4) { out.push(carry, { id: 'test', title: 'Test it, or keep it secret', state: 'later', free: true, says: 'Your choice when it is ready. Untested, only spies find it out. A test frightens everyone, and the world cuts its trade with us.', turns: 0, cost: 0 }); return out; }
  const on = bombFactories(nation).length, n = Math.floor(p!.warheads), each = Math.max(1, Math.round(TURNS_A_YEAR / (NUCLEAR.warheadsPerYear * Math.max(1, on)))), b = bombAct('Build more');
  out.push(carry, { id: 'more', title: 'Build more warheads', free: true, state: on ? 'going' : 'now', turns: 0, cost: 0, says: `We hold ${n}. ${on ? `The next in about ${turnsText(each)}, ${money(W.cost)} each.` : `One factory builds one in about ${turnsText(each)}. ${b.says}`} ${n < NUCLEAR.minimumDeterrent ? `With ${NUCLEAR.minimumDeterrent} nobody can hope to take them all out at once.` : 'Nobody can hope to take them all out at once.'}`, act: on ? undefined : b.act });
  out.push(p!.secret
    ? { id: 'test', title: 'Test it, or keep it secret', free: true, state: 'now', turns: 0, cost: 0, says: 'Your choice. Untested, only those whose spies find it out fear it, and they fear it less. A test frightens everyone, and almost everyone cuts their trade with us.', act: { label: 'Test it', hint: 'The whole world hears it. It cannot be taken back', run: () => { const r = N().testNow(); return r.ok ? 'The test succeeds. The whole world heard it.' : r.reason ?? 'Not possible'; } } }
    : { id: 'test', title: 'Test it', state: 'done', turns: 0, cost: 0, says: 'The whole world knows that we have it.' });
  return out;
}
nuclear.steps = steps;
nuclear.have = () => forcesOf(me()).warheads;

const SAW: Record<NuclearStage, string> = { 1: 'know that we make the fuel', 2: 'know that we build a warhead', 3: 'have seen our missile tests', 4: 'know that we have the bomb', 5: 'know that we have the bomb' };
/** What the others have found out, the furthest first; nothing while there is nothing to know. */
export function worldKnows(): { stage: NuclearStage; says: string; who: string[] }[] {
  const p = N().programmes[me()], by = new Map<NuclearStage, string[]>();
  if (!p) return [];
  for (const [k, n] of Object.entries(N().responded)) { const [obs, of] = k.split('>'); if (of === me() && n > 0) by.set(n as NuclearStage, [...(by.get(n as NuclearStage) ?? []), obs]); }
  return [...by].sort((a, b) => b[0] - a[0]).map(([stage, who]) => ({ stage, says: SAW[stage], who }));
}
