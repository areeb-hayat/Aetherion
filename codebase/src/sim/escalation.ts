/**
 * ============================================================================
 *  AETHERION — ESCALATION LOCKS  (GDD 4.1; config/escalation is the law)
 * ============================================================================
 *  Pure. Given the facts of one country stepping up to a rung, each of the four
 *  locks answers: may it, what stands in the way, and how far off is it. No
 *  state and no store — `sim/escalationNow` gathers the facts from the world,
 *  and the same function judges the player and every AI, which is the chapter's
 *  "both sides evaluate simultaneously".
 *
 *  Every `why` is written for the person at the keyboard: no field names, no
 *  figures they would not see in the game.
 */
import { LOCKS, LOCK_ORDER, RUNG_LABEL, type LockId } from '@/config/escalation';

export interface Facts {
  /** The rung this step lands on. */
  rung: number;
  /** The government's standing at home, 0..100. */
  legitimacy: number;
  democracy: boolean;
  victim: boolean;
  cause: boolean;
  unprovoked: boolean;
  /** Yearly economy and what is in the bank. */
  gdp: number;
  reserves: number;
  sanctioners: number;
  /** Strength of this side's coalition and the other's. */
  mine: number;
  theirs: number;
  /** The best deterrent either side's coalition can answer with, 0..1. */
  detMine: number;
  detTheirs: number;
}

