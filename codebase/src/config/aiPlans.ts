/**
 * WHAT THE OTHER COUNTRIES ARE AFTER (docs/SPEC_REALISM.md 15.1 to 15.4). Each follows a plan for some years, chosen from what it is and who leads it; it builds, buys, allies and fights for that
 * plan. It errs for a reason (its leader, or what it does not know) and learns from the hurt. Now and then, rarely, one of them makes a great move. How they do it: store/aiPlans, store/greatMoves.
 */
import type { PaintedName } from '@/ui/icons/Painted';

export type PlanId = 'rich' | 'arm' | 'regain' | 'lead' | 'bomb' | 'quiet';
export interface PlanDef {
  /** What we read once we know it; {foe} is whom it is about. */
  says: string; icon: PaintedName;
  /** Its armed forces, as a share of what a country of its kind keeps in ordinary times. */
  army: number;
  /** What it builds first, and where: where most people live, along the border it watches, or anywhere in between. */
  builds: readonly string[]; where: 'people' | 'front' | 'inland';
  /** How much readier it is for each act (points on the scale of store/aiStatecraft and sim/aiForeignPolicy). */
  acts: Readonly<Record<string, number>>;
  /** Added to the odds it sees, before it goes to war: with the one it is about, and with anybody else. */
  war: { foe: number; other: number };
}
export const PLANS: Record<PlanId, PlanDef> = {
  rich: { says: 'Means to grow rich: works, schools and trade', icon: 'money', army: 0.85, builds: ['IND-01', 'LIF-02', 'CIV-02', 'IND-03', 'LIF-01', 'LIF-05', 'PWR-04', 'GOV-10', 'CIV-07', 'GOV-11', 'IND-11', 'NXT-06'], where: 'people',
    acts: { trade_agreement: 6, improve: 14, exchange: 14, summit: 6, non_aggression: 8, denounce: -12, show_of_force: -20, export_controls: -8 }, war: { foe: -99, other: -99 } },
  arm: { says: 'Arms itself against {foe}', icon: 'soldiers', army: 1.4, builds: ['MIL-04', 'MIL-05', 'MIL-06', 'MIL-10', 'IND-01', 'MIL-12', 'MIL-15', 'CIV-05', 'MIL-14', 'TRN-08', 'GOV-03'], where: 'front',
    acts: { alliance: 10, defence_pact: 14, joint_exercise: 12, show_of_force: 14, share_intel: 10, export_controls: 8 }, war: { foe: 0.55, other: -1 } },
  regain: { says: 'Wants its land back from {foe}', icon: 'map', army: 1.35, builds: ['MIL-06', 'MIL-04', 'IND-01', 'MIL-05', 'MIL-14', 'MIL-15', 'CIV-01'], where: 'front',
    acts: { alliance: 8, show_of_force: 16, denounce: 14, sanctions: 6, close_border: 6 }, war: { foe: 0.9, other: -1 } },
  lead: { says: 'Wants to lead its part of the world', icon: 'council', army: 1.15, builds: ['CIV-02', 'LIF-05', 'CIV-01', 'GOV-09', 'GOV-08', 'NXT-12', 'NXT-06', 'MIL-05', 'IND-03'], where: 'people',
    acts: { alliance: 10, gift: 22, crisis_aid: 16, summit: 14, envoy: 12, improve: 12, trade_agreement: 2 }, war: { foe: 0.05, other: -0.4 } },
  bomb: { says: 'Wants a bomb of its own', icon: 'missile', army: 1.1, builds: ['PWR-02', 'CIV-02', 'MIL-04', 'MIL-05', 'GOV-12', 'MIL-13', 'IND-03'], where: 'inland',
    acts: { expel_diplomats: 10, close_sky: 8, improve: 4 }, war: { foe: -1, other: -2 } },
  quiet: { says: 'Wants to stay out of trouble', icon: 'talk', army: 0.95, builds: ['CIV-01', 'LIF-01', 'LIF-02', 'SOC-02', 'PWR-03', 'CIV-06', 'CIV-04', 'SOC-05', 'GOV-07', 'GOV-03', 'MIL-10'], where: 'people',
    acts: { non_aggression: 26, improve: 14, envoy: 14, exchange: 8, lift_sanctions: 10, denounce: -16, sanctions: -12, show_of_force: -30 }, war: { foe: -99, other: -99 } },
};
/** Land a country has always called its own, beyond what it lost in this campaign, and who holds it. */
export const CLAIMS: Readonly<Record<string, string>> = {
  PAK: 'IND', IND: 'PAK', SYR: 'ISR', ARM: 'AZE', GEO: 'RUS', RUS: 'UKR', MAR: 'SAH', SOM: 'SOL', VEN: 'GUY', BOL: 'CHL', ETH: 'ERI', SRB: 'XKX', CHN: 'TWN', KOR: 'PRK', PRK: 'KOR', SDN: 'SDS', CYP: 'CYN', AFG: 'PAK', GTM: 'BLZ', JPN: 'RUS', ARG: 'GBR',
};
export const PLAN = {
  /** Years a plan is followed, and how much of the choice is chance (points; the reasons themselves are worth 0 to 100). */
  years: [3, 6], luck: 38,
  /** The same plan again: so many points against it, and never a third time running. */
  again: 18,
  /** Turns between two looks at a plan that may have lost its point. */
  look: 4,
  /** Its forces follow its economy by this power; never beyond these shares of the first day's. */
  follows: 0.5, army: [0.6, 1.9],
  /** ...and get there by at most this much a year, up and down; a year's growth costs this share of what those arms are worth. */
  grows: 0.14, shrinks: 0.09, pays: 0.5,
  /** It lets units go only when it has more than this share too many; one a month. */
  slack: 1.12,
  /** Months between two things it builds, by plan or not, and how many times the price it must hold. */
  buildEvery: 5, purse: 1.6, /** With so many times the price of one thing it goes on to a second the same month. */ flush: 30, places: 10, leastGdp: 4e9,
  /** What we must see of a country to know its plan, and to guess it. */
  known: 0.62, guessed: 0.35,
  /** Bold enough, and hated enough, to want a bomb. */
  bomb: { bold: 0.55, gdp: 6e10, luck: 0.5 },
} as const;

