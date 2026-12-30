/**
 * The battle report (S10, war spec 9): what is kept while a fight goes on, and how it is told when it is over. Four parts: before (forces, odds, ground, supply, sky), the
 * story, the losses and what was taken, and why it went that way. The causes are the very multipliers the day of battle used, weighed over the whole fight, so the
 * report cannot claim a cause that was not at work. Pure: it reads no store.
 */
import { PIECES, REPORT } from '@/config/notices';
import { UNIT_TYPES } from '@/config/units';
import { TURN_DAYS } from '@/config/stockpiles';
import { turnsText } from '@/lib/turnText';
import type { ReportSection } from '@/types';
import type { UnitType } from '@/config/units';

export type Side = 'a' | 'd';
/** Everything that can tilt a day's fire, as the fight's own multipliers. */
export type Cause = 'numbers' | 'supply' | 'skill' | 'arms' | 'air' | 'flank' | 'reserves' | 'surprise' | 'landing' | 'ground' | 'works' | 'mines' | 'streets' | 'snow' | 'luck' | 'upset';
export type StoryKey = 'ambush' | 'landing' | 'drop' | 'storm' | 'rain' | 'clear' | 'sky' | 'reserves' | 'stalemate' | 'upset' | 'tide' | 'breaks' | 'yields' | 'caught' | 'surrenders' | 'destroyed' | 'breakout' | 'city' | 'sighted' | 'port' | 'sunk';
export interface StoryEvent { at: number; k: StoryKey; side?: Side; name?: string; to?: string }
export interface Soldier { name: string; type: UnitType; nation: string; side: Side; lost: number; gone?: true; /** Left the fight for port. */ fled?: true; /** Its worth in the field on the day it came: strength lost in the fight is an outcome, not a cause. */ worth: number }
export interface Tale {
  before: { odds: number; ground: string; fort: number; supply: Record<Side, number>; sky: Side | null; shield: Record<Side, boolean>; rain: boolean };
  days: number;
  /** Strength lost by both sides so far: a day that did more of the damage says more about why. */
  spent: number;
  /** The attacker's edge by cause: the logarithm of each multiplier, a day at a time, by what was lost that day. */
  why: Partial<Record<Cause, number>>;
  story: StoryEvent[];
  units: Record<string, Soldier>;
  /** Men taken alive FROM each side. */
  prisoners: Record<Side, number>;
}

export function note(t: Tale, e: StoryEvent): void { if (t.story.length < REPORT.story) t.story.push(e); }
/** Only the first time (or when the side changes): the sky, the reserves, the tide. */
export function noteTurn(t: Tale, e: StoryEvent): void { if (t.story.filter((x) => x.k === e.k).at(-1)?.[e.side ? 'side' : 'k'] !== (e.side ?? e.k)) note(t, e); }
export function weigh(t: Tale, lost: number, factors: Partial<Record<Cause, number>>): void {
  t.days++;
  t.spent += lost;
  for (const [k, f] of Object.entries(factors) as [Cause, number][]) if (f > 0 && f !== 1) t.why[k] = (t.why[k] ?? 0) + Math.log(f) * lost;
}

/** What each cause says when it helped `us`, and when it helped them. */
const SAYS: Record<Cause, [string, string]> = {
  numbers: ['We had the stronger force.', 'They had the stronger force.'],
  supply: ['We were better supplied.', 'They were better supplied.'],
  skill: ['Our people were better trained and more experienced.', 'Their people were better trained and more experienced.'],
  arms: ['Our tanks, guns and infantry worked together better.', 'Their tanks, guns and infantry worked together better.'],
  air: ['Our aircraft held the sky.', 'Their aircraft held the sky.'],
  flank: ['We came at them from several sides.', 'They came at us from several sides.'],
  reserves: ['Our reserves came in fresh when the line thinned.', 'Their reserves came in fresh when their line thinned.'],
  surprise: ['We caught them by surprise.', 'They caught us by surprise.'],
  landing: ['They had to fight their way ashore.', 'We had to fight our way ashore.'],
  ground: ['The ground was on our side.', 'The ground was on their side.'],
  works: ['Our fortifications held them up.', 'Their fortifications held us up.'],
  mines: ['They had to cross our minefields.', 'We had to cross their minefields.'],
  snow: ['The snow held them back.', 'The snow held us back.'],
  streets: ['Street by street, their fire counted for less.', 'Street by street, our fire counted for less.'],
  luck: ['Luck was with us.', 'Luck was with them.'],
  upset: ['Against the odds, everything went right for us at once.', 'Against the odds, everything went right for them at once.'],
};