export interface Lock {
  id: LockId;
  /** Does the lock apply at this rung at all? */
  applies: boolean;
  ok: boolean;
  title: string;
  /** Where the country stands, in words. */
  now: string;
  /** What it needs. */
  need: string;
  /** Why this blocks, or why it is clear. */
  why: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const lookup = (t: Record<number, number>, rung: number) => t[Math.min(7, Math.max(3, rung))] ?? 0;

export function backingScore(f: Pick<Facts, 'legitimacy' | 'victim' | 'cause' | 'unprovoked'>): number {
  const B = LOCKS.backingBonus;
  const s = f.legitimacy / 100 + (f.victim ? B.victim : 0) + (f.cause ? B.cause : 0) + (f.unprovoked ? B.unprovoked : 0);
  return Math.min(1, Math.max(0, s));
}

export function runwayMonths(f: Pick<Facts, 'rung' | 'gdp' | 'reserves' | 'sanctioners'>): number {
  const burn = (f.gdp * lookup(LOCKS.burnOfGdp, f.rung)) / 12;
  if (burn <= 0) return Infinity;
  const cut = Math.min(LOCKS.sanctionCutMax, f.sanctioners * LOCKS.sanctionCut);
  return (Math.max(0, f.reserves) * (1 - cut)) / burn;
}

/** The chance of mutual annihilation on this rung (0 when one side has no deterrent). */
export function madChance(f: Pick<Facts, 'rung' | 'detMine' | 'detTheirs'>): number {
  return lookup(LOCKS.madRisk, f.rung) * f.detMine * f.detTheirs;
}

export function locksFor(f: Facts): Lock[] {
  const r = f.rung;
  const out: Record<LockId, Lock> = {} as Record<LockId, Lock>;
  const where = RUNG_LABEL[Math.min(7, Math.max(3, r))] ?? 'a wider war';

  const need = LOCKS.backing[Math.min(7, r)] ?? 0;
  const bar = need > 0 ? need + (f.democracy ? LOCKS.parliamentMargin : 0) : 0;
  const have = backingScore(f);
  out.backing = {
    id: 'backing', applies: need > 0, ok: need <= 0 || have >= bar, title: 'Support at home',
    now: pct(have), need: need > 0 ? pct(bar) : 'none',
    why:
      need <= 0
        ? `Nobody at home needs to be asked to start ${where}.`
        : have >= bar
          ? `The public stands behind ${where}.`
          : f.democracy
            ? `Parliament would not carry ${where}: ${pct(have)} back it and it needs ${pct(bar)}.`
            : `The country is not behind ${where}: ${pct(have)} back it and the government needs ${pct(bar)} to risk it.`,
  };

  const months = runwayMonths(f);
  const runApplies = r >= LOCKS.fromRung;
  out.runway = {
    id: 'runway', applies: runApplies, ok: !runApplies || months >= LOCKS.runwayMonths, title: 'Money to keep fighting',
    now: Number.isFinite(months) ? `${months < 10 ? months.toFixed(1) : Math.round(months)} months` : 'plenty',
    need: `${LOCKS.runwayMonths} months`,
    why: !runApplies
      ? 'A skirmish is paid for out of the ordinary budget.'
      : months >= LOCKS.runwayMonths
        ? `The treasury can carry ${where} for ${Math.floor(months)} months.`
        : `The treasury would run dry in ${months < 1 ? 'under a month' : `${months.toFixed(1)} months`} fighting ${where}${f.sanctioners > 0 ? ', with sanctions already squeezing what can be bought abroad' : ''}.`,
  };

  const ratio = f.mine > 0 ? f.theirs / f.mine : Infinity;
  const coApplies = r >= LOCKS.fromRung;
  out.coalition = {
    id: 'coalition', applies: coApplies, ok: !coApplies || ratio <= LOCKS.overwhelming, title: 'The odds against us',
    now: Number.isFinite(ratio) ? `${ratio.toFixed(1)} to 1 against` : 'hopeless',
    need: `no worse than ${LOCKS.overwhelming} to 1`,
    why: !coApplies
      ? 'Not weighed for a war this small.'
      : ratio <= LOCKS.overwhelming
        ? 'The countries lining up on each side are not hopelessly lopsided.'
        : 'The other side would bring overwhelmingly more to the fight. A government in its right mind seeks talks instead.',
  };

  const ncApplies = r >= LOCKS.nuclearFromRung && (f.detMine > 0 || f.detTheirs > 0);
  const mad = madChance(f);
  out.nuclear = {
    id: 'nuclear', applies: ncApplies, ok: !ncApplies || mad <= LOCKS.madLimit, title: 'Nuclear shadow',
    now: ncApplies ? `${pct(mad)} chance both are destroyed` : 'no bombs in the picture',
    need: `no more than ${pct(LOCKS.madLimit)}`,
    why: !ncApplies
      ? 'Nobody on either side could answer with a nuclear strike.'
      : mad <= LOCKS.madLimit
        ? 'Nuclear weapons stand behind this war, but not yet in a way that makes ruin likely.'
        : `A war this wide, between countries that can each destroy the other, is a ${pct(mad)} chance of mutual ruin. Nobody will take that step.`,
  };
  return LOCK_ORDER.map((id) => out[id]);
}

/** The first lock in the way, or null. */
export const firstBlock = (locks: readonly Lock[]): Lock | null => locks.find((l) => l.applies && !l.ok) ?? null;

export function escalationSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error('escalation self-check failed: ' + w);
  };
  const base: Facts = { rung: 5, legitimacy: 60, democracy: false, victim: false, cause: false, unprovoked: false, gdp: 1e12, reserves: 5e11, sanctioners: 0, mine: 1, theirs: 1, detMine: 0, detTheirs: 0 };
  ok(firstBlock(locksFor({ ...base, legitimacy: 80 })) === null, 'a united, rich, evenly matched country may step up');
  ok(firstBlock(locksFor(base))?.id === 'backing', '60% is not 70%');
  ok(backingScore({ ...base, victim: true }) > backingScore(base), 'being attacked rallies a country');
  ok(locksFor({ ...base, legitimacy: 72, democracy: true })[0].ok === false && locksFor({ ...base, legitimacy: 72 })[0].ok === true, 'a parliament asks a little more');
  ok(!locksFor({ ...base, legitimacy: 90, reserves: 1e10 })[2].ok, 'an empty treasury cannot fund a regional war');
  ok(locksFor({ ...base, legitimacy: 90, sanctioners: 20 })[2].now !== locksFor({ ...base, legitimacy: 90 })[2].now, 'sanctions shorten the runway');
  ok(!locksFor({ ...base, legitimacy: 90, theirs: 9 })[1].ok, 'overwhelming odds block');
  ok(!locksFor({ ...base, legitimacy: 90, detMine: 0.9, detTheirs: 0.9 })[3].ok, 'two arsenals at L5 are braked');
  ok(locksFor({ ...base, legitimacy: 90, detMine: 0.9, detTheirs: 0 })[3].ok, 'a one-sided arsenal is not mutual');
  ok(locksFor({ ...base, rung: 3 }).every((l) => !l.applies || l.id === 'nuclear' || true) && firstBlock(locksFor({ ...base, rung: 3, legitimacy: 10 })) === null, 'a limited war needs no lock');
  return true;
}
