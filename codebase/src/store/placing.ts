/** WHERE A NEW UNIT STANDS (docs/SPEC_CLEAR_PLAY.md 8): what our factories finished waits as long as we like; the player picks a zone that is lit, and it stands there next turn.
 *  A unit forms on a base of its kind with room: brigades at an army base, aircraft and batteries at an air base, ships at a naval base (docs/SPEC_DOMINATION.md 7.1). */
import { CARRIES_KIT, DESIGNS, isKit, unitOf } from '@/config/armsDictionary';
import { INSTALLATION_LABEL, INSTALLATIONS, RAISED_AT, WORKS_AS, type InstallationKind } from '@/config/installations';
import { modelByCode, PLAIN } from '@/config/models';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { money } from '@/lib/format';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { mapControl } from '@/map/mapControl';
import { neighbours } from '@/sim/graph';
import { isKnockedOut } from '@/sim/damageChannel';
import { domainOfType, drives, genericName, unitName, type Unit } from '@/sim/units';
import { freeTitle, fullName, titlesIn } from '@/config/unitNames';
import { isLake, zoneById, zoneProvince, zonesOf, type Zone } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { giveKit, homeFor, kitWhyNot, madeOf, readyMade, tellMade } from '@/store/plants';
import { owedBy } from '@/store/dealState';
import { batteryBill, crewOf, landPlaces, priceOf, roomLeft, storagePerYear, turnsFor } from '@/store/recruit';
import { useUIStore, type MapPick } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { placesFor, zoneOfBase } from '@/store/baseRoom';
import { openBase } from '@/store/basePanel';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';

type Did = { ok: boolean; reason?: string };
const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const armyFull = (nation: string) => { const p = landPlaces(nation); return `Our army is full: ${p.used} of ${p.all} places`; };
/** Our bases that can take one more of these, each with its free places. */
export function basesFor(nation: string, type: UnitType): { pid: number; zone: number; free: number }[] {
  if (!roomLeft(nation, type)) return [];
  const s = useUnitStore.getState(), kind = RAISED_AT[domainOfType(type)];
  return s.installations.filter((i) => i.nation === nation && i.kind === kind && !i.lease && controllerOf(i.province) === nation && !isKnockedOut(i.province, WORKS_AS[kind]))
    .map((i) => ({ pid: i.province, zone: zoneOfBase(i), free: s.capacity(i) - s.occupancy(i, placesFor(type)) })).filter((b) => b.free > 0);
}
/** The zone of every base that can take a new unit of this kind, by province. */
export const zonesFor = (nation: string, type: UnitType): Map<number, number[]> => new Map(basesFor(nation, type).map((b) => [b.pid, [b.zone]]));

/** Zones from here to ground that is not ours, up to `far`; 0: it touches it. */
export function toBorder(zone: number, nation: string, far = 9): number | null {
  const seen = new Set([zone]); let ring = [zone];
  for (let n = 0; n <= far; n++) {
    const next: number[] = [];
    for (const id of ring) for (const nb of zoneById(id)?.nb ?? []) { if (seen.has(nb)) continue; seen.add(nb); const z = zoneById(nb); if (!z || isLake(z)) continue; if (controllerOf(z.p) !== nation) return n; next.push(nb); }
    ring = next;
  }
  return null;
}
/** "Room for 2 more at this army base. 3 zones from the border." */
export function zoneSays(type: UnitType, zone: number, nation = playerActor() ?? ''): string {
  const b = basesFor(nation, type).find((x) => x.pid === zoneProvince(zone)); if (!b) return 'No room here';
  const far = drives(type) ? toBorder(zone, nation) : null, word = INSTALLATION_LABEL[RAISED_AT[domainOfType(type)]].toLowerCase();
  return `Room for ${b.free} more at this ${word}${far === null ? '' : `. ${far === 0 ? 'On the border' : `${far} zone${far === 1 ? '' : 's'} from the border`}`}`;
}

/* ---- what is ready ---------------------------------------------------------------------------------------------------- */

