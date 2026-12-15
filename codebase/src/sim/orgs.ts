/**
 * ============================================================================
 *  AETHERION — COLLECTIVE DECISIONS  (config/orgs.ts is the law)
 * ============================================================================
 *  Pure: who sits on which body, how each member would vote, and how a body
 *  counts. The state (what is open, who founded what) lives in store/orgStore.
 *
 *  A vote is DERIVED, never rolled: each member scores the resolution from how
 *  it feels about whoever brought it and whoever it is aimed at, the blocs and
 *  pacts that tie it to either, and whether it is itself a party. The score
 *  becomes yes / no / abstain at a threshold. That is why lobbying can move a
 *  vote by a known amount, and why a veto is something a player can foresee.
 */
import { EFFECTS, UNSC, VOTING, type Programme, type ResolutionKind, type Rule } from '@/config/orgs';

export type Vote = 'YES' | 'NO' | 'ABSTAIN';
export type Body = 'UNSC' | 'UNGA' | 'ORG';

export interface Org {
  id: string;
  name: string;
  kind: 'DEFENCE' | 'ECONOMIC' | 'POLITICAL';
  rule: Rule;
  members: string[];
  founder?: string;
  programmes: Programme[];
  /** Seeded from the record (the UN, the blocs), not founded in play. */
  seeded: boolean;
}

export interface Resolution {
  id: string;
  org: string; //     'UN' or an Org id
  body: Body;
  kind: ResolutionKind;
  proposer: string; // a country, or 'UN' for the Secretary-General
  target?: string; //  the country it is aimed at (or admitted / expelled)
  war?: string; //     a war's pair key, for a ceasefire
  programme?: Programme;
  opened: number; //   gameHours
  closes: number;
  /** Lobbying so far, per voter, in score points. */
  lobby: Record<string, number>;
  /** Votes a player cast by hand; everyone else is derived. */
  cast: Record<string, Vote>;
}

export interface Outcome {
  adopted: boolean;
  yes: number;
  no: number;
  abstain: number;
  /** The permanent member (or founder) whose no sank it, if one did. */
  vetoedBy: string | null;
  needed: string;
  votes: Record<string, Vote>;
}

/** What a voter needs to know about the world. All reads, no state. */
export interface OrgView {
  opinion: (a: string, b: string) => number;
  bloc: (a: string, b: string) => number; //   how many blocs they share
  bound: (a: string, b: string) => boolean; //  pact or alliance
  atWar: (a: string, b: string) => boolean;
  /** Is `id` the aggressor in a war fought with no lawful grounds? */
  aggressor: (id: string) => boolean;
  /** For a ceasefire: the war, and how worn down the two sides are, 0..1. */
  war: (pk: string) => { attacker: string; defender: string; wear: number } | undefined;
  /** The Security Council's standing, 0..1. */
  credibility: number;
}

const hash01 = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
};

/** The council in `year`: the permanent five, and ten elected seats that turn
 *  over by five a year — so every elected member serves two years. Eligible
 *  countries are ordered by a fixed hash, so a replayed campaign seats the same
 *  states in the same years. */
export function councilAt(year: number, sovereign: readonly string[]): string[] {
  const perm = UNSC.permanent.filter((p) => sovereign.includes(p));
  const pool = sovereign.filter((s) => !UNSC.permanent.includes(s)).sort((a, b) => hash01(a + '#sc') - hash01(b + '#sc') || (a < b ? -1 : 1));
  if (pool.length === 0) return perm;
  const start = (Math.max(0, Math.floor(year)) * UNSC.turnoverPerYear) % pool.length;
  const elected: string[] = [];
  for (let i = 0; i < Math.min(UNSC.elected, pool.length); i++) elected.push(pool[(start + i) % pool.length]);
  return [...perm, ...elected];
}

/** How `m` would vote, and the score behind it. */
export function voteOf(m: string, r: Resolution, v: OrgView): { vote: Vote; score: number } {
  const W = VOTING.w;
  const t = r.target;
  let s = 0;
  if (r.kind === 'CEASEFIRE') {
    const w = r.war ? v.war(r.war) : undefined;
    if (!w) return { vote: 'ABSTAIN', score: 0 };
    // Peace is popular, and more so the more the war has cost.
    s += W.peace * (0.5 + w.wear);
    // A party to the war, or bound to one, will not be ordered to stop.
    for (const side of [w.attacker, w.defender]) {
      if (m === side) s -= W.self * (1 - w.wear * 0.6);
      else if (v.bound(m, side)) s -= W.pact * 0.5;
    }
    if (r.proposer !== 'UN') s += W.proposer * v.opinion(m, r.proposer);
  } else if (t) {
    if (r.kind === 'ADMIT') {
      s += 0.6 * v.opinion(m, t) + W.bloc * v.bloc(m, t) + (r.proposer === 'UN' ? 0 : W.proposer * v.opinion(m, r.proposer) * 0.4);
    } else if (r.kind === 'EXPEL') {
      s += -0.6 * v.opinion(m, t) - W.bloc * v.bloc(m, t);
      if (m === t) s -= W.self;
    } else {
      // A sanction, a censure, a licence to fight: for or against whoever it is aimed at.
      if (r.proposer !== 'UN') s += W.proposer * v.opinion(m, r.proposer);
      s -= W.target * v.opinion(m, t);
      if (r.proposer !== 'UN') s += W.bloc * (v.bloc(m, r.proposer) - v.bloc(m, t));
      else s -= W.bloc * v.bloc(m, t);
      if (m === t) s -= W.self;
      if (v.bound(m, t) && m !== t) s -= W.pact;
      if (v.aggressor(t)) s += W.aggressor;
      if (v.atWar(m, t)) s += W.atWarWith;
      // A licence to fight is a bigger thing than a letter.
      if (r.kind === 'AUTHORISE_FORCE') s -= 18;
      // Nobody follows a council that has lost the room.
      s -= W.credibility * (1 - v.credibility) * (r.kind === 'CONDEMN' ? 0 : 1);
    }
  } else if (r.kind === 'PROGRAMME') {
    s += 0.5 * v.opinion(m, r.proposer);
  }
  s += (r.lobby[m] ?? 0);
  s += (hash01(m + r.id) - 0.5) * 2 * W.noise;
  const vote: Vote = s > VOTING.decisive ? 'YES' : s < -VOTING.decisive ? 'NO' : 'ABSTAIN';
  return { vote, score: s };
}

