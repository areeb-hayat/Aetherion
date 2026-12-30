/**
 * What the map shows of the war and of what needs us, for one distance of the camera: which markers, where each belongs, how large it
 * is on the screen and which gives way to which. Placed with lib/spread, so that nothing lies on anything else. The page only paints it
 * (features/war/WarMap).
 *   far out   one marker for each stretch of a front, with both sides' strength; battles
 *   closer    brigades, standing in groups where they crowd; bases; what needs us
 *   close     single units stand on the ground itself (features/units3d/WorksLayer)
 */
import { besiegedZones, standingOn, zoneHealth } from '@/store/zoneSiege';
import { townHealth } from '@/store/townHealth';
import { UNIT_TYPES } from '@/config/units';
import { LOD, DRAWINGS, TAGS_NEAR } from '@/config/mapArt';
import { spread, type Rect, type Spot, type Thing } from '@/lib/spread';
import { neighbours } from '@/sim/graph';
import { cutAt, stage, wayOf, type Way } from '@/store/marchWays';
import { walkAt } from '@/store/walks';
import { domainOfType, unitName, type Unit } from '@/sim/units';
import { isSea } from '@/sim/naval';
import { useAssaults, assaultPlan, oddsWords, worth, type Verdict } from '@/store/assault';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { battleAt, battleList } from '@/store/landWar';
import { lastSeen, seen as seenStrength, waiting } from '@/store/hurt';
import { aimOf, mainZone, standsOn } from '@/store/zonePlace';
import { siegeAt } from '@/store/siegeWar';
import { ROLES } from '@/config/combat';
import { comingFights, fightAt, seaFights } from '@/store/battles';
import { needs, type Need } from '@/store/needs';
import { brokenIn, brokenPlaces } from '@/store/damage';
import { baseZones } from '@/store/baseZones';
import { zoneById, zonesOf } from '@/sim/zones';
import { portCell } from '@/sim/naval';
import { PROJECTS } from '@/config/projects';
import { partOf, projectsOnMap } from '@/store/projects';
import type { PaintedName } from '@/ui/icons/Painted';
import { SCOUT } from '@/config/scout';
import { baseSays, lookIfDue, seenOn, seenTurns } from '@/store/baseSight';
import { holderOf, unitsOn, worldBases } from '@/store/worldBases';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { weSee } from '@/store/sight';
import { useHappenings } from '@/store/placeState';
import { DISASTERS } from '@/config/disasters';
import { useDisasters } from '@/store/disasterState';
import { titleOf as titleOfDisaster } from '@/store/disasters';
import { titleOf } from '@/store/placeEvents';
import { PLACE_ICON } from '@/config/placeEvents';
import { coBelligerents, controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';
import type { UnitMarker } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { INSTALLATION_LABEL, type InstallationKind } from '@/config/installations';
import { turnWord } from '@/lib/turnText';
import { haltOf, leftSays, tagPlace, workTags, type WorkTag } from '@/store/workTags';

export type Place = readonly [number, number];
interface Base { key: string; at: Place; pid: number; w: number; h: number; rank: number; dx: number; dy: number }
export interface UnitMark extends Base { kind: 'units'; side: 'own' | 'enemy' | 'ally'; nation: string; ids: string[]; icon: string; strength: number; short: boolean; label: string; picked: boolean }
export interface StretchMark extends Base { kind: 'stretch'; us: string; them: string; ours: number; theirs: number; share: number; sure: boolean; ids: string[] }
export interface BattleMark extends Base { kind: 'battle'; attacker: string; defender: string; share: number; /** They have only just met: it is fought when the turn ends. */ coming: boolean }
export interface SignMark extends Base { kind: 'need' | 'rebels' | 'broken' | 'town' | 'beat'; says: string; bad: boolean; /** What is left of a town, of a works or of what an army beats down there: 0 to 1. */ health?: number; /** How far the repairs are, when all of it is being put right. */ part?: number; need?: Need; count: number }
/** The bases of a province, in the colours of whoever has them: which kinds, and how many units stood on each when we last saw it (store/baseSight). */
export interface PostMark extends Base { kind: 'post'; nation: string; own: boolean; kinds: { kind: InstallationKind; n: number | null; /** A memory: seen some turns ago. */ old: boolean }[]; says: string; count: number }
/** A national project where it stands: growing stage by stage, then there for good. */
export interface ProjectMark extends Base { kind: 'project'; nation: string; icon: PaintedName; art: 24 | 32 | 48; stages: number; stage: number; part: number; /** It stands still: "No steel", or it waits for our word. */ stop?: string; says: string }
/** A flood, a strike, a find, a fair: at its own place on the map. */
export interface HappeningMark extends Base { kind: 'happening'; says: string; icon: PaintedName; bad: boolean; /** Opens the window of this disaster. */ disaster?: string }
/** What is being built, made or studied: one tag for each close in, one for a province from farther off. */
export interface WorkMark extends Base { kind: 'work'; /** With its name. */ near: boolean; /** The one it shows: what is done next. */ first: WorkTag; count: number; /** So many of them stand still. */ stopped: number; says: string }
export type Mark = WorkMark | PostMark | HappeningMark | UnitMark | StretchMark | BattleMark | SignMark | ProjectMark;

const KINDS: InstallationKind[] = ['AIR_BASE', 'NAVAL_YARD', 'ACADEMY'];
/** The tags of works, px: close in with a name (as wide as its words), from farther off a count and a bar. `lift`: they hang above their place. */
export const TAG = { h: 36, icon: 24, letter: 6.7, most: 132, least: 58, small: [76, 26], lift: 30, /** Farther than this from its place none is laid: it joins the nearest. */ reach: 62 } as const;
const tagWide = (x: WorkTag) => Math.round(8 + TAG.icon + 6 + Math.max(TAG.least, Math.min(TAG.most, x.name.length * TAG.letter)) + 8 + leftSays(x).length * TAG.letter + 8);
/** The tag of a base, px. */
export const POST = { h: 24, pad: 12, icon: 20, digit: 8 } as const;
/** Size on the screen, px. */
export const SIZE = { units: [58, 46], stretch: [116, 30], battle: [40, 40], need: [32, 32], broken: [28, 28], town: [44, 44], beat: [44, 10], rebels: [28, 28] } as const;
/** Map units in one px of the screen, at this height of the camera. */
export const mapPerPx = (alt: number, h: number) => (alt * 0.6886) / Math.max(1, h);
/** Rounded to steps of half as much again, so groups do not change with every turn of the wheel. */
const step = (v: number) => 1.5 ** Math.round(Math.log(v) / Math.log(1.5));

const centre = (pid: number) => useWorldStore.getState().provinces.get(pid)?.centroid as Place | undefined;
const nameOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';

/** Where a unit is now: on its place, or on its way through the zones. */
const quays = new Map<number, Place | undefined>();
/** Where the ships of a province lie: its stretch of shore nearest the open sea, not the middle of its land. */
export function quayOf(pid: number): Place | undefined {
  if (!quays.has(pid)) {
    const cell = portCell(pid), sea = cell === null ? undefined : centre(cell), shore = sea ? zonesOf(pid).filter((z) => z.g.includes('coast')) : [];
    const d = (z: { c: readonly number[] }) => Math.hypot(z.c[0] - sea![0], z.c[1] - sea![1]);
    quays.set(pid, shore.length ? (shore.reduce((a, b) => (d(b) < d(a) ? b : a)).c as Place) : centre(pid));
  }
  return quays.get(pid);
}
export const whereIs = (u: Unit): Place | undefined => (walkAt(u.id) as Place | null) ?? wayOf(u)?.pts[0] ?? (domainOfType(u.type) === 'naval' && !useWorldStore.getState().provinces.get(u.location)?.isSea ? quayOf(u.location) : centre(u.location));

/* -- the front, in stretches ------------------------------------------------------------------ */
interface Contact { at: Place; ours: number; theirs: number; us: string; them: string }
let touching: { control: unknown; wars: unknown; provinces: number; me: string; list: Contact[] } | null = null;
/** Every place where ground of our side lies beside ground of an enemy's. */
export function contacts(me: string): Contact[] {
  const { control } = useUnitStore.getState(), { wars } = useDiplomacyStore.getState(), { provinces } = useWorldStore.getState();
  if (touching && touching.control === control && touching.wars === wars && touching.me === me && touching.provinces === provinces.size) return touching.list;
  const list: Contact[] = [], foe = new Map<string, boolean>(), ally = new Map<string, boolean>();
  const known = (m: Map<string, boolean>, n: string, f: () => boolean) => { let v = m.get(n); if (v === undefined) m.set(n, (v = f())); return v; };
  if (Object.values(wars).length) for (const p of provinces.values()) {
    if (p.isSea) continue;
    const us = controllerOf(p.id);
    if (us !== me && !known(ally, us, () => coBelligerents(us, me))) continue;
    for (const q of neighbours(p.id)) {
      const them = controllerOf(q);
      if (them === us || !known(foe, them, () => mapEnemies(them, me))) continue;
      const a = p.centroid, b = provinces.get(q)!.centroid;
      list.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ours: p.id, theirs: q, us, them });
    }
  }
  touching = { control, wars, provinces: provinces.size, me, list };
  return list;
}
export interface Stretch { at: Place; us: string; them: string; contacts: Contact[] }
/** The front cut into stretches about `long` wide (map units), each with the place its marker belongs to. */
export function stretches(me: string, long: number): Stretch[] {
  const seeds: Contact[] = [], list = contacts(me), of = new Map<Contact, Contact[]>();
  const d = (a: Place, b: Place) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  for (const c of list) if (!seeds.some((s) => s.them === c.them && d(s.at, c.at) < long * long)) { seeds.push(c); of.set(c, []); }
  for (const c of list) { let best = seeds[0], m = Infinity; for (const s of seeds) if (s.them === c.them) { const e = d(s.at, c.at); if (e < m) { m = e; best = s; } } of.get(best)!.push(c); }
  return seeds.map((s) => {
    const all = of.get(s)!, mx = all.reduce((t, c) => t + c.at[0], 0) / all.length, my = all.reduce((t, c) => t + c.at[1], 0) / all.length;
    const mid = all.reduce((a, b) => (d(b.at, [mx, my]) < d(a.at, [mx, my]) ? b : a)); // on the front itself, not in the bend of it
    return { at: mid.at, us: mid.us, them: s.them, contacts: all };
  });
}

