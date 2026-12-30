/**
 * ============================================================================
 *  AETHERION — MAP OVERLAY REGISTRY  (the 15 map views, TDD Ch.06 + GDD Ch.17)
 * ============================================================================
 *  Each overlay is ONE entry: a label, a toolbar glyph, and a pure function
 *  that maps a province to a color. The renderer iterates this list to build
 *  the toolbar and to recolor the globe. To add/retune a view, edit ONLY here.
 *
 *  Live views (real data): sovereignty, terrain, resource, gdp, population,
 *  industrial — the latter four backed by the ETL's per-province deposits +
 *  economy (build-resources.mjs). The rest are registered and switchable with
 *  deterministic placeholder ramps so the whole toolbar is wired end-to-end;
 *  they light up as their systems land in later phases (`live: false`).
 */
import { faithColor, peopleColor } from '@/sim/peoples';
import { contentOf, supportOf, topOf, wishOf } from '@/store/peoples';
import { peopleOf } from '@/store/provinceLife';
import { outputOfProvince } from '@/store/townLife';
import type { OverlayDef, OverlayId, Province } from '@/types';
import { rgbToHex, heat, hslToRgb, hexToRgb } from '@/lib/color';
import { color, mapViz } from '@/config/tokens';
import { dominantResource, resourceColor } from '@/config/resources';
import { industrialOutput } from '@/sim/infrastructure';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { primaryBlocOf } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { useSimStore } from '@/store/simStore';
import { relationOf, type Rel } from '@/store/sight';
import { controllerOf } from '@/store/unitStore';
import { intelReport } from '@/sim/intelView';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { FIRST_USE } from '@/config/nuclear';

/** Whose ground it is to us, as the military map and its legend paint it. */
export const SIDE_COLOR: Record<Rel, string> = { own: '#2f7d4f', allied: '#2b6cb0', neutral: '#8c8a82', enemy: '#b91c1c' };
let sideKey = '';
const sides = new Map<string, Rel>();
function sideOfGround(p: Province): Rel {
  const me = playerActor() ?? '', key = `${useDiplomacyStore.getState().rev}:${me}`, who = p.isSea ? '' : controllerOf(p.id);
  if (key !== sideKey) { sideKey = key; sides.clear(); }
  let r = sides.get(who);
  if (!r) sides.set(who, (r = who ? relationOf(who, me) : 'neutral'));
  return r;
}

/** Maps that show how much there is of something: pale paper where there is little, one strong colour where there is most. */
const cold = hexToRgb('#d8d1ba');
const gold = hexToRgb('#a8740c');
const ally = hexToRgb(color.ally);
const enemy = hexToRgb(color.enemy);

/* -- diplomatic alignment: their view of YOU, memoized per nation ----------
 * colorFor runs for ~56k provinces on every overlay recompute; opinions are
 * per-NATION, so one cache keyed on (store rev, player) collapses that to ~200
 * opinion evaluations. */
let dipKey = '';
const dipCache = new Map<string, string>();
function diplomaticColor(nationId: string): string {
  if (!nationId) return color.neutralGrey;
  const store = useDiplomacyStore.getState();
  const actor = playerActor();
  const key = `${store.rev}:${actor ?? ''}`;
  if (key !== dipKey) {
    dipKey = key;
    dipCache.clear();
  }
  let c = dipCache.get(nationId);
  if (!c) {
    const eff = effectiveForeignPolicyNation(nationId);
    if (!actor) c = color.neutralGrey;
    else if (eff === actor) c = color.gold; // you and yours
    else c = rgbToHex(heat((store.opinionOf(eff, actor) + 100) / 200, enemy, ally));
    dipCache.set(nationId, c);
  }
  return c;
}

/** Intelligence coverage: the player's view of each nation, dark where we are
 *  blind and bright where we see. Our own ground is ours. */
function intelColor(nationId: string): string {
  if (!nationId) return color.neutralGrey;
  if (!playerActor()) return color.neutralGrey;
  if (effectiveForeignPolicyNation(nationId) === playerActor()) return color.gold;
  const r = intelReport(nationId);
  if (!r) return color.neutralGrey;
  const seen = (r.coverage.SIGINT + r.coverage.GEOINT + r.coverage.HUMINT) / 3;
  return rgbToHex(heat(seen, hexToRgb(color.ink), hexToRgb(color.codeBlue)));
}

/** Fallout (GDD Ch.17): what is still felt where a warhead has landed, as a
 *  share of a city strike's fresh weight — the ash cools over thirty years,
 *  and so does the colour. Everywhere untouched sits dark, so the few struck
 *  provinces are the whole picture. */
