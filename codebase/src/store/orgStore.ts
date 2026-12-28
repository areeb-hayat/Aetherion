/**
 * ============================================================================
 *  AETHERION — INTERNATIONAL ORGANISATIONS  (state of sim/orgs; config/orgs)
 * ============================================================================
 *  The UN (a General Assembly of everyone and a Security Council of fifteen,
 *  five with a veto), the record's blocs as clubs with their own voting rules,
 *  and the clubs a player founds. Holds what a vote needs to remember: what is
 *  open, what was decided, and what each decision is still doing to the world.
 *
 *  A resolution is open for a week. The player may lobby and vote by hand;
 *  everyone else votes by the derived model in sim/orgs. When it closes it is
 *  counted under the body's rule, and what follows is REAL: sanctions imposed
 *  by everyone who is bound and willing, grounds for war handed to those the
 *  Council authorises, defiers of a ceasefire demand worn down, a veto that
 *  costs the vetoer with every state that voted yes, and a Council whose
 *  credibility — and so whose power to be obeyed — falls with each one.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { BODY_RULES, EFFECTS, KIND_LABEL, PROGRAMME_LABEL, UNSC, VOTING, type Programme, type ResolutionKind } from '@/config/orgs';
import { BLOCS, bindsToFight } from '@/config/diplomacy';
import { councilAt, pactMap, tally, voteOf, type Body, type Org, type Outcome, type OrgView, type Resolution, type Vote } from '@/sim/orgs';
import { publishOrgs } from '@/sim/orgChannel';
import { isRival, sharedBlocs, inDefencePact } from '@/sim/diplomacy';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { dirKey } from '@/sim/diplomacy';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { WORLD } from '@/config/diplomacyDictionary';
import type { War } from '@/sim/war';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { getNationStat } from '@/features/menu/nationStats';
import { gameDate } from '@/lib/format';
import { yearsElapsed } from '@/sim/growth';
import type { Severity } from '@/types';
import { priceOf } from '@/config/influence';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { PRESTIGE, prestigeOf, gainPrestige, losePrestige } from '@/store/prestige';

export interface Closed {
  res: Resolution;
  out: Outcome;
  at: number;
}
interface Demand { since: number; until: number; yes: string[] }
interface Licence { target: string; members: string[]; until: number }

interface OrgState {
  custom: Org[];
  open: Resolution[];
  history: Closed[];
  /** The Security Council's standing, 0..1. */
  credibility: number;
  vetoes: Record<string, number>;
  demands: Record<string, Demand>;
  licences: Licence[];
  seq: number;
  lastMonth: number;
  rev: number;

  propose: (orgId: string, body: Body, kind: ResolutionKind, a: { target?: string; war?: string; programme?: Programme; proposer?: string }) => string | null;
  cast: (id: string, nation: string, vote: Vote) => void;
  lobby: (id: string, voter: string, dir: 1 | -1) => string | null;
  found: (name: string, kind: Org['kind'], rule: Org['rule'], programmes: Programme[], invitees: string[]) => { org?: Org; accepted: string[]; refused: string[]; error?: string };
  leave: (orgId: string, nation: string) => void;
  tableCeasefire: (war: string) => void;
  tickOrgs: (gameHours: number) => void;
  reset: () => void;
}

/** A war the Council would punish: no reason for it, or a poor one and little of the world behind it. */
const isAggression = (w: War) => !!w.unprovoked || ((w.cause ?? 0) < WORLD.justAt && w.support !== undefined && w.support < 0.4);
const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
function notify(severity: Severity, headline: string, detail: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'DIPLOMATIC',
    severity,
    headline,
    detail,
  });
}

/* ---- the bodies ------------------------------------------------------------ */

