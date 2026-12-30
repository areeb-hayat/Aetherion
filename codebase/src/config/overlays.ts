/**
 * THE VIEWS OF THE MAP (docs/SPEC_DOMINATION.md 14A.6a). Each is one entry. A MEASURE counts something: every province has a figure and one of five steps of a colour, and
 * close by every zone has its own. A KIND says which of several something is: every place has a name and that name's colour. The map (map/core/OverlayController) paints
 * `colorFor`; the figures, the zones and the key beside the map (features/map/ViewLayer) come from the same entry, so that colour, figure and key cannot disagree.
 */
import { color, mapViz, type LightName } from '@/config/tokens';
import { FIRST_USE } from '@/config/nuclear';
import { FAMILY } from '@/config/regime';
import { dominantResource, resourceColor } from '@/config/resources';
import { STOCKS, STOCK_IDS } from '@/config/stockpiles';
import { TERRAIN_NAMES } from '@/config/terrain';
import { useSettingsStore } from '@/store/settingsStore';
import { amountNumber } from '@/lib/amount';
import { compact, money } from '@/lib/format';
import { primaryBlocOf } from '@/sim/diplomacy';
import { governmentFor } from '@/sim/economy';
import { yearsElapsed } from '@/sim/growth';
import { LACKS, type LackId } from '@/config/placeNeeds';
import { worstLacks } from '@/store/placeNeeds';
import { industrialOutput } from '@/sim/infrastructure';
import { intelReport } from '@/sim/intelView';
import { forcesOf } from '@/sim/military';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { faithColor, faithName, peopleColor, peopleName } from '@/sim/peoples';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { snowOn, spotOf, warmthAt, warmthOf } from '@/sim/seasons';
import { COLDER } from '@/config/seasons';
import { zonesOf } from '@/sim/zones';
import { outputByZone, peopleByZone } from '@/store/census';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { contentOf, supportOf, topOf, wishOf } from '@/store/peoples';
import { growthOfProvince, peopleOf } from '@/store/provinceLife';
import { relationOf, type Rel } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { outputOfProvince } from '@/store/townLife';
import { controllerOf } from '@/store/unitStore';
import { goodAt, goodByZone, healthAt, healthByZone, jobsAt, jobsByZone, leavesAt, leavesByZone, roadAt, unitsAt, unitsByZone, worthAt, worthByZone } from '@/store/viewFacts';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { OverlayId, Province } from '@/types';

type Five = readonly [string, string, string, string, string];
/** From little to much; `mood` from bad over middling to good, `warm` from cold to hot. */
export const RAMPS = {
  gold: { day: ['#e6dcc0', '#dcc68c', '#cfa850', '#b0801f', '#7a5208'], night: ['#3f3a2e', '#5f5232', '#8a7232', '#bd9634', '#f0c552'] },
  blue: { day: ['#d9dfdc', '#b4c9d3', '#86a9c1', '#5282a8', '#2b5580'], night: ['#333c48', '#3f5670', '#4f7599', '#6b9bc6', '#a5cdf0'] },
  rust: { day: ['#e8dcc6', '#dfbb93', '#cf8f5c', '#b0602f', '#7a3714'], night: ['#3f3630', '#634733', '#8f5d38', '#c07a44', '#f0a567'] },
  green: { day: ['#e2e0c8', '#c0cea0', '#93b374', '#5f8f4a', '#336329'], night: ['#363c33', '#455a3e', '#5b7d4c', '#79a862', '#a9dc8b'] },
  red: { day: ['#e6decb', '#e0b9a0', '#cf8671', '#b04c3c', '#7c2018'], night: ['#3d3633', '#65423c', '#8f4c41', '#c0604f', '#f28a72'] },
  mood: { day: ['#a3402c', '#d9a48f', '#e6e0cf', '#a9c39a', '#4d8050'], night: ['#c25a42', '#7d4a40', '#3f4148', '#4b6a50', '#79b37b'] },
  warm: { day: ['#f4f6f6', '#bcd3de', '#dfe0c2', '#e0b565', '#c0632f'], night: ['#cfdde6', '#5f8197', '#5d6650', '#9a7a3a', '#c8703c'] },
} satisfies Record<string, Record<LightName, Five>>;
export type RampId = keyof typeof RAMPS;
/** Whose ground it is to us, as the map of sides and its key paint it. */
export const SIDE_COLOR: Record<Rel, string> = { own: '#2f7d4f', allied: '#2b6cb0', neutral: '#8c8a82', enemy: '#b91c1c' };
const SIDE_WORD: Record<Rel, string> = { own: 'Ours', allied: 'Friends', neutral: 'Neither', enemy: 'Enemies' };
export const NOTHING = color.neutralGrey;