export interface Ready { design: string; name: string; n: number; kit: boolean }
/** Whole units our factories finished, without what we owe on orders. */
export function readyList(nation = playerActor() ?? ''): Ready[] {
  return readyMade(nation).map((design) => { const size = unitOf(design)?.size ?? 40; return { design, name: DESIGNS[design].name, n: Math.floor((madeOf(nation, design) - owedBy(nation, design)) / size), kit: isKit(design) }; }).filter((r) => r.n > 0);
}
/** What one of them costs a turn while it waits. */
export const storageOf = (code: string): number => (isKit(code) ? 0 : storagePerYear(playerActor() ?? '', code) / 52);
const KIND_WORD: Record<InstallationKind, string> = { ACADEMY: 'army base', AIR_BASE: 'air base', NAVAL_YARD: 'naval base' };
/** Why none of these can be placed anywhere now, and the base that would help. Null: there is room. */
/** A full base of ours, opened to see who could move away. */
export function clearPlace(code: string): { label: string; hint: string; run: () => undefined } | null {
  const me = playerActor() ?? '', x = modelByCode.get(code); if (!x) return null;
  const kind = RAISED_AT[domainOfType(x.type)], i = useUnitStore.getState().installations.find((b) => b.nation === me && b.kind === kind && !b.lease && controllerOf(b.province) === me);
  return i ? { label: 'Move a unit away', hint: `See who stands on the ${KIND_WORD[kind]} in ${provinceName(i.province)}`, run: () => { openBase(i.province, kind); return undefined; } } : null;
}
export function noPlace(code: string): { says: string; build?: { label: string; hint: string; run: () => string } } | null {
  const me = playerActor() ?? '', x = modelByCode.get(code);
  if (!x || zonesFor(me, x.type).size) return null;
  const kind = RAISED_AT[domainOfType(x.type)] , land = domainOfType(x.type) === 'land', says = land && !roomLeft(me, x.type) ? armyFull(me) : `Every ${KIND_WORD[kind]} is full`;
  return { says, build: buildBase(kind, code) };
}
/** One more base of a kind, where it would do most. */
export function buildBase(kind: InstallationKind, code: string): { label: string; hint: string; run: () => string } | undefined {
  const at = homeFor(code, kind).build, u = useUnitStore.getState();
  if (at === undefined) return undefined;
  const cost = u.baseCost(at, kind), word = KIND_WORD[kind];
  return { label: `Build ${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`, hint: `In ${provinceName(at)}, for ${money(cost)}`, run: () => { const r = useUnitStore.getState().buildBase(at, kind); return r.ok ? `Going up in ${provinceName(at)}` : r.reason ?? 'Not possible'; } };
}

/* ---- the picking ------------------------------------------------------------------------------------------------------ */

/** One more place at a full base: an army base is enlarged; for aircraft and ships another one has room, or is built. */
export function moreRoom(pid: number, kind: InstallationKind): { label: string; hint: string; run: () => { ok: boolean; reason?: string } } | null {
  const u = useUnitStore.getState(), i = u.installations.find((b) => b.province === pid && b.kind === kind && !b.lease); if (!i) return null;
  if (kind === 'ACADEMY') return i.level >= INSTALLATIONS.maxLevel ? null : { label: 'Enlarge the base', hint: `One more place, and room for ${INSTALLATIONS.brigadesPerAcademy} more units in the army, for ${money(u.baseCost(pid, kind))}`, run: () => u.buildAcademy(pid) };
  const type: UnitType = kind === 'AIR_BASE' ? 'FIGHTER' : 'FRIGATE', free = basesFor(playerActor() ?? '', type).find((x) => x.pid !== pid);
  if (free) return { label: `Go to ${provinceName(free.pid)}`, hint: `The ${KIND_WORD[kind]} there has room for ${free.free}`, run: () => { openBase(free.pid, kind); return { ok: true }; } };
  const b = buildBase(kind, PLAIN[type]!); return b ? { label: b.label, hint: b.hint, run: () => { const r = b.run(); return { ok: r.startsWith('Going up'), reason: r }; } } : null;
}

/** Lit for the unit that is being placed: by province. */
let lit = new Map<number, number[]>();
/** The zone the click fell on. */
const pickedZone = { of: (pid: number): number | null => { const z = useZoneSelect.getState(); return z.pid === pid ? z.zone : null; } };

