/**
 * ============================================================================
 *  AETHERION — THE WAR AT SEA, DAY BY DAY  (WAR_MODEL slice 7c)
 * ============================================================================
 *  Once a game-day:
 *    1  ships under way sail on (a leg is the centroid distance at the type's
 *       transit speed)
 *    2  every sea cell with both sides' ships in a map-fought war is a battle
 *       (sim/naval): submarines unseen without an enemy escort that hunts them
 *    3  a ship below half strength makes for its nearest port with a naval
 *       yard; below a tenth it is lost, and the kill goes on the record of the
 *       strongest ship that faced it
 *    4  BLOCKADE: what every port loses to the ships on station (store/blockades)
 *    5  the enemy's idle warships sortie against ours in its waters
 */
import { whole, type Bits } from '@/sim/bits';
import { landsNow } from '@/store/moveState';
import { seaHazardsDay } from '@/store/warfare';
import { recordStrike } from '@/store/strikeStore';
import { NAVAL, NAVAL_AI, ASW, SAIL_KM_PER_DAY } from '@/config/naval';
import { RADIUS_KM } from '@/config/air';
import { ROLES } from '@/config/combat';
import { berthOf, closedSea, plotCourse, portCell, legHoursAtSea, isSea, seaRoute } from '@/sim/naval';
import { fightPower, domainOfType, domainWeight, isActive, unitName, effectiveness, type Unit } from '@/sim/units';
import { seaFire } from '@/sim/specFire';
import { airBonus } from '@/sim/hold';
import { skyReader } from '@/store/sky';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { publishBlockade, straitsHeld } from '@/sim/damageChannel';
import { blockadeDay, onStation, portsOf, previewBlockade, useBlockades } from '@/store/blockades';
import { STRAITS } from '@/config/straits';
import { AI_SEA } from '@/config/aiDictionary';
import { stuckFor } from '@/store/aiCampaign';
import { useSieges } from '@/store/siegeWar';
import { breaksOff, convoyLoss, eyesOf, firstSight, isFound, sonarOdds } from '@/sim/seaFight';
import { fireFactor, learn, skillOf, skillsFor } from '@/sim/competence';
import { roll, swing, upset } from '@/sim/luck';
import { badWeather } from '@/sim/weather';
import { generationOf } from '@/sim/airFight';
import { paceOf } from '@/config/models';
import { BLOCKADE, COMPETENCE, PACE, SEA_WAR, WAR_SCORE, type Skill, WEATHER } from '@/config/combatDictionary';
import { freshlyDrilled, unsureOf } from '@/store/training';
import { COVER } from '@/config/combat';
import { landmass } from '@/sim/graph';
import { unitsOf, useUnitStore, foesIn, mapEnemies, gunsQuiet, coBelligerents, controllerOf, landBorder, seaOpen, beachLift } from '@/store/unitStore';
import { AT_SEA } from '@/config/seaways';
import { courseFor, frozen, seaLaw } from '@/sim/seaways';
import { crossingsDay, seaDay } from '@/store/ways';
import { mapWars, score, seenBy, sideOf, frontierWith } from '@/store/landWar';
import { capitalProvinceOf } from '@/sim/territory';
import { fillDecks } from '@/store/carriers';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { closeSeaBattles } from '@/store/battleNews';
import { note, noteTurn, weigh, type Side } from '@/sim/battleReport';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;
let lastDay = -1;

export function resetNavalWar() {
  lastDay = -1;
  noCourse.clear();
  useBlockades.getState().reset();
  publishBlockade(new Set());
}

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'MILITARY',
    severity,
    headline,
    detail,
  });
}

const nationNameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'the open sea';

/** The nearest of `nation`'s naval bases to a sea cell. */
function homePort(nation: string, from: number, u?: Unit): number | null {
  const yards = useUnitStore.getState().installations.filter((i) => i.nation === nation && i.kind === 'NAVAL_YARD');
  if (!yards.length) return null;
  const near = yards.map((i) => i.province).sort((a, b) => distanceKm(from, a) - distanceKm(from, b) || a - b);
  return (u && near.slice(0, 6).find((p) => berthOf(p, u) !== null && plotCourse(u, p) !== null)) ?? near[0]; // the nearest one it can really reach
}

/** A damaged ship breaks off for the nearest port that can take it; null: no way there. */
export function limpHome(v: Unit, at: number): Unit | null {
  const port = homePort(v.nation, v.location, v), course = port !== null ? plotCourse(v, port) : null;
  return course && course.path.length > 1 ? { ...v, order: { kind: 'SAIL', path: course.path, legEnd: at + legHoursAtSea(v, course.path[0], course.path[1], at), arrive: at + course.hours, flee: true } } : null;
}

