/**
 * A RAID AND WHAT MEETS IT (owner, 2026-12-27: "set up a realistic engine for air defense"; pure).
 * The aircraft of a raid are counted one by one. They pass, in this order:
 *   fighters   those on patrol, and those that get up in time. Escorts tie them down; the ones left over fall on the strike aircraft.
 *   sites      every air defence site on the way and over the target has so many shots a turn: more aircraft than shots, and the rest slip by.
 * Whoever meets them is shot down, or drops its bombs and goes home. Those that arrive each have their chance to hit, and one hit is enough.
 * `raidOdds` is the fair expectation the player reads before the word; `flyRaid` rolls it. Both use the same sums, so the question never promises something else.
 */
import { RAID } from '@/config/strikes';
import { roll } from '@/sim/luck';

export interface Wing { id: string; /** Aircraft that fly. */ craft: number; /** Worth of the whole squadron in a dogfight (power, model and training in it). */ punch: number; /** Worth in the air: what it takes to stop it. */ worth: number; /** Share of a site's fire that finds it (stealth, low flying). */ seen: number; /** Chance that one of its aircraft hits, once there. */ aim: number }
export interface Fighters { id: string; punch: number; craft: number; /** 1 on patrol, less when it has to get up first or has answered other raids this turn. */ ready: number }
export interface Site { id: string; /** Shots it has left this turn. */ shots: number; /** Chance one shot stops one aircraft that it sees plainly. */ chance: number; /** Share of the raid that passes it. */ share: number }
export interface Raid { strikers: readonly Wing[]; escorts: readonly Wing[]; fighters: readonly Fighters[]; sites: readonly Site[] }

export interface RaidOdds {
  /** Aircraft that set out to strike, and those of them that get there. */
  craft: number; arrive: number;
  /** 0..1: the target is hit. */
  chance: number;
  /** Aircraft lost, by unit, on either side. */
  lost: Map<string, number>;
  /** Shots each site fired, and what it brought down; what each fighter squadron brought down. */
  shots: Map<string, number>; by: Map<string, number>;
  /** Share stopped by fighters, and share of the rest stopped by the sites. */
  byFighters: number; bySites: number;
}
const sum = <T,>(l: readonly T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);

/** The sums, with each stage's fire times its luck (1: the fair expectation). */
function sums(r: Raid, luck: { air: number; ground: number }): RaidOdds {
  const craft = sum(r.strikers, (w) => w.craft), lost = new Map<string, number>(), shots = new Map<string, number>(), by = new Map<string, number>();
  const take = (id: string, n: number) => { if (n > 0) lost.set(id, (lost.get(id) ?? 0) + n); }, credit = (id: string, n: number) => { if (n > 0) by.set(id, (by.get(id) ?? 0) + n); };
  if (craft <= 0) return { craft: 0, arrive: 0, chance: 0, lost, shots, by, byFighters: 0, bySites: 0 };

  /* fighters: the escorts tie down their like, what is left over falls on the strike aircraft */
  const theirs = sum(r.fighters, (f) => f.punch * f.ready), each = sum(r.fighters, (f) => f.punch) / Math.max(1, sum(r.fighters, (f) => f.craft)), cover = sum(r.escorts, (e) => Math.max(e.punch, e.craft * each * RAID.ties)) * RAID.escort, own = sum(r.strikers, (w) => w.punch), worth = Math.max(1e-9, sum(r.strikers, (w) => w.worth));
  const free = theirs > 0 ? (theirs * theirs) / (theirs + cover + own * RAID.selfDefence) : 0;
  const byFighters = Math.min(RAID.fightersMost, 1 - Math.exp(-RAID.fighterBite * Math.sqrt(free / worth) * luck.air));
  // a dogfight costs both sides: more to the weaker one
  const ours = sum(r.escorts, (e) => e.punch) * RAID.escort + own * RAID.selfDefence, all = theirs + ours;
  if (theirs > 0 && all > 0) {
    for (const e of r.escorts) take(e.id, e.craft * RAID.dogfight * 2 * (theirs / all) * luck.air);
    const down = ours > 0 ? RAID.dogfight * 2 * (ours / all) * (2 - luck.air) : 0;
    for (const f of r.fighters) take(f.id, f.craft * f.ready * down);
    const n = sum(r.fighters, (f) => f.craft * f.ready * down); for (const e of [...r.escorts, ...r.strikers]) credit(e.id, (n * e.punch) / Math.max(1e-9, sum(r.escorts, (x) => x.punch) + own));
  }

  /* sites: every shot at one aircraft; past their shots, the rest slip by */
  const left = 1 - byFighters; let pass = 1; const hitBy: [string, number][] = [];
  for (const s of r.sites) {
    const over = craft * left * s.share; if (over <= 0 || s.shots <= 0 || s.chance <= 0) continue;
    const per = Math.min(RAID.shotsEach, s.shots / over), seen = sum(r.strikers, (w) => w.craft * w.seen) / craft, stop = s.share * (1 - (1 - Math.min(0.95, s.chance * seen * luck.ground)) ** per);
    shots.set(s.id, Math.min(s.shots, Math.ceil(over * per))); hitBy.push([s.id, pass * stop]); pass *= 1 - stop;
  }
  const bySites = 1 - pass;

  /* who is lost of those that were stopped */
  for (const w of r.strikers) take(w.id, w.craft * (byFighters * RAID.downedByFighters + left * bySites * RAID.downedBySites * (w.seen / Math.max(1e-9, sum(r.strikers, (x) => x.craft * x.seen) / craft))));
  if (theirs > 0) for (const f of r.fighters) credit(f.id, craft * byFighters * RAID.downedByFighters * ((f.punch * f.ready) / theirs));
  for (const [id, n] of hitBy) credit(id, craft * left * n * RAID.downedBySites);
  for (const w of r.strikers) if ((lost.get(w.id) ?? 0) > w.craft) lost.set(w.id, w.craft);

  /* what arrives */
  const through = left * pass, miss = r.strikers.reduce((k, w) => k * (1 - Math.min(0.95, w.aim)) ** (w.craft * through), 1);
  return { craft, arrive: craft * through, chance: Math.min(RAID.sure, 1 - miss), lost, shots, by, byFighters, bySites };
}
export const raidOdds = (r: Raid): RaidOdds => sums(r, { air: 1, ground: 1 });

