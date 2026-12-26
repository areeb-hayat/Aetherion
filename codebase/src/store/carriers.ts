/**
 * A carrier is an air base at sea (docs/SPEC_REALISM.md 3). It holds squadrons, as many as its kind has places for (config/carriers), fewer when the ship is hurt;
 * a squadron aboard stands where the ship stands, at sea and in port, so its reach moves with the ship. It comes and goes by flying: from within its own range, in
 * a day, and only to a deck or a base with a free place. If the ship is lost, what is aboard goes down with it.
 */
import { useUnitStore, movesFor } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { distanceKm } from '@/sim/movement';
import { reachKm } from '@/sim/reach';
import { unitName, domainOfType, isActive, type Unit } from '@/sim/units';
import { NAVAL } from '@/config/naval';
import { REBASE } from '@/config/installations';
import { carrierClass } from '@/config/carriers';
import { UNIT_TYPES } from '@/config/units';
import { gameDate } from '@/lib/format';

const now = () => useSimStore.getState().gameHours;
export const hostedOn = (units: readonly Unit[], carrierId: string): Unit[] => units.filter((u) => u.carrier === carrierId);
const comingTo = (units: readonly Unit[], carrierId: string): Unit[] => units.filter((u) => u.order?.kind === 'TRANSFER' && u.order.deck === carrierId);
/** How many squadrons this ship can hold now. */
export const wingCapacity = (cv: Unit): number => Math.max(0, Math.floor(carrierClass(cv.model).places * Math.min(1, cv.strength) + 0.5));
/** Places nobody has or is flying to. */
export const deckFree = (units: readonly Unit[], cv: Unit): number => wingCapacity(cv) - hostedOn(units, cv.id).length - comingTo(units, cv.id).length;
/** An order to a carrier is an order to the squadrons on its deck. */
export const withWings = (ids: readonly string[]): string[] => {
  const units = useUnitStore.getState().units, decks = new Set(units.filter((u) => u.type === 'CARRIER' && ids.includes(u.id)).map((u) => u.id));
  return decks.size ? [...ids.filter((id) => !decks.has(id)), ...units.filter((u) => u.carrier && decks.has(u.carrier) && !ids.includes(u.id)).map((u) => u.id)] : [...ids];
};

const say = (severity: 'INFO' | 'HIGH', headline: string, detail?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail });
const nameAt = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'its base';

/** Why this squadron cannot fly to that ship now, or null. */
export function deckWhyNot(sq: Unit, cv: Unit): string | null {
  const units = useUnitStore.getState().units, c = carrierClass(cv.model);
  if (sq.nation !== cv.nation) return 'Not ours';
  if (cv.type !== 'CARRIER' || !isActive(cv) || cv.strength < NAVAL.damagedAt) return 'Its flight deck is out until it is mended';
  if (!c.takes.includes(sq.type)) {
    const air = domainOfType(sq.type);
    return air !== 'air' && air !== 'drone' ? 'Only squadrons land on a carrier' : c.places === 1 && c.takes.length < 4 ? 'Only helicopters and drones land on it' : `A ${UNIT_TYPES[sq.type].label.toLowerCase()} is too big for its deck`;
  }
  if (sq.carrier === cv.id) return 'It is aboard already';
  if (sq.order) return 'The squadron is under orders';
  if (!isActive(sq)) return 'Not ready yet';
  if (deckFree(units, cv) <= 0) return `No place left: ${c.places === 1 ? 'its one place is' : `all ${wingCapacity(cv)} are`} taken`;
  if (distanceKm(sq.location, cv.location) > reachKm(units, sq)) return 'Too far for it to fly. Move it to a nearer base first, or bring the ship closer';
  return null;
}

/** Send a squadron to a carrier: it takes the flight, and lands if the ship is still there with room. */
export function deploy(squadronId: string, carrierId: string, nation = playerActor()): { ok: boolean; reason?: string } {
  const st = useUnitStore.getState(), sq = st.units.find((x) => x.id === squadronId), cv = st.units.find((x) => x.id === carrierId);
  if (!sq || !cv || sq.nation !== nation) return { ok: false, reason: 'Not ours' };
  const why = deckWhyNot(sq, cv);
  if (why) return { ok: false, reason: why };
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === squadronId ? { ...x, order: { kind: 'TRANSFER', dest: cv.location, until: now() + REBASE.hop * 24, deck: carrierId } } : x)), rev: s.rev + 1 }));
  return { ok: true };
}

