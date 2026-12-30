/** Other ways to a nuclear weapon (docs/SPEC_DOMINATION.md 6A.5): a close friend that knows how helps with the work or sells weapon fuel for a promise, or puts bombs of its own on our land, which only it can release. */
import { STRIKE_LABEL, type StrikeKind } from '@/config/nuclear';
import { priceOf } from '@/config/influence';
import { forcesOf, invalidateForces } from '@/sim/military';
import { pairKey, sharesAnyBloc } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { money } from '@/lib/format';
import { nextStep } from '@/store/atom';
import { closeTo } from '@/store/dealCase';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { advance, goingOn, knows, startResearch } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { addFuel, addWarheads, fuelOf, inStore, useWarheads, warheadsOf } from '@/store/warheads';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { spendTreasury } from '@/engine/engineSingleton';
import { guests, useNuclearStore } from '@/store/nuclearStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

/** regard: how close it asks us to be; pact: and bound by treaty. */
export const HELP = { work: { regard: 55, share: 0.4, cost: 400e6 }, fuel: { regard: 60, kg: 50, cost: 250e6 }, bombs: { regard: 60, n: 2, years: 0 } } as const;
export type HelpId = keyof typeof HELP;
export interface Help { id: HelpId; label: string; says: string; ok: boolean; why?: string }
const D = () => useDiplomacyStore.getState(), name = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, now = () => useSimStore.getState().gameHours;
const bound = (a: string, b: string) => sharesAnyBloc(a, b) || (D().treaties[pairKey(a, b)] ?? []).some((t) => t === 'ALLIANCE' || t === 'DEFENCE');
export const guestsOf = (n: string) => useWarheads.getState().guests[n];