/** So many aircraft, from a fair number and one roll: whole ones, sometimes none, seldom twice as many. */
export function wholeLost(fair: number, most: number, dice: number): number { const n = fair * (0.4 + 1.2 * dice); return Math.min(Math.round(most), Math.floor(n + ((dice * 7.31) % 1))); }

export interface RaidResult extends RaidOdds { hit: boolean }
/** The raid as it went: the day's luck in the air and on the ground, whole aircraft lost, and one roll for the target. */
export function flyRaid(r: Raid, seed: string): RaidResult {
  const o = sums(r, { air: 0.6 + 0.8 * roll(`${seed}|air`), ground: 0.6 + 0.8 * roll(`${seed}|ground`) }), lost = new Map<string, number>(), most = new Map<string, number>([...r.strikers, ...r.escorts, ...r.fighters].map((w) => [w.id, w.craft]));
  for (const [id, n] of o.lost) { const k = wholeLost(n, most.get(id) ?? n, roll(`${seed}|${id}`)); if (k > 0) lost.set(id, k); }
  return { ...o, lost, hit: o.arrive >= 0.5 && roll(`${seed}|hit`) < o.chance };
}

/** The chance that at least one of so many missiles that get past hits its mark. */
export const missileChance = (through: number, aim: number): number => (through < 0.5 ? 0 : Math.min(RAID.sure, 1 - (1 - Math.min(0.95, aim)) ** through));

export function airRaidSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`raid self-check failed: ${w}`); };
  const w = (id: string, n = 18, punch = 0.3): Wing => ({ id, craft: n, punch, worth: n / 18, seen: 1, aim: RAID.aim.strike }), f = (id: string, ready = 1): Fighters => ({ id, craft: 18, punch: 1, ready }), s = (id: string): Site => ({ id, shots: 48, chance: 0.14, share: 1 });
  const open = raidOdds({ strikers: [w('a')], escorts: [], fighters: [], sites: [] }), met = raidOdds({ strikers: [w('a')], escorts: [], fighters: [f('x'), f('y')], sites: [s('m')] }), safe = raidOdds({ strikers: [w('a')], escorts: [{ ...w('e'), punch: 1 }, { ...w('g'), punch: 1 }], fighters: [f('x'), f('y')], sites: [s('m')] });
  ok(open.chance > 0.9 && open.lost.size === 0, 'an open sky costs nothing and the target is as good as hit');
  ok(met.chance < open.chance && met.lost.get('a')! > 0 && met.lost.get('a')! < 9, 'a defended one costs aircraft, never the whole squadron');
  ok(safe.chance > met.chance && safe.lost.get('a')! < met.lost.get('a')!, 'escorts get more of them there, and home');
  const many = raidOdds({ strikers: [w('a'), w('b'), w('c')], escorts: [], fighters: [], sites: [{ ...s('m'), shots: 16 }] }); ok(many.bySites < raidOdds({ strikers: [w('a', 8)], escorts: [], fighters: [], sites: [{ ...s('m'), shots: 16 }] }).bySites, 'a site has only so many shots');
  ok(flyRaid({ strikers: [w('a')], escorts: [], fighters: [f('x')], sites: [] }, 'q').hit === flyRaid({ strikers: [w('a')], escorts: [], fighters: [f('x')], sites: [] }, 'q').hit, 'the same raid ends the same way');
  return true;
}
