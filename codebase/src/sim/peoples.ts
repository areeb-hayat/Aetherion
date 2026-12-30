/** Who lived where on the first day, and how near peoples and faiths are to each other (docs/SPEC_DOMINATION.md 14A.1). A leaf: the map file is put in once, store/peoples keeps what has changed since. */
import { FAITHS } from '@/config/peoples';

export interface PeoplesFile { families: [string, string[]][]; groups: string[]; /** Province, how much it wants to leave, how many groups, then group and thousandths for each; the next province follows. */ flat: number[] }
/** A people of one faith. */
export interface Group { c: string; f: string }
/** A share is kept in whole parts of this many, in the game as in the save. */
export const WHOLE = 60_000;
export const KEEP = 8;

const groups: Group[] = [], ids = new Map<string, number>(), family = new Map<string, number>(), names: string[] = [], place = new Map<string, number>();
let fromFile = 0, base = new Uint16Array(0), wants = new Uint8Array(0);
export const peoplesFile = { on: false };
export function groupId(c: string, f: string): number { const k = `${c}|${f}`; let i = ids.get(k); if (i === undefined) { i = groups.length; ids.set(k, i); groups.push({ c, f }); } return i; }
export const groupOf = (i: number): Group => groups[i];
/** Groups that came to be in the campaign (a Tamil Catholic town): kept in the save by name, in order. */
export const newGroups = (): string[] => groups.slice(fromFile).map((g) => `${g.c}|${g.f}`);
export function putNewGroups(l: readonly string[]): void { for (const g of groups.splice(fromFile)) ids.delete(`${g.c}|${g.f}`); for (const k of l) { const [c, f] = k.split('|'); groupId(c, f); } }

export function setPeoples(file: PeoplesFile | null, most: number): void {
  groups.length = 0; ids.clear(); family.clear(); names.length = 0; place.clear(); fromFile = 0; base = new Uint16Array(0); wants = new Uint8Array(0); peoplesFile.on = !!file; if (!file) return;
  file.families.forEach(([n, l], i) => { names.push(n.replace(/_/g, ' ')); l.forEach((c, k) => { family.set(c, i); place.set(c, k / Math.max(1, l.length - 1)); }); });
  for (const k of file.groups) { const [c, f] = k.split('|'); groupId(c, f); } fromFile = groups.length;
  base = new Uint16Array((most + 1) * KEEP * 2); wants = new Uint8Array(most + 1);
  for (let i = 0; i < file.flat.length; ) { const pid = file.flat[i], n = file.flat[i + 2]; wants[pid] = file.flat[i + 1]; for (let k = 0; k < n; k++) { base[(pid * KEEP + k) * 2] = file.flat[i + 3 + 2 * k]; base[(pid * KEEP + k) * 2 + 1] = file.flat[i + 4 + 2 * k] * (WHOLE / 1000); } i += 3 + 2 * n; }
}
/** The mixes of the first day: for each province KEEP pairs of group and share. */
export const baseMix = (): Uint16Array => base;
export const restlessAt = (pid: number): number => wants[pid] ?? 0;

export const peopleName = (c: string): string => c.replace(/_/g, ' ');
export const faithName = (f: string): string => FAITHS[f]?.name ?? f;
export const familyOf = (c: string): string => names[family.get(c) ?? -1] ?? '';
/** 1 the same, a half near, 0 strange. */
export const likeCulture = (a: string, b: string): number => (a === b ? 1 : family.has(a) && family.get(a) === family.get(b) ? 0.5 : 0);
export const likeFaith = (a: string, b: string): number => (a === b ? 1 : a !== 'none' && FAITHS[a]?.of === FAITHS[b]?.of ? 0.5 : 0);
/** Each family its own colour, each people a shade of it. */
export function peopleColor(c: string): string {
  const i = family.get(c); if (i === undefined) return '#a3a5a8'; const k0 = place.get(c) ?? 0, step = Math.round(k0 * 97) % 3, h = (i * 137.508 + 18 + 70 * (k0 - 0.5) + 360) % 360, s = 0.38 + 0.1 * step, l = 0.34 + 0.13 * ((step + 1) % 3) + 0.1 * k0, a = s * Math.min(l, 1 - l);
  const at = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${at(0)}${at(8)}${at(4)}`;
}
export const faithColor = (f: string): string => FAITHS[f]?.color ?? '#a3a5a8';

/** What layers below ask of store/peoples, without importing it. */
export const peoples = {
  /** Unrest in a province from peoples who are not content, and from what is done to them. */ unrest: (_pid: number): number => 0,
  /** How near a province's people are to a country, 0 to 1. */ like: (_pid: number, _nation: string): number => 0.5,
  /** The same between two countries. */ kin: (_a: string, _b: string): number => 0,
  /** What a country spends a year on its peoples, $. */ bill: (_nation: string): number => 0,
  /** Points of support a government has won for a while by pressing a minority. */ home: (_nation: string): number => 0,
  /** The share of those of service age who come when called: fewer from a people that wants to leave. */ willing: (_nation: string): number => 1,
  /** What is left of its fight against a country of its own people's kin. */ heart: (_nation: string, _foe: string): number => 1,
  /** Research goes this much faster. */ research: (_nation: string): number => 1,
};