export type ViewGroup = 'Countries' | 'People' | 'Money' | 'Land' | 'War' | 'Goods';
export interface Measure {
  ramp: RampId; /** What the figures are, over the key: "People who live there". */ about: string;
  /** Nothing where there is nothing to say. */ of(p: Province): number | null; zones?(p: Province): Map<number, number>;
  say(n: number): string; /** Where each step but the first begins; without them they follow what there is in the world. */ cuts?: readonly number[];
  /** The figure is its country's, not the place's. */ land?: boolean;
}
export interface Kinds { about: string; of(p: Province): { name: string; color: string; /** Of the place's people, 0 to 1. */ share?: number } | null; /** The same for the whole country. */ land?: boolean; /** Of whom the shares are, if not of the world. */ whose?: string }
export interface View { id: OverlayId; label: string; hint: string; group: ViewGroup; measure?: Measure; kinds?: Kinds; colorFor(p: Province): string }

const W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours;
const lived = (p: Province): boolean => !p.isSea && !!p.nationId && p.data.population > 0, held = (p: Province): boolean => !p.isSea && !!p.nationId;
const nm = (id: string): string => useWorldStore.getState().nations.get(id)?.name ?? id;
const percent = (n: number): string => `${Math.round(n)}%`, signed = (n: number): string => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)}%`, of100 = (n: number): string => `${Math.round(n)} of 100`, degrees = (n: number): string => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n))}°`;

/** What is asked of a whole country is asked once until something changes. */
function perNation<T>(key: () => string, f: (n: string) => T): (n: string) => T { let was = ''; const had = new Map<string, T>(); return (n) => { const k = key(); if (k !== was) { was = k; had.clear(); } let v = had.get(n); if (v === undefined) had.set(n, (v = f(n))); return v; }; }
const day = () => `${Math.floor(hours() / 24)}|${useWorldStore.getState().sovereigntyRev}`, dip = () => `${useDiplomacyStore.getState().rev}|${playerActor()}`;
const opinion = perNation(dip, (n) => useDiplomacyStore.getState().opinionOf(effectiveForeignPolicyNation(n), playerActor() ?? ''));
const side = perNation(dip, (n) => relationOf(n, playerActor() ?? ''));
const power = perNation(() => String(Math.floor(yearsElapsed(hours()))), (n) => forcesOf(effectiveForeignPolicyNation(n), Math.floor(yearsElapsed(hours()))).total);
const seen = perNation(day, (n) => { const r = intelReport(n); return r ? (100 * (r.coverage.SIGINT + r.coverage.GEOINT + r.coverage.HUMINT)) / 3 : 0; });
const bloc = perNation(day, (n) => primaryBlocOf(effectiveForeignPolicyNation(n)));

