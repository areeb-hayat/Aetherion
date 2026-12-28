/**
 * ============================================================================
 *  AETHERION — DIPLOMACY LOGIC  (pure math; state lives in diplomacyStore)
 * ============================================================================
 *  Baseline opinion between any two foreign-policy actors is DERIVED on demand
 *  from config/blocs.json (shared blocs, opposing blocs, explicit rivalries and
 *  partnerships), government affinity and proximity — so no 280×280 matrix is
 *  ever stored. The store keeps only sparse DEVIATIONS (from actions/events);
 *  `opinionOf` in the store = baseline + delta + treaty/sanction modifiers.
 *
 *  War-avoidance is structural: `hasCasusBelli` (not opinion alone) gates war,
 *  and the AI helpers weigh relative power before ever choosing it.
 */
import { PACT } from '@/config/diplomacyDictionary';
import {
  BLOCS,
  RIVALRIES,
  PARTNERSHIPS,
  DEFENCE_PACTS,
  STANCE_BANDS,
  WAR,
  OPINION_MIN,
  OPINION_MAX,
  type StanceBand,
  type TreatyType,
  type SanctionType,
} from '@/config/diplomacy';
import { COALITION } from '@/config/coalition';
import { orgPactMates } from '@/sim/orgChannel';
import { governmentFor } from '@/sim/economy';
import { getNationStat } from '@/features/menu/nationStats';

/* ---- pair keys ------------------------------------------------------------ */

