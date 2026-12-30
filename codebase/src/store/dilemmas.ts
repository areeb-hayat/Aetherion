/**
 * I2: DILEMMAS. Timed choices raised by a named minister, general or spy chief
 * (the P-021 people) with 2-4 options, plain-words trade-offs, a deadline and a
 * default that applies if the player lets it lapse. AI nations draw and decide
 * their own by the same templates (a hash of the minister's temperament). The
 * consequences land in the real systems: treasury, unrest, opinion, security,
 * reputation, people, and the chronicle. Persisted: aetherion-dilemmas v1.
 */
import { deskRoom, homePolitics } from '@/sim/homeChannel';
import { SAFE_START } from '@/config/govern';
import { earlyDays } from '@/store/aiTemper';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { META } from '@/config/meta';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { useNotificationStore } from '@/store/notificationStore';
import { usePeopleStore, holderOf } from '@/store/peopleStore';
import { useSecurity, securityView, crackdown } from '@/store/security';
import { placeHook } from '@/store/placeState';
import { refugeesOf } from '@/store/refugees';
import { pairKey } from '@/sim/diplomacy';
import { bindsToFight } from '@/config/diplomacy';
import { nextTurnMoney } from '@/store/nextTurn';
import { adjust } from '@/store/reputation';
import { addBoost, boostsOf } from '@/store/boosts';
import { nationLedger } from '@/sim/nationLedger';
import { useEconomyStore } from '@/store/economyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useTransition } from '@/store/transition';
import { useObjectives } from '@/store/objectives';
import { usePolicyStore } from '@/store/policyStore';
import { DIALS, type PolicyId } from '@/config/policy';
import { sharesBorder } from '@/store/pretexts';
import { coupView } from '@/store/coups';
import { pushUnrest } from '@/store/emblemStore';
import { liveFoodShock } from '@/sim/trade';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { getNationStat } from '@/features/menu/nationStats';
import { gameDate, money } from '@/lib/format';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { deed } from '@/store/home';
import { gainPrestige, losePrestige } from '@/store/prestige';
import { hungerNear, spendBag } from '@/store/stockpiles';
import type { SlotId } from '@/config/people';

const D = META.dilemmas;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const gdp = (n: string) => { const s = getNationStat(n); return s ? s.population * s.gdpPerCapita : 0; };

export interface Fx { /** What a province thinks of us: points of anger (below 0: they forget some). */ mood?: [number, number]; /** Two others step back from a war. */ calms?: [string, string]; /** Something that happened in one place, settled by this (store/placeEvents). */ place?: string; treasury?: number; unrest?: number; rep?: number; opinion?: [string, number][]; crack?: boolean; sack?: SlotId; boost?: [string, number, number]; dial?: [PolicyId, number][]; cb?: [string, string]; /** Points of support, of prestige; goods into a stock (below 0: out of it). */ support?: number; fame?: number; stock?: [StockId, number] }
export interface Opt { /** The chance that it goes well, where there is one. */ odds?: number; id: string; label: string; says: string; fx: (n: string, ctx: Ctx) => Fx }
export interface Ctx { other?: string; /** The place and the third country of a story. */ pid?: number; third?: string; /** What happened, where the question is about one place. */ place?: string }
interface Tpl { id: string; slot: SlotId; title: (n: string, c: Ctx) => string; body: (n: string, c: Ctx) => string; when: (n: string, h: number) => Ctx | null; options: Opt[]; default: string; ai: (temper: number) => string }
const pct = (n: string, x: number) => gdp(n) * x;
/** The books a nation is judged on: the player's own ledger (what the Nation drawer shows), the modelled one for everyone else. */
/** How far the budget is in the red, in percent of output: ours as the header says it. */
const redOf = (n: string): number => { const l = books(n); return l ? Math.max(0, -((n === playerActor() ? nextTurnMoney().total * 52 : l.balance) / l.gdp) * 100) : 0; };
const books = (n: string) => { const own = useEconomyStore.getState().ledger; return own && own.id === n ? own : nationLedger(n); };

/** `who` ordered by n's opinion of them (dir 1: worst first), each opinion read once, not once a comparison. */
function byOpinion(n: string, who: string[], dir: 1 | -1): string[] {
  const d = useDiplomacyStore.getState();
  return who.map((o) => [o, d.opinionOf(n, o)] as const)
    .sort((a, b) => dir * (a[1] - b[1]) || (a[0] < b[0] ? -1 : 1))
    .map((x) => x[0]);
}

/** Which kinds of state a template is raised for (absent: any). A state can be several kinds at once. */
export type Kind = 'rich' | 'poor' | 'fragile' | 'great';
const POOL: Record<string, Kind[]> = {
  'coup-rumour': ['fragile'], hunger: ['poor', 'fragile'], investor: ['poor', 'fragile'], 'spy-offer': ['great'], summit: ['great', 'rich'],
  scandal: ['rich', 'great'], 'aid-strings': ['rich', 'great'], 'pension-reform': ['rich'], 'harvest-fund': ['poor', 'fragile'], 'militia-offer': ['fragile'], 'ally-asks': ['great'], 'arms-smuggling': ['fragile'], 'mutiny-pay': ['fragile'],
};
/** What sort of state n is now: a rich democracy, a poor state, a fragile one, a great power. */
export function kindsOf(n: string): Kind[] {
  const l = books(n), k: Kind[] = [];
  if (!l) return k;
  if (l.gdp > 2e12) k.push('great');
  if (l.development >= 0.6 && useRegimeStore.getState().nextElection(n) != null) k.push('rich');
  if (l.development < 0.4) k.push('poor');
  if (coupView(n).pressure > 0.25) k.push('fragile');
  return k;
}
const fits = (id: string, kinds: Kind[]) => !POOL[id] || POOL[id].some((x) => kinds.includes(x));