/* ---- the steps ---- */
const stepOf = (n: number, cuts: readonly number[]): number => { let i = 0; while (i < cuts.length && n >= cuts[i]) i++; return i; };
const round = (n: number): number => { if (!(n > 0)) return 0; const p = 10 ** Math.floor(Math.log10(n)), k = n / p; return (k < 1.5 ? 1 : k < 2.5 ? 2 : k < 4 ? 3 : k < 6 ? 5 : k < 8.5 ? 7 : 10) * p; };
/** Round numbers that part a list into five: many of little, few of most. */
export function cutsOf(l: number[]): number[] {
  const s = l.filter((n) => n > 0).sort((a, b) => a - b), out: number[] = [];
  for (const q of [0.35, 0.65, 0.85, 0.96]) { let c = round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0); const had = out[out.length - 1] ?? 0; for (let k = 1.4; c > 0 && c <= had; k += 0.3) c = round(had * k); if (c > 0) out.push(c); }
  return out;
}
const cutsKept = new Map<string, { key: string; cuts: readonly number[] }>();
function kept(id: string, make: () => readonly number[]): readonly number[] { const key = `${Math.floor(hours() / 672)}|${playerActor()}`, x = cutsKept.get(id); if (x?.key === key) return x.cuts; const cuts = make(); cutsKept.set(id, { key, cuts }); return cuts; }
/** Where the steps of a view begin, for provinces: the same all over the world. */
export const cutsFor = (v: View): readonly number[] => v.measure!.cuts ?? kept(v.id, () => cutsOf(v.measure!.land ? [...useWorldStore.getState().nations.keys()].map((n) => { const p = provincesOf(n)[0]; return p === undefined ? 0 : v.measure!.of(W().get(p)!) ?? 0; }) : [...W().values()].filter(held).map((p) => v.measure!.of(p) ?? 0)));
/** ...and for zones: from those of our country and of some hundreds of places all over the world. */
export const zoneCutsFor = (v: View): readonly number[] => v.measure!.cuts ?? kept(`${v.id}|z`, () => { const all: number[] = [], some = [...W().values()].filter((p) => lived(p) && (p.nationId === playerActor() || p.id % 61 === 0)); for (const p of some) for (const n of v.measure!.zones!(p).values()) all.push(n); return cutsOf(all); });
const light = (): LightName => useSettingsStore.getState().light;
export const stepColour = (v: View, n: number, zone = false): string => RAMPS[v.measure!.ramp][light()][stepOf(n, zone ? zoneCutsFor(v) : cutsFor(v))];
export const stepColours = (v: View): readonly string[] => RAMPS[v.measure!.ramp][light()];

/** Those that are voted out are blue and green, those that are not brown and red. */
const GOV_COLOR: Record<string, string> = { 'Federal Republic': '#2f5f95', 'Parliamentary Republic': '#4f7fa8', 'Parliamentary Democracy': '#6b9bc0', 'Constitutional Monarchy': '#5f8f7a', 'Semi-Presidential Republic': '#7f9f5a', 'Presidential Republic': '#4a8a5a', Republic: '#8fa86a', 'Hybrid Regime': '#c79a3c', Transitional: '#d8c07a', Authoritarian: '#a8483a', 'One-Party State': '#8a2f2f', 'Absolute Monarchy': '#8a5a9a', Theocracy: '#5a6a3a', 'Military Junta': '#5c4632' };

/* ---- the list ---- */
const list: View[] = [];
const LACK_COLOR: Record<LackId, string> = { tongue: '#7a5a9e', shrine: '#c98a3a', hospital: '#b4483c', school: '#5b7fa6', university: '#3c5a80', water: '#6fa8b5', power: '#e0b13a', food: '#a8853a', homes: '#a4715a', work: '#7d6a8c', road: '#8d8573', police: '#46526b', flood: '#3f7f86', shelter: '#6d3b36', repair: '#2f2b28', air: '#8aa06a' };
const measure = (id: OverlayId, group: ViewGroup, label: string, hint: string, m: Measure): void => { const v: View = { id, group, label, hint, measure: m, colorFor: (p) => { const n = held(p) ? m.of(p) : null; return n === null ? NOTHING : stepColour(v, n); } }; list.push(v); };
const kinds = (id: OverlayId, group: ViewGroup, label: string, hint: string, k: Kinds): void => { list.push({ id, group, label, hint, kinds: k, colorFor: (p) => k.of(p)?.color ?? NOTHING }); };

list.push({ id: 'sovereignty', group: 'Countries', label: 'Countries', hint: 'Each country in its colour', colorFor: (p) => p.color });
measure('diplomatic', 'Countries', 'How they see us', 'What each country thinks of us', { ramp: 'mood', about: 'What they think of us', land: true, cuts: [-50, -15, 15, 50], of: (p) => (!playerActor() || effectiveForeignPolicyNation(p.nationId) === playerActor() ? null : opinion(p.nationId)), say: (n) => `${n < 0 ? '−' : '+'}${Math.abs(Math.round(n))}` });
kinds('coalition', 'Countries', 'Alliances', 'Who has joined whom', { about: 'Alliance', land: true, of: (p) => { if (!held(p)) return null; const b = bloc(p.nationId); return b ? { name: b.replace(/_/g, ' '), color: mapViz.diplomacy.blocs[b] ?? mapViz.diplomacy.nonAligned } : { name: 'In none', color: mapViz.diplomacy.nonAligned }; } });
kinds('government', 'Countries', 'Governments', 'How each country is ruled', { about: 'Kind of government', land: true, of: (p) => { if (!held(p)) return null; const g = governmentFor(p.nationId); return { name: g, color: GOV_COLOR[g] ?? { ELECTORAL: '#4f7fa8', HYBRID: '#c79a3c', CLOSED: '#a8483a' }[FAMILY[g] ?? 'HYBRID'] }; } });
measure('intelligence', 'Countries', 'What our agents see', 'How much we can see of each country', { ramp: 'blue', about: 'How much we see', land: true, cuts: [10, 25, 45, 70], of: (p) => (effectiveForeignPolicyNation(p.nationId) === playerActor() ? null : seen(p.nationId)), say: percent });