/** What one country would do for us, and why not. */
export function helpFrom(them: string): Help[] {
  const me = playerActor() ?? '', c = closeTo(them).close.regard, step = nextStep(me), tied = bound(me, them), price = priceOf('demand') * 4, short = lacksInfluence(me, price), treasury = useSimStore.getState().treasury, asked = useNuclearStore.getState().asked;
  const why = (id: HelpId): string | undefined => (D().wars[pairKey(me, them)] ? 'We are at war' : c < HELP[id].regard ? `It asks for a regard of ${HELP[id].regard} (now ${Math.round(c)})` : short ?? undefined);
  const out: Help[] = [];
  if (step && knows(them, step)) { const w = asked[`work>${them}>${step}`] ? 'It has helped us with this already' : why('work') ?? (treasury < HELP.work.cost ? 'We cannot pay for it' : undefined); out.push({ id: 'work', label: 'Work with them', says: `Does ${HELP.work.share * 100}% of the next step of research. ${money(HELP.work.cost)}`, ok: !w, why: w }); }
  if (warheadsOf(them) > 0) {
    const w = asked[`fuel>${them}`] ? 'It has sold us what it could spare' : fuelOf(them) < HELP.fuel.kg ? 'It has none to spare' : why('fuel') ?? (treasury < HELP.fuel.cost ? 'We cannot pay for it' : undefined);
    out.push({ id: 'fuel', label: 'Buy weapon fuel', says: `${HELP.fuel.kg} kg, for ${money(HELP.fuel.cost)}`, ok: !w, why: w });
    const g = guestsOf(me), b = g ? (g.from === them ? 'Theirs stand here already' : `Bombs of ${name(g.from)} stand here`) : !tied ? 'Only a sworn ally does this' : !smallest(them) ? 'It has none in store' : !useUnitStore.getState().installations.some((i) => i.nation === me && i.kind === 'AIR_BASE') ? 'We have no air base for them' : why('bombs');
    out.push({ id: 'bombs', label: 'Their bombs on our land', says: `${HELP.bombs.n} of theirs. Everybody fears to attack us; only they can release them`, ok: !b, why: b });
  }
  return out;
}
const smallest = (n: string): StrikeKind | null => (['TACTICAL', 'ATOMIC'] as const).find((k) => (inStore(n)[k] ?? 0) >= HELP.bombs.n) ?? null;
/** Those worth asking, the closest first. */
export function helpers(): { id: string; regard: number; list: Help[] }[] {
  const me = playerActor() ?? '', step = nextStep(me);
  return [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n) && (warheadsOf(n) > 0 || (step && step !== 'enrichment' && knows(n, step)))).map((id) => ({ id, regard: closeTo(id).close.regard, list: helpFrom(id) })).sort((a, b) => Number(b.list.some((x) => x.ok)) - Number(a.list.some((x) => x.ok)) || b.regard - a.regard);
}
export function askHelp(them: string, id: HelpId): { ok: boolean; says: string } {
  const me = playerActor() ?? '', h = helpFrom(them).find((x) => x.id === id); if (!h?.ok) return { ok: false, says: h?.why ?? 'Not possible' };
  payInfluence(me, priceOf('demand') * 4, { why: `Nuclear help from ${name(them)}`, at: now() });
  const mark = (k: string) => useNuclearStore.setState((s) => ({ asked: { ...s.asked, [k]: true }, rev: s.rev + 1 }));
  if (id === 'work') { const step = nextStep(me)!; spendTreasury(HELP.work.cost, 'nuclear'); advance(me, step, HELP.work.share); if (!goingOn(me, step)) startResearch(step); mark(`work>${them}>${step}`); promise(them); return { ok: true, says: `${name(them)} shares its work with us. We promised never to use one on its friends.` }; }
  if (id === 'fuel') { spendTreasury(HELP.fuel.cost, 'nuclear'); addFuel(them, -HELP.fuel.kg); addFuel(me, HELP.fuel.kg); mark(`fuel>${them}`); promise(them); return { ok: true, says: `${HELP.fuel.kg} kg are on their way. We promised never to use a weapon on its friends.` }; }
  const kind = smallest(them)!; addWarheads(them, kind, -HELP.bombs.n);
  useWarheads.setState((s) => ({ guests: { ...s.guests, [me]: { from: them, n: HELP.bombs.n, since: now(), kind } }, rev: s.rev + 1 })); invalidateForces();
  return { ok: true, says: `${HELP.bombs.n} of theirs (${STRIKE_LABEL[kind].toLowerCase()}) stand at our air base.` };
}
const promise = (them: string) => useNuclearStore.setState((s) => ({ asked: { ...s.asked, [`word>${them}`]: true } }));
/** Our word to those that helped us: a weapon of ours on a friend of theirs breaks it. */
export const wordBroken = (on: string): string[] => { const me = playerActor() ?? ''; return Object.keys(useNuclearStore.getState().asked).filter((k) => k.startsWith('word>')).map((k) => k.slice(5)).filter((x) => x === on || (x !== me && (sharesAnyBloc(x, on) || bound(x, on) || D().opinionOf(x, on) >= 50))); };
export function sendHome(n = playerActor() ?? ''): void { const g = guestsOf(n); if (!g) return; addWarheads(g.from, g.kind, g.n); useWarheads.setState((s) => { const guests = { ...s.guests }; delete guests[n]; return { guests, rev: s.rev + 1 }; }); invalidateForces(); }
/** Weekly: an ally that has turned cold takes its bombs home. */
export function guestsWeek(h: number): void {
  for (const [n, g] of Object.entries(useWarheads.getState().guests)) if (!isSovereign(n) || D().opinionOf(g.from, n) < 30 || D().wars[pairKey(n, g.from)] || forcesOf(g.from, 0).budget <= 0) { sendHome(n); if (n === playerActor()) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'MILITARY', severity: 'HIGH', headline: `${name(g.from)} takes its nuclear bombs home`, detail: 'We are no longer close enough for them to stand here.' }); }
}
guests.week = guestsWeek; guests.broken = wordBroken;