/** A day of the war at sea. The countries think one after another, each in a bite of its own: nothing is held in hand between two of them. */
export function navalWarDay(gameHours: number): void { whole(navalWarSteps(gameHours)); }
export function* navalWarSteps(gameHours: number): Bits {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  const me = playerActor();

  crossingsDay(gameHours);
  /* -- 1. under way ------------------------------------------------------------- */
  let units = seaDay(useUnitStore.getState().units, gameHours);
  units = homeward(units, me, gameHours);
  const arrived: Unit[] = [];
  if (units.some((u) => u.order?.kind === 'SAIL')) {
    units = units.map((u) => {
      if (u.order?.kind !== 'SAIL') return u;
      // ours sail on our own turn, and go on when the next begins (store/unitStore setOut)
      const flee = !!u.order.flee, mine = u.nation === me && !flee; if (mine && day % 7) return u;
      const spent = { w: Math.floor(gameHours / 168 + 1e-6), left: 0 };
      if (gameHours < u.order.legEnd) return mine ? { ...u, moved: spent } : u;
      let { path, legEnd, arrive } = u.order;
      const law = seaLaw(u.nation);
      while (path.length > 1 && gameHours >= legEnd) {
        // a strait shut since it set out: it stops before it
        const wall = law.shut.get(path[1]);
        if (wall) { if (u.nation === me) notify('HIGH', `${unitName(u)} is stopped at ${placeName(path[1])}`, `${wall}.`); return { ...u, location: path[0], order: undefined }; }
        path = path.slice(1);
        if (mine && foesIn(me!, path[0])) { legEnd = gameHours + (path.length > 1 ? legHoursAtSea(u, path[0], path[1]) : 0); break; } // it has run into their ships
        if (path.length > 1) { const calm = legHoursAtSea(u, path[0], path[1]), leg = legHoursAtSea(u, path[0], path[1], legEnd); legEnd += leg; arrive += leg - calm; }
      }
      if (path.length === 1) {
        const v: Unit = { ...u, location: path[0], order: undefined, ...(mine ? { moved: { ...spent, left: foesIn(me!, path[0]) ? 0 : Math.max(0, Math.min(168, gameHours - legEnd)) } } : {}) };
        arrived.push(v);
        return v;
      }
      return { ...u, location: path[0], order: { ...u.order, path, legEnd, arrive }, ...(mine ? { moved: spent } : {}) };
    });
  }
  for (const u of arrived) if (u.nation === me) notify('INFO', `${unitName(u)} arrives ${isSea(u.location) ? 'on station at' : 'in'} ${placeName(u.location)}`);

  const wars = mapWars();
  if (!wars.length) {
    if (arrived.length || units !== useUnitStore.getState().units) useUnitStore.setState((s) => ({ units, rev: s.rev + 1 }));
    const { battles, tales } = useBlockades.getState();
    closeSeaBattles(Object.keys(tales), playerActor(), battles, gameHours);
    if (Object.keys(battles).length) useBlockades.setState({ battles: {} });
    blockadeDay(gameHours); // (a blockade without a war is still a blockade)
    return;
  }

  /* -- 2. battles --------------------------------------------------------------- */
  const atSea = new Map<number, Unit[]>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'naval' || !isActive(u) || u.strength <= 0 || !isSea(u.location)) continue;
    const list = atSea.get(u.location);
    if (list) list.push(u);
    else atSea.set(u.location, [u]);
  }
  const per = new Map<string, number>();
  const worth = (u: Unit) => {
    let p = per.get(u.nation);
    if (p === undefined) {
      const w = domainWeight(units, u.nation, 'naval');
      p = w > 0 ? forcesOf(u.nation).naval / w : 0;
      per.set(u.nation, p);
    }
    return fightPower(u, p, 1);
  };
  const losses = new Map<string, number>();
  const faced = new Map<string, string[]>();
  const fights: string[] = [];
  const skyOver = skyReader(units);
  const battles = useBlockades.getState().battles, going: Record<string, number> = {};
  const tales = structuredClone(useBlockades.getState().tales);
  const lessons = new Map<string, Set<Skill>>();
  const away = new Map<string, string>();
  for (const [cell, here] of [...atSea].sort((a, b) => a[0] - b[0])) {
    const nations = [...new Set(here.map((u) => u.nation))].sort();
    for (let i = 0; i < nations.length; i++) {
      for (let j = i + 1; j < nations.length; j++) {
        if (!mapEnemies(nations[i], nations[j]) || gunsQuiet(nations[i], nations[j])) continue;
        const a = here.filter((u) => u.nation === nations[i]);
        const b = here.filter((u) => u.nation === nations[j]);
        const skyA = skyOver(cell, (n) => n === nations[i] || coBelligerents(n, nations[i])), skyB = skyOver(cell, (n) => n === nations[j] || coBelligerents(n, nations[j]));
        // sighting, the fight, breaking off (sim/seaFight), all seeded by the day and the place
        const key = `${cell}|${nations[i]}|${nations[j]}`, seed = `${Math.floor(gameHours / DAY)}|${key}`;
        const first = battles[key] === undefined;
        going[key] = battles[key] ?? gameHours;
        const storm = badWeather(cell, gameHours);
        const seen = first ? firstSight(seed, eyesOf(a, skyA > 0 && skyB <= 0), eyesOf(b, skyB > 0 && skyA <= 0), storm ? WEATHER.sight : 1) : 'both';
        const skillIn = (g: readonly Unit[]) => g.reduce((n, u) => n + u.strength * skillOf(u, 'antiShip', gameHours), 0) / Math.max(1e-9, g.reduce((n, u) => n + u.strength, 0));
        const hunters = (g: readonly Unit[]) => g.reduce((n, u) => n + (ASW.has(u.type) ? u.strength * fireFactor(skillOf(u, 'antiSub', gameHours)) : 0), 0);
        const found = new Set<string>();
        for (const [subs, hunt] of [[a, hunters(b)], [b, hunters(a)]] as const) for (const u of subs) {
          if (u.type === 'SUBMARINE' && isFound(seed, u.id, sonarOdds(hunt, generationOf(u) >= SEA_WAR.quietFrom) * (storm ? WEATHER.sight : 1))) found.add(u.id);
        }
        const unc = (storm ? 1 : 0) + (first ? 1 : 0) + unsureOf(nations[i], nations[j]);
        const swingA = swing(`${seed}|a`, unc), swingB = swing(`${seed}|b`, unc);
        let luckA = swingA * (seen === 'b' ? SEA_WAR.late : 1), luckB = swingB * (seen === 'a' ? SEA_WAR.late : 1);
        const pa = seaOdds(a, b, 1 + airBonus(skyA, skyB, false), 1 + airBonus(skyB, skyA, false)), pb = 1, weakA = pa < pb, [weak, strong] = weakA ? [a, b] : [b, a];
        const factors = [skillIn(weak) - skillIn(strong) > 15 ? 'skill' : '', seen === (weakA ? 'a' : 'b') ? 'surprise' : '', (weakA ? skyA > skyB : skyB > skyA) ? 'the sky' : '', storm ? 'weather' : '', freshlyDrilled(weak, gameHours) && !freshlyDrilled(strong, gameHours) ? 'exercises' : ''].filter(Boolean);
        const gens = (g: readonly Unit[]) => g.reduce((n, u) => n + generationOf(u), 0) / g.length;
        const turned = upset(seed, Math.abs(gens(a) - gens(b)), factors).happens;
        if (turned) { if (weakA) luckA *= SEA_WAR.upsetFire; else luckB *= SEA_WAR.upsetFire; }
        const aim = (u: Unit) => (skillsFor(u.type).includes('antiShip') ? fireFactor(skillOf(u, 'antiShip', gameHours)) : 1);
        const inA = new Set(a.map((u) => u.id));
        const airA = 1 + airBonus(skyA, skyB, false), airB = 1 + airBonus(skyB, skyA, false);
        const day = seaBattle(a, b, airA, airB, { fire: (u) => PACE.sea * aim(u) * (inA.has(u.id) ? luckA : luckB), found: (u) => found.has(u.id) });
        for (const [us, them] of [[a, b], [b, a]] as const) for (const u of us) {
          const s = lessons.get(u.id) ?? new Set<Skill>();
          if (them.some((x) => x.type !== 'SUBMARINE')) s.add('antiShip');
          if (them.some((x) => x.type === 'SUBMARINE')) s.add('antiSub');
          lessons.set(u.id, s);
        }
        // a side badly outmatched tries to get away and make for port
        const pace = (g: readonly Unit[]) => Math.min(...g.map((u) => (SAIL_KM_PER_DAY[u.type] ?? 1) * paceOf(u)));
        for (const [us, mineP, theirsP, r] of [[a, pa, pb, pace(a) / pace(b)], [b, pb, pa, pace(b) / pace(a)]] as const) {
          if (breaksOff(`${seed}|${us[0].nation}`, mineP, theirsP, r)) for (const u of us) away.set(u.id, us[0].nation);
        }
        for (const [us, less] of [[a, pa < pb], [b, pb < pa]] as const) if (less) for (const u of us) if (u.strength >= NAVAL.damagedAt && u.strength * (1 - (day.get(u.id) ?? 0)) < NAVAL.damagedAt && roll(`${seed}|caught|${u.id}`) < SEA_WAR.caught) day.set(u.id, 1);
        for (const [id, l] of day) losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - l));
        const lossOf = (g: Unit[]) => g.reduce((n, u) => n + (day.get(u.id) ?? 0), 0);
        const la = lossOf(a), lb = lossOf(b);
        // The side that took less is the one that struck home.
        const [winner, loser, lw, ll] = la <= lb ? [a, b, la, lb] : [b, a, lb, la];
        recordStrike({ kind: 'naval', side: winner[0].nation, against: loser[0].nation, fromPid: cell, targetPid: cell, unitType: winner[0].type, model: winner[0].model, at: gameHours, outcome: ll > 0.01 ? 'hit' : 'miss', losses: { side: lw, against: ll }, note: `Fighting at sea off ${placeName(cell)}` });
        for (const u of a) faced.set(u.id, b.map((x) => x.id));
        for (const u of b) faced.set(u.id, a.map((x) => x.id));
        if (nations[i] === me || nations[j] === me) {
          // what the report will tell when it is over (S10)
          const sky: Side | null = airA > airB ? 'a' : airB > airA ? 'd' : null, at = gameHours;
          const t = (tales[key] ??= { before: { odds: pa / Math.max(1e-9, pb), ground: 'open water', fort: 0, supply: { a: 1, d: 1 }, sky, shield: { a: false, d: false }, rain: storm }, days: 0, spent: 0, why: {}, story: [], units: {}, prisoners: { a: 0, d: 0 } });
          for (const [side, g] of [['a', a], ['d', b]] as const) for (const u of g) (t.units[u.id] ??= { name: unitName(u), type: u.type, nation: u.nation, side, lost: 0, worth: worth(u) }).lost += (day.get(u.id) ?? 0) * u.strength;
          weigh(t, [...a, ...b].reduce((n, u) => n + (day.get(u.id) ?? 0) * u.strength, 0), { numbers: pa / (airA / airB), skill: fireFactor(skillIn(a)) / fireFactor(skillIn(b)), air: airA / airB, surprise: seen === 'a' ? 1 / SEA_WAR.late : seen === 'b' ? SEA_WAR.late : 1, luck: swingA / swingB, upset: turned ? (weakA ? SEA_WAR.upsetFire : 1 / SEA_WAR.upsetFire) : 1 });
          if (first && seen !== 'both') note(t, { at, k: 'sighted', side: seen === 'a' ? 'a' : 'd' });
          if (storm) noteTurn(t, { at, k: 'rain' });
          if (sky) noteTurn(t, { at, k: 'sky', side: sky });
          if (turned) noteTurn(t, { at, k: 'upset', side: weakA ? 'a' : 'd' });
          // plain words, on the day it begins: what each side took, in the strength of the ships there
          const [mine, theirs] = nations[i] === me ? [a, b] : [b, a];
          const took = (g: Unit[]) => Math.round((g.reduce((n, u) => n + (day.get(u.id) ?? 0) * u.strength, 0) / Math.max(1, g.length)) * 100);
          const carrier = [...mine, ...theirs].find((u) => u.type === 'CARRIER' && (day.get(u.id) ?? 0) > 0.01);
          if (first) fights.push(`${placeName(cell)} (${seen === 'both' ? '' : (seen === 'a') === (nations[i] === me) ? 'we saw them first; ' : 'they saw us first; '}${turned ? 'against the odds the weaker side had the better of it; ' : ''}our ships lost ${took(mine)}% of their strength on average, theirs ${took(theirs)}%${carrier ? `; a carrier was hit` : ''})`);
        }
      }
    }
  }

  if (Object.keys(going).length || Object.keys(battles).length) useBlockades.setState({ battles: going, tales });

  // Sea mines and coastal batteries (P-036).
  for (const [id, l] of seaHazardsDay(units)) losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - l));

  /* -- 3. damage, port, sinking ------------------------------------------------- */
  const sunk: Unit[] = [];
  const kills = new Map<string, number>();
  const tell = (u: Unit, k: 'sunk' | 'port') => {
    for (const t of Object.values(tales)) {
      const s = t.units[u.id];
      if (!s || s.gone || (k === 'port' && s.fled)) continue;
      if (k === 'sunk') s.gone = true; else s.fled = true;
      note(t, { at: gameHours, k, side: s.side, name: s.nation === me ? s.name : `${s.name} (${nationNameOf(s.nation)})` });
    }
  };
  units = units.map((u) => {
    const l = losses.get(u.id);
    if (l === undefined && !away.has(u.id)) return u;
    let v: Unit = { ...u, ...(lessons.has(u.id) ? learn(u, [...lessons.get(u.id)!], COMPETENCE.perBattleDay, gameHours) : {}), strength: u.strength * (1 - (l ?? 0)), record: { ...u.record, engagements: u.record.engagements + 1, lastCombat: useSimStore.getState().gameHours } };
    if (v.strength < NAVAL.sunkAt) {
      sunk.push(v);
      tell(v, 'sunk');
      const foes = (faced.get(u.id) ?? []).map((id) => units.find((x) => x.id === id)!).filter(Boolean);
      const best = foes.sort((x, y) => worth(y) - worth(x) || (x.id < y.id ? -1 : 1))[0];
      if (best) { kills.set(best.id, (kills.get(best.id) ?? 0) + 1); score(best.nation, u.nation, 'battle', WAR_SCORE.shipSunk); }
      return v;
    }
    if ((v.strength < NAVAL.damagedAt || away.has(v.id)) && v.order?.kind !== 'SAIL') {
      const home = limpHome(v, gameHours);
      if (home?.order?.kind === 'SAIL') {
        const port = home.order.path.at(-1);
        v = home;
        tell(v, 'port');
        if (v.nation === me) notify('HIGH', v.strength < NAVAL.damagedAt ? `${unitName(v)} is badly damaged` : `${unitName(v)} breaks off`, `${v.strength < NAVAL.damagedAt ? '' : 'The enemy there is far too strong. '}Making for ${placeName(port!)}.`);
      }
    }
    return v;
  });
  /* -- troops at sea: found by enemy warships with none of ours beside them, they are shot up on the way -- */
  const drowned: Unit[] = [];
  units = convoyDay(units, gameHours, drowned);
  sunk.push(...drowned);
  const sunkIds = new Set(sunk.map((u) => u.id));
  units = units.filter((u) => !sunkIds.has(u.id)).map((u) => (kills.has(u.id) ? { ...u, record: { ...u.record, kills: u.record.kills + kills.get(u.id)! } } : u));
  useUnitStore.setState((s) => ({ units, rev: s.rev + 1 }));
  // one side has nothing left there: it is over today, and told today, not next turn
  const there = new Set(units.map((u) => `${u.location}|${u.nation}`)), begun = { ...going };
  for (const k of Object.keys(going)) { const [cell, a, d] = k.split('|'); if (!there.has(`${cell}|${a}`) || !there.has(`${cell}|${d}`)) delete going[k]; }
  useBlockades.setState({ battles: going, tales });
  closeSeaBattles(Object.keys(tales).filter((k) => going[k] === undefined), me, { ...battles, ...begun }, gameHours);
  if (fights.length) notify('MEDIUM', 'Fighting at sea', [...new Set(fights)].join('; '));
  for (const u of sunk) {
    if (drowned.includes(u)) {
      if (u.nation === me) notify('CRITICAL', `${unitName(u)} is lost at sea`, 'Enemy warships caught its transports with no escort.');
      else if (me && mapEnemies(u.nation, me)) notify('HIGH', `We sink the transports of ${unitName(u)}`);
    } else if (u.nation === me) notify('CRITICAL', `${unitName(u)} is lost`, `Sunk at ${placeName(u.location)}.`);
    else if (me && mapEnemies(u.nation, me)) notify('HIGH', `We sink ${unitName(u)}`, `${placeName(u.location)}.`);
  }

  /* -- 4. blockade --------------------------------------------------------------- */
  yield;
  blockadeDay(gameHours);
  yield;

  /* -- 5. the enemy sorties ---------------------------------------------------------- */
  for (const w of wars) {
    for (const [mine, theirs] of [[w.attackers, w.defenders], [w.defenders, w.attackers]] as const) {
      const foes = new Set(theirs);
      for (const s of mine) if (s !== me) { enemySorties(s, foes, gameHours); yield; }
    }
  }

  /* -- 6. the AI's naval commander (slice 8d), weekly ------------------------------- */
  if (day % NAVAL_AI.everyDays === 3) {
    for (const w of wars) {
      for (const [side, foe] of [[w.attacker, w.defender], [w.defender, w.attacker]] as const) {
        if (side !== me) { yield* commandSteps(side, foe); yield; }
      }
      // Allies from across the water ship their armies in.
      for (const [allies, foe] of [[w.attackers, w.defender], [w.defenders, w.attacker]] as const) {
        const helpers = allies.filter((s) => s !== me && s !== w.attacker && s !== w.defender);
        for (const s of helpers) { sealift(s, foe); yield; }
        // ...and where no road leads to the enemy their fleets come: the strongest few, or a promise to fight beside us would be empty.
        for (const s of fleetsFirst(helpers.filter((s) => !landBorder(s, foe))).slice(0, NAVAL_AI.helpers)) { yield* commandSteps(s, foe); yield; }
      }
    }
  }
}

