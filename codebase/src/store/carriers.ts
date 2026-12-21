/**
 * A carrier is an air base at sea. It hosts squadrons (config/naval CARRIER_WING: more at a higher hardware generation, fewer when
 * the ship is hurt); a hosted squadron stands where the carrier stands, so its strike ring moves with the ship, and if the carrier is
 * lost the squadrons on it go down with it. Deploy and recall are single clicks on the cards (features/units).
 */
import { useUnitStore, usableBases } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { forcesOf } from '@/sim/military';
import { distanceKm } from '@/sim/movement';
import { unitName, domainOfType, isActive, type Unit } from '@/sim/units';
import { CARRIER_WING, NAVAL } from '@/config/naval';
import { RADIUS_KM } from '@/config/air';
import { gameDate } from '@/lib/format';

export const hostedOn = (units: readonly Unit[], carrierId: string): Unit[] => units.filter((u) => u.carrier === carrierId);
/** How many squadrons this carrier can host now. */
export const wingCapacity = (cv: Unit): number =>
  Math.max(0, Math.floor((CARRIER_WING.base + (forcesOf(cv.nation).generation >= CARRIER_WING.advancedGen ? 1 : 0)) * Math.min(1, cv.strength) + 0.5));

const say = (severity: 'INFO' | 'HIGH', headline: string, detail?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail });

/** Put a squadron on a carrier. */
export function deploy(squadronId: string, carrierId: string): { ok: boolean; reason?: string } {
  const st = useUnitStore.getState();
  const sq = st.units.find((x) => x.id === squadronId), cv = st.units.find((x) => x.id === carrierId);
  if (!sq || !cv || sq.nation !== cv.nation || sq.nation !== playerActor()) return { ok: false, reason: 'Not ours' };
  if (cv.type !== 'CARRIER' || !isActive(cv) || cv.strength <= 0) return { ok: false, reason: 'That is not a working carrier' };
  if (domainOfType(sq.type) !== 'air' || sq.type === 'HELICOPTER' && false || RADIUS_KM[sq.type] === undefined) return { ok: false, reason: 'Only squadrons land on a carrier' };
  if (!useWorldStore.getState().provinces.get(cv.location)?.isSea) return { ok: false, reason: 'The carrier is in port: base the squadron at the air base beside it' };
  if (sq.order) return { ok: false, reason: 'The squadron is under orders' };
  if (sq.carrier === carrierId) return { ok: false, reason: 'Already on it' };
  const cap = wingCapacity(cv), have = hostedOn(st.units, carrierId).length;
  if (have >= cap) return { ok: false, reason: `${unitName(cv)} is full: ${have} of ${cap} places` };
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === squadronId ? { ...x, carrier: carrierId, location: cv.location } : x)), rev: s.rev + 1 }));
  say('INFO', `${unitName(sq)} embarks on ${unitName(cv)}`, `${have + 1} of ${cap} places taken. Its strike ring now moves with the ship.`);
  return { ok: true };
}

/** Bring a hosted squadron home to the nearest air base of ours. */
export function recall(squadronId: string): { ok: boolean; reason?: string } {
  const st = useUnitStore.getState();
  const sq = st.units.find((x) => x.id === squadronId);
  if (!sq || !sq.carrier) return { ok: false, reason: 'It is not on a carrier' };
  if (sq.order) return { ok: false, reason: 'The squadron is under orders' };
  const base = usableBases(sq.nation, 'AIR_BASE').sort((a, b) => distanceKm(sq.location, a.province) - distanceKm(sq.location, b.province))[0];
  if (!base) return { ok: false, reason: 'No air base of ours to land at' };
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === squadronId ? { ...x, carrier: undefined, location: base.province } : x)), rev: s.rev + 1 }));
  say('INFO', `${unitName(sq)} lands at ${useWorldStore.getState().provinces.get(base.province)?.name ?? 'its base'}`);
  return { ok: true };
}

/** Daily: hosted squadrons stand where their carrier stands; a lost carrier takes its wing with it; a hurt one sends the extra squadrons home. */
export function syncCarriers(): void {
  const units = useUnitStore.getState().units;
  if (!units.some((u) => u.carrier)) return;
  const byId = new Map(units.map((u) => [u.id, u]));
  const me = playerActor();
  let changed = false;
  const lost: Unit[] = [];
  const next = units.flatMap((u) => {
    if (!u.carrier) return [u];
    const cv = byId.get(u.carrier);
    if (!cv || cv.strength < NAVAL.sunkAt) { lost.push(u); changed = true; return []; }
    if (cv.location !== u.location) { changed = true; return [{ ...u, location: cv.location }]; }
    return [u];
  });
  // too many for what is left of the hull: the extra squadrons are lost with the deck space
  for (const cv of units.filter((c) => c.type === 'CARRIER')) {
    const wing = next.filter((u) => u.carrier === cv.id), cap = wingCapacity(cv);
    if (wing.length > cap) for (const u of wing.slice(cap)) { lost.push(u); next.splice(next.indexOf(u), 1); changed = true; }
  }
  if (!changed) return;
  useUnitStore.setState((s) => ({ units: next, rev: s.rev + 1 }));
  for (const u of lost) if (u.nation === me) say('HIGH', `${unitName(u)} is lost with its carrier`, 'There was no deck left to land on.');
}