function meant(pid: number): number | null {
  return lit.get(pid)?.[0] ?? null; // the whole province answers for its base
}
/** What it takes to stand one up: nothing but its people, where a factory made it. */
export function priceToStand(code: string): { money: number; turns: number } {
  const me = playerActor() ?? '', x = modelByCode.get(code)!, u = unitOf(code), b = batteryBill(me, code);
  return b ? { money: b.money, turns: turnsFor(me, x.type, code) } : u ? { money: crewOf(me, code).money, turns: u.turns } : { money: priceOf(me, x.type, code), turns: turnsFor(me, x.type, code) };
}
/** What the next unit will be called: its country's next free name, another one after a Shuffle, or what was typed. */
const naming = { turn: 0, typed: '' };
function nextName(code: string): { title?: string; whole: string } {
  const me = playerActor() ?? '', type = modelByCode.get(code)!.type, units = useUnitStore.getState().units, title = freeTitle(me, type, titlesIn(me, units), naming.turn);
  return { title, whole: fullName(me, type, genericName({ type, number: 1 + Math.max(0, ...units.filter((u) => u.nation === me && u.type === type).map((u) => u.number)) }), title) };
}
const label = (code: string) => { const x = modelByCode.get(code)!; return UNIT_TYPES[x.type].label.toLowerCase(); };

/** Put one unit of this design, or of this plain kind, on the map: its places light up, the next click says where, and Confirm does it. */
export function askPlace(code: string): Did {
  const me = playerActor(), x = modelByCode.get(code); if (!me) return { ok: false };
  if (isKit(code)) return askKit(code);
  if (!x) return { ok: false, reason: 'Nobody makes that' };
  lit = zonesFor(me, x.type);
  const none = noPlace(code); if (none) return { ok: false, reason: none.says };
  naming.turn = 0; naming.typed = '';
  const name = { of: () => naming.typed || nextName(code).whole, shuffle: () => { naming.turn++; naming.typed = ''; }, set: (v: string) => { naming.typed = v.trim().slice(0, 60); } };
  const p = priceToStand(code), word = label(code), cost = p.money > 0 ? ` ${batteryBill(me, code) ? 'Its launchers' : 'Its people and trucks'} cost ${money(p.money)}.` : '', when = p.turns <= 1 ? 'It is ready next turn.' : `It is ready in ${p.turns} turns.`;
  begin({
    label: `At which base shall the new ${word} form?`, placing: code, valid: new Set(lit.keys()), zones: litZones,
    hint: (pid) => { const z = meant(pid); return z === null ? null : zoneSays(x.type, z, me); },
    says: (pid) => {
      const z = meant(pid), ok = z !== null && !!lit.get(pid)?.includes(z), at = provinceName(pid);
      if (!ok) return { title: `Not here: ${at}`, why: `We have no ${KIND_WORD[RAISED_AT[domainOfType(x.type)]]} with room here` };
      return { title: `Recruit the ${word} in ${at}`, unit: code, detail: `${zoneSays(x.type, z!, me)}. ${when}${cost}`, zones: [z!], name, yes: 'Recruit it here' };
    },
    go: (pid) => { const z = meant(pid); if (z === null) return; const r = placeUnit(code, pid); done(code, r); },
  });
  look([...lit.keys()], me);
  return { ok: true };
}
const litZones = (pid: number): { zone: Zone; something: boolean }[] => { const ids = lit.get(pid); return ids ? zonesOf(pid).filter((z) => ids.includes(z.id)).map((zone) => ({ zone, something: false })) : []; };
function begin(pick: MapPick): void {
  useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ topic: null, thing: null, subject: null, confirm: null, selectedProvinceId: null, pick });
}
/** The map goes to where it could stand: beside a front if there is one, else to our capital or the base with most room. */
function look(pids: readonly number[], me: string): void {
  if (!pids.length) return;
  const front = pids.find((p) => [...neighbours(p)].some((n) => mapEnemies(controllerOf(n), me))), W = useWorldStore.getState().provinces;
  const at = front ?? [...pids].sort((a, b) => (W.get(b)?.data.population ?? 0) - (W.get(a)?.data.population ?? 0))[0], c = W.get(at)?.centroid;
  if (c) mapControl.focus(c[0], c[1], 'close');
}
/** One is placed: the next of the same kind goes on, if one waits. */
function done(code: string, r: Did): void {
  useUIStore.setState({ pick: null });
  if (!r.ok) { useUIStore.setState({ confirm: { title: 'It could not be placed', why: r.reason, go: () => undefined } }); return; }
  if ((unitOf(code) || isKit(code)) && readyList().some((x) => x.design === code)) askPlace(code);
}
/** Do it: the unit is taken out of what was made, or paid for, and stands on this zone when its people are there. */
export function placeUnit(code: string, pid: number): Did {
  const x = modelByCode.get(code); if (!x) return { ok: false, reason: 'Nobody makes that' };
  const r = useUnitStore.getState().raise(x.type, pid, code);
  if (r.ok) { const u = useUnitStore.getState().units.at(-1)!, n = nameFor(code, u); if (n) useUnitStore.setState((s) => ({ units: s.units.map((v) => (v.id === u.id ? { ...v, ...n } : v)), rev: s.rev + 1 })); naming.turn = 0; naming.typed = ''; }
  if (r.ok && unitOf(code)) tellMade(code);
  return r;
}
/** The name that was picked beside Confirm, for the unit that now stands there. */
function nameFor(code: string, u: Unit): Partial<Unit> | null {
  if (naming.typed) return useUnitStore.getState().units.some((x) => x.nation === u.nation && x.id !== u.id && unitName(x) === naming.typed) ? null : { customName: naming.typed };
  if (!naming.turn) return null;
  const title = freeTitle(u.nation, modelByCode.get(code)!.type, titlesIn(u.nation, useUnitStore.getState().units.filter((x) => x.id !== u.id)), naming.turn); return title ? { title } : null;
}
/** The place a careful general would choose: near a front, else the biggest town. For the bots, the checks and whoever does not want to choose. */
export function placeBest(code: string): Did {
  const me = playerActor() ?? '', x = modelByCode.get(code); if (isKit(code)) return giveKit(code);
  if (!x) return { ok: false, reason: 'Nobody makes that' };
  const at = zonesFor(me, x.type), W = useWorldStore.getState().provinces, front = (p: number) => Number([...neighbours(p)].some((n) => mapEnemies(controllerOf(n), me)));
  const best = [...at.keys()].sort((a, b) => front(b) - front(a) || (W.get(b)?.data.population ?? 0) - (W.get(a)?.data.population ?? 0) || a - b)[0];
  return best === undefined ? { ok: false, reason: noPlace(code)?.says ?? 'No room' } : placeUnit(code, best);
}
/** The one button for what was made, on its notice and wherever it is named: choose where it stands, or build the base it needs. Null when no whole unit waits. */
export function madeButton(design: string): { label: string; hint: string; run: () => string | undefined } | null {
  if (!readyList().some((r) => r.design === design)) return null;
  const none = isKit(design) ? null : noPlace(design), ask = isKit(design) ? 'Give them to a brigade' : unitOf(design)!.ask;
  if (none) return none.build ? { ...none.build, hint: `${none.says}. ${none.build.hint}` } : null;
  return { label: ask, hint: isKit(design) ? 'Choose which one' : 'Choose the base it forms at', run: () => { const r = askPlace(design); return r.ok ? undefined : r.reason ?? 'Not possible'; } };
}