export function sovereigns(): string[] {
  const out: string[] = [];
  useWorldStore.getState().nations.forEach((_n, id) => {
    if (isSovereign(id) && !hasNoGovernment(id)) out.push(id);
  });
  return out.sort();
}
/** The countries we can deal with, by name: every list to pick one from is this one. */
export function countriesFor(me: string): { id: string; name: string }[] {
  return sovereigns().filter((id) => id !== me).map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Every club: the UN, the record's blocs, and what has been founded. */
export function allOrgs(custom: readonly Org[]): Org[] {
  const un: Org = { id: 'UN', name: 'United Nations', kind: 'POLITICAL', rule: 'MAJORITY', members: sovereigns(), programmes: ['COORDINATED_SANCTIONS'], seeded: true };
  const blocs: Org[] = Object.entries(BLOCS).map(([id, b]) => ({
    id,
    name: b.name,
    kind: b.kind === 'military' ? 'DEFENCE' : b.kind === 'economic' ? 'ECONOMIC' : 'POLITICAL',
    rule: id === 'NATO' ? 'CONSENSUS' : id === 'EU' ? 'SUPERMAJORITY' : 'MAJORITY',
    members: b.members.filter((m) => useWorldStore.getState().nations.has(m)),
    programmes: b.kind === 'military' ? ['MUTUAL_DEFENCE'] : b.kind === 'economic' ? ['FREE_TRADE', 'COORDINATED_SANCTIONS'] : [],
    seeded: true,
  }));
  return [un, ...blocs, ...custom];
}

export const councilNow = (gameHours: number): string[] => councilAt(Math.floor(yearsElapsed(gameHours)), sovereigns());

function viewNow(credibility: number): OrgView {
  const d = useDiplomacyStore.getState();
  return {
    opinion: (a, b) => d.opinionOf(a, b),
    bloc: (a, b) => sharedBlocs(a, b).length,
    bound: (a, b) => inDefencePact(a, b) || bindsToFight(d.treaties[a < b ? `${a}|${b}` : `${b}|${a}`] ?? []),
    atWar: (a, b) => !!d.wars[a < b ? `${a}|${b}` : `${b}|${a}`],
    aggressor: (id) => Object.values(d.wars).some((w) => w.attacker === id && isAggression(w)),
    war: (pk) => {
      const w = d.wars[pk];
      return w ? { attacker: w.attacker, defender: w.defender, wear: (w.attackerExhaustion + w.defenderExhaustion) / 2 } : undefined;
    },
    credibility,
  };
}

function membersOfBody(r: Resolution, custom: readonly Org[], gameHours: number): { members: string[]; org?: Org } {
  if (r.body === 'UNSC') return { members: councilNow(gameHours) };
  if (r.body === 'UNGA') return { members: sovereigns() };
  const org = allOrgs(custom).find((o) => o.id === r.org);
  return { members: org?.members ?? [], org };
}

/** One country's place in an open vote: may it vote, has it given its word, and how it leans (`free`: as if it had not). */
export function ballotOf(id: string, nation: string, free = false): { title: string; member: boolean; cast?: Vote; score: number; closes: number } | null {
  const s = useOrgStore.getState(), r = s.open.find((x) => x.id === id);
  if (!r) return null;
  const about = r.programme ? PROGRAMME_LABEL[r.programme] : r.war ? r.war.split('|').map(nameOf).join(' and ') : r.target ? nameOf(r.target) : '';
  const title = `${KIND_LABEL[r.kind]} ${about}`.trim();
  if (!nation) return { title, member: false, score: 0, closes: r.closes };
  return { title, member: membersOfBody(r, s.custom, useSimStore.getState().gameHours).members.includes(nation), cast: free ? undefined : r.cast[nation], score: voteOf(nation, r, viewNow(s.credibility)).score, closes: r.closes };
}

/** Where each member stands right now: cast by hand, else derived. */
export function standing(r: Resolution, members: readonly string[], credibility: number): Record<string, Vote> {
  const v = viewNow(credibility);
  const out: Record<string, Vote> = {};
  for (const m of members) out[m] = r.cast[m] ?? voteOf(m, r, v).vote;
  return out;
}

/* ---- the store ------------------------------------------------------------- */

const empty = (): Pick<OrgState, 'custom' | 'open' | 'history' | 'credibility' | 'vetoes' | 'demands' | 'licences' | 'seq' | 'lastMonth' | 'rev'> => ({
  custom: [], open: [], history: [], credibility: 1, vetoes: {}, demands: {}, licences: [], seq: 0, lastMonth: -1, rev: 0,
});

function publish(custom: readonly Org[]) {
  const areas = custom.filter((o) => o.programmes.includes('FREE_TRADE')).map((o) => [new Set(o.members), EFFECTS.freeTradePull] as const);
  publishOrgs(pactMap(custom), areas);
}

export const useOrgStore = create<OrgState>()(
  persist(
    (set, get) => {
      const open = (body: Body, org: string, kind: ResolutionKind, proposer: string, a: { target?: string; war?: string; programme?: Programme }, now: number): Resolution => {
        const s = get();
        const r: Resolution = {
          id: `R${s.seq + 1}`, org, body, kind, proposer,
          target: a.target, war: a.war, programme: a.programme,
          opened: now, closes: now + VOTING.openDays * 24, lobby: {}, cast: {},
        };
        set({ open: [...s.open, r], seq: s.seq + 1, rev: s.rev + 1 });
        return r;
      };

      const resolve = (r: Resolution, now: number) => {
        const s = get();
        const { members, org } = membersOfBody(r, s.custom, now);
        const votes = standing(r, members, s.credibility);
        const rule = r.body === 'UNSC' ? BODY_RULES.UNSC.rule : r.body === 'UNGA' ? BODY_RULES.UNGA.rule : (org?.rule ?? 'MAJORITY');
        const out = tally(rule, votes, members, { permanent: UNSC.permanent, founder: org?.founder });
        const closed: Closed = { res: r, out, at: now };
        set((st) => ({ open: st.open.filter((x) => x.id !== r.id), history: [closed, ...st.history].slice(0, EFFECTS.historyCap), rev: st.rev + 1 }));
        apply(r, out, now, members, org);
        const me = playerActor();
        // a vote we proposed or lobbied: carried earns standing, lost costs a little
        if (me && (r.proposer === me || (r.lobby[me] ?? 0) !== 0)) { if (out.adopted === ((r.lobby[me] ?? 1) >= 0)) gainPrestige(PRESTIGE.gain.voteCarried, 'carried a vote'); else losePrestige(PRESTIGE.loss.voteLost, 'lost a vote'); }
        const mine = me && (members.includes(me) || r.target === me || r.proposer === me);
        if (r.body === 'UNSC' || mine) {
          const what = `${r.proposer === 'UN' ? 'The Secretary-General' : nameOf(r.proposer)} asked to ${KIND_LABEL[r.kind]} ${r.target ? nameOf(r.target) : r.war ? r.war.split('|').map(nameOf).join(' and ') : r.programme ? PROGRAMME_LABEL[r.programme].split(':')[0].toLowerCase() : ''}.`;
          notify(
            out.vetoedBy ? 'HIGH' : 'MEDIUM',
            out.adopted ? `${r.body === 'UNSC' ? 'Security Council' : 'Vote'} adopts it: ${out.yes} for, ${out.no} against` : out.vetoedBy ? `${nameOf(out.vetoedBy)} vetoes it` : `Vote fails: ${out.yes} for, ${out.no} against`,
            `${what} Needed: ${out.needed}.`,
          );
        }
      };

      const apply = (r: Resolution, out: Outcome, now: number, members: string[], org?: Org) => {
        const d = useDiplomacyStore.getState();
        const yes = members.filter((m) => out.votes[m] === 'YES');
        const bump = (deltas: Record<string, number>, a: string, b: string, v: number) => {
          const k = dirKey(a, b);
          deltas[k] = (deltas[k] ?? 0) + v;
        };
        if (out.vetoedBy) {
          const deltas = { ...d.deltas };
          for (const y of yes) bump(deltas, y, out.vetoedBy, EFFECTS.vetoYesOpinion);
          if (r.proposer !== 'UN') bump(deltas, r.proposer, out.vetoedBy, EFFECTS.vetoProposerOpinion);
          useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
          set((st) => ({
            credibility: r.body === 'UNSC' ? Math.max(0, st.credibility - EFFECTS.credibilityPerVeto) : st.credibility,
            vetoes: { ...st.vetoes, [out.vetoedBy!]: (st.vetoes[out.vetoedBy!] ?? 0) + 1 },
          }));
          // The Assembly can still speak when the Council cannot.
          if (r.body === 'UNSC' && r.target && r.kind !== 'CEASEFIRE' && get().open.filter((x) => x.body === 'UNGA').length < EFFECTS.maxOpenPerBody)
            open('UNGA', 'UN', 'CONDEMN', r.proposer, { target: r.target }, now);
          return;
        }
        if (!out.adopted) return;
        const t = r.target;
        const binding = r.body === 'UNSC' || (r.body === 'ORG' && (org?.seeded ? true : !!org?.programmes.includes('COORDINATED_SANCTIONS')));
        switch (r.kind) {
          case 'SANCTION': {
            if (!t) break;
            const scope = r.body === 'UNSC' ? sovereigns() : members;
            const v = viewNow(get().credibility);
            const comply = scope.filter((m) => {
              if (m === t) return false;
              if (out.votes[m] === 'YES') return true;
              if (!binding || out.votes[m] === 'NO') return false;
              return v.opinion(m, t) <= EFFECTS.complyMinOpinion;
            });
            if (r.body === 'UNGA') break; // a recommendation: opinion moves, sanctions do not
            const sanctions = { ...d.sanctions };
            // The sanctions that bite are the big economies': the rest comply on paper
            // (their votes and their standing are recorded) but a ledger entry for
            // every country made every later game-day dearer for no gain.
            const biting = comply.sort((x, y) => (getNationStat(y)?.gdp ?? 0) - (getNationStat(x)?.gdp ?? 0)).slice(0, EFFECTS.maxImposers);
            for (const m of biting) {
              const k = dirKey(m, t);
              if (!(sanctions[k] ?? []).includes('SANCTIONS')) sanctions[k] = [...(sanctions[k] ?? []), 'SANCTIONS'];
            }
            useDiplomacyStore.setState((st) => ({ sanctions, rev: st.rev + 1 }));
            break;
          }
          case 'CONDEMN': {
            if (!t) break;
            const deltas = { ...d.deltas };
            for (const y of yes) bump(deltas, y, t, EFFECTS.condemnOpinion);
            useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
            break;
          }
          case 'CEASEFIRE': {
            if (!r.war) break;
            set((st) => ({ demands: { ...st.demands, [r.war!]: { since: now, until: now + EFFECTS.demandMonths * 30 * 24, yes } } }));
            break;
          }
          case 'AUTHORISE_FORCE': {
            if (!t || r.body !== 'UNSC') break;
            const grantees = [...new Set([...yes, ...(r.proposer !== 'UN' ? [r.proposer] : [])])].filter((m) => m !== t);
            const casusBelli = { ...d.casusBelli }, grounds = { ...d.grounds };
            for (const m of grantees) { casusBelli[dirKey(m, t)] = 'Authorised by the Security Council'; grounds[dirKey(m, t)] = 'authorised'; }
            useDiplomacyStore.setState((st) => ({ casusBelli, grounds, rev: st.rev + 1 }));
            set((st) => ({ licences: [...st.licences, { target: t, members: grantees, until: now + 360 * 24 }] }));
            break;
          }
          case 'ADMIT': {
            if (!t || !org || org.seeded) break;
            set((st) => ({ custom: st.custom.map((o) => (o.id === org.id && !o.members.includes(t) ? { ...o, members: [...o.members, t] } : o)) }));
            warm(org.members, [t]);
            break;
          }
          case 'EXPEL': {
            if (!t || !org || org.seeded) break;
            set((st) => ({ custom: st.custom.map((o) => (o.id === org.id ? { ...o, members: o.members.filter((m) => m !== t) } : o)) }));
            const deltas = { ...d.deltas };
            for (const y of yes) bump(deltas, t, y, EFFECTS.leavePenalty);
            useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
            break;
          }
          case 'PROGRAMME': {
            if (!org || org.seeded || !r.programme) break;
            set((st) => ({ custom: st.custom.map((o) => (o.id === org.id && !o.programmes.includes(r.programme!) ? { ...o, programmes: [...o.programmes, r.programme!] } : o)) }));
            break;
          }
        }
        if (r.kind === 'ADMIT' || r.kind === 'EXPEL' || r.kind === 'PROGRAMME') {
          publish(get().custom);
          d.refreshTrade();
        }
      };

      /** Joining warms the members to one another, once. */
      const warm = (existing: readonly string[], joiners: readonly string[]) => {
        const d = useDiplomacyStore.getState();
        const deltas = { ...d.deltas };
        for (const a of joiners)
          for (const b of existing) {
            if (a === b) continue;
            deltas[dirKey(a, b)] = (deltas[dirKey(a, b)] ?? 0) + EFFECTS.joinWarmth;
            deltas[dirKey(b, a)] = (deltas[dirKey(b, a)] ?? 0) + EFFECTS.joinWarmth;
          }
        useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
      };

      return {
        ...empty(),

        propose: (orgId, body, kind, a) => {
          const s = get();
          const now = useSimStore.getState().gameHours;
          const me = a.proposer ?? playerActor();
          if (!me) return 'No one is proposing.';
          const rules = body === 'UNSC' ? BODY_RULES.UNSC : body === 'UNGA' ? BODY_RULES.UNGA : null;
          const org = body === 'ORG' ? allOrgs(s.custom).find((o) => o.id === orgId) : undefined;
          if (rules && !rules.kinds.includes(kind)) return 'That body cannot take that kind of resolution.';
          if (body === 'ORG' && (!org || !org.members.includes(me))) return 'Only a member can table a motion.';
          if (body === 'ORG' && org?.seeded && ['ADMIT', 'EXPEL', 'PROGRAMME'].includes(kind)) return 'The charter of a standing bloc is not ours to change.';
          if (body === 'ORG' && !['SANCTION', 'CONDEMN', 'ADMIT', 'EXPEL', 'PROGRAMME'].includes(kind)) return 'A club cannot take that kind of resolution.';
          if (body !== 'UNSC' && body !== 'UNGA' && body !== 'ORG') return 'No such body.';
          if (s.open.filter((x) => x.body === body && x.org === orgId).length >= EFFECTS.maxOpenPerBody) return 'The agenda is full.';
          if (s.open.some((x) => x.body === body && x.kind === kind && x.target === a.target && x.war === a.war && x.org === orgId)) return 'It is already before the body.';
          if (['SANCTION', 'CONDEMN', 'AUTHORISE_FORCE', 'ADMIT', 'EXPEL'].includes(kind) && !a.target) return 'Name the country it is aimed at.';
          if (kind === 'CEASEFIRE' && !(a.war && useDiplomacyStore.getState().wars[a.war])) return 'There is no such war.';
          let proposer = me;
          if (body === 'UNSC') {
            const council = councilNow(now);
            if (!council.includes(me)) {
              // Only a member of the Council can table a text: someone has to sponsor it.
              const d = useDiplomacyStore.getState();
              const sponsor = council.filter((c) => c !== a.target).map((c) => [c, d.opinionOf(c, me)] as const).sort((x, y) => y[1] - x[1])[0];
              if (!sponsor || sponsor[1] < 25) return 'No member of the Council will sponsor it.';
              proposer = sponsor[0];
            }
          }
          const r = open(body, orgId, kind, proposer, a, now);
          if (proposer !== me) notify('INFO', `${nameOf(proposer)} sponsors your motion`, `It is before the Council until ${gameDate(r.closes)}.`);
          return null;
        },

        cast: (id, nation, vote) => set((s) => ({ open: s.open.map((r) => (r.id === id ? { ...r, cast: { ...r.cast, [nation]: vote } } : r)), rev: s.rev + 1 })),

        lobby: (id, voter, dir) => {
          const us = playerActor() ?? '', poor = us ? lacksInfluence(us, priceOf('lobby')) : null;
          if (poor) return `${poor}.`;
          const s = get();
          if (!s.open.some((r) => r.id === id)) return 'That vote has closed.';
          if (us) payInfluence(us, priceOf('lobby'), { why: 'Lobbied a vote', at: useSimStore.getState().gameHours });
          const clout = prestigeOf() >= PRESTIGE.clout.from ? PRESTIGE.clout.mult : 1;
          set({ open: s.open.map((r) => (r.id === id ? { ...r, lobby: { ...r.lobby, [voter]: (r.lobby[voter] ?? 0) + dir * VOTING.lobbyShift * clout } } : r)), rev: s.rev + 1 });
          return null;
        },

        found: (name, kind, rule, programmes, invitees) => {
          const me = playerActor();
          if (!me) return { accepted: [], refused: [], error: 'No one is founding it.' };
          if (!name.trim()) return { accepted: [], refused: [], error: 'It needs a name.' };
          if (useSimStore.getState().treasury < EFFECTS.foundingCost) return { accepted: [], refused: [], error: 'We have too little money for it.' };
          const d = useDiplomacyStore.getState();
          const accepted: string[] = [];
          const refused: string[] = [];
          for (const i of invitees) {
            if (i === me || !isSovereign(i)) continue;
            (d.opinionOf(i, me) >= EFFECTS.inviteMinOpinion && !isRival(i, me) && !d.wars[i < me ? `${i}|${me}` : `${me}|${i}`] ? accepted : refused).push(i);
          }
          if (accepted.length === 0) return { accepted, refused, error: 'No one accepted the invitation.' };
          spendTreasury(EFFECTS.foundingCost, 'diplomacy');
          const s = get();
          const org: Org = { id: `ORG${s.seq + 1}`, name: name.trim(), kind, rule, members: [me, ...accepted], founder: me, programmes, seeded: false };
          set({ custom: [...s.custom, org], seq: s.seq + 1, rev: s.rev + 1 });
          warm([me], accepted);
          warm(accepted, accepted);
          publish(get().custom);
          useDiplomacyStore.getState().refreshTrade();
          notify('MEDIUM', `${org.name} founded`, `${org.members.length} members. Voting: ${rule.toLowerCase().replace('_', ' ')}.`);
          return { org, accepted, refused };
        },

        leave: (orgId, nation) => {
          const s = get();
          const org = s.custom.find((o) => o.id === orgId);
          if (!org || !org.members.includes(nation)) return;
          const d = useDiplomacyStore.getState();
          const deltas = { ...d.deltas };
          for (const m of org.members) if (m !== nation) deltas[dirKey(m, nation)] = (deltas[dirKey(m, nation)] ?? 0) + EFFECTS.leavePenalty;
          useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
          const rest = org.members.filter((m) => m !== nation);
          set({ custom: rest.length > 1 ? s.custom.map((o) => (o.id === orgId ? { ...o, members: rest, founder: o.founder === nation ? rest[0] : o.founder } : o)) : s.custom.filter((o) => o.id !== orgId), rev: s.rev + 1 });
          publish(get().custom);
          d.refreshTrade();
        },

        tableCeasefire: (war) => {
          const s = get();
          const now = useSimStore.getState().gameHours;
          if (s.open.some((r) => r.kind === 'CEASEFIRE' && r.war === war)) return;
          if (!useDiplomacyStore.getState().wars[war]) return;
          open('UNSC', 'UN', 'CEASEFIRE', 'UN', { war }, now);
          notify('HIGH', 'The Security Council meets in emergency session', `The Secretary-General has tabled a ceasefire demand in the war of ${war.replace('|', ' and ')}.`);
        },

        tickOrgs: (gameHours) => {
          const s = get();
          const day = Math.floor(gameHours / 24);
          for (const r of s.open) if (gameHours >= r.closes) resolve(r, gameHours);
          // Licences lapse.
          if (s.licences.some((l) => gameHours >= l.until)) {
            const casusBelli = { ...useDiplomacyStore.getState().casusBelli };
            for (const l of s.licences) if (gameHours >= l.until) for (const m of l.members) if (casusBelli[dirKey(m, l.target)] === 'Authorised by the Security Council') delete casusBelli[dirKey(m, l.target)];
            useDiplomacyStore.setState((st) => ({ casusBelli, rev: st.rev + 1 }));
            set((st) => ({ licences: st.licences.filter((l) => gameHours < l.until) }));
          }
          if (day % 30 !== 0 || get().lastMonth === day) return;
          set({ lastMonth: day });
          monthly(gameHours);
        },

        reset: () => {
          publishOrgs(new Map(), []);
          set(empty());
        },
      };

      function monthly(now: number) {
        const s = get();
        const d = useDiplomacyStore.getState();
        // The Council earns its standing back slowly.
        set({ credibility: Math.min(1, s.credibility + EFFECTS.credibilityRecovery) });
        // A ceasefire demand is a weight on whoever ignores it: the war wears them down,
        // and every state that voted for it thinks less of them.
        const deltas = { ...d.deltas };
        const demands = { ...s.demands };
        let dirty = false;
        for (const [pk, dm] of Object.entries(demands)) {
          const war = d.wars[pk];
          if (!war || now >= dm.until) {
            delete demands[pk];
            dirty = true;
            continue;
          }
          for (const side of [war.attacker, war.defender]) {
            for (const y of dm.yes) if (y !== side) deltas[dirKey(y, side)] = (deltas[dirKey(y, side)] ?? 0) + EFFECTS.defianceOpinion;
          }
          d.bendWar(pk, (w) => ({ ...w, attackerExhaustion: Math.min(1, w.attackerExhaustion + 0.03), defenderExhaustion: Math.min(1, w.defenderExhaustion + 0.03) }));
          dirty = true;
        }
        if (dirty) {
          set({ demands });
          useDiplomacyStore.setState((st) => ({ deltas, rev: st.rev + 1 }));
        }
        aiProposals(now);
      }

      /** One new motion a month: the defender's friends take an aggressor to the
       *  Council, and the Secretary-General calls for a stop to a war that has
       *  worn both sides down. */
      function aiProposals(now: number) {
        const s = get();
        const d = useDiplomacyStore.getState();
        const me = playerActor();
        const council = councilNow(now);
        const recent = (kind: ResolutionKind, target?: string, war?: string) =>
          s.open.some((r) => r.kind === kind && r.target === target && r.war === war) ||
          s.history.some((h) => h.res.kind === kind && h.res.target === target && h.res.war === war && now - h.at < 180 * 24);
        for (const [pk, w] of Object.entries(d.wars)) {
          const aggressor = isAggression(w);
          if (aggressor && !recent('SANCTION', w.attacker)) {
            const friends = [w.defender, ...w.defenderAllies].filter((x) => x !== me);
            const sponsor = friends.find((f) => council.includes(f)) ?? council.filter((c) => c !== w.attacker).sort((a, b) => d.opinionOf(b, w.defender) - d.opinionOf(a, w.defender))[0];
            if (sponsor && d.opinionOf(sponsor, w.defender) > 10) {
              open('UNSC', 'UN', 'SANCTION', sponsor, { target: w.attacker }, now);
              return;
            }
          }
          if ((w.attackerExhaustion + w.defenderExhaustion) / 2 > 0.55 && !recent('CEASEFIRE', undefined, pk) && !s.demands[pk]) {
            open('UNSC', 'UN', 'CEASEFIRE', 'UN', { war: pk }, now);
            return;
          }
        }
      }
    },
    {
      name: 'aetherion-orgs',
      version: 1,
      storage: deferredStorage(),
      partialize: (s) => ({ custom: s.custom, open: s.open, history: s.history, credibility: s.credibility, vetoes: s.vetoes, demands: s.demands, licences: s.licences, seq: s.seq, lastMonth: s.lastMonth }),
      onRehydrateStorage: () => (st) => st && publish(st.custom),
    },
  ),
);
