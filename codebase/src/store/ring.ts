/** The command ring (SPEC_INTERACTION 3.1): what a picked unit can be told, as at most six icon buttons.
 *  Pure data over the existing orders: nothing here invents a new rule. A button may open a fan of choices (attack targets). */
import { isRazed } from '@/store/raze';
import { mainZone } from '@/store/zonePlace';
import { lootOf } from '@/store/pillage';
import { openPage } from '@/store/pages';
import { money } from '@/lib/format';
import { reach } from '@/store/reach';
import { coBelligerents, controllerOf, mapEnemies, useUnitStore, usableBases } from '@/store/unitStore';
import { assaultPlan, oddsWords } from '@/store/assault';
import { AIRLIFT_KM } from '@/config/models';
import { ROLES } from '@/config/combat';
import { landmass } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { portCell } from '@/sim/naval';
import { turnWord } from '@/lib/turnText';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { deckWhyNot, deploy, recall } from '@/store/carriers';
import { laySeaMines } from '@/store/warfare';
import { SEA_MINES } from '@/config/warfare';
import { POSTURES } from '@/config/hardWar';
import { RADIUS_KM } from '@/config/air';
import { RAISED_AT } from '@/config/installations';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { askPlace, tell } from '@/features/units/orderMove';
import type { ActionIcon } from '@/ui/icons/actions';

export interface FanItem { id: string; label: string; tone?: 'good' | 'fair' | 'bad'; run: () => void }
export interface RingOrder { id: string; label: string; icon: ActionIcon; enabled: boolean; why?: string; run?: () => void; fan?: () => FanItem[] }

const pname = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

/** Coasts it could be shipped to: an enemy's where a warship of ours lies off it, a partner's in the same war, or our own over the water. */
function landingPlaces(u: Unit): Set<number> {
  const units = useUnitStore.getState().units, cells = new Set(units.filter((x) => x.nation === u.nation && x.strength > 0 && domainOfType(x.type) === 'naval' && x.type !== 'SUBMARINE').map((x) => x.location)), here = landmass(u.location), out = new Set<number>();
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea) continue;
    const by = controllerOf(p.id), foe = mapEnemies(by, u.nation);
    if (!foe && by !== u.nation && !coBelligerents(by, u.nation)) continue;
    if (by === u.nation && landmass(p.id) === here) continue;
    const cell = portCell(p.id);
    if (cell !== null && (!foe || cells.has(cell))) out.add(p.id);
  }
  return out;
}
function dropPlaces(u: Unit): Set<number> {
  const out = new Set<number>();
  for (const p of useWorldStore.getState().provinces.values()) { if (p.isSea || p.id === u.location) continue; const by = controllerOf(p.id); if ((by === u.nation || mapEnemies(by, u.nation) || coBelligerents(by, u.nation)) && distanceKm(u.location, p.id) <= AIRLIFT_KM) out.add(p.id); }
  return out;
}
/** Asks where to, lighting only places the order itself would take; if it would take none, it says why instead. */
function askOver(u: Unit, by: 'sea' | 'air', label: string, done: (pid: number) => string) {
  const st = useUnitStore.getState(), go = (pid: number, ask?: boolean) => (by === 'sea' ? st.land(u.id, pid, ask) : st.drop(u.id, pid, ask));
  const valid = new Set<number>(); let why = 'Nowhere to go';
  for (const pid of by === 'sea' ? landingPlaces(u) : dropPlaces(u)) { const r = go(pid, true); if (r.ok) valid.add(pid); else why = r.reason ?? why; }
  if (!valid.size) return tell(`${unitName(u)} cannot go`, why, 'HIGH');
  askPlace(label, (pid) => go(pid), done, valid, (pid) => overSays(u, pid, by));
}
/** What going there over the water or by air would mean, for the bar that asks. Null: it cannot, and the order itself says why. */
function overSays(u: Unit, pid: number, by: 'sea' | 'air'): { title: string; detail: string } | null {
  const st = useUnitStore.getState(), r = by === 'sea' ? st.land(u.id, pid, true) : st.drop(u.id, pid, true);
  if (!r.ok) return null;
  const foe = mapEnemies(controllerOf(pid), u.nation), plan = foe ? assaultPlan([u.id], pid, by) : null;
  return { title: `${unitName(u)} ${by === 'sea' ? foe ? 'lands at' : 'is shipped to' : 'drops on'} ${pname(pid)}`, detail: [plan?.ok ? oddsWords(plan) : '', `Arrives in ${turnWord(r.days ?? 0)}`, 'cost' in r && typeof r.cost === 'number' && r.cost > 0 ? `${money(r.cost)} for hired ships` : '', foe ? 'It fights alone until we reach it' : ''].filter(Boolean).join(' · ') };
}

