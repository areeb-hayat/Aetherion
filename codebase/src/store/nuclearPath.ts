/** The way to a nuclear weapon, step by step (docs/SPEC_DOMINATION.md 6A.1): learn to enrich, have uranium, an enrichment plant, learn the weapon, a warhead plant with an order, and something loaded; then the test, which is our choice.
 *  It fills the steps of store/weaponPath; what the world has found out stands under them. */
import { CARRY, ENRICH, STRIKE_LABEL, WARHEAD_PLANT, WARHEADS, type NuclearStage } from '@/config/nuclear';
import { PROJECTS, TECHS } from '@/config/research';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { nextStep } from '@/store/atom';
import { build, sitesCoded } from '@/store/buildings';
import { closeTo } from '@/store/dealCase';
import { playerActor } from '@/store/diplomacyStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { cannotStudy, goingOn, ground, knows, startResearch, techTree } from '@/store/research';
import { holdsGround } from '@/store/zoneHold';
import { listingsFor } from '@/store/stockTrade';
import { stockOf } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { carriersOf, enrichers, fuelOf, kindsOf, loadAll, loadedCount, orderOf, orderWarheads, warheadPlants, warheadsOf } from '@/store/warheads';
import { buildStep, nuclear, spotFor, type PathStep } from '@/store/weaponPath';

const MINE = 'RES-12', me = () => playerActor() ?? '';
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const place = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] ?? '');
const techBy = new Map(TECHS.map((t) => [t.id, t]));
const none = { turns: 0, cost: 0 };

/** Learn one of the four: known, under way, or what it asks for first with the button for that. */
function learnStep(id: string, tech: string, title: string, says: string): PathStep {
  const n = me(), x = techBy.get(tech)!, t = techTree(n).find((y) => y.id === tech)!, base = { id, title, turns: t.left, cost: 0 };
  if (knows(n, tech)) return { ...base, state: 'done', turns: 0, says };
  if (goingOn(n, tech)) return { ...base, state: 'going', bar: t.progress, says: t.waits ? `It waits for ${t.waits}.` : 'Our universities work on it.' };
  if (x.needs.some((k) => !knows(n, k))) return { ...base, state: 'later', says };
  const lacks = (PROJECTS[tech]?.demands ?? []).find((d) => d.built && d.built.reduce((k, c) => k + ground.built(n, c), 0) < d.n), code = lacks?.built?.[0], why = cannotStudy(n, tech);
  if (code) { const b = buildStep(id, code, title, undefined, ''), name = BUILDING_BY_CODE.get(code)!.name.toLowerCase(); return { ...base, state: b.state === 'going' ? 'going' : 'now', turns: t.left + b.turns, cost: b.cost, lacks: b.lacks, act: b.act, says: `It asks for ${lacks!.n > 1 ? `${lacks!.n} of these: ${name}` : `a ${name}`}. ${b.says}` }; }
  return { ...base, state: 'now', says: why ? `${why}.` : says, act: why ? undefined : { label: 'Begin the research', hint: turnsText(t.left), run: () => { const r = startResearch(tech); return r.ok ? 'Our universities have begun.' : r.reason ?? 'Not possible'; } } };
}

/** Uranium: under our own ground, or bought from a close friend. */
function uraniumStep(): PathStep {
  const base = { id: 'uranium', title: 'Have uranium', ...none }, held = Math.floor(stockOf(me(), 'URANIUM')), need = ENRICH.uranium, says = `An enrichment plant takes ${need} t a turn. We hold ${held} t.`;
  if (held >= need * 10 || ground.built(me(), MINE) > 0) return { ...base, state: 'done', says };
  if (holdsGround(me(), 'uranium')) {
    const pit = sitesCoded(MINE).find((s) => s.nation === me()); if (pit) return { ...base, state: 'going', says: `${says} Our mine goes up in ${place(pit.pid)}.` };
    const at = spotFor(MINE); return { ...base, state: 'now', lacks: ['URANIUM'], says: at ? `${says} A mine in ${place(at.pid)} brings it up: ${money(at.cost)}, ${turnsText(at.turns)}.` : says, turns: at?.turns ?? 0, cost: at?.cost ?? 0, act: at ? { label: 'Build a uranium mine', hint: `In ${place(at.pid)}`, run: () => { const r = build(MINE, at.pid); return r.ok ? `Going up in ${place(at.pid)}.` : r.reason ?? 'Not possible'; } } : undefined };
  }
  const offers = listingsFor(me(), 'URANIUM'), yes = offers.filter((l) => l.ok).slice(0, 3).map((l) => nameOf(l.seller));
  const near = yes.length ? null : offers.map((l) => ({ id: l.seller, c: closeTo(l.seller).close.regard })).sort((a, b) => b.c - a.c).slice(0, 3).map((x) => x.id);
  return { ...base, state: 'now', lacks: ['URANIUM'], friends: near ?? undefined, says: `${says} Our ground has none. ${yes.length ? `${list(yes)} would sell it to us.` : near?.length ? `Only a close friend sells it. The nearest to it: ${list(near.map(nameOf))}.` : 'Nobody sells it today.'}` };
}