/** The computer's ships start for home before they wear out: one that has lain far out for weeks and is not in a fight makes for its nearest base, and another takes its place. */
function homeward(units: Unit[], me: string | null, gameHours: number): Unit[] {
  return units.map((u) => {
    if (u.awaySince === undefined || u.order || u.nation === me || !isSea(u.location) || (gameHours - u.awaySince) / (7 * DAY) < AT_SEA.homeAt) return u;
    const port = homePort(u.nation, u.location, u), course = port !== null ? plotCourse(u, port) : null;
    return course && course.path.length > 1 ? { ...u, order: { kind: 'SAIL', path: course.path, legEnd: gameHours + legHoursAtSea(u, course.path[0], course.path[1], gameHours), arrive: gameHours + course.hours } } : u;
  });
}

/** Where a brigade bound for a coast is today: along the way its ships take, by the hours left. */
export function convoyAt(u: Unit, gameHours: number): number | null {
  if (u.order?.kind !== 'LANDING' || u.order.air) return null;
  const from = portCell(u.location), to = portCell(u.order.dest);
  const route = from !== null && to !== null ? seaRoute(from, to, courseFor(u.nation)) ?? seaRoute(from, to) : null;
  if (!route) return null;
  const hours = u.order.days !== undefined ? u.order.days * DAY : (route.km / (SAIL_KM_PER_DAY.FRIGATE ?? 600)) * DAY;
  const done = hours > 0 ? Math.min(1, Math.max(0, 1 - (u.order.until - gameHours) / hours)) : 1;
  return route.path[Math.min(route.path.length - 1, Math.round(done * (route.path.length - 1)))];
}
/** A day of the war on transports. Escorts in the same water stop as much as they are worth; the brigades lost go into `gone`. */
function convoyDay(units: Unit[], gameHours: number, gone: Unit[]): Unit[] {
  if (!units.some((u) => u.order?.kind === 'LANDING' && !u.order.air)) return units;
  const fleet = new Map<number, Unit[]>();
  for (const u of units) if (onStation(u) && (BLOCKADE.worth[u.type] ?? 0) > 0) fleet.set(u.location, [...(fleet.get(u.location) ?? []), u]);
  const me = playerActor();
  // the brigades of one side in the same water share what the raiders can do in a day
  const where = new Map<string, number>(), together = new Map<string, number>();
  for (const u of units) { const c = convoyAt(u, gameHours); if (c !== null && fleet.has(c)) { where.set(u.id, c); const k = `${c}|${u.nation}`; together.set(k, (together.get(k) ?? 0) + 1); } }
  return units.map((u) => {
    const cell = where.get(u.id) ?? null;
    const here = cell === null ? undefined : fleet.get(cell);
    if (!here) return u;
    const force = (side: (n: string) => boolean) => here.reduce((n, x) => n + (side(x.nation) ? BLOCKADE.worth[x.type] * x.strength : 0), 0);
    const loss = convoyLoss((force((n) => mapEnemies(n, u.nation)) - force((n) => n === u.nation || coBelligerents(n, u.nation))) / (together.get(`${cell}|${u.nation}`) ?? 1));
    if (loss <= 0) return u;
    const v = { ...u, strength: u.strength * (1 - loss) };
    if (v.strength < SEA_WAR.convoy.lost) gone.push(v);
    else if (u.nation === me) notify('HIGH', `${unitName(u)} is attacked at sea`, `It lost ${Math.round(loss * 100)}% of its strength. Warships of ours beside it would keep the enemy off.`);
    return v;
  });
}