/** Offered ahead of the rest when they apply. */
const URGENT = ['balance-budget', 'election-year', 'rival-challenge', 'rival-rally', 'ambition-dividend', 'export-boom'];
export const TEMPLATES: Tpl[] = [
  { id: 'coup-rumour', slot: 'interior', title: () => 'Whispers in the barracks', body: (n) => `Officers are meeting in secret. ${coupView(n).leader?.name ?? 'A general'} is named.`,
    when: (n) => (coupView(n).pressure > 0.35 ? {} : null), default: 'watch', ai: (t) => (t > 0.6 ? 'purge' : t > 0.3 ? 'pay' : 'watch'),
    options: [
      { id: 'purge', label: 'Purge the officer corps', says: 'Removes the plotters and scares the rest, but the army and the public resent it: unrest up, reputation down.', fx: () => ({ unrest: 3, rep: -3, sack: 'chief' }) },
      { id: 'pay', label: 'Raise army pay', says: 'Buys loyalty at a price in the budget; no political cost.', fx: (n) => ({ treasury: pct(n, 0.0015) }) },
      { id: 'watch', label: 'Watch and wait', says: 'Costs nothing now. If the plot ripens you may be warned too late.', fx: () => ({}) }] },
  { id: 'terror-cell', slot: 'intel', title: () => 'A cell is found', body: (n) => `The services have traced a terror cell in ${nm(n)} (threat ${Math.round(securityView(n).threat)}/100).`,
    when: (n) => (securityView(n).threat > 12 ? {} : null), default: 'watch', ai: (t) => (t > 0.5 ? 'raid' : 'watch'),
    options: [
      { id: 'raid', label: 'Raid it now', says: 'Cuts the group down at once. Mass arrests stir resentment in a free society.', fx: () => ({ crack: true, unrest: 1 }) },
      { id: 'watch', label: 'Keep watching', says: 'Learn more and catch the network, but an attack may land first.', fx: () => ({}) }] },
  { id: 'spy-offer', slot: 'spyChief', title: () => 'An operation is on offer', body: (_n, c) => `Our spy chief can hurt ${nm(c.other!)}: a quiet operation to sow unrest there.`,
    when: (n) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.find((o) => o !== n && d.opinionOf(n, o) < -35); return x ? { other: x } : null; }, default: 'decline', ai: (t) => (t > 0.5 ? 'go' : 'decline'),
    options: [
      { id: 'go', label: 'Authorise it', says: 'Hurts them and costs money. If it is traced, relations sour badly.', fx: (n, c) => ({ treasury: pct(n, 0.0004), opinion: [[c.other!, -8]], rep: -1 }) },
      { id: 'decline', label: 'Decline', says: 'No risk, no gain.', fx: () => ({}) }] },
  { id: 'refugees', slot: 'interior', title: () => 'Refugees at the border', body: (n) => `${Math.round(refugeesOf(n).hosted / 1000)}k people sheltering here are asking for more room.`,
    when: (n) => (refugeesOf(n).hosted > 100_000 ? {} : null), default: 'wait', ai: (t) => (t > 0.55 ? 'close' : 'open'),
    options: [
      { id: 'open', label: 'Keep the border open', says: 'The world sees us as humane. Camps strain the budget and local patience.', fx: (n) => ({ treasury: pct(n, 0.0003), unrest: 1, rep: 3 }) },
      { id: 'close', label: 'Close the border', says: 'Saves money and calms the locals; the world calls it cruel.', fx: () => ({ rep: -4 }) },
      { id: 'wait', label: 'Leave it as it is', says: 'It costs nothing. The camps fill up, and people on both sides grow angry.', fx: () => ({ unrest: 1.5 }) }] },
  { id: 'hunger', slot: 'finance', title: () => 'Bread is short', body: (n) => `Food imports are down ${Math.round(liveFoodShock(n) * 100)}%. The finance minister wants a plan.`,
    when: (n) => (liveFoodShock(n) > 0.04 && hungerNear(n) ? {} : null), default: 'ration', ai: (t) => (t > 0.5 ? 'ration' : 'subsidy'),
    options: [
      { id: 'subsidy', label: 'Subsidise imports', says: 'Keeps bellies full at a heavy price.', fx: (n) => ({ treasury: pct(n, 0.0012) }) },
      { id: 'ration', label: 'Ration food', says: 'Cheap, and angry queues build.', fx: () => ({ unrest: 2 }) }] },
  { id: 'scandal', slot: 'foreign', title: () => 'A minister is caught out', body: (n) => `${holderOf(n, 'foreign').name} is accused of taking bribes.`,
    when: (n, h) => (unit(n, Math.floor(h / 720), 'scandal') < 0.4 ? {} : null), default: 'shield', ai: (t) => (t > 0.5 ? 'sack' : 'shield'),
    options: [
      { id: 'sack', label: 'Dismiss them', says: 'Clean hands; a replacement takes time to settle in.', fx: () => ({ sack: 'foreign', rep: 1 }) },
      { id: 'shield', label: 'Shield them', says: 'Loyalty rewarded; the press and the street smell a cover-up.', fx: () => ({ unrest: 1.5, rep: -2 }) }] },
  { id: 'aid-strings', slot: 'foreign', title: () => 'Aid with strings', body: (_n, c) => `${nm(c.other!)} offers money, and wants us to lean its way.`,
    when: (n) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.find((o) => o !== n && d.opinionOf(n, o) > 25); return x ? { other: x } : null; }, default: 'refuse', ai: (t) => (t > 0.4 ? 'accept' : 'refuse'),
    options: [
      { id: 'accept', label: 'Accept', says: 'A windfall now and a patron who expects favours; rivals take note.', fx: (n, c) => ({ treasury: -pct(n, 0.0015), opinion: [[c.other!, 6]], rep: -1 }) },
      { id: 'refuse', label: 'Refuse politely', says: 'Independence kept; the donor is cooler.', fx: (_n, c) => ({ opinion: [[c.other!, -2]], rep: 1 }) }] },
  { id: 'border-incident', slot: 'defence', title: () => 'Shots on the frontier', body: (_n, c) => `A patrol clash on the ${nm(c.other!)} border: soldiers dead on both sides and each side blames the other.`,
    when: (n, h) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.filter((o) => o !== n && !d.wars[pairKey(n, o)] && !bindsToFight(d.pairMods(n, o).treaties) && (n === playerActor() || d.opinionOf(n, o) > -60) && sharesBorder(n, o));
      const ranked = byOpinion(n, x, 1); return ranked.length ? { other: ranked[Math.floor(unit(n, Math.floor(h / 336), 'bi') * Math.min(3, ranked.length))] } : null; }, default: 'protest', ai: (t) => (t > 0.6 ? 'answer' : 'protest'),
    options: [
      { id: 'answer', label: 'Answer in kind', says: 'Shows strength and gives us grounds for war against them; relations sink and the border hardens.', fx: (_n, c) => ({ opinion: [[c.other!, -10]], unrest: -1, cb: [c.other!, 'a frontier clash they began'] }) },
      { id: 'protest', label: 'Protest and investigate', says: 'Calm and cheap. The incident is forgotten; hawks at home grumble.', fx: (_n, c) => ({ opinion: [[c.other!, -2]], unrest: 0.5, rep: 1 }) },
      { id: 'talks', label: 'Offer border talks', says: 'Costs a little and warms relations, but the army thinks us soft.', fx: (n, c) => ({ treasury: pct(n, 0.0002), opinion: [[c.other!, 5]], rep: 2 }) }] },
  { id: 'balance-budget', slot: 'finance', title: (n) => (redOf(n) >= 0.05 ? 'The treasury is bleeding' : 'Debt eats our budget'), body: (n) => { const l = books(n), red = redOf(n); return l ? `Debt service takes ${Math.round((l.spending.debtInterest / l.revenue.total) * 100)}% of revenue${red >= 0.05 ? ` and the budget runs ${red.toFixed(1)}% of output in the red` : ''}. ${holderOf(n, 'finance').name} wants a plan before the markets decide for us.` : ''; },
    when: (n) => { const l = books(n); return l && l.balance < 0 && l.spending.debtInterest > D.balanceShare * l.revenue.total ? {} : null; }, default: 'tax', ai: (t) => (t > 0.5 ? 'cut' : 'tax'),
    options: [
      { id: 'tax', label: 'Raise taxes', says: 'Taxation up a notch: revenue rises about two points of output. Business and the workers grumble.', fx: () => ({ dial: [['TAX', 1]], unrest: 1 }) },
      { id: 'cut', label: 'Cut welfare', says: 'Welfare down a notch: the bill falls about two and a half points of output. The poor and the unions will not forget it.', fx: () => ({ dial: [['SUBSIDIES', -1]], unrest: 2 }) },
      { id: 'both', label: 'Both, and close the gap', says: 'Taxes up and welfare down a notch each: the books balance for most states. The street is angry for a season.', fx: () => ({ dial: [['TAX', 1], ['SUBSIDIES', -1]], unrest: 3 }) },
      { id: 'imf', label: 'Take an IMF programme', says: 'A credit line of 1% of output now, on conditions: growth a point lower for two years, and our standing abroad suffers.', fx: (n) => ({ treasury: -pct(n, 0.01), boost: ['IMF conditions', -0.01, 2], rep: -2, unrest: 1.5 }) }] },
  { id: 'election-year', slot: 'interior', title: () => 'The vote is coming', body: (n) => `The vote in ${nm(n)} is less than a year away. ${holderOf(n, 'interior').name} says the voters will judge the term on their wages.`,
    when: (n, h) => { const next = useRegimeStore.getState().nextElection(n); return next != null && next - h < 240 * 24 && next - h > 30 * 24 && !boostsOf(n, h).some((b) => b.running && b.label === 'Pre-election spending') ? {} : null; }, default: 'stand', ai: (t) => (t > 0.5 ? 'spend' : 'stand'),
    options: [
      { id: 'spend', label: 'Spend on the voters', says: 'Spend 0.2% of output on wages, roads and handouts: growth 1.5 points a year higher for a year, which the voters see at the polls.', fx: (n) => ({ treasury: pct(n, 0.002), boost: ['Pre-election spending', 0.015, 1] }) },
      { id: 'giveaway', label: 'A giveaway budget', says: 'Welfare up a notch: labourers and farmers calmer, the books worse.', fx: () => ({ dial: [['SUBSIDIES', 1]] }) },
      { id: 'stand', label: 'Stand on the record', says: 'No cost. The result rests on how the term went.', fx: () => ({}) }] },
  { id: 'pension-reform', slot: 'finance', title: () => 'The pension fund is running dry', body: (n) => `${holderOf(n, 'finance').name} warns that the old-age bill outgrows contributions in ${nm(n)}.`,
    when: (n, h) => (unit(n, Math.floor(h / 336), 'pens') < 0.5 ? {} : null), default: 'delay', ai: (t) => (t > 0.5 ? 'reform' : 'delay'),
    options: [
      { id: 'reform', label: 'Raise the retirement age', says: 'Unpopular now, sound later: growth 0.4 points a year higher for three years; the unions march.', fx: () => ({ unrest: 2, boost: ['Pension reform', 0.004, 3] }) },
      { id: 'top-up', label: 'Top it up from the budget', says: 'Spend 0.2% of output; the pensioners are calm.', fx: (n) => ({ treasury: pct(n, 0.002), unrest: -1 }) },
      { id: 'delay', label: 'Appoint a commission', says: 'Buys two years and decides nothing.', fx: () => ({}) }] },
  { id: 'harvest-fund', slot: 'finance', title: () => 'Farmers ask for credit', body: (n) => `The farm belt of ${nm(n)} is short of seed and loans before the season.`,
    when: (n, h) => (unit(n, Math.floor(h / 336), 'farm') < 0.5 ? {} : null), default: 'wait', ai: (t) => (t > 0.5 ? 'wait' : 'seed'),
    options: [
      { id: 'seed', label: 'Open a farm credit line', says: 'Spend 0.1% of output: growth 0.4 points a year higher for two years.', fx: (n) => ({ treasury: pct(n, 0.001), boost: ['Farm credit', 0.004, 2] }) },
      { id: 'cheap-grain', label: 'Cap grain prices', says: 'Spend 0.05%; the towns are calmer, the farmers sulk.', fx: (n) => ({ treasury: pct(n, 0.0005), unrest: -0.5 }) },
      { id: 'wait', label: 'Leave it to the banks', says: 'Free, and some farms fail.', fx: () => ({ unrest: 0.5 }) }] },
  { id: 'militia-offer', slot: 'defence', title: () => 'A militia offers its guns', body: (n) => `An armed band in the provinces of ${nm(n)} offers loyalty for pay and a free hand.`,
    when: (n) => (coupView(n).pressure > 0.15 ? {} : null), default: 'ignore', ai: (t) => (t > 0.5 ? 'disarm' : 'enlist'),
    options: [
      { id: 'enlist', label: 'Put them on the payroll', says: 'Spend 0.05% of output; the region quietens and the world frowns.', fx: (n) => ({ treasury: pct(n, 0.0005), unrest: -1, rep: -1 }) },
      { id: 'disarm', label: 'Order them to disarm', says: 'Shows who rules; some refuse and the anger spreads.', fx: () => ({ crack: true, unrest: 2 }) },
      { id: 'ignore', label: 'Look away', says: 'No cost now.', fx: () => ({}) }] },
  { id: 'ally-asks', slot: 'foreign', title: () => 'An ally asks for troops', body: (_n, c) => `${nm(c.other!)} asks us to show the flag beside them.`,
    when: (n) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.filter((o) => o !== n && d.opinionOf(n, o) > 20).sort((a, b) => d.opinionOf(n, b) - d.opinionOf(n, a) || (a < b ? -1 : 1))[0]; return x ? { other: x } : null; }, default: 'refuse', ai: (t) => (t > 0.5 ? 'refuse' : 'advisers'),
    options: [
      { id: 'send', label: 'Send a brigade', says: 'Spend 0.1% of output; they remember it for years.', fx: (n, c) => ({ treasury: pct(n, 0.001), opinion: [[c.other!, 10]], rep: 1 }) },
      { id: 'advisers', label: 'Send advisers', says: 'Cheap and quiet; a little goodwill.', fx: (n, c) => ({ treasury: pct(n, 0.0002), opinion: [[c.other!, 4]] }) },
      { id: 'refuse', label: 'Decline', says: 'No cost; they take note.', fx: (_n, c) => ({ opinion: [[c.other!, -6]] }) }] },
  { id: 'rival-challenge', slot: 'interior', title: () => 'The rival takes the stage', body: (n) => `${holderOf(n, 'opp1').name}, leader of the opposition, is drawing crowds against the new government in ${nm(n)}.`,
    when: (n, h) => { const t = useTransition.getState().list.find((x) => x.nation === n); const next = useRegimeStore.getState().nextElection(n); return t && h - t.at < 400 * 24 && next != null && next > h && !boostsOf(n, h).some((b) => b.label === 'Campaign') ? {} : null; }, default: 'ignore', ai: (t) => (t > 0.5 ? 'smear' : 'debate'),
    options: [
      { id: 'debate', label: 'Challenge them to a debate', says: 'Spend 0.05% of output on the campaign: growth the voters feel 1 point higher for a year.', fx: (n) => ({ treasury: pct(n, 0.0005), boost: ['Campaign', 0.01, 1] }) },
      { id: 'smear', label: 'Dig up their past', says: 'Cheap and effective a little; the press calls it dirty. Growth the voters feel half a point higher for a year, reputation down.', fx: () => ({ boost: ['Campaign', 0.005, 1], rep: -2 }) },
      { id: 'ignore', label: 'Rise above it', says: 'No cost, but the rival owns the headlines: growth the voters feel half a point lower for a year.', fx: () => ({ boost: ['Rival momentum', -0.005, 1] }) }] },
  { id: 'ambition-dividend', slot: 'finance', title: () => 'An ambition is met: what to do with the win', body: (n) => `${holderOf(n, 'finance').name} says the goal we set for ${nm(n)} is reached and asks how to spend the credit.`,
    when: (n, h) => (useObjectives.getState().list.some((a) => a.nation === n && a.state === 'done' && (a.ended ?? 0) > h - 45 * 24) ? {} : null), default: 'bank',
    ai: () => 'bank',
    options: [
      { id: 'invest', label: 'Invest it', says: 'Spend 0.1% of output on works: growth 0.6 points a year higher for two years.', fx: (n) => ({ treasury: pct(n, 0.001), boost: ['Ambition dividend', 0.006, 2] }) },
      { id: 'tax-cut', label: 'Give it back in tax', says: 'Taxation down a notch: the voters feel it at once, the books a little worse.', fx: () => ({ dial: [['TAX', -1]], rep: 1 }) },
      { id: 'bank', label: 'Bank it', says: 'Add to the reserves: 0.1% of output to the treasury.', fx: (n) => ({ treasury: -pct(n, 0.001) }) }] },
  { id: 'rival-rally', slot: 'interior', title: () => 'The rival calls a rally', body: (n) => `${holderOf(n, 'opp1').name} has called a mass rally in the capital of ${nm(n)}.`,
    when: (n, h) => { const t = useTransition.getState().list.find((x) => x.nation === n); const next = useRegimeStore.getState().nextElection(n); return t && h - t.at > 90 * 24 && h - t.at < 500 * 24 && next != null && next > h && !boostsOf(n, h).some((b) => b.running && (b.label === 'Rally' || b.label === 'Rival momentum')) ? {} : null; }, default: 'ignore', ai: (t) => (t > 0.5 ? 'ban' : 'counter'),
    options: [
      { id: 'counter', label: 'Hold a bigger rally', says: 'Spend 0.1% of output: growth the voters feel 1 point higher for a year.', fx: (n) => ({ treasury: pct(n, 0.001), boost: ['Rally', 0.01, 1] }) },
      { id: 'ban', label: 'Ban the march', says: 'Free, and the streets go quiet; reputation down and the anger goes underground.', fx: () => ({ rep: -3, unrest: 2 }) },
      { id: 'ignore', label: 'Let it happen', says: 'No cost; the rival gains: growth the voters feel 0.8 points lower for a year.', fx: () => ({ boost: ['Rival momentum', -0.008, 1] }) }] },
  { id: 'arms-smuggling', slot: 'defence', title: () => 'Guns are crossing the border', body: (n) => `Smugglers are moving rifles through the hills of ${nm(n)} to whoever pays.`,
    when: (n, h) => (unit(n, Math.floor(h / 336), 'arms') < 0.5 ? {} : null), default: 'ignore', ai: (t) => (t > 0.5 ? 'crack' : 'tax'),
    options: [
      { id: 'crack', label: 'Send in the army', says: 'Seizes the guns and scares the border villages; unrest up.', fx: () => ({ crack: true, unrest: 1.5 }) },
      { id: 'tax', label: 'Take a cut', says: 'Officials get paid and look away: the treasury gains 0.05% of output, reputation down.', fx: (n) => ({ treasury: -pct(n, 0.0005), rep: -2 }) },
      { id: 'ignore', label: 'Look away', says: 'No cost; the guns reach the militias.', fx: () => ({ unrest: 1 }) }] },
  { id: 'mutiny-pay', slot: 'defence', title: () => 'The barracks want their pay', body: (n) => `Soldiers in ${nm(n)} have gone unpaid for many turns and are talking.`,
    when: (n) => (coupView(n).pressure > 0.1 ? {} : null), default: 'promise', ai: (t) => (t > 0.5 ? 'courts' : 'pay'),
    options: [
      { id: 'pay', label: 'Pay the arrears', says: 'Spend 0.1% of output; the officers stand down.', fx: (n) => ({ treasury: pct(n, 0.001) }) },
      { id: 'promise', label: 'Promise it in a few turns', says: 'Free for now; the promise will be remembered.', fx: () => ({ unrest: 1 }) },
      { id: 'courts', label: 'Court-martial the ringleaders', says: 'Quick and frightening; the army resents it.', fx: () => ({ unrest: 2, rep: -2, sack: 'general1' }) }] },
  { id: 'export-boom', slot: 'finance', title: () => 'Our exports are in demand', body: (n) => `Buyers abroad are bidding up what ${nm(n)} sells. Finance wants to back an export drive before the window closes.`,
    when: (n, h) => (unit(n, Math.floor(h / 336), 'boom') < 0.6 && !boostsOf(n, h).some((b) => b.running && /^Export/.test(b.label)) ? {} : null), default: 'sit', ai: (t) => (t > 0.5 ? 'modest' : 'drive'),
    options: [
      { id: 'drive', label: 'Back an export drive', says: 'Spend 0.5% of a year\'s output on ports, credit and trade missions: growth runs 2.5 points a year higher for two years. The economy runs hot; a bubble may follow.', fx: (n) => ({ treasury: pct(n, 0.005), boost: ['Export boom', 0.025, 2] }) },
      { id: 'modest', label: 'A modest push', says: 'Spend 0.1%: growth 0.8 points a year higher for two years. Safe.', fx: (n) => ({ treasury: pct(n, 0.001), boost: ['Export push', 0.008, 2] }) },
      { id: 'sit', label: 'Let the market work', says: 'No cost, no gain.', fx: () => ({}) }] },
  { id: 'bubble', slot: 'finance', title: () => 'The markets look frothy', body: (n) => `Credit is growing faster than output in ${nm(n)}. Central bankers warn of a bubble.`,
    when: (n, h) => (boostsOf(n, h).some((b) => b.label === 'Export boom' && h - b.from > 24 * 300 && h - b.from < 24 * 900 && !boostsOf(n, h).some((x) => (x.label === 'Bubble' || x.label === 'Credit tightening') && x.from > b.from)) ? {} : null), default: 'ride', ai: (t) => (t > 0.5 ? 'cool' : 'ride'),
    options: [
      { id: 'cool', label: 'Cool the market', says: 'Raise reserves and tighten credit: growth 1 point a year lower for a year, but the crash is averted.', fx: () => ({ boost: ['Credit tightening', -0.01, 1], rep: 1 }) },
      { id: 'ride', label: 'Ride it', says: 'Growth 1.5 points a year higher for a year. Then it bursts, and the state will have to pick up the pieces.', fx: () => ({ boost: ['Bubble', 0.015, 1], rep: 0 }) }] },
  { id: 'crash', slot: 'finance', title: () => 'The bubble has burst', body: (n) => `Asset prices have collapsed in ${nm(n)}. Banks are failing and firms are laying off. Finance asks what the state will do.`,
    when: (n, h) => (boostsOf(n, h).some((b) => b.label === 'Bubble' && h - b.from > 24 * 330 && !boostsOf(n, h).some((x) => x.label === 'Crash' && x.from > b.from)) ? {} : null), default: 'austerity', ai: (t) => (t > 0.55 ? 'austerity' : 'bailout'),
    options: [
      { id: 'bailout', label: 'Bail out the banks', says: 'Spend 1.5% of a year\'s output: growth 2 points a year lower for a year, then it recovers. Voters resent the banks being saved.', fx: (n) => ({ treasury: pct(n, 0.015), boost: ['Crash', -0.02, 1], unrest: 1.5, rep: -1 }) },
      { id: 'austerity', label: 'Let them fail, cut spending', says: 'No bailout cost: growth 4 points a year lower for two years and a lot of anger in the street.', fx: () => ({ boost: ['Crash', -0.04, 2], unrest: 4 }) },
      { id: 'imf', label: 'Call in the IMF', says: 'Credit lines and conditions: growth 2.5 points lower for a year; our standing abroad suffers.', fx: () => ({ boost: ['Crash', -0.025, 1], rep: -3, unrest: 2 }) }] },
  { id: 'protest', slot: 'interior', title: () => 'Crowds in the capital', body: (n) => `Tens of thousands march in ${nm(n)} over prices and jobs. The interior minister wants orders.`,
    when: (n, h) => (unit(n, Math.floor(h / 336), 'prot') < 0.45 ? {} : null), default: 'wait', ai: (t) => (t > 0.5 ? 'crush' : 'listen'),
    options: [
      { id: 'listen', label: 'Meet them halfway', says: 'Spend 0.1% of output on wages and price relief; the marches fade and goodwill returns.', fx: (n) => ({ treasury: pct(n, 0.001), unrest: -1.5, rep: 1 }) },
      { id: 'crush', label: 'Clear the streets', says: 'Cheap and quick; the anger goes underground and the world is watching.', fx: () => ({ unrest: 2.5, rep: -3, crack: true }) },
      { id: 'wait', label: 'Let them march', says: 'It costs nothing. They go home in the end, angrier than they came.', fx: () => ({ unrest: 1.5, support: -1 }) }] },
  // these three have an address: store/placeEvents raises them when they happen, never the fortnight's draw
  { id: 'disaster', slot: 'interior', title: () => 'A flood', body: () => '', when: () => null, default: 'leave', ai: () => 'relief',
    options: [
      { id: 'relief', label: 'Send help', says: 'Money, boats and engineers: most of what was lost comes back, and people do not forget who came.', fx: (_n, c) => ({ treasury: placeHook.cost(c.place), place: c.place, support: 1 }) },
      { id: 'leave', label: 'Leave it to the province', says: 'It costs nothing. They rebuild alone, over years, and they are angry.', fx: () => ({ support: -1 }) } ] },
  { id: 'dock-strike', slot: 'interior', title: () => 'A port stands still', body: () => '', when: () => null, default: 'leave', ai: () => 'pay',
    options: [
      { id: 'pay', label: 'Pay what they ask', says: 'The cranes move again tomorrow.', fx: (_n, c) => ({ treasury: placeHook.cost(c.place), place: c.place }) },
      { id: 'leave', label: 'Wait them out', says: 'It costs nothing now. The province makes less every turn, for eight turns at most, and stays bitter.', fx: () => ({}) } ] },
  { id: 'city-fair', slot: 'interior', title: () => 'A great fair', body: () => '', when: () => null, default: 'leave', ai: () => 'great',
    options: [
      { id: 'great', label: 'Make it a great one', says: 'New halls, guests from every country: it leaves the city richer for years, and our name with it.', fx: (_n, c) => ({ treasury: placeHook.cost(c.place), place: c.place, fame: 1 }) },
      { id: 'leave', label: 'Let it be what it is', says: 'A good month for the city, and no bill.', fx: () => ({}) } ] },
  { id: 'investor', slot: 'finance', title: () => 'A foreign firm wants to build here', body: (n, c) => `${c.other ? nm(c.other) : 'A foreign'} conglomerate offers to build a plant in ${nm(n)} if the state gives it tax breaks and land.`,
    when: (n, h) => { const x = byOpinion(n, ACTING_POWERS.filter((o) => o !== n), -1)[Math.floor(unit(n, Math.floor(h / 336), 'inv') * 5)]; return x && unit(n, Math.floor(h / 336), 'invs') < 0.5 && boostsOf(n, h).filter((b) => b.label === 'Foreign plant' && b.running).length < 2 ? { other: x } : null; }, default: 'accept', ai: (t) => (t > 0.5 ? 'refuse' : 'accept'),
    options: [
      { id: 'accept', label: 'Welcome them', says: 'A plant and jobs: growth 0.6 points a year higher for three years. They keep a lot of the profit and the donor nation grows closer.', fx: (_n, c) => ({ boost: ['Foreign plant', 0.006, 3], opinion: [[c.other!, 5]] }) },
      { id: 'refuse', label: 'Refuse the terms', says: 'Keep control of the land and our economy; the investor goes elsewhere.', fx: (_n, c) => ({ opinion: [[c.other!, -2]] }) }] },
  { id: 'summit', slot: 'foreign', title: () => 'Invited to a summit', body: (_n, c) => `${nm(c.other!)} is hosting a summit of neighbours and invites us to the table.`,
    when: (n, h) => { const d = useDiplomacyStore.getState(); const x = ACTING_POWERS.filter((o) => o !== n && d.opinionOf(n, o) > -20).sort()[Math.floor(unit(n, Math.floor(h / 336), 'sum') * 8)]; return x ? { other: x } : null; }, default: 'decline', ai: () => 'attend',
    options: [
      { id: 'attend', label: 'Attend', says: 'Costs a little; the host and its friends warm to us.', fx: (n, c) => ({ treasury: pct(n, 0.0002), opinion: [[c.other!, 6]], rep: 1 }) },
      { id: 'decline', label: 'Stay home', says: 'Saves the trip. The host takes note.', fx: (_n, c) => ({ opinion: [[c.other!, -3]] }) }] },
];