function steps(): PathStep[] {
  const n = me(), enrich = enrichers(n)[0], plants = warheadPlants(n), have = warheadsOf(n), can = carriersOf(n), loaded = loadedCount(n), kinds = kindsOf(n), next = nextStep(n);
  const out: PathStep[] = [
    learnStep('learn', 'enrichment', 'Learn to enrich uranium', 'Uranium becomes fuel for a weapon. Whoever finds out will ask what it is for.'), uraniumStep(),
    buildStep('enrich', ENRICH.code, 'Have an enrichment plant', enrich, `It makes ${ENRICH.fuel} kg of weapon fuel a turn. We hold ${Math.round(fuelOf(n))} kg.`),
    learnStep('weapon', 'tacticalBomb', 'Work out a weapon', kinds.length ? `We can build: ${list(kinds.map((k) => STRIKE_LABEL[k].toLowerCase()))}.` : 'First the small one, then the atomic bomb, then the hydrogen bomb.'),
    buildStep('plant', WARHEAD_PLANT, 'Have a warhead plant', plants[0], 'It builds warheads by order.'),
  ];
  const free = plants.find((s) => !(orderOf(s.id)?.n ?? 0)), best = kinds[kinds.length - 1], w = best && WARHEADS[best], busy = plants.length > 0 && !free;
  out.push({ id: 'warhead', title: 'Build a warhead', ...none, state: have ? 'done' : busy ? 'going' : free && best ? 'now' : 'later', bar: busy ? orderOf(plants[0].id)?.part : undefined, turns: have || !w ? 0 : w.turns, cost: have || !w ? 0 : w.cost,
    says: have ? `We hold ${have}.` : busy ? 'The plant works on it.' : w ? `${STRIKE_LABEL[best]}: ${w.fuel} kg of fuel, ${money(w.cost)}, ${turnsText(w.turns)}.` : 'A small one takes 10 kg of fuel, a hydrogen bomb 60.',
    act: free && best ? { label: `Order one: ${STRIKE_LABEL[best].toLowerCase()}`, run: () => { const r = orderWarheads(free.id, best); return r.ok ? 'The plant has begun.' : r.reason ?? 'Not possible'; } } : undefined });
  out.push({ id: 'launcher', title: 'Load it', ...none, state: loaded ? 'done' : have && can.length ? 'now' : can.length ? 'later' : 'now', says: loaded ? `${loaded} of ${have} are loaded.` : can.length ? `${can.length} of ours can carry one. Only a loaded warhead can be used.` : `Only a missile silo (${CARRY.silo}), a missile submarine (${CARRY.sub}) or a bomber (${CARRY.bomber}) carries one. We have none.`,
    act: have && can.length && !loaded ? { label: 'Load what we have', run: () => `${loadAll(n)} loaded.` } : undefined });
  if (next && next !== 'enrichment' && next !== 'tacticalBomb') out.push({ ...learnStep('better', next, `Work out the ${techBy.get(next)!.name.toLowerCase()}`, techBy.get(next)!.says), free: true });
  const p = useNuclearStore.getState().programmes[n];
  if (p) out.push(have ? (p.secret ? { id: 'test', title: 'Test it, or keep it secret', free: true, state: 'now', ...none, says: 'Untested, only those whose spies find it out fear it, and they fear it less. A test frightens everyone, and almost everyone stops trading with us.', act: { label: 'Test it', run: () => { const r = useNuclearStore.getState().testNow(); return r.ok ? 'The whole world has heard it.' : r.reason ?? 'Not possible'; } } } : { id: 'test', title: 'Test it', state: 'done', ...none, says: 'The whole world knows that we have it.' })
    : { id: 'test', title: 'Test it, or keep it secret', state: 'later', free: true, ...none, says: 'Our choice when it is ready.' });
  return out;
}
nuclear.steps = steps;
nuclear.have = () => warheadsOf(me());

const SAW: Record<NuclearStage, string> = { 1: 'know that we enrich uranium', 2: 'know that we work on a weapon', 3: 'know that we build warheads', 4: 'know that we have the bomb', 5: 'know that we have the bomb' };
/** What the others have found out, the furthest first; nothing while there is nothing to know. */
export function worldKnows(): { stage: NuclearStage; says: string; who: string[] }[] {
  const { programmes, responded } = useNuclearStore.getState(), by = new Map<NuclearStage, string[]>(); if (!programmes[me()]) return [];
  for (const [k, n] of Object.entries(responded)) { const [obs, of] = k.split('>'); if (of === me() && n > 0) by.set(n as NuclearStage, [...(by.get(n as NuclearStage) ?? []), obs]); }
  return [...by].sort((a, b) => b[0] - a[0]).map(([stage, who]) => ({ stage, says: SAW[stage], who }));
}