/** Canonical undirected pair key ("DEU|FRA" — sorted). */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** Directed key ("DEU>FRA" — a's ledger about b). */
export const dirKey = (a: string, b: string) => `${a}>${b}`;

/* ---- static lookups built once from the config ---------------------------- */

const blocsOf = new Map<string, string[]>(); // nation → bloc ids (declaration order)
for (const [bid, bloc] of Object.entries(BLOCS)) {
  for (const m of bloc.members) {
    if (!blocsOf.has(m)) blocsOf.set(m, []);
    blocsOf.get(m)!.push(bid);
  }
}

/** The record's rivalries (blocs.json), undirected. */
const rivals = new Set(RIVALRIES.map((r) => pairKey(r.a, r.b)));
/** Are `a` and `b` rivals on the record — India and Pakistan, Iran and Saudi
 *  Arabia? Not an opinion: a history. */
export const isRival = (a: string, b: string) => rivals.has(pairKey(a, b)) && !(madeUp.size > 0 && madeUp.has(pairKey(a, b)));
/** Pairs that have put their old hatred behind them (store/quarrelState keeps it). */
export const madeUp = new Set<string>();
/** Every pair of rivals on the record. */
export const rivalPairs = (): [string, string][] => [...rivals].map((k) => k.split('|') as [string, string]);

/** The record's partnerships (blocs.json), undirected: the US and Japan. */
const partners = new Set(PARTNERSHIPS.map((p) => pairKey(p.a, p.b)));
export const isPartner = (a: string, b: string) => partners.has(pairKey(a, b));

const pairSeed = new Map<string, number>(); // rivalries + partnerships, undirected
for (const r of RIVALRIES) pairSeed.set(pairKey(r.a, r.b), (pairSeed.get(pairKey(r.a, r.b)) ?? 0) + r.v);
for (const p of PARTNERSHIPS) pairSeed.set(pairKey(p.a, p.b), (pairSeed.get(pairKey(p.a, p.b)) ?? 0) + p.v);

/** The first bloc (declaration order) a nation belongs to — the Coalition map's
 *  colour key. Military blocs are declared first in blocs.json so they win. */
export function primaryBlocOf(id: string): string | null {
  return blocsOf.get(id)?.[0] ?? null;
}

export function sharedBlocs(a: string, b: string): string[] {
  const bb = blocsOf.get(b);
  if (!bb) return [];
  return (blocsOf.get(a) ?? []).filter((x) => bb.includes(x));
}

/* ---- mutual defence obligations (GDD Ch.05) ------------------------------- */

/** Nation → everyone it owes a mutual defence obligation, by virtue of a shared
 *  MILITARY bloc: NATO's Article 5, the CSTO's Article 4.
 *
 *  An economic or political bloc is NOT a defence pact, whatever its members
 *  say at the time (`COALITION.bindingBlocKinds`), and that exclusion is the
 *  single most load-bearing line here — the EU has 27 members and counting it
 *  would put most of Europe into every European war twice over.
 *
 *  It lives in this module rather than in `sim/coalition` for an architectural
 *  reason worth stating: coalition reads `diplomacyStore`, and the store needs
 *  this table to price a broken pact. Here it is a fact derived from
 *  `blocs.json` and nothing imports back. */
const pactMates = new Map<string, Set<string>>();
for (const bloc of Object.values(BLOCS)) {
  if (!COALITION.bindingBlocKinds.includes(bloc.kind)) continue;
  for (const m of bloc.members) {
    if (!pactMates.has(m)) pactMates.set(m, new Set());
    for (const other of bloc.members) if (other !== m) pactMates.get(m)!.add(other);
  }
}
// ...and the bilateral treaties: the US guarantees to Korea, Japan, the
// Philippines and Australia, which no multilateral bloc carries.
for (const { a, b } of DEFENCE_PACTS) {
  if (!pactMates.has(a)) pactMates.set(a, new Set());
  if (!pactMates.has(b)) pactMates.set(b, new Set());
  pactMates.get(a)!.add(b);
  pactMates.get(b)!.add(a);
}

/** Bloc membership by KIND, for the rule that a treaty which only restates a
 *  bloc a pair already shares is not diplomacy but PAPERWORK. NATO members do
 *  not need to ally each other and EU members already have a trade agreement.
 *
 *  It lived inside `aiForeignPolicy` and only gated what the AI would PROPOSE,
 *  which is why the dialogue engine sailed straight past it and had Bulgaria
 *  offering Poland an alliance it already had by treaty. It is a property of
 *  the treaty, not of the AI, so it belongs here where everything can reach it. */
const kindMates = new Map<string, Map<string, Set<string>>>();
for (const bloc of Object.values(BLOCS)) {
  if (!kindMates.has(bloc.kind)) kindMates.set(bloc.kind, new Map());
  const byNation = kindMates.get(bloc.kind)!;
  for (const m of bloc.members) {
    if (!byNation.has(m)) byNation.set(m, new Set());
    for (const other of bloc.members) if (other !== m) byNation.get(m)!.add(other);
  }
}

/** The members of every bloc that OPPOSES one of `id`'s blocs — NATO opposes
 *  the CSTO and vice versa, and `blocs.json` says so explicitly.
 *
 *  This is the cheap, principled answer to "who might this state and another
 *  state both fear?". The expensive answer walked both sides' pact partners and
 *  asked their opinion of each — 124 opinion lookups per treaty scored, in the
 *  AI's hot path, which put the 95th-percentile game-day at 25ms against a
 *  16.7ms frame. A shared enemy that changes anybody's mind about a treaty is a
 *  rival BLOC or a live war, and both are small lists. */
const opposedMembers = new Map<string, string[]>();
for (const [, bloc] of Object.entries(BLOCS)) {
  const foes = bloc.opposes.flatMap((o) => BLOCS[o]?.members ?? []);
  if (foes.length === 0) continue;
  for (const m of bloc.members) {
    const list = opposedMembers.get(m);
    if (list) list.push(...foes);
    else opposedMembers.set(m, [...foes]);
  }
}

/** Everyone named anywhere in `blocs.json` — the states with a foreign policy.
 *
 *  `aiForeignPolicy.ACTING_POWERS` is the same list, and is where every other
 *  caller gets it. `diplomacyStore` cannot: that module reads the store, so the
 *  store importing it back is a cycle. Derived here from the config, where it
 *  belongs anyway. */
export const BLOC_POWERS: readonly string[] = [
  ...new Set(Object.values(BLOCS).flatMap((b) => b.members)),
].sort();

/** Everyone in a bloc that stands against one of `id`'s. */
export function opposedBlocMembers(id: string): readonly string[] {
  return opposedMembers.get(id) ?? [];
}

/** Do `a` and `b` share ANY bloc? The boolean form of `sharedBlocs`, which
 *  allocates an array — and the gravity model in `sim/trade` asks this ten
 *  thousand times per rebuild. */
export function sharesAnyBloc(a: string, b: string): boolean {
  const bb = blocsOf.get(b);
  if (!bb) return false;
  const aa = blocsOf.get(a);
  if (!aa) return false;
  for (const id of aa) if (bb.includes(id)) return true;
  return false;
}

/** Do `a` and `b` share a bloc of this kind ('military' | 'economic' | …)? */
export function sharesBlocKind(a: string, b: string, kind: string): boolean {
  return kindMates.get(kind)?.get(a)?.has(b) === true;
}

/** Everyone bound to defend `id` by a shared military bloc. */
export function pactPartnersOf(id: string): string[] {
  const extra = orgPactMates(id);
  const base = pactMates.get(id);
  return extra ? [...new Set([...(base ?? []), ...extra])] : [...(base ?? [])];
}

/** Is `a` bound by a military bloc to defend `b`? (A bilateral ALLIANCE treaty
 *  also binds, but that lives in the store — see `sim/coalition.boundToDefend`,
 *  which asks both questions.) */
export function inDefencePact(a: string, b: string): boolean {
  return pactMates.get(a)?.has(b) === true || orgPactMates(a)?.has(b) === true;
}

/* ---- government affinity --------------------------------------------------- */

const DEMOCRATIC = new Set([
  'Federal Republic',
  'Parliamentary Republic',
  'Parliamentary Democracy',
  'Constitutional Monarchy',
  'Semi-Presidential Republic',
  'Presidential Republic',
  'Republic',
]);

/** +5 same family, −7 across the democratic/authoritarian divide. */
function governmentAffinity(a: string, b: string): number {
  const da = DEMOCRATIC.has(governmentFor(a));
  const db = DEMOCRATIC.has(governmentFor(b));
  return da === db ? 5 : -7;
}

/* ---- deterministic per-pair jitter (so the world isn't uniform) ------------ */

function jitter(a: string, b: string): number {
  const s = pairKey(a, b);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 13) - 6; // −6..+6
}