/* ---- what the infantry carries goes to a brigade ------------------------------------------------------------------------ */

function askKit(code: string): Did {
  const me = playerActor() ?? '', mine = useUnitStore.getState().units.filter((u) => u.nation === me && !kitWhyNot(u, code) && u.strength > 0 && u.order?.kind !== 'MOVE');
  if (!mine.length) return { ok: false, reason: useUnitStore.getState().units.some((u) => u.nation === me && CARRIES_KIT.includes(u.type)) ? 'Every brigade that could carry them has them' : 'We have no infantry to carry them' };
  lit = new Map(); for (const u of mine) { const z = u.zone ?? mainZone(u.location), l = lit.get(u.location); if (!l) lit.set(u.location, [z]); else if (!l.includes(z)) l.push(z); }
  const name = DESIGNS[code].name.toLowerCase(), who = (pid: number) => { const z = pickedZone.of(pid), here = mine.filter((u) => u.location === pid); return here.find((u) => (u.zone ?? mainZone(pid)) === z) ?? here.sort((a, b) => b.strength - a.strength)[0]; };
  begin({
    label: `Which brigade gets the ${name}?`, placing: code, valid: new Set(lit.keys()), zones: litZones, hint: (pid) => { const u = who(pid); return u ? unitName(u) : null; },
    says: (pid) => { const u = who(pid); return u ? { title: `${DESIGNS[code].name} for the ${unitName(u)}`, detail: `In ${provinceName(pid)}. It has them at once.`, zones: [u.zone ?? mainZone(pid)], yes: 'Give them' } : { title: provinceName(pid), why: 'No brigade here can carry them' }; },
    go: (pid) => { const u = who(pid); if (!u) return; const r = giveKit(code, u.id); if (r.ok) tellMade(code); done(code, r); },
  });
  look([...lit.keys()], me);
  return { ok: true };
}