/** One day of fighting in one sea cell, from the spec dictionary (sim/specFire): every ship shoots each enemy ship it can find, by the class of its hull
 *  (ship, submarine), its damage a day shared among those it can hurt. A submarine is found only by an escort that hunts them; a carrier or an
 *  amphibious ship with escorts about it is screened. The side that holds the sky fires better (`skyA`, `skyB`). `fire` scales each ship's fire (skill, luck), `found` says which submarines were found today. Both sides fire from the same morning's strengths. Returns each ship's share of strength lost. */
export function seaBattle(a: readonly Unit[], b: readonly Unit[], skyA = 1, skyB = 1, o: { fire?: (u: Unit) => number; found?: (sub: Unit) => boolean } = {}): Map<string, number> {
  const side = (us: readonly Unit[], them: readonly Unit[], sky: number) => {
    const hunts = us.some((s) => ASW.has(s.type));
    const escorts = them.filter((s) => s.type === 'DESTROYER' || s.type === 'FRIGATE').length;
    const screen = (t: { type: string }) => (t.type === 'CARRIER' || t.type === 'AMPHIBIOUS' ? Math.max(NAVAL.screenFloor, 1 - NAVAL.screenPerEscort * escorts) : 1);
    return seaFire(us.map((u) => ({ u, effect: effectiveness(u) * sky * (o.fire?.(u) ?? 1) })), them, (t) => t.type !== 'SUBMARINE' || (hunts && (o.found?.(t as Unit) ?? true)), screen);
  };
  const out = new Map<string, number>();
  for (const [id, l] of [...side(a, b, skyA), ...side(b, a, skyB)]) out.set(id, l);
  return out;
}