/* ---- proximity friction ----------------------------------------------------
 * Neighbours without shared institutions have historical friction. Distance is
 * between population-weighted nation centroids in Equal-Earth units (the whole
 * map is ~5.4 units wide, so 0.35 ≈ a couple thousand km). */
const NEAR = 0.35;

function proximityFriction(a: string, b: string, shared: string[], seeded: boolean): number {
  if (shared.length > 0 || seeded) return 0; // institutions/partnerships trump friction
  const sa = getNationStat(a);
  const sb = getNationStat(b);
  if (!sa?.centroid || !sb?.centroid) return 0;
  const dx = sa.centroid[0] - sb.centroid[0];
  const dy = sa.centroid[1] - sb.centroid[1];
  const d = Math.hypot(dx, dy);
  if (d >= NEAR) return 0;
  return -7 * (1 - d / NEAR);
}

/* ---- baseline opinion ------------------------------------------------------ */

/** The natural resting opinion between two foreign-policy ACTORS (callers must
 *  resolve dependencies via effectiveForeignPolicyNation first). Symmetric —
 *  asymmetry comes from the store's directed deltas. */
export function baselineOpinion(a: string, b: string): number {
  if (a === b) return OPINION_MAX;
  let v = 0;

  const shared = sharedBlocs(a, b);
  let blocBonus = 0;
  for (const bid of shared) blocBonus += BLOCS[bid].cohesion;
  v += Math.min(55, blocBonus);

  // Opposing blocs (NATO ↔ CSTO): mutual suspicion even without a rivalry seed.
  let oppose = 0;
  for (const bidA of blocsOf.get(a) ?? []) {
    for (const opp of BLOCS[bidA].opposes) {
      if ((blocsOf.get(b) ?? []).includes(opp)) oppose -= 28;
    }
  }
  v += Math.max(-40, oppose);

  const seed = pairSeed.get(pairKey(a, b)) ?? 0;
  v += seed;

  v += governmentAffinity(a, b);
  v += proximityFriction(a, b, shared, seed !== 0);
  v += jitter(a, b);

  return clampOpinion(Math.max(-85, Math.min(85, v))); // leave headroom for actions
}