const ash = hexToRgb(color.codeDark);
const burn = hexToRgb(color.warning);
function falloutColor(p: Province): string {
  const u = falloutUnrestAt(p.id, useSimStore.getState().gameHours);
  if (u <= 0) return color.codeDark;
  return rgbToHex(heat(0.25 + 0.75 * Math.min(1, u / FIRST_USE.falloutUnrest.HYDROGEN), ash, burn));
}

/** Coalition map: colour by primary bloc (military blocs win — see blocs.json). */
const blocCache = new Map<string, string>();
function coalitionColor(nationId: string): string {
  if (!nationId) return mapViz.diplomacy.nonAligned;
  let c = blocCache.get(nationId);
  if (!c) {
    const bloc = primaryBlocOf(effectiveForeignPolicyNation(nationId));
    c = (bloc && mapViz.diplomacy.blocs[bloc]) || mapViz.diplomacy.nonAligned;
    blocCache.set(nationId, c);
  }
  return c;
}

/** Stable 0..1 pseudo-value per province for placeholder ramps. */
const pseudo = (p: Province) => ((p.id * 2654435761) % 1000) / 1000;

/** A nation's combat power, memoized for the length of a repaint — the overlay
 *  asks once per province and a nation owns hundreds. Its foreign policy's
 *  owner answers for a dependency, the same rule the diplomacy overlay uses. */
let powerYear = -1;
const powerCache = new Map<string, number>();
const militaryPowerOf = (nationId: string) => {
  if (!nationId) return 0;
  // Forces track the economy over decades, so the cache turns over once a
  // campaign year — the same shape as the diplomatic cache above.
  const years = yearsElapsed(useSimStore.getState().gameHours);
  const year = Math.floor(years);
  if (year !== powerYear) {
    powerYear = year;
    powerCache.clear();
  }
  let v = powerCache.get(nationId);
  if (v === undefined) {
    v = forcesOf(effectiveForeignPolicyNation(nationId), year).total;
    powerCache.set(nationId, v);
  }
  return v;
};

/** Log-normalize a $ or headcount figure onto 0..1 between two decade marks —
 *  economic data spans 6+ orders of magnitude, linear ramps would be all-cold. */
const logRamp = (v: number, lo: number, hi: number) =>
  v > 0 ? Math.max(0, Math.min(1, (Math.log10(v) - lo) / (hi - lo))) : 0;

/** Realistic province output ($/yr) for the GDP heat map. */
// ponytail: opening-year output — the ramp spans four decades of $, so a
// campaign's growth moves a province's colour by a few percent of one step.
// Pass sim/growth's multiplier here if the ramp is ever narrowed to a band.
const gdpOf = (p: Province) => outputOfProvince(p.id);

const lived = (p: Province): boolean => !p.isSea && !!p.nationId && p.data.population > 0;
const red = hexToRgb('#b03a24'), sand = hexToRgb('#e0c98a'), green = hexToRgb('#3d7a4a');
/** From red (0) over sand (50) to green (100). */
const moodShade = (v: number): string => rgbToHex(v < 50 ? heat(v / 50, red, sand) : heat((v - 50) / 50, sand, green));

