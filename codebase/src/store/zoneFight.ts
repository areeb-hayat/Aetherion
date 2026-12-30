/**
 * ONE RECKONING FOR THE BATTLE AND FOR THE ODDS (docs/SPEC_CLEAR_PLAY.md 6). `reckon` is one day of a fight for one zone: the land war calls it with the brigades as they
 * stand and takes the losses off them; `playOut` calls it for days on end with copies of the same brigades and other luck, and counts how often the attacker wins. What is
 * promised is what happens, but for the luck.
 */
import { SNOW } from '@/config/seasons';
import { snowIn } from '@/sim/seasons';
import type { TerrainId } from '@/config/terrain';
import { engineersAt } from '@/store/unitStore';
import { jobOf } from '@/config/unitJobs';
import { work } from '@/sim/buildingChannel';
import { ELASTIC_OUTMATCH, FATIGUE, POSTURES } from '@/config/hardWar';
import { COMBAT, DETECTION, ROLES, TERRAIN_CLASS, TERRAIN_COMBAT, type TerrainClass } from '@/config/combat';
import { BATTLE, MORALE, SEA_WAR, SUPPLY as OUT, WEATHER } from '@/config/combatDictionary';
import { AMPHIBIOUS } from '@/config/naval';
import { ZONE_WAR } from '@/config/zoneWar';
import { flankBonus, reserveFire } from '@/sim/battle';
import { dayOfBattle, groundOfBattle, terrainClassOf, type DayOfBattle, type Fighter, type Ground } from '@/sim/combat';
import { commandSteadies } from '@/sim/commandChannel';
import { ageYears, competenceOf, fireFactor, moraleHold, moraleOf, skillOf, skillsFor } from '@/sim/competence';
import { neighbours } from '@/sim/graph';
import { airBonus, digIn, fatigueNow, stoodDays, synergy, tiredness, wearOn } from '@/sim/hold';
import { atHome } from '@/sim/homeChannel';
import { roll, swing, upset } from '@/sim/luck';
import { distanceKm, roadTier } from '@/sim/movement';
import { assaultFire } from '@/sim/siege';
import { mixOf } from '@/sim/skirmish';
import { supplyFactor } from '@/sim/supply';
import { shellsOf } from '@/store/shellsHook';
import { attritionOf, effectOfKind, groundOf } from '@/sim/terrain';
import { capitalProvinceOf } from '@/sim/territory';
import { TERRAIN_EFFECTS } from '@/config/terrain';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { badWeather } from '@/sim/weather';
import { landWorth } from '@/sim/worth';
import { zoneById, zoneProvince } from '@/sim/zones';
import { workingShields } from '@/store/shields';
import { skyReader } from '@/store/sky';
import { freshlyDrilled, unsureOf } from '@/store/training';
import { peoples } from '@/sim/peoples';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { coBelligerents, controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

/** A town so large that it is taken street by street: a capital, or the town of a province with that many people. */
const greatTown = (pid: number): boolean => { const p = useWorldStore.getState().provinces.get(pid); return !!p && (p.data.population >= ZONE_WAR.city || capitalProvinceOf(p.nationId) === pid); };
/** What a zone's ground is for a fight: its streets if it is a great town, else its own terrain. */
export function classOfZone(zone: number): TerrainClass {
  const z = zoneById(zone); if (!z) return 'OPEN';
  return z.g.includes('urban') && greatTown(zoneProvince(zone)!) ? 'URBAN' : TERRAIN_CLASS[z.t] ?? 'OPEN';
}

/** Everything a fight for a zone hangs on besides the brigades in it. */
export interface Field {
  pid: number; zone: number; attacker: string; defender: string;
  cls: TerrainClass; ground: Ground; fort: number; mines: number;
  supportA: Fighter[]; supportD: Fighter[];
  skyA: number; skyD: number; shieldA: boolean; shieldD: boolean;
  froms: number;
  /** Multiplier on the attackers' fire in the streets of a surrounded city (1: no such thing). */
  streets: number;
  /** ...and over ground that lies under snow (1: none lies there). */
  snow: number;
  /** The first day only: defenders nobody had seen; troops coming ashore, and what that leaves of their fire. */
  ambush: boolean; ashore: number;
  unsure: number;
}
/** How far the fight has come. */
export interface Tide { since: number; start: number; startD: number; resA: number; resD: number }
export interface Reckoned {
  day: DayOfBattle; bad: boolean; ambush: boolean; ashore: number;
  compA: number; compD: number; mixA: number; mixD: number; airA: number; airD: number; flank: number; freshA: number; freshD: number; luckA: number; luckD: number; up: number; weakIsAtt: boolean;
}

/** The day's view of the whole war: what each brigade fights at, whose sky it is, and the field of any fight. Made once a day, or once for a set of odds. */
export function battlefield(units: readonly Unit[], gameHours: number) {
  // What a turn of quiet gives back to its heart: more in an army base of its own (config/combatDictionary MORALE).
  let barracks: Set<string> | null = null;
  const bases = () => (barracks ??= new Set(useUnitStore.getState().installations.filter((i) => i.kind === 'ACADEMY').map((i) => `${i.nation}:${i.province}`)));
  const heart = (u: Unit, h = gameHours) => moraleOf(u, h, (bases().has(`${u.nation}:${u.location}`) ? MORALE.basePerTurn : MORALE.restPerTurn) + atHome(u.nation).heart);
  const shells = new Map<string, boolean>(), noShells = (n: string) => { let v = shells.get(n); if (v === undefined) shells.set(n, (v = !shellsOf(n))); return v; };
  // who has kin on the other side fights with half a heart
  const torn = new Map<string, number>(), kinDrag = (n: string) => { let v = torn.get(n); if (v === undefined) { v = 1; for (const w of Object.values(useDiplomacyStore.getState().wars)) if (w.attacker === n || w.defender === n) v = Math.min(v, peoples.heart(n, w.attacker === n ? w.defender : w.attacker)); torn.set(n, v); } return v; };
  /** What it fights at: what it is worth, at the supply it has, worn by fatigue and, if it holds the ground, by how long it has had to dig in. */
  const fighter = (u: Unit, defending = false, h = gameHours): Fighter => {
    const dig = defending ? digIn(stoodDays(u, h) * (engineersAt(u.nation, u.location) ? 2 : 1), u.posture, groundOf(u.location).scores.building) : 0;
    return {
      id: u.id, type: u.type, model: u.model, kit: u.kit, posture: u.posture,
      power: landWorth(u) * kinDrag(u.nation) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0) * ((u.supply ?? 1) <= 0 && (u.food ?? OUT.carries) <= OUT.carries - OUT.ammoTurns ? OUT.fireWhenOut : 1) * (noShells(u.nation) ? OUT.noShells : 1) * ((u.shaken ?? 0) > h || heart(u, h) < MORALE.rout ? 0.6 : 1),
      edge: tiredness(fatigueNow(u, h)) * fireFactor(competenceOf(u, h)) * (1 + dig),
    };
  };
  // The sky and its shield over each district (slice 12a): combat air patrols by side, and where air-defence batteries stand. Read once.
  let sky: ReturnType<typeof skyReader> | null = null, sites: ReturnType<typeof workingShields> | null = null;
  const samAt = new Map<string, Set<number>>();
  const skyOver = (pid: number, side: (n: string) => boolean): number => (sky ??= skyReader(units))(pid, side);
  const shieldOver = (pid: number, side: (n: string) => boolean): boolean => {
    if (!sites) {
      sites = workingShields().filter((x) => x.effectiveness > 0);
      for (const u of units) if (isActive(u) && u.strength > 0 && (u.type === 'SAM_LONG' || u.type === 'SAM_MEDIUM')) (samAt.get(u.nation) ?? samAt.set(u.nation, new Set()).get(u.nation)!).add(u.location);
    }
    for (const x of sites) if (side(x.nation) && (x.pid === pid || distanceKm(x.pid, pid) <= x.km)) return true;
    for (const [n, set] of samAt) {
      if (!side(n)) continue;
      if (set.has(pid)) return true;
      for (const nb of neighbours(pid)) if (set.has(nb)) return true;
    }
    return false;
  };
  let guns: Map<number, Unit[]> | null = null, foot: Map<number, Set<string>> | null = null;
  const sameSide = (a: string, b: string) => a === b || coBelligerents(a, b);
  /** Artillery in the province or next door, on its own side's ground and out of contact, fires into the fight. */
  const support = (pid: number, nation: string, inIt: ReadonlySet<string>): Fighter[] => {
    if (!guns || !foot) {
      guns = new Map(); foot = new Map();
      for (const u of units) {
        if (domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
        if (ROLES[u.type]?.support) (guns.get(u.location) ?? guns.set(u.location, []).get(u.location)!).push(u); else (foot.get(u.location) ?? foot.set(u.location, new Set()).get(u.location)!).add(u.nation);
      }
    }
    const out: Fighter[] = [];
    for (const q of [pid, ...neighbours(pid)]) for (const u of guns.get(q) ?? []) {
      if (!sameSide(u.nation, nation) || u.posture === 'WITHDRAW' || inIt.has(u.id)) continue;
      // next door only from ground of its own side with no enemy on it; in the province itself behind its own brigades
      if (q === pid ? [...(foot.get(q) ?? [])].some((n) => sameSide(n, nation)) : sameSide(controllerOf(q), nation) && ![...(foot.get(q) ?? [])].some((n) => mapEnemies(n, nation))) out.push(fighter(u));
    }
    return out;
  };
  /** The field of a fight for a zone. `fort`: what the ground was made into, in fort levels, for whoever holds the province. `x`: what only the land war knows of this day. */
  const fieldOf = (pid: number, zone: number, attackers: readonly Unit[], holders: readonly Unit[], fort: number, x: { ambush?: boolean; landed?: ReadonlySet<string>; dropped?: ReadonlySet<string>; city?: boolean } = {}): Field => {
    const attacker = attackers[0].nation, defender = holders[0]?.nation ?? controllerOf(pid), holder = controllerOf(pid), p = useWorldStore.getState().provinces.get(pid)!;
    const isAtt = (n: string) => n === attacker || (coBelligerents(n, attacker) && mapEnemies(n, defender)), isDef = (n: string) => sameSide(n, defender) && mapEnemies(n, attacker);
    const landed = attackers.filter((a) => x.landed?.has(a.id)), assault = landed.length > 0;
    const froms = assault ? [] : [...neighbours(pid)].filter((nb) => sameSide(controllerOf(nb), attacker));
    const cls: TerrainClass = x.city ? 'URBAN' : classOfZone(zone), base = groundOfBattle(p, froms, (q) => roadTier(q)), z = zoneById(zone);
    // the province's ground is the way in; the zone's own ground is where they stand
    const own = z ? (effectOfKind(z.t, 'defence') / TERRAIN_COMBAT[TERRAIN_CLASS[z.t] ?? 'OPEN'].defence) / (groundOfBattle(p, []).defence || 1) : 1;
    const skyA = skyOver(pid, isAtt), skyD = skyOver(pid, isDef), inIt = new Set([...attackers, ...holders].map((u) => u.id)), supportA = support(pid, attacker, inIt), supportD = support(pid, defender, inIt);
    const hands = x.city ? [...attackers, ...supportA.flatMap((f) => units.find((u) => u.id === f.id) ?? [])].filter((u) => skillsFor(u.type).includes('siege')) : [];
    // coming ashore: the crossing itself, guns on the beach, an enemy sky; paratroops land light instead. Troops trained for it lose less.
    const fromAir = assault && landed.every((a) => x.dropped?.has(a.id)), marines = landed.filter((a) => skillsFor(a.type).includes('amphibious'));
    const drilled = marines.length ? fireFactor(marines.reduce((n, a) => n + skillOf(a, 'amphibious', gameHours), 0) / marines.length) : 1;
    const beach = !assault ? 0 : 1 - landed.filter((a) => !fromAir && jobOf(a)?.ashore).length / landed.length;
    const ashore = !assault ? 1 : 1 - beach * (1 - Math.min(1, drilled * (fromAir ? SEA_WAR.drop.light
      : (1 - AMPHIBIOUS.assaultPenalty) * (units.some((q) => q.type === 'COASTAL' && q.strength > 0 && isDef(q.nation) && (q.location === pid || neighbours(pid).includes(q.location))) ? SEA_WAR.beach.shoreGuns : 1) * (skyD > skyA ? SEA_WAR.beach.enemySky : 1))));
    return {
      pid, zone, attacker, defender, cls, ground: { ...base, defence: base.defence * own, abreast: Math.min(base.abreast, ZONE_WAR.width[cls]) },
      fort: sameSide(defender, holder) ? fort + work.duty(holder, 'fight', pid) : 0, mines: sameSide(defender, holder) ? (useUnitStore.getState().mines[pid] ?? 0) * (attackers.some((a) => jobOf(a)?.engineers) ? 0.3 : 1) : 0,
      supportA, supportD, skyA, skyD, shieldA: shieldOver(pid, isAtt), shieldD: shieldOver(pid, isDef), froms: froms.length,
      streets: x.city ? assaultFire(hands.length ? hands.reduce((n, u) => n + skillOf(u, 'siege', gameHours), 0) / hands.length : null) : 1,
      snow: 1 - (z ? snowIn(pid, gameHours, z.t) * (SNOW.march[z.t as TerrainId] ? SNOW.fire.high : SNOW.fire.plain) * (attackers.reduce((n, a) => n + (jobOf(a)?.climbs ? SNOW.climbers : 1), 0) / attackers.length) : 0),
      ambush: !!x.ambush, ashore, unsure: unsureOf(attacker, holder),
    };
  };
  return { heart, fighter, skyOver, shieldOver, fieldOf };
}
export type Battlefield = ReturnType<typeof battlefield>;

const mean = (l: readonly Unit[], f: (u: Unit) => number): number => l.reduce((n, u) => n + f(u), 0) / Math.max(1, l.length);
/** Does close country hide a force that nobody has seen? */
export const hides = (pid: number, zone: number, least: number): boolean => TERRAIN_COMBAT[classOfZone(zone)].close || TERRAIN_COMBAT[terrainClassOf(useWorldStore.getState().provinces.get(pid)!)].close || groundOf(pid).scores.concealment >= least;

/** One day of the fight. `seed`: this day's luck; `fate`: the luck of the whole battle, the same every day of it. */
export function reckon(b: Battlefield, f: Field, attackers: readonly Unit[], holders: readonly Unit[], tide: Tide | undefined, h: number, seed: string, fate: string): Reckoned {
  const attF = attackers.map((u) => b.fighter(u, false, h)), defF = holders.map((u) => b.fighter(u, true, h)), first = !tide || h - tide.since < 1e-6;
  const ambush = first && f.ambush, ashore = first ? f.ashore : 1, bad = badWeather(f.pid, h), sky = bad ? WEATHER.fire : 1;
  // seeded luck (S1): the day's swing for each side, wider when the fight is uncertain; an upset only when enough factors line up
  const unc = (bad ? 1 : 0) + (ambush ? 1 : 0) + (ashore < 1 ? 1 : 0) + (attackers.some((u) => u.strength < 0.5) ? 1 : 0) + f.unsure;
  const compA = mean(attackers, (u) => competenceOf(u, h)), compD = mean(holders, (u) => competenceOf(u, h)), ageA = mean(attackers, (u) => ageYears(u, h)), ageD = mean(holders, (u) => ageYears(u, h));
  const powA = attF.reduce((n, x) => n + x.power, 0), powD = defF.reduce((n, x) => n + x.power, 0), weakIsAtt = powA < powD;
  const factors = [Math.abs(compA - compD) > 15 && (compA > compD) === weakIsAtt ? 'skill' : '', ambush && weakIsAtt ? 'surprise' : '', !weakIsAtt && TERRAIN_COMBAT[f.cls].close ? 'terrain' : '', (weakIsAtt ? defF : attF).some((x) => x.power < 0.6 * (powA + powD) / 2 / Math.max(1, attF.length)) ? 'supply' : '', weakIsAtt && !f.shieldD ? 'airdefence' : '', freshlyDrilled((weakIsAtt ? attackers : holders) as Unit[], h) && !freshlyDrilled((weakIsAtt ? holders : attackers) as Unit[], h) ? 'exercises' : ''].filter(Boolean);
  const up = upset(seed, Math.round(Math.abs(ageA - ageD) / 5), factors).happens ? 1.5 : 1, air = f.skyA + f.skyD;
  const mixA = synergy(mixOf(attF, f.supportA, air > 0 ? f.skyA / air : 0, f.shieldA), 'attacker'), mixD = synergy(mixOf(defF, f.supportD, air > 0 ? f.skyD / air : 0, f.shieldD), 'defender');
  // the fortune of the battle is one draw for both: what favours one side costs the other
  const lot = 1 + ZONE_WAR.fortune * (roll(`${fate}|a`) + roll(`${fate}|b`) - 1), airA = 1 + airBonus(f.skyA, f.skyD, f.shieldD), airD = 1 + airBonus(f.skyD, f.skyA, f.shieldA), flank = flankBonus(f.froms), luckA = swing(`${seed}|a`, unc) * lot, luckD = swing(`${seed}|d`, unc) / lot;
  const freshA = reserveFire(attackers.reduce((n, u) => n + u.strength, 0), tide?.start ?? 0, tide?.resA ?? 0), freshD = reserveFire(holders.reduce((n, u) => n + u.strength, 0), tide?.startD ?? 0, tide?.resD ?? 0);
  const day = dayOfBattle(attF, defF, f.cls, f.fort, f.supportA, f.supportD, ambush ? DETECTION.ambush : 1, ashore, f.ground, {
    attackerFire: mixA * airA * flank * freshA * luckA * (weakIsAtt ? up : 1) * sky * f.streets * f.snow, defenderFire: mixD * airD * freshD * luckD * (weakIsAtt ? 1 : up) * sky, mines: f.mines,
  });
  return { day, bad, ambush, ashore, compA, compD, mixA, mixD, airA, airD, flank, freshA, freshD, luckA, luckD, up, weakIsAtt };
}
/** What the day takes from a brigade's strength and heart. */
export function hurtBy(b: Battlefield, u: Unit, lost: number, h: number): { strength: number; morale: number } {
  return { strength: Math.max(0, u.strength * (1 - lost)), morale: Math.max(0, b.heart(u, h) - ((lost > 0.1 ? MORALE.loss.heavyLosses : 0) + ((u.cutDays ?? 0) > 0 ? MORALE.loss.noSupply : 0)) * (1 - commandSteadies(u.id))) };
}
/** Each stance has its own breaking point; veterans hold longer; any unit under the rout point breaks. */
export const breaks = (u: Unit, strength: number, morale: number, h: number): boolean => strength <= POSTURES[u.posture ?? 'HOLD'].withdrawAt / moraleHold(competenceOf(u, h)) || morale < MORALE.rout;
/** An elastic defence gives the ground rather than fight a battle it cannot win. */
export const givesGround = (u: Unit, r: Reckoned): boolean => u.posture === 'ELASTIC' && r.day.attackerFire >= r.day.defenderFire * ELASTIC_OUTMATCH && r.day.engagedDefenders.includes(u.id);

export interface PlayedOut {
  /** The share of the battles the attacker won. */
  win: number;
  /** What each side lost of what it brought, 0..1: the middle, and the range nine battles in ten fall into. */
  us: { mean: number; lo: number; hi: number }; them: { mean: number; lo: number; hi: number };
  days: number;
  /** The first day by itself, for the reasons (what is for us and against us). */
  first: Reckoned;
}
/** What goes on round the fight, for the odds to reckon with as the war does. */
export interface Around {
  /** Defenders with no way out, who fight on to the last. */
  stuck?: boolean;
  /** The stance the defenders' staff gives them as it goes on (every other day: store/aiDoctrine). */
  staff?: (u: Unit, attackers: readonly Unit[], defenders: readonly Unit[], h: number) => Unit['posture'];
  /** The attackers stand on every road into the town: is it still so with these left, what the fight is without it, and what reaches the garrison then. A garrison may resolve to cut its way out, and does so the day after, or is thrown back. */
  ring?: { closed: (attackers: readonly Unit[]) => boolean; open: Field; supply: number; resolves: (attackers: readonly Unit[], defenders: readonly Unit[], h: number) => boolean; away: (attackers: readonly Unit[], defenders: readonly Unit[], seed: string) => boolean };
}
/** The fight played forward `runs` times with other luck, from how things stand. */
export function playOut(b: Battlefield, field: Field, attackers: readonly Unit[], holders: readonly Unit[], h: number, runs = ZONE_WAR.plays, { stuck = false, staff, ring }: Around = {}): PlayedOut {
  let f = field;
  let won = 0, days = 0; const usL: number[] = [], themL: number[] = [], sum = (l: readonly Unit[]) => l.reduce((n, u) => n + u.strength, 0), a0 = sum(attackers), d0 = sum(holders), abroad = useWorldStore.getState().provinces.get(f.pid)?.nationId !== f.attacker;
  const wear = (u: Unit, t: number, attacks: boolean, st: { strength: number; morale: number }): Unit => ({ ...u, ...st, moraleAt: t, ...(attacks ? { stoodSince: t } : {}), ...wearOn(u, (attacks ? FATIGUE.attack : FATIGUE.defend) * POSTURES[u.posture ?? 'HOLD'].fatigue, t), wear: u.wear });
  for (let r = 0; r < runs; r++) {
    let A = [...attackers], D = [...holders], goneA = 0, goneD = 0, day = 0, round = !!ring, going = false; f = field; const tide: Tide = { since: h, start: a0, startD: d0, resA: 0, resD: 0 };
    for (; day < ZONE_WAR.longest && A.length && D.length; day++) {
      const t = h + day * 24, x = reckon(b, f, A, D, tide, t, `odds${r}|${day}`, `odds${r}`), nextOf = (l: Unit[], attacks: boolean) => l.flatMap((u) => {
        const lost = x.day.lossBy.get(u.id); if (lost === undefined) return [u];
        const st = hurtBy(b, u, lost, t), out = breaks(u, st.strength, st.morale, t) || (!attacks && givesGround(u, x)), v = wear(u, t, attacks, st);
        if (out && !((ring ? round : stuck) && !attacks && st.strength > COMBAT.breakAt && st.morale >= MORALE.rout)) { if (attacks) goneA += st.strength; else goneD += st.strength; return []; }
        return [v];
      });
      tide.resA = Math.max(0, A.length - x.day.engagedAttackers.length); tide.resD = Math.max(0, D.length - x.day.engagedDefenders.length);
      A = nextOf(A, true); D = nextOf(D, false);
      if (abroad) A = A.map((u) => { const worn = attritionOf(f.pid, u.supply ?? 1); return worn > 0 ? { ...u, strength: Math.max(TERRAIN_EFFECTS.attritionFloor, u.strength - worn) } : u; });
      if (ring && round && A.length && D.length) {
        if (going) { const ran = ring.away(A, D, `odds${r}|${day}|out`); D = D.map((u) => ({ ...u, strength: u.strength * (1 - BATTLE.trapped.breakoutCost) })); if (ran) { goneD += sum(D); D = []; } }
        going = ring.resolves(A, D, t);
        if (!ring.closed(A)) { round = false; f = ring.open; D = D.map((u) => ({ ...u, supply: ring.supply })); }
      }
      if (staff && Math.floor((t + 24) / 24) % 2 === 0) { const a = A, d = D; D = d.map((u) => { const p = staff(u, a, d, t); return p === u.posture ? u : { ...u, posture: p }; }); }
    }
    if (A.length && !D.length) won++;
    days += day; usL.push(a0 > 0 ? 1 - (sum(A) + goneA) / a0 : 0); themL.push(d0 > 0 ? 1 - (sum(D) + goneD) / d0 : 0);
  }
  const range = (l: number[]) => { const s = [...l].sort((x, y) => x - y); return { mean: l.reduce((n, x) => n + x, 0) / Math.max(1, l.length), lo: s[Math.floor(s.length * 0.05)] ?? 0, hi: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] ?? 0 }; };
  return { win: won / runs, us: range(usL), them: range(themL), days: days / runs, first: reckon(b, f, attackers, holders, undefined, h, 'plain', 'plain') };
}