/** The causes that weighed most, for us and against us, heaviest first. */
export function causes(t: Tale, us: Side, won: boolean): { cause: Cause; ours: boolean; weight: number; says: string }[] {
  const all = (Object.entries(t.why) as [Cause, number][])
    .map(([cause, w]) => ({ cause, ours: (w > 0) === (us === 'a'), weight: Math.abs(w) / Math.max(1e-9, t.spent) }))
    .filter((c) => c.weight >= REPORT.weighs || c.cause === 'upset').sort((x, y) => y.weight - x.weight);
  // the winner's reasons first, then the strongest thing that worked against the outcome
  const forIt = all.filter((c) => c.ours === won).slice(0, REPORT.causes - 1), against = all.filter((c) => c.ours !== won).slice(0, 1);
  const b = t.before, side: Side = us === 'a' ? 'd' : 'a', odds = us === 'a' ? b.odds : 1 / b.odds;
  /** What was true at the start and what decided it may differ: then it is said that it changed, not the opposite of the line above. */
  const plain = (c: { cause: Cause; ours: boolean }): string => {
    if (c.cause === 'numbers' && (c.ours ? odds <= 1 / 1.15 : odds >= 1.15)) return c.ours ? 'We had the stronger force, though the odds were against us.' : 'They had the stronger force, though the odds were against them.';
    if (c.cause === 'air' && b.sky !== (c.ours ? us : side)) return c.ours ? 'Later on our aircraft took the sky.' : 'Later on their aircraft took the sky.';
    if (c.cause === 'supply' && (fed(b.supply[us]) === fed(b.supply[side]) || b.supply[us] > b.supply[side] !== c.ours)) return c.ours ? 'Our supplies held out longer.' : 'Their supplies held out longer.';
    return SAYS[c.cause][c.ours ? 0 : 1];
  };
  return [...forIt.map((c) => ({ ...c, says: plain(c) })), ...against.map((c) => { const s = plain(c); return { ...c, says: `Even so, ${s[0].toLowerCase()}${s.slice(1)}` }; })];
}

const list = (a: string[], n = 6) => (a.length > n ? `${a.slice(0, n).join(', ')} and ${a.length - n} more` : a.join(', '));
const count = (n: number) => Math.round(n).toLocaleString('en-US');

function tell(e: StoryEvent, us: Side): string {
  const ours = e.side === us, name = e.name ?? 'A brigade';
  switch (e.k) {
    case 'ambush': return ours ? 'they walked into us without having seen us.' : 'we walked into defenders we had not found.';
    case 'landing': return ours ? 'we came ashore under fire.' : 'they came ashore under our fire.';
    case 'drop': return ours ? 'our paratroops came down on the field.' : 'their paratroops came down on the field.';
    case 'storm': return ours ? 'we went into the city.' : 'they came into the city.';
    case 'rain': return 'bad weather got in the way of both sides.';
    case 'clear': return 'the weather cleared.';
    case 'sky': return ours ? 'our aircraft had the sky.' : 'their aircraft had the sky.';
    case 'reserves': return ours ? 'the line was thin, and our reserves went in.' : 'their line was thin, and their reserves went in.';
    case 'stalemate': return 'neither side was getting anywhere.';
    case 'upset': return ours ? 'everything went right for us, against the odds.' : 'everything went right for them, against the odds.';
    case 'tide': return ours ? 'we were giving more than we took.' : 'we were taking more than we gave.';
    case 'breaks': return `${name} broke and fell back to ${e.to ?? 'the rear'}.`;
    case 'yields': return `${name} gave ground, as ordered, and went back to ${e.to ?? 'the rear'}.`;
    case 'caught': return `${name} broke, and was caught on the road to ${e.to ?? 'the rear'}.`;
    case 'surrenders': return `${name} laid down its arms.`;
    case 'destroyed': return `${name} was destroyed.`;
    case 'breakout': return `${name}, surrounded, cut its way out to ${e.to ?? 'safety'}.`;
    case 'sighted': return ours ? 'we found them before they found us.' : 'they found us before we found them.';
    case 'port': return `${name} broke off and made for port.`;
    case 'sunk': return `${name} was sunk.`;
    case 'city': return `${name} fell back into ${e.to ?? 'the city'}.`;
  }
}

/** The turn of the fight an hour falls in: 1 is the first. */
const turnOf = (at: number, since: number) => Math.floor((at - since) / 24 / TURN_DAYS) + 1;
/** How long it was, never less than the story says. */
const lasted = (t: Tale, since: number, days: number) => turnsText(Math.max(1, Math.round(days / TURN_DAYS), ...t.story.map((x) => turnOf(x.at, since))));