/** How much stronger one side of a fight at sea is than the other, by what their guns and missiles really do to each other in a day: 2 is twice as strong. The map, the cards,
 *  the breaking off and the report all go by this. */
export function seaOdds(a: readonly Unit[], b: readonly Unit[], skyA = 1, skyB = 1): number {
  if (!a.length) return 0.02; if (!b.length) return 50;
  const day = seaBattle(a, b, skyA, skyB), lost = (g: readonly Unit[]) => (g.reduce((n, u) => n + (day.get(u.id) ?? 0) * u.strength, 0) + 0.002) / Math.max(1e-6, g.reduce((n, u) => n + u.strength, 0));
  return Math.min(50, Math.max(0.02, Math.sqrt(lost(b) / lost(a))));
}

const SURFACE = new Set(['DESTROYER', 'FRIGATE']);
const ready = (u: Unit) => isActive(u) && u.strength >= NAVAL.damagedAt && !u.order;

/** Those that have warships, the most of them first. */
function fleetsFirst(who: readonly string[]): string[] {
  if (!who.length) return [];
  const n = new Map<string, number>(who.map((s) => [s, 0]));
  for (const u of useUnitStore.getState().units) if (SURFACE.has(u.type) && n.has(u.nation)) n.set(u.nation, n.get(u.nation)! + 1);
  return who.filter((s) => n.get(s)! > 0).sort((a, b) => n.get(b)! - n.get(a)! || (a < b ? -1 : 1));
}

