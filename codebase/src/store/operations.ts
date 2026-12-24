/**
 * ============================================================================
 *  AETHERION — OPERATIONS: RAIDS AND FIRE MISSIONS  (WAR_MODEL slice 12c)
 * ============================================================================
 *  Once a game-day, after the day's battles:
 *    - raids that have run their course are RESOLVED (sim/raid): the guns,
 *      batteries and depots in the district take their loss, its supply is cut
 *      for a while, and the raiders pay what the garrison made them pay;
 *    - every battery with a fire mission shells the district it was given,
 *      breaking dug-in troops' entrenchment and wearing them down — and if the
 *      enemy has found the battery, its guns answer (counter-battery).
 *  Deterministic: districts and units in id order.
 */
import { unmetOf } from '@/sim/stockChannel';
import { STOCK_RULES } from '@/config/stockpiles';
import { recordStrike } from '@/store/strikeStore';
import { turnWord } from '@/lib/turnText';
import { pillage } from '@/sim/buildingChannel';
import { portCell } from '@/sim/naval';
import { GUN_SHIPS } from '@/config/naval';
import { RAID, RAID_TYPES, FIRE } from '@/config/hardWar';
import { COMBAT, ROLES } from '@/config/combat';
import { caught } from '@/sim/zoneMove';
import { specOf } from '@/config/unitSpecs';
import { resolveRaid, counterBatteryLoss } from '@/sim/raid';
import { shelterOf } from '@/store/bunkers';
import { digIn, stoodDays, wearOn } from '@/sim/hold';
import { groundOf } from '@/sim/terrain';
import { neighbours } from '@/sim/graph';
import { forcesOf } from '@/sim/military';
import { supplyFactor } from '@/sim/supply';
import { CLOCK, domainOfType, domainWeight, isActive, unitName, fightPower, effectiveness, type Unit } from '@/sim/units';
import { shoreFire, classOf, shareLost, splashLoss } from '@/sim/specFire';
import { hitZone } from '@/store/zoneDamage';
import { cityShelled } from '@/store/siegeWar';
import { useUnitStore, mapEnemies, gunsQuiet, controllerOf, opsPending, setOpsPending } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { fortTierOf } from '@/store/landWar';
import { useStatsStore } from '@/store/statsStore';
import type { WarTally } from '@/config/stats';

const DAY = 24;
const SOFT = new Set(['ARTILLERY', 'SAM_LONG', 'SAM_SHORT', 'BALLISTIC', 'CRUISE', 'AEW']);