/** The story, in order, a line for each thing that happened. */
export function storyLines(t: Tale, us: Side, since: number): string[] {
  const by = new Map<number, string[]>();
  for (const e of t.story) { const n = turnOf(e.at, since); by.set(n, [...(by.get(n) ?? []), tell(e, us)]); }
  return [...by].flatMap(([n, says]) => {
    const [first, ...rest] = says;
    return [`${n === 1 ? 'At first' : `In the ${['second', 'third', 'fourth', 'fifth', 'sixth'][n - 2] ?? `${n}th`} turn`} ${first}`, ...rest.map((s, i) => (i % 2 ? s[0].toUpperCase() + s.slice(1) : `Then ${s}`))];
  });
}

export interface Ending {
  us: Side; won: boolean; place: string; them: string; since: number; days: number;
  /** Men in a full brigade. */
  men: number;
  civilians: number;
  leaders: Record<Side, string | undefined>;
  /** What the outcome means for the ground: said by the caller, who knows. */
  after: string;
  /** Works knocked about in the province while the fight went on. */
  works: string[];
  /** What the world says of the civilians killed in this war (store/warfare). */
  crimes?: string[];
}

const force = (us: Soldier[]) => {
  const by = new Map<UnitType, number>();
  for (const u of us) by.set(u.type, (by.get(u.type) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1]).map(([t, n]) => (n === 1 ? `one ${UNIT_TYPES[t].label.toLowerCase()}` : `${n} ${UNIT_TYPES[t].label.toLowerCase()}s`)).join(', ');
};
const toOne = (r: number) => { const x = r >= 1 ? r : 1 / r; return x < 1.15 ? 'about even' : `${x >= 9.5 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, '')} to 1`; };
const fed = (s: number) => (s >= 0.85 ? 'well supplied' : s >= 0.5 ? 'short of supplies' : 'nearly out of supplies');

/** Why it went so: the winner's reasons, then what spoke against it. With nothing on the winner's side but endurance, that is what is said. */
function whyLines(t: Tale, e: Pick<Ending, 'us' | 'won'>): string[] {
  const c = causes(t, e.us, e.won);
  if (!c.length) return ['It was an even fight. Small things decided it.'];
  return [...(c.some((x) => x.ours === e.won) ? [] : [e.won ? 'It was close. Our people held out longer.' : 'It was close. Their people held out longer.']), ...c.map((x) => x.says)];
}

/** Who had the better of a fight at sea: whoever still has ships there, or else whoever lost the smaller share of its own fleet. Null if nobody was hurt. */
export function wonAtSea(t: Tale): Side | null {
  const of = (s: Side) => Object.values(t.units).filter((u) => u.side === s), hurt = (s: Side) => of(s).reduce((n, u) => n + (u.gone ? 1 : u.lost) * u.worth, 0) / Math.max(1e-9, of(s).reduce((n, u) => n + u.worth, 0)), left = (s: Side) => of(s).some((u) => !u.gone && !u.fled);
  if (Math.max(...Object.values(t.units).map((u) => u.lost)) <= 0.005) return null;
  return left('a') !== left('d') ? (left('a') ? 'a' : 'd') : hurt('a') <= hurt('d') ? 'a' : 'd';
}

/** A fight at sea, in the same four parts. */
export function seaReport(t: Tale, e: Pick<Ending, 'us' | 'won' | 'place' | 'them' | 'since' | 'days'>): ReportSection[] {
  const them: Side = e.us === 'a' ? 'd' : 'a', of = (s: Side) => Object.values(t.units).filter((u) => u.side === s), odds = e.us === 'a' ? t.before.odds : 1 / t.before.odds;
  const loss = (s: Side, who: string) => {
    const hurt = of(s).filter((u) => u.lost > 0.005).sort((x, y) => Number(!!y.gone) - Number(!!x.gone) || y.lost - x.lost), sunk = hurt.filter((u) => u.gone).length;
    return hurt.length ? [`${who}: ${sunk ? `${sunk} sunk` : 'none sunk'}, ${hurt.length - sunk} damaged.`, `By ship: ${list(hurt.map((u) => `${u.name} ${u.gone ? 'sunk' : `${Math.max(1, Math.round(u.lost * 100))}% damaged`}`))}.`] : [`${who}: no damage.`];
  };
  const fled = of(them).filter((u) => u.fled && !u.gone).length, ran = of(e.us).filter((u) => u.fled && !u.gone).length;
  return [
    { title: 'Before', lines: [`We had ${force(of(e.us))}. ${e.them} had ${force(of(them))}.`, `The odds were ${toOne(odds)}${odds >= 1.15 ? ' for us' : odds <= 1 / 1.15 ? ' against us' : ''}.`,
      `${t.before.sky === null ? 'Nobody held the sky' : t.before.sky === e.us ? 'We held the sky' : 'They held the sky'}${t.before.rain ? ', in bad weather' : ''}.`] },
    { title: 'What happened', lines: [...storyLines(t, e.us, e.since), `It took ${lasted(t, e.since, e.days)}. ${e.won ? 'We' : e.them} had the better of it at ${e.place}.`] },
    { title: 'Losses and gains', lines: [...loss(e.us, 'Ours'), ...loss(them, 'Theirs'), fled && !ran ? 'They left the water to us.' : ran && !fled ? 'We left the water to them.' : of(them).every((u) => u.gone) ? 'The water is ours.' : of(e.us).every((u) => u.gone) ? 'The water is theirs.' : 'Neither side was driven off for good.'] },
    { title: 'Why', lines: whyLines(t, e) },
  ];
}