/** `side`'s weekly naval plan against `foe` (config/naval NAVAL_AI). */
export const navalCommander = (side: string, foe: string): void => whole(commandSteps(side, foe));
function* commandSteps(side: string, foe: string): Bits {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const mine = store.units.filter((u) => u.nation === side && domainOfType(u.type) === 'naval');
  if (!mine.length) return;
  const value = (pid: number) => provinces.get(pid)?.data.value ?? 0;
  // The enemy's coast, most valuable ports first, as the sea cells off them.
  const coast = provincesOf(foe).map((pid) => ({ pid, cell: portCell(pid) })).filter((x): x is { pid: number; cell: number } => x.cell !== null)
    .sort((a, b) => value(b.pid) - value(a.pid) || a.pid - b.pid);
  if (!coast.length) return;
  // first the ports of cities it is starving, then the strait their trade goes through, then the ports by what they are worth
  const stations: number[] = [];
  for (const s of Object.values(useSieges.getState().sieges)) { const cell = portCell(s.pid); if (s.by === side && s.holder === foe && s.sea && cell !== null && !stations.includes(cell)) stations.push(cell); }
  const strait = bestStrait(mine, coast.map((c) => c.cell), foe);
  if (strait !== null) stations.push(strait);
  for (const c of coast) {
    if (!stations.includes(c.cell)) stations.push(c.cell);
    if (stations.length >= NAVAL_AI.maxStations) break;
  }
  // and the best stretch of its coast that none of its ships guards: that is where a landing gets ashore
  const watched = new Set(store.units.filter((u) => u.nation === foe && SURFACE.has(u.type) && u.strength >= NAVAL.damagedAt).map((u) => (isSea(u.location) ? u.location : portCell(u.location))));
  const quiet = beachLift(store.units, side) > 0 ? coast.find((c) => controllerOf(c.pid) !== side && !watched.has(c.cell) && !frozen(c.cell, seaLaw(side).month) && !closedSea(c.pid))?.cell : undefined;
  if (quiet !== undefined && !stations.includes(quiet)) stations.splice(Math.min(1, stations.length), 0, quiet);
  const ours = (cell: number) => mine.filter((u) => SURFACE.has(u.type) && (u.location === cell || (u.order?.kind === 'SAIL' && u.order.path[u.order.path.length - 1] === cell))).length;

  /* -- sea control -- */
  const surface = mine.filter((u) => SURFACE.has(u.type));
  const forward = surface.filter((u) => stations.includes(u.location) || (u.order?.kind === 'SAIL' && stations.includes(u.order.path[u.order.path.length - 1]))).length;
  let room = Math.floor(surface.length * NAVAL_AI.maxShare) - forward;
  const idle = surface.filter((u) => ready(u) && !stations.includes(u.location));
  for (const cell of stations) {
    if (room <= 0 || !idle.length) break;
    let need = NAVAL_AI.groupSize - ours(cell);
    idle.sort((a, b) => distanceKm(a.location, cell) - distanceKm(b.location, cell) || (a.id < b.id ? -1 : 1));
    while (need > 0 && room > 0 && idle.length) {
      const u = idle.shift()!;
      yield;
      if (useUnitStore.getState().sail(u.id, cell).ok) {
        need--;
        room--;
      }
    }
  }

  /* -- carriers: within an air wing's reach of the enemy -- */
  yield;
  fillDecks(side);
  const reach = RADIUS_KM.CARRIER ?? 700;
  const capital = capitalProvinceOf(foe);
  for (const cv of mine.filter((u) => u.type === 'CARRIER' && ready(u))) {
    if (capital !== null && distanceKm(cv.location, capital) <= reach) continue;
    const to = stations.slice().sort((a, b) => distanceKm(a, capital ?? a) - distanceKm(b, capital ?? b) || a - b)[0];
    if (to !== undefined && to !== cv.location) useUnitStore.getState().sail(cv.id, to);
  }

  yield;
  /* -- landings, against an enemy it cannot reach by land -- */
  // By the map's borders, not the front: a beachhead is not a land route. Where the two do share a border, a landing behind a front that has not moved for weeks.
  if (landBorder(side, foe) && stuckFor(side, foe) < AI_SEA.stuckDays && !landsNow(side, foe)) return;
  const view = seenBy(side);
  // Who is where, gathered once — not a scan of every unit per beach.
  const fleetAt = new Map<number, Set<string>>();
  const guards = new Map<number, number>();
  for (const x of useUnitStore.getState().units) {
    if (SURFACE.has(x.type) && x.strength >= NAVAL.damagedAt) {
      const set = fleetAt.get(x.location) ?? new Set<string>();
      set.add(x.nation);
      fleetAt.set(x.location, set);
    } else if (domainOfType(x.type) === 'land' && mapEnemies(x.nation, side) && (!view || view.has(x.id))) {
      guards.set(x.location, (guards.get(x.location) ?? 0) + 1);
    }
  }
  const surfaceAt = (cell: number, n: string) => fleetAt.get(cell)?.has(n) ?? false;
  const defenders = (pid: number) => guards.get(pid) ?? 0;
  // Where our ships hold the sea and the enemy's do not: the beach it has
  // seen the fewest defenders on, then the most valuable. An opposed landing
  // is allowed — and fought at the crossing penalty (landWar).
  const beach = coast.filter((c) => controllerOf(c.pid) !== side && surfaceAt(c.cell, side) && !surfaceAt(c.cell, foe))
    .map((c) => ({ ...c, d: defenders(c.pid) }))
    .sort((a, b) => a.d - b.d || value(b.pid) - value(a.pid) || a.pid - b.pid)[0];
  if (!beach || beachLift(useUnitStore.getState().units, side) <= 0) return; // (no landing ships, no landing)
  embark(side, beach.pid, NAVAL_AI.landPerWeek);
}