/** At most four, in a fixed order, so keys 1 to 4 always mean the same thing for the same kind of unit. */
export function ringOrders(u: Unit): RingOrder[] {
  if (u.nation !== playerActor()) return [];
  const st = useUnitStore.getState();
  const domain = domainOfType(u.type);
  const name = unitName(u);
  const out: RingOrder[] = [];
  const moving = u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL';

  // moving and attacking are not buttons: with the unit picked the map lights where it can go or strike, and one click on a lit province is the order

  if (domain === 'land') {
    const on = u.zone ?? mainZone(u.location), loot = !moving && mapEnemies(useWorldStore.getState().provinces.get(u.location)?.nationId ?? '', u.nation) ? lootOf(on, u.nation) : null;
    if (loot?.town) out.push({ id: 'raze', label: 'Raze the town', icon: 'pillage', enabled: !isRazed(on), why: isRazed(on) ? 'It lies in ruins already' : undefined, run: () => openPage({ kind: 'raze', pid: u.location }) });
    if (loot) out.push({ id: 'pillage', label: 'Pillage', icon: 'pillage', enabled: loot.ok, why: loot.reason, run: () => openPage({ kind: 'pillage', zone: on }) });
    out.push({ id: 'fortify', label: 'Posture', icon: 'posture', enabled: !moving, why: moving ? 'On the march' : undefined, fan: () => (['HOLD', 'ELASTIC', 'ENTRENCH'] as const).map((p) => ({ id: p, label: POSTURES[p].label + ((u.posture ?? 'HOLD') === p ? ' (now)' : ''), run: () => { const r = st.setPosture(u.id, p); tell(r.ok ? `${name}: ${POSTURES[p].label}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
    if (ROLES[u.type]?.holds) {
      const coast = portCell(u.location) !== null, spots = coast && !u.order ? landingPlaces(u) : null;
      out.push({ id: 'landing', label: 'Cross the sea', icon: 'port', enabled: !!spots?.size, why: u.order ? 'Under orders already' : !coast ? 'It is inland: march it to the coast' : 'No coast to go to: first put a warship off theirs', run: () => askOver(u, 'sea', `Click a gold coast for ${name}`, (pid) => `${name} sails for ${pname(pid)}`) });
    }
    if (u.type === 'AIRBORNE') {
      const base = usableBases(u.nation, 'AIR_BASE').some((i) => i.province === u.location);
      out.push({ id: 'drop', label: 'Parachute', icon: 'strike', enabled: base && !u.order, why: u.order ? 'Under orders already' : 'It must stand at an air base of ours', run: () => askOver(u, 'air', `Click a lit place for ${name} to come down`, (pid) => `${name} takes off for ${pname(pid)}`) });
    }
  } else if (domain === 'naval') {
    const yards = usableBases(u.nation, RAISED_AT.naval);
    const home = yards.some((b) => b.province === u.home) ? u.home : yards[0]?.province;
    out.push({ id: 'port', label: 'Port', icon: 'port', enabled: home !== undefined && home !== u.location, run: () => { if (home !== undefined) { const r = st.sail(u.id, home); tell(r.ok ? `${name} returning to port` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } } });
    if (SEA_MINES.layers.includes(u.type)) out.push({ id: 'mines', label: 'Mines', icon: 'mines', enabled: !!useWorldStore.getState().provinces.get(u.location)?.isSea, run: () => { const r = laySeaMines(u.id); tell(r.ok ? 'Minefield laid' : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } });
  } else {
    if (u.type === 'DRONE_STRIKE') {
      out.push({ id: 'patrol', label: 'Watch', icon: 'patrol', enabled: true, run: () => askPlace('Click the province to watch', (pid) => st.fly(u.id, 'WATCH', pid), (pid) => `${name} watching ${pname(pid)}`, new Set(reach(u.id)?.provinces ?? [])) });
    }
    if (RADIUS_KM[u.type] !== undefined) {
      const carriers = st.units.filter((c) => c.type === 'CARRIER' && c.nation === u.nation && c.strength > 0 && c.id !== u.carrier && !deckWhyNot(u, c));
      if (u.carrier) out.push({ id: 'home', label: 'Base', icon: 'base', enabled: true, run: () => { const r = recall(u.id); if (!r.ok) tell(r.reason ?? 'Not possible', '', 'HIGH'); } });
      else if (carriers.length) out.push({ id: 'deck', label: 'Carrier', icon: 'carrier', enabled: true, fan: () => carriers.slice(0, 7).map((c) => ({ id: c.id, label: unitName(c), run: () => { const r = deploy(u.id, c.id); tell(r.ok ? `${name} on ${unitName(c)}` : (r.reason ?? 'Not possible'), '', r.ok ? 'INFO' : 'HIGH'); } })) });
    }
  }
  if (moving) out.push({ id: 'halt', label: 'Halt', icon: 'halt', enabled: true, run: () => { st.halt(u.id); tell(`${name} halted`, ''); } });
  if (u.order?.kind === 'MISSION') out.push({ id: 'off', label: 'Call off', icon: 'cancel', enabled: true, run: () => { st.ground(u.id); tell(`${name} called off`, ''); } });
  return out.slice(0, 4);
}

/** Key 1..6: run that button, or open its fan. Returns the fan to show, null when it ran or nothing is there. */
export function pressRing(u: Unit, n: number): { fan: FanItem[] | null; id: string } | null {
  const o = ringOrders(u)[n - 1];
  if (!o || !o.enabled) return null;
  if (o.fan) return { fan: o.fan(), id: o.id };
  o.run?.();
  return { fan: null, id: o.id };
}