/* -- the stacks ------------------------------------------------------------------------------- */
interface Stack { key: string; side: 'own' | 'enemy' | 'ally'; nation: string; pid: number; zone?: number; at: Place; units: Unit[]; moving: boolean }
/** Our units, those of whoever fights beside us, and the enemy's we see, by where they stand; those on the march by themselves. With `home` each stands on its own zone: close in, a zone is what is struck. */
export function stacks(me: string, home?: (u: Unit) => number | undefined): Stack[] {
  const out = new Map<string, Stack>(), foe = new Map<string, 'enemy' | 'ally' | null>();
  for (const u of waiting() ? [...useUnitStore.getState().units, ...lastSeen()] : useUnitStore.getState().units) {
    if (u.strength <= 0 || u.order?.kind === 'FORMING' || u.type.endsWith('SAT') || u.carrier) continue;
    if (u.nation !== me) {
      let v = foe.get(u.nation); if (v === undefined) foe.set(u.nation, (v = mapEnemies(u.nation, me) ? 'enemy' : coBelligerents(u.nation, me) ? 'ally' : null));
      if (!v || (v === 'enemy' && !weSee(u, me))) continue;
    }
    const own = u.nation === me, moving = own && (u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL' || walkAt(u.id) !== null), zone = moving ? undefined : home?.(u), on = zone === undefined ? undefined : zoneById(zone), at = (on?.c as Place | undefined) ?? whereIs(u);
    if (!at) continue;
    const key = `${u.location}|${own ? 0 : u.nation}${on ? `|z${on.id}` : ''}${moving ? `|${(u.order as { path?: number[] } | undefined)?.path?.[1] ?? 'there'}|${at[0].toFixed(4)}` : ''}`, had = out.get(key);
    if (had) had.units.push(u); else out.set(key, { key, side: own ? 'own' : foe.get(u.nation)!, nation: u.nation, pid: u.location, zone: on?.id, at, units: [u], moving });
  }
  return [...out.values()];
}
const glyph = (list: readonly Unit[]) => { let best = list[0]; for (const u of list) if (UNIT_TYPES[u.type].weight > UNIT_TYPES[best.type].weight) best = u; return UNIT_TYPES[best.type].icon; };
const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* -- the whole picture ------------------------------------------------------------------------- */
export interface View { alt: number; w: number; h: number; project(x: number, y: number, out: { x: number; y: number }): boolean; panels: readonly Rect[]; /** The dots of the capitals: they stay in sight. */ capitals?: readonly Rect[]; /** Drawn on the ground already. */ standing: ReadonlySet<string>; units: boolean; /** The tags of what is being built and made. */ works?: boolean; /** A zone is being picked in this province: its own tags stand back. */ quiet?: number | null; picked: readonly string[]; /** The living map is on: bases show themselves, and markers stay until the machines stand there. */ living?: boolean; /** Height from which down brigades have no marker. */ close?: number }
let had = new Map<string, [number, number]>();
export const resetWarMap = () => { had = new Map(); touching = null; };
// another campaign, or an earlier save of this one: the clock stands elsewhere than a turn could have put it
useSimStore.subscribe((s, p) => { if (s.gameHours < p.gameHours || s.gameHours > p.gameHours + 24 * 14) resetWarMap(); });

/** The boxes the markers cover on the screen, for whoever else writes on the map (the cities' names). */
export const markBoxes: Rect[] = [];
/** ...and those of the drawings on the ground, close in (features/units3d/WorksLayer). */
export const workBoxes: (Rect & { /** A unit's drawing: the tags of works keep off it. */ unit?: boolean })[] = [];

/** The zone a unit stands on: a brigade on its own, aircraft at the air base, ships in the yard. Bases are looked up only for what is in sight. */
function homes(seen: (at: Place, m?: number) => boolean): (u: Unit) => number | undefined {
  const bases = new Map<number, ReturnType<typeof baseZones>>(), basesOf = (pid: number) => { let b = bases.get(pid); if (!b) { const c = centre(pid); bases.set(pid, (b = c && seen(c, 400) ? baseZones(pid) : [])); } return b; };
  return (u) => {
    const d = domainOfType(u.type), own = u.zone !== undefined && zoneById(u.zone)?.p === u.location ? u.zone : undefined;
    if (d === 'land' || (d === 'air' && own !== undefined)) return own;
    return basesOf(u.location).find((b) => b.kind === (d === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE'))?.zone;
  };
}

export function warMap(v: View): { marks: Mark[]; markers: UnitMarker[] } {
  const me = playerActor(), marks: Mark[] = [], markers: UnitMarker[] = [];
  if (!me) return { marks, markers };
  const { provinces } = useWorldStore.getState(), p = { x: 0, y: 0 }, far = v.alt > LOD.mid, px = step(mapPerPx(v.alt, v.h)), picked = new Set(v.picked), things: Thing[] = [], by = new Map<string, Mark>();
  const seen = (at: Place, m = 90) => v.project(at[0], at[1], p) && p.x > -m && p.y > -m && p.x < v.w + m && p.y < v.h + m;
  const add = (m: Mark, kin?: string) => { if (!seen(m.at)) return; by.set(m.key, m); things.push({ key: m.key, x: p.x, y: p.y, w: m.w, h: m.h, rank: m.rank, kin }); };
  const size = (k: keyof typeof SIZE) => ({ w: SIZE[k][0], h: SIZE[k][1], dx: 0, dy: 0 });

  const hours = useSimStore.getState().gameHours, all = stacks(me, v.living && !far ? homes(seen) : undefined);
  // every stack is known to the rest of the page (boxes dragged on the map, drawings on the ground), on the screen or not
  const spot = new Map<string, UnitMarker>();
  for (const s of all) {
    if (!v.project(s.at[0], s.at[1], p)) continue;
    const m: UnitMarker = { key: s.zone === undefined ? s.pid * 3 + (s.side === 'own' ? 0 : 1) : -(s.zone * 2 + (s.side === 'own' ? 1 : 2)), side: s.side, x: p.x, y: p.y, icon: glyph(s.units), label: s.units.length === 1 ? unitName(s.units[0]) : `${s.units.length} units`, count: s.units.length, unitIds: s.units.map((u) => u.id) };
    markers.push(m); spot.set(s.key, m);
  }

  // one mark for each zone that is fought over, on that zone
  const fights = [...battleList().map((b) => ({ pid: b.pid, b: { attacker: b.attacker, defender: b.defender, zone: b.zone as number | undefined, coming: false } })), ...[...comingFights(), ...seaFights().map((x) => x.cell)].flatMap((pid) => { const f = fightAt(pid); return f ? [{ pid, b: { attacker: f.attacker, defender: f.defender, zone: f.zone, coming: !!f.coming } }] : []; })];
  for (const { pid, b } of fights) {
    const on = b.zone === undefined || b.zone < 0 ? undefined : zoneById(b.zone), at = (on?.c as Place | undefined) ?? centre(pid);
    if (!at || (b.attacker !== me && b.defender !== me && !coBelligerents(b.attacker, me) && !coBelligerents(b.defender, me) && !mapEnemies(b.attacker, me) && !mapEnemies(b.defender, me))) continue;
    const kind = isSea(pid) ? 'naval' : 'land', round = b.zone !== undefined && siegeAt(pid)?.zone === b.zone;
    let a = 0, d = 0; for (const u of useUnitStore.getState().units) if (u.location === pid && u.strength > 0 && domainOfType(u.type) === kind) { if (u.nation === b.attacker || coBelligerents(u.nation, b.attacker)) { if (b.zone === undefined || round || aimOf(u) === b.zone || ROLES[u.type]?.support) a += worth(u, 'attack'); } else if (mapEnemies(u.nation, b.attacker) && (b.zone === undefined || standsOn(u, b.zone))) d += worth(u, 'defence'); }
    add({ kind: 'battle', key: `battle${b.zone ?? pid}`, at, pid, ...size('battle'), rank: b.attacker === me || b.defender === me ? 1 : 4, attacker: b.attacker, defender: b.defender, share: a + d > 0 ? a / (a + d) : 0.5, coming: b.coming });
  }

  if (far) {
    const long = px * 150, lines = stretches(me, long), sum = lines.map(() => ({ a: 0, b: 0, na: 0, nb: 0, ids: [] as string[] }));
    if (lines.length) for (const s of all) {
      if (UNIT_TYPES[s.units[0].type].domain !== 'land') continue;
      let best = -1, m = (long * 1.6) ** 2; lines.forEach((l, i) => { if (s.side === 'enemy' && l.them !== s.nation) return; const e = (l.at[0] - s.at[0]) ** 2 + (l.at[1] - s.at[1]) ** 2; if (e < m) { m = e; best = i; } });
      if (best < 0) continue;
      const t = sum[best]; for (const u of s.units) if (domainOfType(u.type) === 'land') { if (s.side !== 'enemy') { t.a += worth(u, 'defence'); t.na++; if (s.side === 'own') t.ids.push(u.id); } else { t.b += worth(u, 'defence'); t.nb++; } }
    }
    lines.forEach((l, i) => { const t = sum[i]; add({ kind: 'stretch', key: `line${l.them}${l.contacts[0].ours}|${l.contacts[0].theirs}`, at: l.at, pid: l.contacts[0].ours, ...size('stretch'), rank: 2 + 1 / (1 + l.contacts.length), us: l.us, them: l.them, ours: t.na, theirs: t.nb, share: t.a + t.b > 0 ? t.a / (t.a + t.b) : 0.5, sure: false, ids: t.ids }); });
  }

  // brigades: those standing close together are one marker from the start, by a grid on the ground that does not move with the map
  const cell = px * 58, cells = new Map<string, UnitMark>();
  for (const s of all) {
    const units = s.units.filter((u) => !v.standing.has(u.id)), pick = s.side === 'own' && units.some((u) => picked.has(u.id));
    if (!units.length || (!pick && (far || !v.units || v.alt < (v.close ?? DRAWINGS.full)))) continue;
    const sea = !!provinces.get(s.pid)?.isSea, k = pick ? `pick${s.key}` : `${s.side}${s.nation}${sea ? 'sea' : ''}|${Math.floor(s.at[0] / cell)}|${Math.floor(s.at[1] / cell)}`, into = cells.get(k);
    const power = units.reduce((t, u) => t + seenStrength(u), 0), short = s.side === 'own' && units.some((u) => domainOfType(u.type) === 'land' && ((u.supply ?? 1) <= 0 || u.food !== undefined || u.fuel !== undefined));
    if (into) { if (units.length > into.ids.length) { into.at = s.at; into.pid = s.pid; into.icon = glyph(units); } into.strength += power; into.short ||= short; into.ids.push(...units.map((u) => u.id)); into.label = `${into.ids.length} units`; continue; }
    cells.set(k, { kind: 'units', key: s.moving && s.side === 'own' ? `go${units[0].id}` : k, at: s.at, pid: s.pid, ...size('units'), rank: pick ? 0 : s.side === 'own' ? 5 : 6, side: s.side, nation: s.nation, ids: units.map((u) => u.id), icon: glyph(units), strength: power, short, picked: pick, label: units.length === 1 ? unitName(units[0]) : `${units.length} units` });
  }
  for (const m of cells.values()) add(m, m.picked ? undefined : `${m.side}${m.nation}`);

  // national projects: ours from far, another country's closer in
  if (v.alt < 1) for (const x of projectsOnMap()) {
    const own = x.nation === me, d = PROJECTS[x.what], at = centre(x.pid); if (!at || (!own && far) || (x.name && !x.run && v.living)) continue; // close by, our wonder itself is seen
    const art = x.run ? (x.run.stage + 1 > d.stages.length / 2 ? 32 : 24) : d.great ? 48 : 32, w = { 24: 44, 32: x.run ? 52 : 56, 48: 72 }[art];
    add({ kind: 'project', key: `project${x.nation}${x.what}${x.name ?? ''}`, at, pid: x.pid, dx: 0, dy: 0, w, h: w, rank: own ? 4.5 : 9, nation: x.nation, icon: d.icon, art, stages: d.stages.length, stage: x.run?.stage ?? d.stages.length, part: x.run ? Math.round(partOf(x.run) * 20) / 20 : 0,
      ...(x.run && own ? ((w) => (w ? { stop: w } : {}))(x.run.waits !== undefined ? 'Waits for our word' : haltOf(x.run.id)) : {}),
      says: x.run ? `${own ? '' : `${provinces.get(x.pid)?.nationId ? useWorldStore.getState().nations.get(x.nation)?.name : ''}: `}${x.name ?? d.label}, ${x.run.waits !== undefined && own ? 'waits for our word' : `${d.stages[x.run.stage].toLowerCase()}, ${haltOf(x.run.id) && own ? `it waits: ${haltOf(x.run.id)!.toLowerCase()}` : `${turnWord(Math.max(1, (x.run.until - hours) / 24))} left`}`}` : `${own ? '' : `${useWorldStore.getState().nations.get(x.nation)?.name}: `}${x.name ?? d.label}` });
  }
  // what needs us
  if (v.alt < 0.7) for (const [pid, list] of group(needs().filter((n) => !n.battle), (n) => n.pid)) { const at = centre(pid); if (at) add({ kind: 'need', key: `need${pid}`, at, pid, ...size('need'), rank: list.some((n) => n.bad) ? 3 : 8, says: list.map((n) => n.why).join('. '), bad: list.some((n) => n.bad), need: list[0], count: list.length }); }
  // what is damaged, where it stands: one mark for a province, and a bar on it while it is put right
  if (!far) for (const pid of brokenPlaces()) {
    const list = v.works ? brokenIn(pid).filter((b) => !b.mending) : brokenIn(pid), at = (list[0]?.zone != null && zoneById(list[0].zone)?.c) || centre(pid); if (!list.length || !at) continue;
    const mending = list.every((b) => b.mending);
    add({ kind: 'broken', key: `broken${pid}`, at: at as Place, pid, ...size('broken'), rank: mending ? 8.5 : 4.2, says: `${list.slice(0, 3).map((b) => `${b.name}: ${b.mending ? `under repair, ${b.mending.turns} turn${b.mending.turns === 1 ? '' : 's'} left` : b.state}`).join('. ')}${list.length > 3 ? `. And ${list.length - 3} more` : ''}. Click to repair`, bad: !mending, count: list.length, part: mending ? Math.min(...list.map((b) => b.mending!.part)) : undefined, health: mending ? undefined : Math.min(...list.map((b) => b.health)) });
  }
  // what is left of a town that is fought for, and of what an army beats down zone by zone
  if (v.alt < LOD.mid) for (const key of Object.keys(useUnitStore.getState().contest)) {
    const pid = Number(key), h = townHealth(pid), z = zoneById(mainZone(pid)), at = (z?.c as Place | undefined) ?? centre(pid), holder = controllerOf(pid); if (h > 0.98 || !at || !(holder === me || mapEnemies(holder, me) || coBelligerents(holder, me))) continue;
    add({ kind: 'town', key: `town${pid}`, at, pid, ...size('town'), rank: 3.9, says: `${z?.n ?? nameOf(pid)}: ${Math.round(h * 100)}% of its health is left. It falls at nothing, once nobody defends it`, bad: holder === me, count: 1, health: h });
  }
  if (!far) for (const x of besiegedZones()) {
    const z = zoneById(x.zone), holder = controllerOf(x.pid); if (!z || (x.by !== me && holder !== me)) continue; const what = standingOn(x.pid, x.zone), h = zoneHealth(x.pid, x.zone);
    add({ kind: 'beat', key: `beat${x.zone}`, at: z.c as unknown as Place, pid: x.pid, ...size('beat'), dy: 26, rank: 4, says: `${what.map((w) => w.name).join(', ')}: ${Math.round(h * 100)}% left. The zone is ${x.by === me ? 'ours' : 'theirs'} when it is gone`, bad: holder === me, count: 1, health: h });
  }
  // what happens in one place: ours, and what goes on elsewhere
  if (v.alt < 0.7) for (const x of useHappenings.getState().list) { if (hours >= x.until || (x.nation !== me && far)) continue; const at = centre(x.pid); if (at) add({ kind: 'happening', key: `hap${x.id}`, at, pid: x.pid, ...size('need'), rank: x.nation === me ? 6 : 9, says: titleOf(x), icon: PLACE_ICON[x.kind], bad: !x.done && x.kind === 'strike' }); }
  // disasters: ours wherever we look, theirs from nearer; a storm on its way stands over the sea it comes from
  if (v.alt < 2.4) for (const d of useDisasters.getState().list) { if (d.over || (d.nation !== me && (far || !d.struck))) continue; const at = !d.struck && d.sea ? d.sea : centre(d.pid); if (at) add({ kind: 'happening', key: `dis${d.id}`, at: at as Place, pid: d.pid, ...size('need'), rank: d.nation === me ? 1.5 : 8, says: d.struck ? titleOfDisaster(d) : `${DISASTERS[d.kind].label} coming to ${nameOf(d.pid)}`, icon: DISASTERS[d.kind].icon, bad: d.nation === me && !Object.keys(d.done).length, disaster: d.id }); }
  // land that rose against us: one torn flag for ground that lies together
  const lost = Object.keys(usePoliticsStore.getState().breakaways).map(Number).filter((q) => provinces.get(q)?.nationId === me && !battleAt(q));
  if (lost.length && v.alt < 0.7) for (const [, list] of group(lost, (q) => { const c = centre(q)!; return `${Math.floor(c[0] / (px * 90))}|${Math.floor(c[1] / (px * 90))}`; })) {
    const mx = list.reduce((t, q) => t + centre(q)![0], 0) / list.length, my = list.reduce((t, q) => t + centre(q)![1], 0) / list.length, near = (q: number) => (centre(q)![0] - mx) ** 2 + (centre(q)![1] - my) ** 2, pid = list.reduce((a, b) => (near(b) < near(a) ? b : a));
    add({ kind: 'rebels', key: `rebels${pid}`, at: centre(pid)!, pid, ...size('rebels'), rank: 7, says: list.length === 1 ? `Rebels hold ${nameOf(pid)}` : `Rebels hold ${list.length} provinces here`, bad: true, count: list.length });
  }
  // the bases of every country, ours among them
  if (v.alt < LOD.posts) {
    lookIfDue(); const close = !!v.living && v.alt < (v.close ?? DRAWINGS.full), t = me;
    for (const [pid, all] of worldBases()) {
      const c = centre(pid); if (!c || !seen(c, close ? 400 : 90)) continue;
      for (const [n, list] of group(all, holderOf)) {
        const kinds = [...list].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)).map((b) => { const s = n === t ? null : seenOn(b); return { b, kind: b.kind, n: n === t ? unitsOn(b).length : s && seenTurns(s) <= SCOUT.stale ? s.n.reduce((q, x) => q + x[1], 0) : null, old: !!s && seenTurns(s) > 1 }; });
        const zones = close ? baseZones(pid, all) : [], put = (ks: typeof kinds, at: Place, key: string) => add({ kind: 'post', key, at, pid, dx: 0, dy: 0, w: POST.pad + ks.reduce((q, k) => q + POST.icon + (k.n === null ? 0 : POST.digit * String(k.n).length), 0), h: POST.h, rank: n === t ? 9.4 : 9.5, nation: n, own: n === t, kinds: ks.map(({ kind, n: q, old }) => ({ kind, n: q, old })), count: ks.length,
          says: ks.map(({ b }) => `${useWorldStore.getState().nations.get(n)?.name ?? ''}: ${INSTALLATION_LABEL[b.kind].toLowerCase()} at ${nameOf(pid)}. ${n === t ? '' : `${baseSays(b)}.`}`.trim()).join(' ') }, `post${n}`);
        if (close) for (const k of kinds) { const z = zones.find((x) => x.kind === k.kind); put([k], (z ? zoneById(z.zone)?.c as Place : undefined) ?? c, `post${pid}|${n}|${k.kind}`); }
        else put(kinds, kinds.every((k) => k.kind === 'NAVAL_YARD') ? quayOf(pid) ?? c : c, `post${pid}|${n}`);
      }
    }
  }


  const blocked = [...v.panels, ...(v.capitals ?? [])], { spots, joined } = spread(things, blocked, had);
  if (v.works) layWorks(v, far, seen, p, by, spots, joined, blocked, things);
  const final = (k: string): string => (joined.has(k) ? final(joined.get(k)!) : k);
  for (const [k, m] of by) {
    const s = spots.get(k);
    if (s) { m.dx = Math.round(s.dx); m.dy = Math.round(s.dy); marks.push(m); continue; }
    const into = by.get(final(k));
    if (m.kind === 'work' && into?.kind === 'work' && into !== m) { into.count += m.count; into.stopped += m.stopped; into.says = `${into.says}. ${m.says}`; }
    if (m.kind === 'post' && into?.kind === 'post' && into !== m) { into.count += m.count; into.says = `${useWorldStore.getState().nations.get(m.nation)?.name}: ${into.count} bases close together. Come closer to see each`; }
    if (m.kind === 'units' && into?.kind === 'units' && into !== m) { into.ids = [...into.ids, ...m.ids]; into.strength += m.strength; into.short ||= m.short; into.label = `${into.ids.length} units`; }
  }
  had = new Map(marks.map((m) => [m.key, [m.dx, m.dy + (m.kind === 'work' ? TAG.lift : 0)] as [number, number]]));
  // a stack is where its marker is
  for (const m of marks) if (m.kind === 'units' && v.project(m.at[0], m.at[1], p)) { const ids = new Set(m.ids); for (const k of spot.values()) if (k.unitIds.some((id) => ids.has(id))) { k.x = p.x + m.dx; k.y = p.y + m.dy; } }
  return { marks, markers };
}
/** What is done next, first; what stands still after it. */
const sooner = (a: WorkTag, b: WorkTag) => Number(!!a.stop) - Number(!!b.stop) || a.turns - b.turns || (a.key < b.key ? -1 : 1);
const saysOf = (x: WorkTag) => `${x.own ? '' : `${useWorldStore.getState().nations.get(x.nation)?.name}: `}${x.kind === 'study' ? 'Research: ' : ''}${x.name}, ${x.stop ? `it waits: ${x.stop.toLowerCase()}` : `${leftSays(x)} left`}`;
/** The tags of works, laid after everything else: they give way to units, bases and signs, then to each other. */
function layWorks(v: View, far: boolean, seen: (at: Place, m?: number) => boolean, p: { x: number; y: number }, by: Map<string, Mark>, spots: Map<string, Spot>, joined: Map<string, string>, blocked: Rect[], things: Thing[]): void {
  const near = v.alt < TAGS_NEAR, mine: Thing[] = [];
  const add = (list: WorkTag[], at: Place | undefined, key: string) => {
    if (!at || !seen(at)) return;
    const first = [...list].sort(sooner)[0], w = near ? tagWide(first) : TAG.small[0], h = near ? TAG.h : TAG.small[1], stopped = list.filter((x) => x.stop).length;
    const m: WorkMark = { kind: 'work', key, at, pid: first.pid, w, h, dx: 0, dy: 0, rank: stopped ? 1 : 1 + first.turns / 1000 + (first.own ? 0 : 5), near, first, count: list.length, stopped, says: list.length > 5 ? `${list.slice(0, 4).map(saysOf).join('. ')}. And ${list.length - 4} more` : list.map(saysOf).join('. ') };
    by.set(key, m); mine.push({ key, x: p.x, y: p.y - TAG.lift, w, h, rank: m.rank, kin: `work${first.own ? '' : first.nation}` });
  };
  // from far off only what stands still or is done next turn; what is another country's only closer in
  const all = workTags().filter((x) => x.pid !== v.quiet && (far ? x.own && (x.stop || x.turns <= 1) : true));
  if (near) for (const x of all) add([x], tagPlace(x), x.key);
  else for (const [k, list] of group(all, (x) => `${x.pid}|${x.nation}`)) add(list, useWorldStore.getState().provinces.get(list[0].pid)?.centroid as Place | undefined, `works${k}`);
  if (!mine.length) return;
  const held: Rect[] = [...blocked]; for (const q of things) { const s = spots.get(q.key); if (s) held.push({ l: q.x + s.dx - q.w / 2, r: q.x + s.dx + q.w / 2, t: q.y + s.dy - q.h / 2, b: q.y + s.dy + q.h / 2 }); }
  if (v.living) for (const b of workBoxes) if (b.unit) held.push(b);
  // a march is not covered: small boxes along every way in sight, and round its end
  if (near) for (const o of orderWays()) for (const run of [...o.now, ...o.later]) {
    let last: { x: number; y: number } | null = null;
    for (const q of run) {
      if (!v.project(q[0], q[1], p)) { last = null; continue; }
      const n = last ? Math.min(60, Math.max(1, Math.round(Math.hypot(p.x - last.x, p.y - last.y) / 18))) : 1;
      for (let i = 1; i <= n; i++) { const x = last ? last.x + ((p.x - last.x) * i) / n : p.x, y = last ? last.y + ((p.y - last.y) * i) / n : p.y; if (x > -20 && y > -20 && x < v.w + 20 && y < v.h + 20) held.push({ l: x - 6, r: x + 6, t: y - 6, b: y + 6 }); }
      last = { x: p.x, y: p.y };
    }
  }
  const got = spread(mine, held, had, near ? TAG.reach : undefined);
  for (const [k, s] of got.spots) spots.set(k, { ...s, dy: s.dy - TAG.lift });
  for (const [k, into] of got.joined) joined.set(k, into);
}
function group<T, K>(list: readonly T[], of: (t: T) => K): Map<K, T[]> { const m = new Map<K, T[]>(); for (const t of list) { const k = of(t), g = m.get(k); if (g) g.push(t); else m.set(k, [t]); } return m; }

/* -- orders, as ways through the zones ---------------------------------------------------------- */
const plans = new Map<string, { odds: Verdict | null; says: string }>();
let planned: unknown = null;
const comings = new Map<string, Extract<Unit['order'], { kind: 'MOVE' }> | null>();
/** The way a brigade will come up for an attack it has not set out for yet. */
function comesUp(u: Unit, target: number, leaves: number, there: number): Way | null {
  const k = `${u.id}|${target}`; let o = comings.get(k);
  if (o === undefined) { const path = useUnitStore.getState().routeTo(u.id, target).route?.path; comings.set(k, (o = path && path.length > 1 ? { kind: 'MOVE', path, legEnd: leaves + (there - leaves) / (path.length - 1), arrive: there } : null)); }
  return o && wayOf({ ...u, order: o });
}
const TURN_H = 168;
/** How an order is drawn. `now`: what is passed before this turn ends; `later`: the rest. Each stretch of ground is drawn once, however many take it. */
export interface OrderWay { key: string; pid: number; ids: string[]; own: boolean; /** Of a country that fights beside us: its whole way is known to us. */ ally: boolean; how: 'march' | 'attack' | 'sail' | 'fly' | 'fire'; odds: Verdict | null; now: Place[][]; later: Place[][]; end: Place; /** The turns until the last of them is there; 0 when that is not ours to know. */ turns: number; says: string }
/** The way of every unit on the move: ours to the end, those of an enemy we see as far as the next province. All that go to one place are one order. */
export function orderWays(): OrderWay[] {
  const me = playerActor(); if (!me) return [];
  const { units } = useUnitStore.getState(), hour = useSimStore.getState().gameHours, dusk = (Math.floor(hour / TURN_H + 1e-9) + 1) * TURN_H, out = new Map<string, OrderWay & { units: Unit[]; days: number }>(), byId = new Map<string, Unit>(), foe = new Map<string, boolean | null>();
  if (planned !== units) { planned = units; plans.clear(); comings.clear(); }
  const drawn = { now: new Set<string>(), later: new Set<string>() };
  // a stretch another unit has drawn already is left out, and the line taken up again after it
  const lay = (into: Place[][], done: Set<string>, pts: readonly Place[]) => {
    let run: Place[] = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], x = `${p[0].toFixed(5)},${p[1].toFixed(5)}`, y = `${q[0].toFixed(5)},${q[1].toFixed(5)}`, k = x < y ? `${x}|${y}` : `${y}|${x}`;
      if (x === y) continue;
      if (done.has(k) || Math.abs(p[0] - q[0]) > 3) { if (run.length > 1) into.push(run); run = []; continue; }
      done.add(k); if (!run.length) run.push(p); run.push(q);
    }
    if (run.length > 1) into.push(run);
  };
  const put = (u: Unit, pid: number, how: OrderWay['how'], days: number, way: Way | null, straight = false) => {
    const from = way?.pts[0] ?? whereIs(u), to = centre(pid); if (!from || !to) return;
    const own = u.nation === me, k = `${own ? '' : u.nation}${how}${pid}`; let a = out.get(k);
    if (!a) out.set(k, (a = { key: k, pid, ids: [], own, ally: !own && !foe.get(u.nation), how, odds: null, now: [], later: [], end: to, turns: 0, says: '', units: [], days: 0 }));
    a.units.push(u); a.ids.push(u.id); a.days = Math.max(a.days, days);
    const w = way ?? { pts: [from, to], at: [hour, hour + days * 24] }, [soon, rest] = straight ? [w.pts, []] : cutAt(w, dusk);
    lay(a.now, drawn.now, soon); lay(a.later, drawn.later, rest);
    a.end = w.pts[w.pts.length - 1];
  };
  const next = (u: Unit, pid: number): Way | null => { const pts = stage(false, u.location, pid, u.zone === undefined ? undefined : zoneById(u.zone)); return pts && { pts, at: pts.map(() => hour) }; };
  for (const u of units) {
    if (u.strength <= 0 || u.carrier) continue;
    const o = u.order;
    if (u.nation !== me) {
      if (o?.kind !== 'MOVE' && o?.kind !== 'SAIL') continue;
      let v = foe.get(u.nation); if (v === undefined) foe.set(u.nation, (v = mapEnemies(u.nation, me) ? true : coBelligerents(u.nation, me) ? false : null));
      if (v === null || (v && !weSee(u, me))) continue;
      if (!v) { const pid = o.path[o.path.length - 1]; put(u, pid, o.kind === 'SAIL' ? 'sail' : mapEnemies(controllerOf(pid), me) ? 'attack' : 'march', (o.arrive - hour) / 24, wayOf(u)); continue; }
      // where it is bound is its own secret: we see which way it goes, not how far
      const way = wayOf(u); if (way) { const n = Math.max(1, way.at.findIndex((x) => x >= o.legEnd - 1e-6)); put(u, o.path[1], o.kind === 'SAIL' ? 'sail' : 'march', 0, { pts: way.pts.slice(0, n + 1), at: way.at.slice(0, n + 1).map(() => hour) }); }
      continue;
    }
    byId.set(u.id, u); if (!o) continue;
    if (o.kind === 'MOVE') { const pid = o.path[o.path.length - 1]; put(u, pid, mapEnemies(controllerOf(pid), me) ? 'attack' : 'march', (o.arrive - hour) / 24, wayOf(u)); }
    else if (o.kind === 'SAIL') put(u, o.path[o.path.length - 1], 'sail', (o.arrive - hour) / 24, wayOf(u));
    // a squadron or battery packs, then flies straight from base to base
    else if (o.kind === 'TRANSFER') { const a = centre(u.location), b = centre(o.dest), there = o.until <= dusk ? hour : dusk + 1; if (a && b && u.location !== o.dest) put(u, o.dest, 'fly', (o.until - hour) / 24, { pts: [a, b], at: [there, there] }); }
    else if (o.kind === 'LANDING') put(u, o.dest, mapEnemies(controllerOf(o.dest), me) ? 'attack' : 'sail', (o.until - hour) / 24, null);
    else if (o.kind === 'RAID') put(u, o.target, 'fire', (o.until - hour) / 24, null, true);
    else if (o.kind === 'FIRE' || (o.kind === 'MISSION' && o.mission === 'STRIKE')) put(u, o.target, 'fire', 0, null, true);
  }
  for (const g of useAssaults.getState().list) for (const w of g.units) { const u = byId.get(w.id); if (u && !u.order && !g.sent.includes(u.id)) put(u, g.target, 'attack', (g.arriveAt - hour) / 24, neighbours(u.location).includes(g.target) ? next(u, g.target) : comesUp(u, g.target, w.departAt, g.arriveAt)); }
  return [...out.values()].map(({ units: list, days, ...a }) => {
    const who = `${a.own ? '' : `${useWorldStore.getState().nations.get(list[0].nation)?.name}: `}${list.length === 1 ? unitName(list[0]) : count(list.length, 'unit')}`, when = days > 0 ? `, ${turnWord(days)}` : '';
    const key = `${a.key}|${a.ids.length}`; let p = plans.get(key);
    if (!p) { const q = a.own && a.how === 'attack' ? assaultPlan(a.ids, a.pid, 'air') : null; plans.set(key, (p = { odds: q?.ok ? q.verdict : null, says: q?.ok ? oddsWords(q) : '' })); }
    const one = list.length === 1, verb = a.how === 'attack' ? 'attack' : a.how === 'sail' ? 'sail' : a.how === 'fire' ? 'strike' : a.how === 'fly' ? 'move' : 'march';
    return { ...a, odds: p.odds, turns: (a.own || a.ally) && a.how !== 'fire' ? Math.max(1, Math.ceil(days / 7 - 1e-6)) : 0, says: `${who} ${one ? verb.replace(/ch$/, 'che').replace(/$/, 's') : verb} ${a.how === 'attack' || a.how === 'fire' ? '' : 'to '}${nameOf(a.pid)}${when}${p.says ? `. ${p.says}` : ''}${a.own ? '. Click to change it' : ''}` };
  });
}