/** It has arrived over the ship: it lands, or turns back to where it came from. */
export function landOnDeck(u: Unit, carrierId: string): Unit {
  const units = useUnitStore.getState().units, cv = units.find((x) => x.id === carrierId), mine = u.nation === playerActor(), stay = { ...u, order: undefined };
  const why = !cv || cv.strength < NAVAL.damagedAt ? 'The ship could not take it.' : hostedOn(units, cv.id).length >= wingCapacity(cv) ? 'Every place on the deck was taken.' : distanceKm(u.location, cv.location) > reachKm(units, u) * 1.25 ? 'The ship had sailed too far.' : null;
  if (why || !cv) { if (mine) say('HIGH', `${unitName(u)} turns back`, why ?? undefined); return stay; }
  if (mine) say('INFO', `${unitName(u)} is aboard ${unitName(cv)}`);
  return { ...stay, zone: undefined, carrier: cv.id, location: cv.location };
}

/** Bring a squadron ashore: to the nearest base it can fly to that has a free place. Otherwise it stays aboard. */
export function recall(squadronId: string): { ok: boolean; reason?: string } {
  const st = useUnitStore.getState(), sq = st.units.find((x) => x.id === squadronId);
  if (!sq || !sq.carrier) return { ok: false, reason: 'It is not on a carrier' };
  if (sq.order) return { ok: false, reason: 'The squadron is under orders' };
  const km = (pid: number) => distanceKm(sq.location, pid), to = movesFor(squadronId).filter((m) => !m.reason && !m.host && (m.days ?? 9) <= REBASE.pack + REBASE.hop).sort((a, b) => km(a.province) - km(b.province))[0];
  if (!to) return { ok: false, reason: 'No air base within its reach has a free place. It stays aboard' };
  const r = st.rebase(squadronId, to.province);
  if (r.ok) say('INFO', `${unitName(sq)} flies to ${nameAt(to.province)}`);
  return r;
}

/** Daily: squadrons aboard stand where their ship stands; a lost ship takes its wing with it; those a hurt ship has no room for fly to a base in reach, and are lost only if there is none. */
export function syncCarriers(): void {
  const units = useUnitStore.getState().units;
  if (!units.some((u) => u.carrier)) return;
  const byId = new Map(units.map((u) => [u.id, u])), me = playerActor(), lost: [Unit, boolean][] = [], fled: [Unit, number][] = [], aboard = new Map<string, number>();
  let changed = false;
  const next = units.flatMap((u): Unit[] => {
    if (!u.carrier) return [u];
    const cv = byId.get(u.carrier);
    if (!cv || cv.strength < NAVAL.sunkAt) { lost.push([u, true]); changed = true; return []; }
    const n = (aboard.get(cv.id) ?? 0) + 1; aboard.set(cv.id, n);
    if (n > wingCapacity(cv)) {
      changed = true;
      const ways = movesFor(u.id).filter((m) => !m.reason).concat(movesFor(u.id).filter((m) => m.days !== undefined && m.reason)), to = u.order?.kind === 'TRANSFER' ? undefined : ways.sort((a, b) => (a.days ?? 9) - (b.days ?? 9))[0];
      if (!to) { lost.push([u, false]); return []; }
      fled.push([u, to.province]);
      return [{ ...u, carrier: undefined, location: cv.location, order: { kind: 'TRANSFER', dest: to.province, until: now() + (to.days ?? 2) * 24, must: true } }];
    }
    if (cv.location !== u.location) { changed = true; return [{ ...u, location: cv.location }]; }
    return [u];
  });
  if (!changed) return;
  useUnitStore.setState((s) => ({ units: next, rev: s.rev + 1 }));
  for (const [u, sunk] of lost) if (u.nation === me) say('HIGH', `${unitName(u)} is lost${sunk ? ' with its carrier' : ''}`, sunk ? undefined : 'The deck was wrecked and no base was in reach.');
  for (const [u, pid] of fled) if (u.nation === me) say('INFO', `${unitName(u)} leaves the damaged ship`, `It flies to ${nameAt(pid)}.`);
}

/** Weekly, the other countries: an empty place on a working deck is filled from the bases near it, while enough fighters stay at home. */
export function fillDecks(nation: string): void {
  const units = useUnitStore.getState().units, mine = units.filter((u) => u.nation === nation), decks = mine.filter((u) => u.type === 'CARRIER' && isActive(u) && u.strength >= NAVAL.damagedAt);
  for (const cv of decks) {
    if (deckFree(units, cv) <= 0) continue;
    const c = carrierClass(cv.model), sq = mine.filter((u) => c.takes.includes(u.type) && !u.carrier && !u.order && u.strength > 0.6), jets = sq.filter((u) => u.type === 'FIGHTER' || u.type === 'STRIKE');
    if (c.takes.includes('FIGHTER') && jets.length < 4) continue;
    const go = (c.takes.includes('FIGHTER') ? jets : sq).sort((a, b) => distanceKm(a.location, cv.location) - distanceKm(b.location, cv.location) || (a.id < b.id ? -1 : 1))[0];
    if (go && !deckWhyNot(go, cv)) deploy(go.id, cv.id, nation);
  }
}