/** The strait, near the enemy's coast, that stops most of its trade when shut; null when none stops enough. */
function bestStrait(mine: readonly Unit[], coast: readonly number[], foe: string): number | null {
  const ids = mine.filter((u) => SURFACE.has(u.type) && ready(u)).slice(0, NAVAL_AI.groupSize).map((u) => u.id);
  if (ids.length < NAVAL_AI.groupSize) return null;
  let best: number | null = null, most: number = AI_SEA.strait.share;
  for (const s of [...STRAITS].sort((a, b) => distanceKm(a.cell, coast[0]) - distanceKm(b.cell, coast[0]) || a.cell - b.cell).slice(0, AI_SEA.strait.near)) {
    const { share } = previewBlockade(ids, [s.cell], foe);
    if (share > most) { best = s.cell; most = share; }
  }
  return best;
}
/** Idle warships sail ahead to the water off `dest`: a convoy that meets raiders there has company. */
function escort(side: string, dest: number): void {
  const cell = portCell(dest);
  if (cell === null) return;
  const fleet = useUnitStore.getState().units.filter((u) => u.nation === side && SURFACE.has(u.type)), there = fleet.filter((u) => u.location === cell || (u.order?.kind === 'SAIL' && u.order.path[u.order.path.length - 1] === cell)).length;
  const idle = fleet.filter((u) => ready(u) && !isSea(u.location)).sort((a, b) => distanceKm(a.location, cell) - distanceKm(b.location, cell) || (a.id < b.id ? -1 : 1));
  let need = Math.min(AI_SEA.escort.ships - there, Math.floor(idle.length * AI_SEA.escort.share));
  for (const u of idle) { if (need <= 0) break; if (useUnitStore.getState().sail(u.id, cell).ok) need--; }
}

/** Put up to `max` of `side`'s ready brigades to sea for `dest` — a beach or
 *  a partner's port — and march the next wave to the quay: the port nearest
 *  `dest` on the capital's landmass, which a road reaches. Brigades load
 *  there or at a port nearer still (an island garrison), never at one
 *  farther off — America ships to Korea from its west coast, not round
 *  through Panama from wherever a brigade happens to sit. */
function embark(side: string, dest: number, max: number) {
  escort(side, dest);
  const all = portsOf(side).map(([pid]) => pid).filter((pid) => controllerOf(pid) === side)
    .sort((a, b) => distanceKm(a, dest) - distanceKm(b, dest) || a - b);
  if (!all.length) return;
  const own = capitalProvinceOf(side);
  const home = own === null ? null : landmass(own);
  const qi = Math.max(0, all.findIndex((pid) => home === null || landmass(pid) === home));
  const ports = all.slice(0, qi + 1);
  const brigades = useUnitStore.getState().units.filter((u) => u.nation === side && domainOfType(u.type) === 'land' && ROLES[u.type]?.holds && !ROLES[u.type]?.support
    && !u.order && isActive(u) && u.strength >= 0.8 && u.location !== own && controllerOf(u.location) === side);
  const byPort = new Map<number, Unit[]>();
  const isPort = new Set(ports);
  for (const u of brigades) if (isPort.has(u.location)) byPort.set(u.location, [...(byPort.get(u.location) ?? []), u]);
  let lift = Math.min(max, NAVAL_AI.landPerWeek - useUnitStore.getState().units.filter((u) => u.nation === side && u.order?.kind === 'LANDING' && !u.order.air).length); // the ships that are out are not back yet
  if (lift <= 0) return;
  for (const pid of ports) {
    for (const u of (byPort.get(pid) ?? []).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (lift <= 0) break;
      if (useUnitStore.getState().land(u.id, dest).ok) lift--;
    }
    if (lift <= 0) break;
  }
  // ...and bring the next wave to the quay.
  const quay = ports[qi];
  const staging = useUnitStore.getState().units.filter((u) => u.nation === side && u.order?.kind === 'MOVE' && u.order.path[u.order.path.length - 1] === quay).length;
  let call = max - staging;
  for (const u of brigades.filter((x) => !isPort.has(x.location)).sort((a, b) => distanceKm(a.location, quay) - distanceKm(b.location, quay) || (a.id < b.id ? -1 : 1))) {
    if (call <= 0) break;
    if (useUnitStore.getState().order(u.id, quay)) call--;
    else break; // no road to it: the ports with brigades in them carry the war
  }
}