export interface Dilemma { id: string; tpl: string; nation: string; slot: SlotId; raisedBy: string; raisedByRole: string; title: string; body: string; options: { id: string; label: string; says: string }[]; at: number; deadline: number; default: string; ctx: Ctx; state: 'open' | 'decided'; chosen?: string; byDefault?: boolean; result?: string }
interface State { list: Dilemma[]; seq: number; lastMonth: number; tick: (h: number) => void; reset: () => void }

/** The stories (store/stories) ask their questions here; they say what their answers are and hear which was given. */
interface Asker { options: (tpl: string) => Opt[] | null; answered: (d: Dilemma, option: string, h: number) => void }
/** Others that ask by a name of their own (store/nuclearLetters). */
const askers: Asker[] = [];
export const addAsker = (a: Asker): void => { askers.push(a); };
let stories: { options: (tpl: string) => Opt[] | null; answered: (d: Dilemma, option: string, h: number) => void; /** One runs already: the ministers keep their small questions. */ running: () => boolean } = { options: () => null, answered: () => {}, running: () => false };
export const setStories = (s: typeof stories): void => { stories = s; };
/** The answers to a question, whoever asks it. */
export const optionsOf = (tpl: string): readonly Opt[] => stories.options(tpl) ?? askers.reduce<Opt[] | null>((o, a) => o ?? a.options(tpl), null) ?? TEMPLATES.find((t) => t.id === tpl)?.options ?? [];
/** Put a question to the player that is not one of the templates. */
export function raise(q: Pick<Dilemma, 'tpl' | 'nation' | 'slot' | 'title' | 'body' | 'options' | 'default' | 'ctx'>, h: number): void {
  const who = holderOf(q.nation, q.slot), s = useDilemmas.getState(), d: Dilemma = { ...q, id: `D${s.seq + 1}`, raisedBy: who.name, raisedByRole: who.role.label, at: h, deadline: h + D.deadlineDays * 24, state: 'open' };
  useDilemmas.setState({ list: [...s.list, d], seq: s.seq + 1 });
  dilemmaNotice(d);
}

