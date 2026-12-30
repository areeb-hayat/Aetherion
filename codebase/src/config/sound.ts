/** The sound of the game (docs/SPEC_SHIP.md 12): which music plays when, what makes a noise, and who made it. */
export type Mood = 'title' | 'day' | 'night' | 'tense' | 'war' | 'victory' | 'defeat';
export interface Piece { file: string; title: string; /** Beats a minute, from its author: music changes on the beat. */ bpm: number; /** Loudness beside the others. */ gain: number }
const piece = (file: string, title: string, bpm: number, gain = 1): Piece => ({ file: `/audio/music/${file}.ogg`, title, bpm, gain });
const P = {
  title: piece('virtutes-instrumenti', 'Virtutes Instrumenti', 56),
  vale: piece('ascending-the-vale', 'Ascending the Vale', 90),
  immersed: piece('immersed', 'Immersed', 64),
  rest: piece('at-rest', 'At Rest', 57),
  gloom: piece('oppressive-gloom', 'Oppressive Gloom', 58),
  dawn: piece('lightless-dawn', 'Lightless Dawn', 90),
  descent: piece('the-descent', 'The Descent', 103),
  armies: piece('five-armies', 'Five Armies', 238),
  heroic: piece('heroic-age', 'Heroic Age', 129),
  dark: piece('dark-times', 'Dark Times', 48),
};
/** The pieces of each mood, in turn. */
export const MUSIC: Record<Mood, readonly Piece[]> = {
  title: [P.title], day: [P.vale, P.immersed], night: [P.immersed, P.rest], tense: [P.gloom, P.dawn], war: [P.descent, P.armies], victory: [P.heroic], defeat: [P.dark],
};
export const PIECES: readonly Piece[] = Object.values(P);
export const SOUND = {
  /** One music goes and the next comes over this many seconds, from the next beat on. */
  change: 4,
  /** Quiet between two pieces of one mood, in seconds: music all the time wears thin. */
  rest: { title: 2, day: 25, night: 25, tense: 12, war: 3, victory: 1e9, defeat: 1e9 } as Record<Mood, number>,
  /** A mood holds this many seconds at least, so a week full of news does not tear the music about. */
  hold: 20,
  /** Night is from this hour to that one, by the clock of the player's own computer. */
  night: [20, 7],
  /** Turns after our last fight in which a war still sounds like one. */
  hot: 2,
  /** The mix: how loud music and effects are when their sliders stand at the top. */
  level: { music: 0.5, fx: 0.8 },
  /** Sounds of battle in one week: how many at most, and the least time between them in seconds. */
  battles: { most: 3, apart: 0.45, mid: 5, big: 14 },
} as const;

export type Fx = 'click' | 'open' | 'undo' | 'order-move' | 'order-attack' | 'order-air' | 'order-sea' | 'order-build' | 'order-recruit' | 'order-deal' | 'order-research'
  | 'built' | 'coins' | 'alert-low' | 'alert-mid' | 'alert-high' | 'week' | 'war' | 'peace' | 'battle-small' | 'battle-mid' | 'battle-big';
/** What an order of ours is about: it decides the sound of giving it. */
export type OrderKind = 'move' | 'attack' | 'air' | 'sea' | 'build' | 'recruit' | 'deal' | 'research' | 'coins';
export const ORDER_FX: Record<OrderKind, Fx> = { move: 'order-move', attack: 'order-attack', air: 'order-air', sea: 'order-sea', build: 'order-build', recruit: 'order-recruit', deal: 'order-deal', research: 'order-research', coins: 'coins' };
export const FX: Record<Fx, { label: string; gain: number }> = {
  click: { label: 'A click', gain: 0.5 }, open: { label: 'A panel opens', gain: 0.5 }, undo: { label: 'An order taken back', gain: 0.7 },
  'order-move': { label: 'Marching orders', gain: 0.8 }, 'order-attack': { label: 'An attack ordered', gain: 0.9 }, 'order-air': { label: 'Aircraft sent', gain: 0.8 }, 'order-sea': { label: 'Ships sent', gain: 0.8 },
  'order-build': { label: 'Building begun', gain: 0.9 }, 'order-recruit': { label: 'Troops raised', gain: 0.9 }, 'order-deal': { label: 'A paper signed', gain: 0.9 }, 'order-research': { label: 'Research begun', gain: 0.8 },
  built: { label: 'Something is finished', gain: 0.8 }, coins: { label: 'Money comes in', gain: 0.8 },
  'alert-low': { label: 'News', gain: 0.6 }, 'alert-mid': { label: 'News that matters', gain: 0.8 }, 'alert-high': { label: 'Grave news', gain: 0.9 },
  week: { label: 'The week is over', gain: 0.7 }, war: { label: 'War', gain: 1 }, peace: { label: 'Peace', gain: 0.8 },
  'battle-small': { label: 'A small fight', gain: 0.6 }, 'battle-mid': { label: 'A battle', gain: 0.75 }, 'battle-big': { label: 'A great battle', gain: 0.9 },
};
export const FX_IDS = Object.keys(FX) as Fx[];

export interface Credit { what: string; who: string; licence: string; link: string }
/** Who is named on the credits screen. The full list with files is CREDITS.md; a check keeps the two together. */
export const CREDITS: readonly Credit[] = [
  { what: `Music: ${Object.values(P).map((p) => p.title).join(', ')}`, who: 'Kevin MacLeod (incompetech.com)', licence: 'Creative Commons: By Attribution 4.0', link: 'http://creativecommons.org/licenses/by/4.0/' },
  { what: 'Some of the clicks, coins and building sounds', who: 'Kenney (kenney.nl)', licence: 'CC0 1.0', link: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  { what: 'Coasts, rivers, lakes and names of places', who: 'Natural Earth', licence: 'Public domain', link: 'https://www.naturalearthdata.com' },
  { what: 'Depth of the sea', who: 'NASA Earth Observatory, Reto Stöckli', licence: 'Public domain', link: 'https://science.nasa.gov/earth/earth-observatory/' },
  { what: 'Height of the land', who: 'GEBCO, by way of NASA Earth Observatory', licence: 'Public domain', link: 'https://www.gebco.net' },
  { what: 'Provinces and districts', who: 'geoBoundaries (Runfola and others, 2020)', licence: 'CC BY 4.0; the shapes of some countries: ODbL 1.0', link: 'https://www.geoboundaries.org' },
  { what: 'Towns, their names and how many live in them', who: 'GeoNames (geonames.org)', licence: 'CC BY 4.0', link: 'https://www.geonames.org' },
  { what: 'Drawings of units and buildings, recoloured, cut and combined', who: 'Lorc, Delapouite, Skoll and others (game-icons.net)', licence: 'CC BY 3.0', link: 'https://creativecommons.org/licenses/by/3.0/' },
  { what: 'Signs of the interface, cut and combined', who: 'Pictogrammers (Material Design Icons) and Google (Material Symbols)', licence: 'Apache Licence 2.0', link: 'https://www.apache.org/licenses/LICENSE-2.0' },
  { what: 'Flags', who: 'Flagpedia', licence: 'Public domain', link: 'https://flagpedia.net' },
  { what: 'Typeface Inter', who: 'Rasmus Andersson', licence: 'SIL Open Font Licence 1.1', link: 'https://openfontlicense.org' },
];