export function operationsDay(gameHours: number, seen: (nation: string) => ReadonlySet<string> | undefined) {
  const store = useUnitStore.getState();
  // Disruptions that have run their course are forgotten.
  const stale = Object.entries(store.disrupted).filter(([, until]) => until <= gameHours);
  if (!opsPending()) {
    if (stale.length) {
      const dis = { ...store.disrupted };
      for (const [pid] of stale) delete dis[Number(pid)];
      useUnitStore.setState({ disrupted: dis });
    }
    return;
  }
  if (stale.length) {
    const dis = { ...store.disrupted };
    for (const [pid] of stale) delete dis[Number(pid)];
    useUnitStore.setState({ disrupted: dis });
  }
  const units0 = store.units;
  const raids: Unit[] = [];
  const guns: Unit[] = [];
  for (const u of units0) {
    if (u.order?.kind === 'RAID' && gameHours >= u.order.until) raids.push(u);
    else if (u.order?.kind === 'FIRE' && isActive(u) && u.strength > 0 && unmetOf(u.nation, 'AMMO') <= STOCK_RULES.bite.refuseAbove) guns.push(u);
  }
  if (!raids.length && !guns.length) {
    // Nothing standing and nothing due: until someone gives an order, nothing to do.
    if (!units0.some((u) => u.order?.kind === 'RAID' || u.order?.kind === 'FIRE')) setOpsPending(false);
    return;
  }
  const me = playerActor();
  const provinces = useWorldStore.getState().provinces;
  const name = (pid: number) => provinces.get(pid)?.name ?? '?';
  const note = (severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL', headline: string, detail?: string) =>
    useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(gameHours), category: 'MILITARY', severity, headline, detail });

  // What a brigade is worth, by nation, once.
  const per = new Map<string, number>();
  const worth = (u: Unit) => {
    let p = per.get(u.nation);
    if (p === undefined) {
      const w = domainWeight(units0, u.nation, 'land');
      p = w > 0 ? forcesOf(u.nation).land / w : 0;
      per.set(u.nation, p);
    }
    return fightPower(u, p, 1) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0);
  };
  const landAt = new Map<number, Unit[]>();
  for (const u of units0) {
    if (!isActive(u) || u.strength <= 0) continue;
    const dom = domainOfType(u.type);
    if (dom !== 'land' && dom !== 'missile' && u.type !== 'AEW') continue;
    const list = landAt.get(u.location);
    if (list) list.push(u);
    else landAt.set(u.location, [u]);
  }

  const tallies: Record<string, Partial<WarTally>> = {};
  const hurt = new Map<string, number>(); // unit id -> share of strength lost today
  const suppressed = new Set<string>();
  const credit = new Map<string, number>(); // unit id -> kills' worth, for the record
  const disrupted = { ...store.disrupted };
  let disruptedChanged = false;
  const finished = new Set<string>();
  const tired = new Set<string>();
  const hit = (id: string, share: number) => hurt.set(id, 1 - (1 - (hurt.get(id) ?? 0)) * (1 - share));

  /* -- raids -------------------------------------------------------------------- */
  const byTarget = new Map<string, Unit[]>();
  for (const u of raids.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const t = (u.order as { target: number }).target;
    const k = `${u.nation}|${t}`;
    const list = byTarget.get(k);
    if (list) list.push(u);
    else byTarget.set(k, [u]);
  }
  for (const [k, party] of [...byTarget].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const target = Number(k.split('|')[1]);
    const nation = party[0].nation;
    if (gunsQuiet(nation, controllerOf(target))) { for (const u of party) finished.add(u.id); continue; } // a ceasefire was made while they were on the way
    const there = (landAt.get(target) ?? []).filter((u) => mapEnemies(u.nation, nation));
    const guard = there.filter((u) => ROLES[u.type]?.holds);
    const soft = there.filter((u) => SOFT.has(u.type));
    const view = seen(nation);
    const unseen = guard.every((g) => !(view?.has(g.id) ?? false));
    // slipping through the screen (S2, spec 16.1): the enemy in and beside the target against the raiders' speed, stealth and the ground; seeded, so a replay is the same
    const screenStrength = guard.length + [...neighbours(target)].reduce((n, nb) => n + (landAt.get(nb) ?? []).filter((u) => mapEnemies(u.nation, nation) && ROLES[u.type]?.holds).length, 0) * 0.5;
    const stealth = RAID_TYPES[party[0].type]?.stealth ?? 0;
    const spotted = caught(`${Math.floor(gameHours / 24)}|${target}|${party[0].id}`, { strength: screenStrength, recon: unseen ? 0.2 : 0.6, air: 0, speed: specOf(party[0])?.speed ?? 2, stealth, cover: Math.max(0, Math.min(1, groundOf(target).scores.concealment)), fog: 0 });
    const rr = resolveRaid(
      party.map((u) => ({ id: u.id, type: u.type, power: worth(u) })),
      guard.map((u) => ({ id: u.id, type: u.type, power: worth(u) })),
      groundOf(target).scores.concealment,
      unseen,
      fortTierOf(target),
    );
    // caught on the way in: no blow lands, and the raiders fight their way out
    const r = spotted ? { ratio: 0, raiderLoss: Math.max(rr.raiderLoss, 0.1), softLoss: 0, disruptDays: 0 } : rr;
    for (const u of party) {
      hit(u.id, r.raiderLoss);
      finished.add(u.id);
      tired.add(u.id);
    }
    for (const u of soft) hit(u.id, r.softLoss * (1 - (shelterOf(u)?.saves ?? 0)));
    if (r.ratio > 0.5) pillage(target, 'raid', gameHours);
    if (r.disruptDays >= 1) {
      disrupted[target] = Math.max(disrupted[target] ?? 0, gameHours + r.disruptDays * DAY);
      disruptedChanged = true;
    }
    for (const u of party) credit.set(u.id, soft.length);
    recordStrike({ kind: 'ground', side: nation, against: controllerOf(target), fromPid: party[0].location, targetPid: target, unitType: party[0].type, model: party[0].model, at: gameHours, outcome: r.ratio > 0.5 ? 'hit' : 'repelled', note: `${RAID_TYPES[party[0].type]?.label ?? 'Raid'} on ${name(target)}` });
    tallies[nation] = { ...tallies[nation], raids: (tallies[nation]?.raids ?? 0) + 1, raidsPaid: (tallies[nation]?.raidsPaid ?? 0) + (r.ratio > 0.5 ? 1 : 0) };
    const days = Math.round(r.disruptDays);
    if (party.some((u) => u.nation === me)) {
      note(r.ratio > 0.5 ? 'HIGH' : 'MEDIUM', `${RAID_TYPES[party[0].type]?.label ?? 'Raid'} on ${name(target)}: ${spotted ? 'caught on the way in' : r.ratio > 0.5 ? 'it pays' : 'it falls short'}`,
        `${soft.length ? `${soft.length} gun, battery or depot unit${soft.length === 1 ? '' : 's'} hit; ` : ''}enemy supply cut for ~${turnWord(days)}. Our raiders lose ${Math.round(r.raiderLoss * 100)}%.`);
    } else if (there.some((u) => u.nation === me)) {
      note('HIGH', `Raid on ${name(target)}`, `Enemy raiders hit our rear: supply there is cut for ~${turnWord(days)}.`);
    }
  }

  /* -- fire missions --------------------------------------------------------------- */
  for (const g of guns.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const target = (g.order as { target: number }).target;
    const holder = controllerOf(target);
    const reach = GUN_SHIPS.includes(g.type) ? portCell(target) === g.location : [...neighbours(g.location)].includes(target) || g.location === target;
    const foes = (landAt.get(target) ?? []).filter((u) => mapEnemies(u.nation, g.nation) && domainOfType(u.type) === 'land' && u.strength > 0);
    if (!reach || gunsQuiet(holder, g.nation) || !mapEnemies(holder, g.nation) && !foes.length) {
      finished.add(g.id); // nothing left to shell, or out of range: the mission lapses
      continue;
    }
    const view = seen(g.nation);
    const targets = foes.filter((u) => view?.has(u.id) ?? false); // you cannot shell what you have not found
    const lines: string[] = [];
    // what the guns do is the spec dictionary's: their damage on each target's class, shared among what they found, softened by the dig
    const gunEffect = effectiveness(g);
    for (const u of targets) {
      const shelter = shelterOf(u), dug = Math.max(shelter?.cover ?? 0, digIn(stoodDays(u, gameHours), u.posture, groundOf(u.location).scores.building) / 0.5);
      const loss = Math.min(FIRE.maxLoss, shareLost(shoreFire(g, classOf(u), gunEffect) / targets.length, u)) * (1 - Math.min(0.8, dug)) * (1 - (shelter?.saves ?? 0));
      hit(u.id, loss);
      lines.push(`${unitName(u)} -${Math.round(loss * u.strength * 100)}% strength`);
      suppressed.add(u.id); // shelled troops cannot dig
    }
    // the developments there are a separate target: a gun that finds no unit still hits them (damage is not shared between the two)
    let works = 0;
    const blast = shoreFire(g, 'structure', gunEffect);
    if (mapEnemies(holder, g.nation)) { works = hitZone(target, blast, gameHours).knocked; cityShelled(target, gameHours); }
    // the shells fall on whatever else stands there too (units that were not found take the splash)
    for (const u of foes) if (!targets.includes(u)) { const l = splashLoss(blast, u); if (l >= 0.001) hit(u.id, l); }
    if (g.nation === me) note('INFO', `${unitName(g)} shells ${name(target)}`, `${lines.length ? lines.slice(0, 3).join(', ') + (lines.length > 3 ? ` and ${lines.length - 3} more` : '') : 'no unit found there'}; ${works ? `${works} development${works > 1 ? 's' : ''} damaged` : 'no development damaged'}.`);
    if (!targets.length && !works) continue;
    // Counter-battery: their guns answer if they have found ours.
    const theirGuns = [...(landAt.get(target) ?? []), ...[...neighbours(target)].flatMap((nb) => landAt.get(nb) ?? [])]
      .filter((u) => u.type === 'ARTILLERY' && mapEnemies(u.nation, g.nation));
    if (theirGuns.length && theirGuns.some((u) => seen(u.nation)?.has(g.id))) {
      hit(g.id, counterBatteryLoss(theirGuns.reduce((n, u) => n + worth(u), 0), worth(g)));
    }
    credit.set(g.id, 1);
    recordStrike({ kind: 'ground', side: g.nation, against: holder, fromPid: g.location, targetPid: target, unitType: g.type, model: g.model, at: gameHours, outcome: 'hit', note: `Shelling on ${name(target)}` });
    tallies[g.nation] = { ...tallies[g.nation], shells: (tallies[g.nation]?.shells ?? 0) + 1 };
  }

  /* -- apply ------------------------------------------------------------------------ */
  const next = units0
    .map((u) => {
      const l = hurt.get(u.id);
      const done = finished.has(u.id) && (u.order?.kind === 'RAID' || u.order?.kind === 'FIRE');
      if (l === undefined && !done && !suppressed.has(u.id)) return u;
      let v: Unit = { ...u };
      if (l !== undefined) v.strength = Math.max(0, u.strength * (1 - l));
      if (done) v.order = undefined;
      if (suppressed.has(u.id)) v.stoodSince = gameHours;
      if (tired.has(u.id)) v = { ...v, ...wearOn(u, RAID.fatigue, gameHours), record: { ...v.record, engagements: v.record.engagements + 1, lastCombat: CLOCK.hours || gameHours } };
      return v;
    })
    // A raid party reduced to nothing is gone.
    .filter((u) => !(tired.has(u.id) && u.strength < 0.1));
  const lost = units0.filter((u) => tired.has(u.id) && (next.find((x) => x.id === u.id)?.strength ?? 0) < 0.1 && !next.some((x) => x.id === u.id));
  for (const u of lost) if (u.nation === me) note('CRITICAL', `${unitName(u)} is lost on its raid`, 'The garrison was too strong and the ground gave no cover.');
  useStatsStore.getState().addMany(tallies);
  useUnitStore.setState((s) => ({
    units: next,
    ...(disruptedChanged ? { disrupted } : {}),
    rev: s.rev + 1,
  }));
  void COMBAT;
  void FIRE;
}