measure('population', 'People', 'How many live there', 'People of every province, and of every zone close by', { ramp: 'blue', about: 'People', of: (p) => (lived(p) ? peopleOf(p.id) : null), zones: (p) => peopleByZone(p.id), say: compact });
measure('growth', 'People', 'Growth', 'Where there are more people every year, and where fewer', { ramp: 'mood', about: 'More or fewer people, in a year', cuts: [-0.5, 0, 0.75, 1.5], of: (p) => (lived(p) ? growthOfProvince(p.id).people : null), say: signed });
kinds('culture', 'People', 'Peoples', 'The people that is the greater part of a province', { about: 'The greatest people there', of: (p) => { const t = lived(p) ? topOf(p.id) : null; return t && { name: peopleName(t.c), color: peopleColor(t.c), share: t.cs }; } });
kinds('lacks', 'People', 'What places lack', 'The first thing each province of ours would ask for', { about: 'What it lacks most', whose: 'Share of our people', of: (p) => { if (!lived(p) || p.nationId !== playerActor()) return null; const l = worstLacks().get(p.id); return l ? { name: LACKS[l.id].short, color: LACK_COLOR[l.id] } : { name: 'Nothing much', color: '#c9cfae' }; } });
kinds('religion', 'People', 'Faiths', 'The faith most people of a province share', { about: 'The greatest faith there', of: (p) => { const t = lived(p) ? topOf(p.id) : null; return t && { name: faithName(t.f), color: faithColor(t.f), share: t.fs }; } });
measure('content', 'People', 'How content they are', 'How well people live there, from angry to calm', { ramp: 'mood', about: 'How content they are', cuts: [35, 50, 65, 80], of: (p) => (lived(p) ? contentOf(p.id) : null), say: of100 });
measure('support', 'People', 'Behind the government', 'How far a province stands behind the government of its country', { ramp: 'mood', about: 'How far they stand behind their government', cuts: [30, 43, 57, 70], of: (p) => (lived(p) ? supportOf(p.id) : null), say: of100 });
measure('wish', 'People', 'Wish to leave', 'How much a province wants to be a country of its own, or join its kin', { ramp: 'red', about: 'How much they want to leave', cuts: [15, 30, 50, 70], of: (p) => (lived(p) ? wishOf(p.id) : null), say: of100 });

measure('gdp', 'Money', 'What it makes', 'What people and works make a turn', { ramp: 'gold', about: 'Made in a turn', of: (p) => (lived(p) ? outputOfProvince(p.id) / 52 : null), zones: (p) => new Map([...outputByZone(p.id)].map(([z, n]) => [z, n / 52])), say: money });
measure('worth', 'Money', 'What it is worth', 'What a place makes in a year, what comes out of its ground, and what has been built on it', { ramp: 'gold', about: 'What it is worth', of: (p) => (held(p) ? worthAt(p.id) : null), zones: (p) => worthByZone(p.id), say: money });
measure('leaves', 'Money', 'What it leaves the state', 'Taxes from there a turn, less the keep of what stands there', { ramp: 'mood', about: 'Left to its state in a turn', cuts: [-1e5, 0, 5e6, 4e7], of: (p) => (lived(p) ? leavesAt(p.id) : null), zones: (p) => leavesByZone(p.id), say: money });
measure('jobs', 'Money', 'Jobs', 'People who work in what was built there', { ramp: 'green', about: 'Jobs in works and offices', of: (p) => (lived(p) ? jobsAt(p.id) : null), zones: (p) => jobsByZone(p.id), say: compact });
measure('industrial', 'Money', 'Industry', 'Fuel and ore that industry lives on', { ramp: 'rust', about: 'Fuel and ore in a year', of: (p) => (held(p) ? industrialOutput(p) : null), say: money });