/** The same remedy does less each time it is taken again. */
export const worn = (n: string, label: string): number => Math.max(D.wornLeast, D.worn ** boostsOf(n, useSimStore.getState().gameHours).filter((b) => b.label === label).length);
/** What an answer does now. */
export function fxOf(o: Opt, n: string, ctx: Ctx): Fx {
  const fx = o.fx(n, ctx), b = fx.boost, k = b && b[0] && b[1] > 0 ? worn(n, b[0]) : 1;
  return b && k < 1 ? { ...fx, boost: [b[0], Math.round(b[1] * k * 1e4) / 1e4, b[2]] } : fx;
}
function apply(n: string, o: Opt, ctx: Ctx, h: number, title = ''): string { return applyFx(n, fxOf(o, n, ctx), h, title, o.label); }
/** Let effects happen, and say in words what they were. */
export function applyFx(n: string, fx: Fx, h: number, title = '', label = title): string {
  const me = playerActor(), parts: string[] = [];
  if (fx.treasury && n === me) { spendTreasury(fx.treasury, 'home'); parts.push(`${fx.treasury > 0 ? 'Paid' : 'Received'} ${money(Math.abs(fx.treasury))}`); }
  if (fx.place) placeHook.settle(fx.place, n);
  if (fx.unrest) { pushUnrest(n, fx.unrest); parts.push(fx.unrest > 0 ? 'Unrest rose' : 'Unrest fell'); }
  if (fx.support && n === me) { deed(fx.support, title || label); parts.push(`Support ${fx.support > 0 ? '+' : '−'}${Math.abs(fx.support)}`); }
  if (fx.fame && n === me) { if (fx.fame > 0) gainPrestige(fx.fame, title || label); else losePrestige(-fx.fame, title || label); parts.push(`Standing ${fx.fame > 0 ? '+' : '−'}${Math.abs(fx.fame)}`); }
  if (fx.mood) { usePoliticsStore.getState().addResentment(...fx.mood); parts.push(`${useWorldStore.getState().provinces.get(fx.mood[0])?.name ?? 'The place'} ${fx.mood[1] < 0 ? 'thinks better of us' : 'will remember it'}`); }
  if (fx.stock) { spendBag(n, { [fx.stock[0]]: -fx.stock[1] }, 'A decision at home'); parts.push(`${fx.stock[1] > 0 ? 'More' : 'Less'} ${STOCKS[fx.stock[0]].label.toLowerCase()} in store`); }
  if (fx.rep) { adjust(n, null, fx.rep, title ? `${title.replace(/[.?!]+$/, '')}: chose to ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label, h); parts.push(`Reputation ${fx.rep > 0 ? '+' : ''}${fx.rep}`); }
  // (a quarrel inside a war or a peace table is the war's business, not a minister's decision)
  for (const [x, dl] of (fx.opinion ?? []).filter(([x]) => !useDiplomacyStore.getState().wars[pairKey(n, x)] && !useDiplomacyStore.getState().peace[pairKey(n, x)])) { useDiplomacyStore.getState().applyDelta(x, n, dl); parts.push(`${nm(x)} ${dl > 0 ? 'warmer' : 'colder'}`); }
  if (fx.crack) { const g = useSecurity.getState().groups.find((x) => x.nation === n && !x.crushed); if (g) { if (n === me) crackdown(g.id); else useSecurity.setState((s) => ({ groups: s.groups.map((x) => (x.id === g.id ? { ...x, strength: Math.max(0, x.strength - 25) } : x)) })); parts.push(`${g.name} hit hard`); } }
  if (fx.boost) { addBoost(n, fx.boost[0], fx.boost[1], fx.boost[2], h); parts.push(`${fx.boost[1] > 0 ? 'Growth up' : 'Growth down'} ${Math.abs(fx.boost[1] * 100).toFixed(1)} points a year for ${fx.boost[2]} ${fx.boost[2] === 1 ? 'year' : 'years'}`); }
  if (fx.dial) for (const [dl, by] of fx.dial) { const pol = usePolicyStore.getState(); if (pol.apply(n, dl, pol.levelsOf(n)[dl] + by, h, title || 'a decision', true)) parts.push(`${DIALS[dl].label} ${by > 0 ? 'up' : 'down'} a notch`); }
  if (fx.cb) { useDiplomacyStore.getState().addCasusBelli(n, fx.cb[0], fx.cb[1]); parts.push(`Grounds for war against ${nm(fx.cb[0])}`); }
  if (fx.sack) { usePeopleStore.getState().vacate(n, fx.sack, 'dismissed', h); parts.push('Official dismissed'); }
  return parts.join('; ') || 'Nothing changed';
}

export const useDilemmas = create<State>()(
  persist(
    (set, get) => ({
      list: [], seq: 0, lastMonth: 0,
      reset: () => set({ list: [], seq: 0, lastMonth: 0 }),
      tick: (h) => {
        // Every fortnight (play test: a quiet month had two or three events, none of them for the player).
        const now = Math.floor(h / 336);
        const me = playerActor();
        let list = [...get().list]; let seq = get().seq;
        const lapsed: Dilemma[] = [];
        // lapse: the default applies
        list = list.map((d) => {
          if (d.state !== 'open' || h < d.deadline) return d;
          const o = optionsOf(d.tpl).find((x) => x.id === d.default);
          if (o) lapsed.push(d);
          return { ...d, state: 'decided', chosen: d.default, byDefault: true, result: o ? apply(d.nation, o, d.ctx, h, d.title) : '' };
        });
        if (now > get().lastMonth) {
          for (const n of [...new Set([...ACTING_POWERS, ...(me ? [me] : [])])].sort()) {
            const busy = n === me && stories.running(); // while a story runs the ministers keep their small questions, but not those about money
            if (n === me && list.filter((d) => d.state === 'open' && d.nation === me).length >= Math.min(D.maxOpen, deskRoom() - homePolitics().asking())) continue;
            if (unit(n, now, 'dilemma') > D.monthlyChance * (n === me ? (earlyDays() ? SAFE_START.questions : 1) : 0.15)) continue;
            // The player is offered the first template, from a hashed starting point, whose conditions hold: a fortnight with a chance of a decision always has one.
            const start = Math.floor(unit(n, now, 'tpl') * TEMPLATES.length);
            let tpl = TEMPLATES[start]; let ctx: Ctx | null = null;
            // What matters to the player's economy comes first; nothing is offered twice inside D.repeatDays.
            const kinds = kindsOf(n);
            const rot = TEMPLATES.map((_, i) => (start + i) % TEMPLATES.length).filter((i) => fits(TEMPLATES[i].id, kinds));
            // half the time this kind of state's own questions go first
            const own = rot.filter((i) => POOL[TEMPLATES[i].id]), rest = rot.filter((i) => !POOL[TEMPLATES[i].id]);
            const order = n !== me ? (rot.length ? [rot[0]] : [start]) : [...URGENT.map((id) => TEMPLATES.findIndex((t) => t.id === id)), ...(unit(n, now, 'pp') < 0.5 ? [...own, ...rest] : [...rest, ...own])];
            for (const idx of order) {
              tpl = TEMPLATES[idx]; if (busy && tpl.slot !== 'finance') continue;
              if (list.some((d) => d.nation === n && d.tpl === tpl.id && (d.state === 'open' || h - d.at < D.repeatDays * 24))) continue;
              ctx = tpl.when(n, h); if (ctx) break;
            }
            if (!ctx) continue;
            const who = holderOf(n, tpl.slot);
            seq++;
            const d: Dilemma = { id: `D${seq}`, tpl: tpl.id, nation: n, slot: tpl.slot, raisedBy: who.name, raisedByRole: who.role.label, title: tpl.title(n, ctx), body: tpl.body(n, ctx), options: tpl.options.map((o) => ({ id: o.id, label: o.label, says: o.says })), at: h, deadline: h + D.deadlineDays * 24, default: tpl.default, ctx, state: 'open' };
            if (n === me) { list.push(d); dilemmaNotice(d); }
            else {
              const pick = tpl.options.find((o) => o.id === tpl.ai(who.stats.ruthlessness * 0.6 + (1 - who.stats.competence) * 0.4 + (unit(n, now, 'mood') - 0.5) * 0.3)) ?? tpl.options[0];
              list.push({ ...d, state: 'decided', chosen: pick.id, result: apply(n, pick, ctx, h, d.title) });
              useTimeline.getState().record({ at: h, name: `${nm(n)}: ${d.title}`, category: 'politics', nations: [n], importance: 1, summary: `${nm(n)} chooses: ${pick.label}.`, detail: `${d.body} ${d.raisedBy} advised. They chose "${pick.label}".`, links: [] });
            }
          }
        }
        // the player's own history is kept apart from the AI's, which would push it out within a few months
        const done = list.filter((d) => d.state === 'decided');
        list = [...list.filter((d) => d.state === 'open'), ...done.filter((d) => d.nation !== me).slice(-D.keep), ...done.filter((d) => d.nation === me).slice(-D.keep)];
        set({ list, seq, lastMonth: Math.max(now, get().lastMonth) });
        for (const d of lapsed) { stories.answered(d, d.default, h); for (const a of askers) a.answered(d, d.default, h); }
      },
    }),
    { name: 'aetherion-dilemmas', version: 1, storage: deferredStorage(), partialize: (s) => ({ list: s.list, seq: s.seq, lastMonth: s.lastMonth }) as never },
  ),
);

/** The question as a notice: its answers are the buttons (noticeChoices). */
export function dilemmaNotice(d: Dilemma): void {
  useNotificationStore.getState().push({ id: `decide:${d.id}`, gameDate: gameDate(d.at), category: 'DOMESTIC', severity: 'MEDIUM', headline: `${d.raisedByRole}: ${d.title}`, detail: d.body });
}

/** The player's open dilemmas, soonest deadline first. */
export function dilemmas(nation: string | null = playerActor()): (Dilemma & { daysLeft: number; defaultLabel: string })[] {
  const h = useSimStore.getState().gameHours;
  return useDilemmas.getState().list.filter((d) => d.nation === nation && d.state === 'open').sort((a, b) => a.deadline - b.deadline)
    .map((d) => ({ ...d, daysLeft: Math.max(0, Math.ceil((d.deadline - h) / 24)), defaultLabel: d.options.find((o) => o.id === d.default)?.label ?? d.default }));
}
export function choose(id: string, option: string): { ok: boolean; reason?: string; result?: string } {
  const me = playerActor(); const s = useDilemmas.getState();
  const d = s.list.find((x) => x.id === id);
  if (!d || d.nation !== me || d.state !== 'open') return { ok: false, reason: 'No such open dilemma' };
  const o = optionsOf(d.tpl).find((x) => x.id === option);
  if (!o) return { ok: false, reason: 'No such option' };
  const h = useSimStore.getState().gameHours;
  const result = apply(d.nation, o, d.ctx, h, d.title);
  useDilemmas.setState({ list: s.list.map((x) => (x.id === id ? { ...x, state: 'decided', chosen: option, result } : x)) });
  useTimeline.getState().record({ at: h, name: `${d.title}`, category: 'politics', nations: [d.nation], importance: 1, summary: `We chose: ${o.label}.`, detail: `${d.body} ${d.raisedBy} advised. ${result}.`, links: [] });
  stories.answered(d, option, h); for (const a of askers) a.answered(d, option, h);
  return { ok: true, result };
}
export const DILEMMA_IDS = TEMPLATES.map((t) => t.id);
