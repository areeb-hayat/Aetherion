/**
 * Power (docs/SPEC_CLEAR_PLAY.md 4): electricity in gigawatts, made and used in the same turn and never stored. What a country's old stations make follows its real
 * electricity (Ember and the Energy Institute, 2023, rounded): terawatt-hours a year, the share out of coal, gas and oil, the share out of the atom, and how tight its grid
 * is. The rest comes from rivers, wind and sun. The numbers that are not from there are our pick, and say so.
 */
import { BUILDINGS, type BuildingDef } from '@/config/buildings';
import { damAtWall } from '@/sim/dams';
import { GRID_BURN } from '@/config/gridBurn';

/** Who draws on the grid. The towns are all homes, shops, schools and offices; civil works are works, mines and refineries; arms works are arms factories, bases, radar and shields. */
export type PowerGroup = 'towns' | 'civil' | 'arms';
export const POWER_GROUPS: readonly PowerGroup[] = ['towns', 'civil', 'arms'];
export const GROUP_NAME: Record<PowerGroup, string> = { towns: 'Towns', civil: 'Civil works', arms: 'Arms works' };

/** 'tight': little to spare in the real country; 'easy': it sells to its neighbours. */
export type Slack = 'tight' | 'usual' | 'easy';
const ROWS = `
USA 4250 60 18 usual
CHN 9450 65 5 easy
IND 1960 78 3 tight
RUS 1180 64 18 easy
JPN 1010 69 8 usual
BRA 710 9 2 easy
CAN 615 19 13 easy
KOR 610 61 30 usual
DEU 510 46 1 usual
FRA 520 8 65 easy
SAU 420 99 0 usual
IRN 380 92 2 tight
GBR 285 37 14 tight
MEX 350 76 3 tight
ITA 265 56 0 tight
ESP 275 28 20 easy
TUR 330 58 0 usual
IDN 350 81 0 usual
AUS 270 65 0 usual
TWN 280 83 6 tight
ZAF 225 84 4 tight
VNM 275 57 0 tight
THA 190 81 0 usual
EGY 220 88 0 tight
POL 165 73 0 usual
SWE 165 1 29 easy
NOR 155 1 0 easy
ARE 165 71 20 easy
MYS 190 81 0 usual
ARG 150 58 6 tight
PAK 160 47 14 tight
NLD 120 47 3 usual
KAZ 113 86 0 usual
UKR 105 30 52 tight
KWT 90 99 0 tight
BGD 105 98 0 tight
PHL 118 78 0 tight
VEN 80 22 0 tight
IRQ 140 97 0 tight
QAT 55 99 0 easy
DZA 92 99 0 usual
CHL 83 37 0 usual
COL 90 30 0 usual
ISR 75 90 0 usual
SGP 57 95 0 usual
NGA 40 76 0 tight
CZE 76 45 40 easy
AUT 70 18 0 usual
CHE 66 2 36 easy
BEL 80 24 41 usual
FIN 78 6 42 usual
ROU 57 34 19 usual
HUN 36 28 44 usual
GRC 50 51 0 usual
PRT 48 26 0 usual
DNK 34 13 0 easy
IRL 32 57 0 tight
BGR 40 38 40 easy
SRB 35 66 0 usual
SVK 30 15 61 easy
BLR 40 71 28 easy
UZB 80 90 0 tight
TKM 30 100 0 easy
AZE 28 93 0 easy
SYR 15 95 0 tight
MAR 43 78 0 usual
LKA 16 50 0 tight
NPL 11 0 0 easy
ETH 17 0 0 usual
KEN 12 11 0 tight
TZA 12 62 0 usual
GHA 22 62 0 tight
AGO 17 26 0 usual
COD 12 0 0 tight
PRK 22 40 0 tight
OMN 42 96 0 usual
LBY 35 100 0 tight
PER 60 48 0 usual
ECU 33 28 0 tight
BHR 36 99 0 usual
PRY 44 0 0 easy
LAO 45 25 0 easy
MOZ 19 17 0 easy
ISL 20 0 0 easy
LBN 12 90 0 tight
SDN 17 40 0 tight
MMR 20 50 0 tight
CUB 15 95 0 tight
NZL 44 12 0 usual
`;
export interface RealGrid { gw: number; fuel: number; atom: number; slack: Slack }
/** What each country's old stations make on an average day. */
export const REAL_GRID: ReadonlyMap<string, RealGrid> = new Map(ROWS.trim().split('\n').map((l) => { const [id, twh, fuel, atom, slack] = l.split(' '); return [id, { gw: Number(twh) / 8.766, fuel: Number(fuel) / 100, atom: Number(atom) / 100, slack: slack as Slack }]; }));