/** Sealift: an AI ally with no land route to `foe`'s front ships its army
 *  into a partner's port — the open one nearest the partners' front with
 *  `foe`, on that front's landmass — under the same lift as a landing and
 *  the covering force's share of its army (config/combat COVER). Docked, its
 *  brigades march on to the front with the rest (landWar.reinforce). */
export function sealift(side: string, foe: string) {
  if (landBorder(side, foe)) return;
  const targets = [...new Set(sideOf(side).flatMap((c) => frontierWith(c, foe)))];
  const home = capitalProvinceOf(side);
  if (!targets.length || home === null) return;
  const masses = new Set(targets.map(landmass));
  if (masses.has(landmass(home))) return; // it can march there
  const units = useUnitStore.getState().units;
  let brigades = 0;
  let forward = 0;
  for (const u of units) {
    if (u.nation !== side || domainOfType(u.type) !== 'land' || !ROLES[u.type]?.holds || !isActive(u)) continue;
    brigades++;
    if (u.order?.kind === 'LANDING' || controllerOf(u.location) !== side) forward++;
  }
  const room = Math.floor(brigades * COVER.maxShare) - forward;
  if (room <= 0) return;
  // The partners' open ports on the front's landmass, nearest the front first.
  // Candidates first (cheap: ground and landmass), nearest the front's heart
  // first; only then the dear question of whether the sea off each is open.
  // (Every port against every frontier district, with a scan of the fleets for
  // each, was 14 s of a game-day in a sixty-nation coalition war.)
  const cx = targets.reduce((n, t) => n + (useWorldStore.getState().provinces.get(t)?.centroid[0] ?? 0), 0) / targets.length;
  const cy = targets.reduce((n, t) => n + (useWorldStore.getState().provinces.get(t)?.centroid[1] ?? 0), 0) / targets.length;
  const cands: { pid: number; cell: number; d: number }[] = [];
  for (const c of sideOf(side)) {
    for (const [pid, cell] of portsOf(c)) {
      if (controllerOf(pid) !== c || !masses.has(landmass(pid))) continue;
      const p = useWorldStore.getState().provinces.get(pid);
      if (!p) continue;
      cands.push({ pid, cell, d: Math.hypot(p.centroid[0] - cx, p.centroid[1] - cy) });
    }
  }
  cands.sort((a, b) => a.d - b.d || a.pid - b.pid);
  const best = cands.slice(0, 12).find((c) => seaOpen(units, c.cell, side))?.pid ?? -1;
  if (best >= 0) embark(side, best, Math.min(NAVAL_AI.landPerWeek, room));
}

/** Courses that could not be plotted: "ship@berth>destination". */
const noCourse = new Set<string>();

/** The enemy's idle warships in port sail against ours in its waters. */
function enemySorties(enemy: string, foes: ReadonlySet<string>, gameHours: number) {
  const provinces = useWorldStore.getState().provinces;
  // in its own waters, or in a strait they have shut to it
  const shutting = new Set(straitsHeld().filter((s) => s.against === enemy).map((s) => s.cell));
  const intruders = [...new Set([...foes].flatMap(unitsOf).filter((u) => domainOfType(u.type) === 'naval' && isSea(u.location)
    && (provinces.get(u.location)?.nationId === enemy || shutting.has(u.location))).map((u) => u.location))].sort((a, b) => a - b);
  if (!intruders.length) return;
  const idle = unitsOf(enemy).filter((u) => domainOfType(u.type) === 'naval' && !u.order && isActive(u) && u.strength >= NAVAL.damagedAt)
    .sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, NAVAL.enemyOrdersPerDay);
  const orders = new Map<string, Unit['order']>();
  for (const u of idle) {
    const to = intruders.reduce((best, c) => (distanceKm(u.location, c) < distanceKm(u.location, best) ? c : best), intruders[0]);
    // A course that could not be plotted yesterday cannot be today, from the
    // same berth to the same water (a ship in a port with no way out).
    const k = `${u.id}@${u.location}>${to}|${seaLaw(u.nation).key}`;
    if (noCourse.has(k)) continue;
    const course = plotCourse(u, to);
    if (!course || course.path.length < 2) {
      noCourse.add(k);
      continue;
    }
    orders.set(u.id, { kind: 'SAIL', path: course.path, legEnd: gameHours + legHoursAtSea(u, course.path[0], course.path[1], gameHours), arrive: gameHours + course.hours });
  }
  if (orders.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (orders.has(u.id) ? { ...u, order: orders.get(u.id) } : u)), rev: s.rev + 1 }));
}