/** Count a body's votes under its rule. `members` are who may vote; `permanent`
 *  hold the veto on a council. */
export function tally(
  rule: Rule,
  votes: Record<string, Vote>,
  members: readonly string[],
  opts: { permanent?: readonly string[]; founder?: string } = {},
): Outcome {
  let yes = 0, no = 0, abstain = 0;
  for (const m of members) {
    const x = votes[m] ?? 'ABSTAIN';
    if (x === 'YES') yes++;
    else if (x === 'NO') no++;
    else abstain++;
  }
  let adopted = false;
  let vetoedBy: string | null = null;
  let needed = '';
  const total = members.length;
  switch (rule) {
    case 'COUNCIL': {
      needed = `${UNSC.votesNeeded} votes and no permanent member against`;
      const vetoer = (opts.permanent ?? []).find((p) => votes[p] === 'NO') ?? null;
      adopted = yes >= UNSC.votesNeeded && !vetoer;
      if (yes >= UNSC.votesNeeded && vetoer) vetoedBy = vetoer;
      break;
    }
    case 'SUPERMAJORITY':
      needed = `two thirds of ${total}`;
      adopted = yes * 3 >= total * 2;
      break;
    case 'CONSENSUS': {
      needed = 'no member against';
      adopted = no === 0 && yes > 0;
      vetoedBy = no > 0 ? (members.find((m) => votes[m] === 'NO') ?? null) : null;
      break;
    }
    case 'FOUNDER_VETO': {
      needed = 'a majority, and the founder not against';
      const blocked = opts.founder !== undefined && votes[opts.founder] === 'NO';
      adopted = yes > no && !blocked;
      if (yes > no && blocked) vetoedBy = opts.founder ?? null;
      break;
    }
    default:
      needed = 'more yes than no';
      adopted = yes > no;
  }
  return { adopted, yes, no, abstain, vetoedBy, needed, votes };
}

/** What the members of a free-trade area, defence compact etc. would publish. */
export function pactMap(orgs: readonly Org[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const o of orgs) {
    if (o.seeded || !o.programmes.includes('MUTUAL_DEFENCE')) continue;
    for (const a of o.members) {
      if (!out.has(a)) out.set(a, new Set());
      for (const b of o.members) if (a !== b) out.get(a)!.add(b);
    }
  }
  return out;
}

export function orgsSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`orgs self-check failed: ${w}`);
  };
  const ids = ['USA', 'GBR', 'FRA', 'RUS', 'CHN', ...Array.from({ length: 40 }, (_, i) => `N${i}`)];
  const c0 = councilAt(0, ids), c1 = councilAt(1, ids), c2 = councilAt(2, ids);
  ok(c0.length === 15 && UNSC.permanent.every((p) => c0.includes(p)), 'fifteen seats, the five always there');
  const e = (c: string[]) => c.filter((x) => !UNSC.permanent.includes(x));
  ok(e(c0).filter((x) => e(c1).includes(x)).length === 5, 'half the elected seats carry over');
  ok(e(c0).filter((x) => e(c2).includes(x)).length === 0, 'and a term is two years');
  const votes: Record<string, Vote> = {};
  for (const m of c0) votes[m] = 'YES';
  ok(tally('COUNCIL', votes, c0, { permanent: UNSC.permanent }).adopted, 'nine and no veto passes');
  votes.RUS = 'NO';
  const vetoed = tally('COUNCIL', votes, c0, { permanent: UNSC.permanent });
  ok(!vetoed.adopted && vetoed.vetoedBy === 'RUS', 'one permanent no sinks it');
  votes.RUS = 'ABSTAIN';
  ok(tally('COUNCIL', votes, c0, { permanent: UNSC.permanent }).adopted, 'an abstention does not');
  ok(EFFECTS.historyCap > 0, 'config loads');
  return true;
}