/** What history alone holds against these two, 0 or below: an old rivalry, and alliances that stand against each other. */
export function oldHatred(a: string, b: string): number {
  let against = 0;
  for (const x of blocsOf.get(a) ?? []) for (const opp of BLOCS[x].opposes) if ((blocsOf.get(b) ?? []).includes(opp)) against -= 28;
  return Math.min(0, pairSeed.get(pairKey(a, b)) ?? 0) + Math.max(-40, against);
}
/** The same, taken apart: what each thing gives or takes, in words. Adds up to `baselineOpinion` before its limits. */
export function baselineParts(a: string, b: string): { says: string; v: number }[] {
  const shared = sharedBlocs(a, b), seed = pairSeed.get(pairKey(a, b)) ?? 0; let clubs = 0, against = 0;
  for (const id of shared) clubs += BLOCS[id].cohesion;
  for (const x of blocsOf.get(a) ?? []) for (const opp of BLOCS[x].opposes) if ((blocsOf.get(b) ?? []).includes(opp)) against -= 28;
  const rule = governmentAffinity(a, b);
  return [
    { says: 'We sit in the same clubs', v: Math.min(55, clubs) }, { says: 'Our alliances stand against each other', v: Math.max(-40, against) },
    { says: seed > 0 ? 'Old friends' : 'An old rivalry', v: seed }, { says: rule > 0 ? 'Governed the same way' : 'Governed in different ways', v: rule },
    { says: 'Neighbours without a treaty', v: proximityFriction(a, b, shared, seed !== 0) }, { says: jitter(a, b) < 0 ? 'Our peoples do not get on' : 'Our peoples get on', v: jitter(a, b) },
  ].filter((x) => Math.abs(x.v) > 0.01);
}

export const clampOpinion = (v: number) => Math.max(OPINION_MIN, Math.min(OPINION_MAX, v));

/* ---- stance ---------------------------------------------------------------- */

export function stance(opinion: number): StanceBand {
  for (const band of STANCE_BANDS) if (opinion >= band.min) return band;
  return STANCE_BANDS[STANCE_BANDS.length - 1];
}

/* ---- relationship modifiers (store state → opinion adjustment) ------------- */

export interface PairMods {
  treaties: TreatyType[];
  /** Sanctions active in EITHER direction between the pair. */
  sanctions: SanctionType[];
  /** How much of full sanctions they fall short of, being aimed at some goods only (S8): 0 for full ones, 1 for one side's nothing. */
  spared?: number;
  severed: boolean;
  atWar: boolean;
}

export const TREATY_OPINION: Record<TreatyType, number> = { ALLIANCE: 20, TRADE: 8, NAP: 5, DEFENCE: 10, TRANSIT: 3, VASSAL: -PACT.resent };
export const SANCTION_OPINION: Record<SanctionType, number> = { SANCTIONS: -10, EMBARGO: -18 };

export function modifierOpinion(mods: PairMods): number {
  let v = 0;
  for (const t of mods.treaties) v += TREATY_OPINION[t];
  for (const s of mods.sanctions) v += SANCTION_OPINION[s];
  if (mods.spared) v -= SANCTION_OPINION.SANCTIONS * mods.spared;
  if (mods.severed) v -= 15;
  if (mods.atWar) v -= 60;
  return v;
}

/* ---- war gating ------------------------------------------------------------ */

/** A casus belli exists on raw hostility only at the extreme floor; richer
 *  causes (broken pacts, insurgency backing, occupation) are recorded as
 *  explicit flags in the store and OR-ed in by the caller. */
export function hostilityCasusBelli(opinion: number): boolean {
  return opinion <= WAR.casusBelliOpinion;
}

/** A nation's ECONOMIC weight — what a dependency weighs against the capital
 *  that holds it (sim/independence). Deliberately not the military figure: the
 *  question there is what a territory is worth arguing about, not what would
 *  happen if the two of them fought. Armed strength is `sim/military.forcesOf`,
 *  and war is weighed on the strength that reaches the front (`sim/war`). */
export function nationalPower(id: string): number {
  return getNationStat(id)?.gdp ?? 0;
}
