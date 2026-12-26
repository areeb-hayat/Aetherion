/**
 * Ways over land that the drawn map does not show, or that the ground forbids (spec 5): the tunnels, bridges and causeways over water, each of which can be
 * blown up; and the walls of ground no column crosses except by a pass or a road. Provinces by their number on the map; the checks hold each to its name.
 */
export interface Crossing { id: string; name: string; a: number; b: number }
export const CROSSINGS: readonly Crossing[] = [
  { id: 'channel', name: 'the Channel Tunnel', a: 138, b: 2829 },
  { id: 'oresund', name: 'the Øresund Bridge', a: 5357, b: 12020 },
  { id: 'greatBelt', name: 'the Great Belt Bridge', a: 5354, b: 5352 },
  { id: 'littleBelt', name: 'the Little Belt Bridge', a: 5352, b: 5359 },
  { id: 'fahd', name: 'the King Fahd Causeway', a: 13300, b: 11140 },
  { id: 'kerch', name: 'the Kerch Bridge', a: 13178, b: 10781 },
  { id: 'seikan', name: 'the Seikan Tunnel', a: 8263, b: 8273 },
  { id: 'kanmon', name: 'the Kanmon Tunnel', a: 8227, b: 8176 },
  { id: 'akashi', name: 'the Akashi Bridge', a: 8167, b: 8168 },
  { id: 'naruto', name: 'the Naruto Bridge', a: 8168, b: 8230 },
  { id: 'macau', name: 'the Hong Kong to Macau Bridge', a: 15193, b: 15320 },
  { id: 'geoje', name: 'the Geoje Bridge', a: 7946, b: 7893 },
];
/** Weeks to build one again once nobody fights over it, and what it costs each side. */
export const REBUILD = { weeks: 40, cost: 900_000_000 };

/** Ground that stops an army. `road`: vehicles pass; without it only men on foot do. */
export interface Pass { a: number; b: number; name: string; road: boolean }
export interface Wall { id: string; name: string; /** Home countries on each side. */ one: readonly string[]; other: readonly string[]; /** Provinces of `one` it runs along, where that is not the whole border. */ along?: readonly number[]; /** Men on foot get through anywhere. */ foot?: boolean; passes: readonly Pass[] }
export const WALLS: readonly Wall[] = [
  { id: 'himalaya', name: 'the Himalayas', one: ['CHN', '112'], other: ['IND', 'NPL', 'BTN', 'PAK', 'AFG', '113', '114', '116', 'KAS'], passes: [
    { a: 4418, b: 9775, name: 'the Karakoram Highway', road: true },
    { a: 4418, b: 77, name: 'the Wakhjir Pass', road: false },
    { a: 4887, b: 6578, name: 'the road by Kodari', road: true },
    { a: 4855, b: 6621, name: 'the road by Rasuwa', road: true },
    { a: 4746, b: 6595, name: 'the Mustang road', road: true },
    { a: 4966, b: 14171, name: 'the Nathu La', road: true },
    { a: 4987, b: 14036, name: 'the Bum La', road: true },
    { a: 4620, b: 13869, name: 'the Demchok road', road: true },
    { a: 4548, b: 13869, name: 'the Chushul pass', road: false },
    { a: 4635, b: 13852, name: 'the Shipki La', road: false },
    { a: 4720, b: 14153, name: 'the Lipulekh Pass', road: false },
  ] },
  { id: 'hkakabo', name: 'the mountains above Burma', one: ['CHN'], other: ['MMR'], along: [4958, 5023, 5068], passes: [] },
  { id: 'darien', name: 'the Darién Gap', one: ['PAN'], other: ['COL'], foot: true, passes: [] },
];
/** Units that go on foot. Everything else needs a road where a wall stands. */
export const ON_FOOT: readonly string[] = ['INFANTRY', 'AIRBORNE', 'SPECIAL_FORCES'];