export const GRID = {
  /** Where the table has no row: kilowatts a person by what a person earns a year (fitted to the rows above), and a common mix. */
  head: { at: 0.048, power: 0.8 }, mix: { fuel: 0.65, atom: 0 },
  /** What the old stations can make beyond the need: so much of a gigawatt for the root of the need, `most` of the need at most. Our pick: a big country has more to spare, but less for its size. */
  slack: { tight: 0.2, usual: 0.3, easy: 0.6 } as Record<Slack, number>, slackMost: 0.25,
  /** Of what a country uses on the first day: how much its towns, its works and mines, and its arms works take. */
  share: { towns: 0.62, civil: 0.34, arms: 0.04 } as Record<PowerGroup, number>,
  /** How much more a better life needs: the use of a head grows as its income to this power. */
  lives: 0.6,
  /** The power companies keep up with the towns, but for this much a year for the root of the need, in GW: that is the state's to build. In a country that uses less than `least` they do it all. */
  companies: { gap: 0.1, least: 3 },
  /** Energy (thousand tonnes) a gigawatt takes a turn in the old stations, at most; and the most of a country's Energy they took on the first day. */
  oldBurn: 40, oldMost: 0.8,
  /** What a gigawatt takes a turn in a new station, and of which good. */
  fires: { 'PWR-07': { id: 'POWER', per: GRID_BURN.gas }, 'PWR-01': { id: 'POWER', per: GRID_BURN.coal }, 'PWR-08': { id: 'OIL', per: GRID_BURN.oil } } as Readonly<Record<string, { id: 'POWER' | 'OIL'; per: number }>>,
  /** What draws and has no figure of its own (config/buildings `eff.power`): a mine or a well; a base, by its kind; GW. */
  mine: 0.03, base: { ACADEMY: 0.02, AIR_BASE: 0.04, NAVAL_YARD: 0.05 } as Readonly<Record<string, number>>,
  /** Dark towns: unrest points a turn, and the share of their income that is lost, when nothing comes at all. */
  unrest: 0.8, earn: 0.35,
  /** Civil works standing still take this much of the country's output when nothing comes at all. */
  output: 0.12,
  /** Below this share something says it is short, and radar and shields go blind under `blind`. */
  says: 0.985, blind: 0.5,
  /** Power sold to a neighbour: dollars for a gigawatt a turn (168 GWh at $65 a MWh), and the most of the need that may come from abroad. */
  price: 11e6, abroad: 0.3,
  /** The others: they build a station when less than this is left over, and choose what to cut by whether they fight. */
  /** The least a dam must give before a country other than ours drowns a valley for it, in GW. */ aiDam: 0.5, /** How often one that has gas to burn looks to its rivers first. */ aiRiver: 0.35,
  aiSlack: 0.02,
} as const;

/** The stations that burn Energy, those that burn uranium, and the ones that burn nothing. */
export const FUELLED = Object.keys(GRID.fires);
/** The stations that burn something, in the order they are fired up: whoever stands behind rests first. The player may turn it round. */
export type Fire = 'gas' | 'coal' | 'old' | 'oil';
export const FIRES: readonly Fire[] = ['gas', 'coal', 'old', 'oil'];
export const FIRE_NAME: Record<Fire, string> = { gas: 'New gas stations', coal: 'New coal stations', old: 'Our old gas and coal stations', oil: 'Oil stations' };
export const FIRE_CODE: Partial<Record<Fire, string>> = { gas: 'PWR-07', coal: 'PWR-01', oil: 'PWR-08' };
export const ATOM_STATION = 'PWR-02';
const GW = new Map(BUILDINGS.map((b) => [b.code, b.eff.power ?? 0]));
/** GW it makes at full work (a dam: by its place); 0 for whatever is no station. */
export const makesGw = (code: string, zone?: number): number => (code === 'PWR-05' && zone !== undefined ? damAtWall(zone)?.gw : undefined) ?? Math.max(0, GW.get(code) ?? 0);
const isMine = (b: BuildingDef) => b.group === 'Resources' && ['RES-01', 'RES-02', 'RES-03', 'RES-10', 'RES-11', 'RES-12', 'RES-14'].concat(MINES).includes(b.code);
const MINES = ['RES-20', 'RES-21', 'RES-22', 'RES-23', 'RES-25', 'RES-26', 'RES-27', 'RES-28', 'RES-29'];
const DRAWS = new Map(BUILDINGS.map((b) => [b.code, (b.eff.power ?? 0) < 0 ? -b.eff.power! : isMine(b) ? GRID.mine : 0]));
/** GW it needs at full work; 0 for whatever needs none. */
export const drawsGw = (code: string): number => DRAWS.get(code) ?? 0;
const ARMS = new Set(['IND-05', 'IND-06', 'IND-07', 'IND-08', 'NXT-07', 'GOV-06']);
/** Which of the three it is cut with. */
export const groupOfWorks = (code: string): PowerGroup => (ARMS.has(code) || code.startsWith('MIL-') ? 'arms' : /^(IND|RES|PWR|SEA)-/.test(code) || code === 'NXT-06' ? 'civil' : 'towns');