const defs: Record<OverlayId, OverlayDef> = {
  sovereignty: {
    id: 'sovereignty',
    label: 'Countries',
    short: 'SOV',
    hint: 'Nation ownership',
    live: true,
    colorFor: (p) => p.color,
  },
  diplomatic: {
    id: 'diplomatic',
    label: 'How they see us',
    short: 'DIP',
    hint: 'How each nation regards you (ally ↔ hostile)',
    live: true,
    colorFor: (p) => diplomaticColor(p.nationId),
  },
  coalition: {
    id: 'coalition',
    label: 'Alliances',
    short: 'COA',
    hint: 'Bloc membership (NATO, EU, CSTO…)',
    live: true,
    colorFor: (p) => coalitionColor(p.nationId),
  },
  gdp: {
    id: 'gdp',
    label: 'Output',
    short: 'GDP',
    hint: 'Yearly economic output (services + resources)',
    live: true,
    colorFor: (p) => rgbToHex(heat(logRamp(gdpOf(p), 7.5, 11.5) ** 1.4, cold, gold)),
  },
  population: {
    id: 'population',
    label: 'People',
    short: 'POP',
    hint: 'People per province',
    live: true,
    colorFor: (p) => rgbToHex(heat(logRamp(peopleOf(p.id), 3, 7.3) ** 1.6, cold, hexToRgb('#2f5f95'))),
  },
  religion: {
    id: 'religion',
    label: 'Religion',
    short: 'REL',
    hint: 'The faith most people of a province share',
    live: true,
    colorFor: (p) => { const t = lived(p) ? topOf(p.id) : null; return t ? faithColor(t.f) : color.neutralGrey; },
  },
  culture: {
    id: 'culture',
    label: 'Peoples',
    short: 'CUL',
    hint: 'The people that is the greater part of a province',
    live: true,
    colorFor: (p) => { const t = lived(p) ? topOf(p.id) : null; return t ? peopleColor(t.c) : color.neutralGrey; },
  },
  wish: {
    id: 'wish',
    label: 'Wish to leave',
    short: 'WIS',
    hint: 'How much a province wants to be a country of its own',
    live: true,
    colorFor: (p) => rgbToHex(heat(lived(p) ? wishOf(p.id) / 80 : 0, cold, enemy)),
  },
  content: {
    id: 'content',
    label: 'How content they are',
    short: 'CON',
    hint: 'How well people live there, from angry to calm',
    live: true,
    colorFor: (p) => (lived(p) ? moodShade(contentOf(p.id)) : color.neutralGrey),
  },
  support: {
    id: 'support',
    label: 'Behind the government',
    short: 'SUP',
    hint: 'How far a province stands behind the government of its country',
    live: true,
    colorFor: (p) => (lived(p) ? moodShade(supportOf(p.id)) : color.neutralGrey),
  },
  industrial: {
    id: 'industrial',
    label: 'Industry',
    short: 'IND',
    hint: 'Fuel + industrial mineral output',
    live: true,
    colorFor: (p) => rgbToHex(heat(logRamp(industrialOutput(p), 7.4, 10), cold, hexToRgb('#a94a1c'))),
  },
  sides: {
    id: 'sides',
    label: 'Ours, friends, enemies',
    short: 'SID',
    hint: 'Who holds the ground now: we, those who would fight beside us, our enemies, and the rest',
    live: true,
    colorFor: (p) => SIDE_COLOR[sideOfGround(p)],
  },
  military: {
    id: 'military',
    label: 'Military strength',
    short: 'MIL',
    hint: 'What each nation can field (Hardware Registry)',
    live: true,
    colorFor: (p) => rgbToHex(heat(logRamp(militaryPowerOf(p.nationId), 1, 4.4), hexToRgb(color.steel), enemy)),
  },
  resource: {
    id: 'resource',
    label: 'Resources',
    short: 'RES',
    hint: 'Dominant deposit per province',
    live: true,
    colorFor: (p) => {
      const d = dominantResource(p);
      return d ? resourceColor(d.id) : mapViz.resources.none;
    },
  },
  tension: {
    id: 'tension',
    label: 'Tension',
    short: 'TEN',
    hint: 'Border friction',
    live: false,
    colorFor: (p) => rgbToHex(heat(pseudo(p), hexToRgb(color.gold), enemy)),
  },
  trade: {
    id: 'trade',
    label: 'Trade routes',
    short: 'TRD',
    hint: 'Trade flow volume',
    live: false,
    colorFor: (p) => rgbToHex(heat(pseudo(p), cold, hexToRgb(color.codeBlue))),
  },
  intelligence: {
    id: 'intelligence',
    label: 'What our spies see',
    short: 'INT',
    hint: 'How much we can see of each nation — signals, imagery, agents',
    live: true,
    colorFor: (p) => intelColor(p.nationId),
  },
  ideology: {
    id: 'ideology',
    label: 'Government',
    short: 'IDE',
    hint: 'Dominant POP ideology',
    live: false,
    colorFor: (p) => rgbToHex(hslToRgb(pseudo(p) * 320, 0.5, 0.52)),
  },
  terrain: {
    id: 'terrain',
    label: 'Terrain',
    short: 'TER',
    hint: 'Terrain types (elevation + latitude derived)',
    live: true, // backed by the ETL's per-province terrain classification
    colorFor: (p) => mapViz.terrain.palette[p.data.terrain] ?? color.neutralGrey,
  },
  fallout: {
    id: 'fallout',
    label: 'Fallout',
    short: 'NUC',
    hint: 'Where warheads have landed, and how much of the ash is still felt',
    live: true,
    colorFor: (p) => falloutColor(p),
  },
  satellite: {
    id: 'satellite',
    label: 'What satellites see',
    short: 'SAT',
    hint: 'Orbital footprints',
    live: false,
    colorFor: (p) => rgbToHex(heat(pseudo(p), hexToRgb(color.ink), hexToRgb(color.teal))),
  },
};

/** Toolbar order (TDD Ch.06 numbering). */
export const OVERLAY_ORDER: OverlayId[] = [
  'sovereignty', 'diplomatic', 'coalition', 'gdp', 'population', 'religion', 'culture', 'content', 'support', 'wish', 'industrial',
  'sides', 'military', 'resource', 'tension', 'trade', 'intelligence', 'ideology',
  'terrain', 'satellite', 'fallout',
];

export const OVERLAYS = defs;
export const overlayList = OVERLAY_ORDER.map((id) => defs[id]);
export const getOverlay = (id: OverlayId) => defs[id];