kinds('terrain', 'Land', 'Terrain', 'What kind of land it is', { about: 'Kind of land', of: (p) => (p.isSea ? null : { name: TERRAIN_NAMES[p.data.terrain as keyof typeof TERRAIN_NAMES] ?? p.data.terrain, color: mapViz.terrain.palette[p.data.terrain] ?? NOTHING }) });
measure('season', 'Land', 'Season and snow', 'How warm it is now; snow lies where it is white', { ramp: 'warm', about: 'How warm it is', cuts: [0, 8, 18, 27], of: (p) => (p.isSea ? null : warmthOf(p.id, hours())), zones: (p) => new Map(zonesOf(p.id).map((z) => { const s = spotOf(z.c); return [z.id, warmthAt(s.lat, s.lon, hours()) - (COLDER[z.t] ?? 0)]; })), say: (n) => `${degrees(n)}${snowOn('GRASSLAND', n) > 0.4 ? ', snow' : ''}` });
kinds('resource', 'Land', 'What the ground holds', 'The richest find of every province', { about: 'The richest find', of: (p) => { const d = dominantResource(p); return d ? { name: d.name, color: resourceColor(d.id) } : null; } });
kinds('roads', 'Land', 'Roads and rail', 'The best way through every province', { about: 'The best way through', of: (p) => (held(p) ? roadAt(p.id) : null) });
measure('health', 'Land', 'Health of works', 'How whole the buildings are that stand there', { ramp: 'mood', about: 'How whole the works are', cuts: [40, 70, 90, 99.5], of: (p) => healthAt(p.id), zones: (p) => healthByZone(p.id), say: percent });

kinds('sides', 'War', 'Who holds the ground', 'Ours, our friends\', our enemies\', and the rest, as it is held now', { about: 'Who holds it', of: (p) => { const who = p.isSea ? '' : controllerOf(p.id); if (!who) return null; const r = side(who); return { name: SIDE_WORD[r], color: SIDE_COLOR[r] }; } });
measure('units', 'War', 'Units', 'How many units stand there: all of ours, and those of others that we can see', { ramp: 'rust', about: 'Units that we know of', cuts: [1, 2, 4, 8], of: (p) => unitsAt(p.id), zones: (p) => unitsByZone(p.id), say: (n) => String(Math.round(n)) });
measure('military', 'War', 'Strength of armies', 'What each country can put in the field', { ramp: 'red', about: 'Strength of the whole army', land: true, of: (p) => power(p.nationId), say: compact });
measure('fallout', 'War', 'Fallout', 'Where warheads have landed, and how much of the ash is still felt', { ramp: 'red', about: 'Ash that is still felt', cuts: [1, 20, 45, 70], of: (p) => (100 * falloutUnrestAt(p.id, hours())) / FIRST_USE.falloutUnrest.HYDROGEN, say: percent });
for (const id of STOCK_IDS) measure(`good:${id}`, 'Goods', STOCKS[id].label, `How much ${STOCKS[id].label} every place makes in a turn`, { ramp: 'green', about: `${STOCKS[id].label} in a turn`, of: (p) => (held(p) ? goodAt(id, p.id) : null), zones: (p) => goodByZone(id, p.id), say: (n) => amountNumber(id, n) });

export const VIEWS: readonly View[] = list;
const byId = new Map(list.map((v) => [v.id, v]));
export const getOverlay = (id: OverlayId): View => byId.get(id) ?? list[0];
export const OVERLAYS = Object.fromEntries(byId) as Record<OverlayId, View>;
/** The colour and the words for one place, for the pointer: "Hindi, 62%". */
export function wordsAt(v: View, p: Province, zone?: number): string | null {
  if (v.kinds) { const k = v.kinds.of(p); return k && `${k.name}${k.share !== undefined ? `, ${percent(k.share * 100)}` : ''}`; }
  if (!v.measure || !held(p)) return null;
  const n = zone !== undefined && v.measure.zones ? v.measure.zones(p).get(zone) ?? 0 : v.measure.of(p); return n === null ? null : `${v.measure.say(n)}${v.measure.land ? `, ${nm(p.nationId)}` : ''}`;
}