/** The whole report, in parts. */
export function battleReport(t: Tale, e: Ending): ReportSection[] {
  const all = Object.values(t.units), sideOf = (s: Side) => all.filter((u) => u.side === s), them: Side = e.us === 'a' ? 'd' : 'a', b = t.before;
  const odds = e.us === 'a' ? b.odds : 1 / b.odds;
  const loss = (s: Side, who: string) => {
    const hurt = sideOf(s).filter((u) => u.lost > 0.005).sort((x, y) => y.lost - x.lost), n = hurt.reduce((k, u) => k + u.lost, 0) * e.men;
    if (!hurt.length) return [`${who}: nobody to speak of.`];
    const kit = new Map<string, { n: number; one: string; many: string }>();
    for (const u of hurt) { const p = PIECES[u.type]; if (p) kit.set(p.many, { ...p, n: (kit.get(p.many)?.n ?? 0) + p.n * u.lost }); }
    const gear = [...kit.values()].map((p) => ({ ...p, n: Math.round(p.n) })).filter((p) => p.n > 0).map((p) => `${p.n} ${p.n === 1 ? p.one : p.many}`);
    return [`${who}: ${count(n)} soldiers${gear.length ? `, ${gear.join(', ')}` : ''}.`, `By unit: ${list(hurt.map((u) => `${u.name} ${u.gone ? 'all it had' : count(u.lost * e.men)}`))}.`];
  };
  return [
    { title: 'Before', lines: [
      `We ${e.us === 'a' ? 'attacked' : 'defended'} with ${force(sideOf(e.us))}${e.leaders[e.us] ? ` under ${e.leaders[e.us]}` : ''}. ${e.them} had ${force(sideOf(them))}${e.leaders[them] ? ` under ${e.leaders[them]}` : ''}.`,
      `The odds were ${toOne(odds)}${odds >= 1.15 ? ' for us' : odds <= 1 / 1.15 ? ' against us' : ''}.`,
      `${b.ground[0].toUpperCase()}${b.ground.slice(1)} ground${b.fort ? `, fortified by ${e.us === 'd' ? 'us' : 'them'}` : ''}${b.rain ? ', in bad weather' : ''}. ${fed(b.supply[e.us]) === fed(b.supply[them]) ? `Both sides were ${fed(b.supply[e.us])}` : `We were ${fed(b.supply[e.us])}; they were ${fed(b.supply[them])}`}.`,
      b.sky === null ? 'Nobody held the sky.' : b.sky === e.us ? `We held the sky${b.shield[them] ? ', against their air defences' : ''}.` : `They held the sky${b.shield[e.us] ? ', against our air defences' : ''}.`,
    ] },
    { title: 'What happened', lines: [...storyLines(t, e.us, e.since), `It took ${lasted(t, e.since, e.days)}. ${e.won ? 'We won' : `${e.them} won`} at ${e.place}.`] },
    { title: 'Losses and gains', lines: [
      ...loss(e.us, 'Ours'), ...loss(them, 'Theirs'),
      ...(t.prisoners[them] >= 1 || t.prisoners[e.us] >= 1 ? [`Prisoners: we took ${count(t.prisoners[them])}, they took ${count(t.prisoners[e.us])}.`] : []),
      ...(e.civilians >= 1 ? [`Civilians killed: ${count(e.civilians)}.`] : []),
      ...(e.crimes ?? []),
      ...(e.works.length ? [`Damaged in the fighting: ${list(e.works)}.`] : []),
      e.after,
    ] },
    { title: 'Why', lines: whyLines(t, e) },
  ];
}