/* ---- mistakes ---------------------------------------------------------------------------------------------------------------------- */

export type MistakeId = 'pride' | 'blind' | 'fright' | 'second' | 'friend' | 'purse';
export const MISTAKES: Record<MistakeId, { /** When it is found out, in the news. */ says: string; learns: string }> = {
  pride: { says: "{who}'s leader was sure of an easy war against {foe}. It was not.", learns: 'attacks a stronger army less readily' },
  blind: { says: "{who} thought {foe} was weak. Its spies had it wrong.", learns: 'trusts its spies less, and looks twice' },
  fright: { says: '{who} gave in to {foe}, which could not have won.', learns: 'will not give in so quickly again' },
  second: { says: '{who} opened a second war before the first was won, and pays for it.', learns: 'fights one war at a time' },
  friend: { says: '{who} trusted {foe}, and was left alone.', learns: 'picks its friends with more care' },
  purse: { says: '{who} spent all it had on great works, and now there is no money for bread.', learns: 'keeps money back' },
};
export const MISTAKE = {
  /** How far a leader can misjudge the odds: the proud see them this much better, the frightened this much worse; bad spying blurs them by this much either way. */
  pride: 0.7, fright: 0.35, blur: 0.5,
  /** A country that has just paraded looks this much stronger, for so many turns. */
  parade: { by: 1.3, turns: 13 },
  /** After each hurt of its kind, this share of the readiness to err is left; it grows back by this much a year. */
  learns: 0.45, forgets: 0.06,
  /** War points a side must be behind before it says to itself that it was wrong to begin. */
  behind: 8,
  /** The spender: this bold and this badly governed, it leaves nothing back; broke below this share of a year's income. */
  purse: { bold: 0.62, competence: 0.55, back: 1.02, broke: 0.012, unrest: 7, every: 312, revenue: 4e9 },
  /** How long the list of what went wrong is kept. */
  keep: 60,
} as const;

/* ---- great moves ------------------------------------------------------------------------------------------------------------------- */

export type MoveId = 'strike' | 'landing' | 'pact' | 'turncoat' | 'debt' | 'peace' | 'coup';
export const MOVES: Record<MoveId, { /** Turns of preparing. */ turns: readonly [number, number]; /** Told to who can see it, one third and two thirds of the way. */ signs: readonly [string, string]; title: string; says: string; icon: PaintedName }> = {
  strike: { turns: [6, 12], signs: ['{by} has called its pilots back from leave', 'Aircraft of {by} stand loaded near the border of {on}'], title: '{by} strikes at dawn', says: 'Its aircraft hit the airfields of {on} before anybody was awake. It is war.', icon: 'strike' },
  landing: { turns: [5, 10], signs: ['{by} gathers ships in its ports', 'Soldiers of {by} practise going ashore'], title: '{by} lands behind the front', says: 'While the armies stood still, {by} went round them by sea.', icon: 'ship' },
  pact: { turns: [8, 16], signs: ['Ministers of {by} and {third} met, and will not say why', 'Officers of {by} are seen in the capital of {third}'], title: '{by} and {third} were allies all along', says: 'A pact they kept secret for months is out. It is aimed at {on}.', icon: 'pact' },
  turncoat: { turns: [8, 14], signs: ['{by} no longer answers the calls of {on}', 'A minister of {by} was seen in the capital of {third}'], title: '{by} changes sides', says: 'It leaves {on} and stands with {third} from today.', icon: 'pact' },
  debt: { turns: [6, 12], signs: ['Banks of {by} ask what {on} owes', '{by} speaks with those who lent to {on}'], title: '{by} buys the debt of {on}', says: 'It pays what {on} owes, and {on} will remember who did.', icon: 'money' },
  peace: { turns: [3, 6], signs: ['{by} speaks more softly of {on}', 'A go-between travels from {by} to {on}'], title: '{by} offers peace', says: '{on} fights on more than one side. {by} offers to stop, now, as things stand.', icon: 'talk' },
  coup: { turns: [6, 12], signs: ['Officers of {on} are seen with money nobody can explain', 'Regiments of {on} have been moved close to the capital'], title: 'The army takes over in {on}', says: 'By morning the government was gone. {by} is the first to greet the new one.', icon: 'soldiers' },
};
export const GREAT = {
  /** At most so many in any year in the whole world, with this many turns between two; nothing before the world has settled. */
  aYear: 3, apart: 10, notBefore: 20,
  /** The chance a month that somebody begins to prepare one, when one is due. */
  chance: 0.4,
  /** An airfield loses this share of its health in a strike at dawn; so many are hit. */
  strike: { loss: 0.75, fields: 3 },
  /** Buying a debt: the buyer holds this many times the price, which is this share of the poor country's yearly income; what it is thanked with. */
  debt: { purse: 4, share: 0.25, regard: 35 },
  turncoat: { regard: 20, false: 0.5 }, pact: { regard: 0 }, coup: { pressure: 0.2, unrest: 8, regard: 40 },
} as const;
