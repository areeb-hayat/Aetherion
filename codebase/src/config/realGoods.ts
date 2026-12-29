/**
 * REAL AMOUNTS (owner, 2026-12-24: "make sure that the resource consumptions, earnings and storages are realistic").
 * Every good has a real unit, and every country with real weight in the world makes and uses about what it did in 2023, rounded, from the usual public
 * tables (oil, gas and coal: the Statistical Review of World Energy; food: FAO, cereals and soya; metals and wood: USGS and FAO; uranium: World Nuclear
 * Association). They are round figures to play with, not statistics. Countries without a row share what is left of the world, by their deposits on the
 * map (making) and by their people and output (use).
 */
import type { StockId } from './stockpiles';

/** What one unit in the books is, how it is written, and what it cost when the campaign began ($). */
export const REAL: Record<StockId, { per: number; unit: string; price: number }> = {
  OIL: { per: 1000, unit: 'barrels', price: 75_000 },
  /** Gas and coal together, as tonnes of coal of the same heat. */
  POWER: { per: 1000, unit: 't', price: 150_000 },
  FOOD: { per: 1000, unit: 't', price: 300_000 },
  /** The metal in the ore, and wood. */
  METAL: { per: 1000, unit: 't', price: 200_000 },
  RARE: { per: 1, unit: 't', price: 30_000 },
  URANIUM: { per: 1, unit: 't', price: 200_000 },
  AMMO: { per: 1, unit: 't', price: 50_000 },
  STEEL: { per: 100, unit: 't', price: 100_000 },
  ALLOY: { per: 10, unit: 't', price: 80_000 },
  CHIPS: { per: 1, unit: 't', price: 1_500_000 },
  BLAST: { per: 1, unit: 't', price: 15_000 },
};

/** The world in a year: oil in thousand barrels a day; the rest in million tonnes, rare materials in thousand tonnes, uranium in tonnes. */
export const WORLD = { oil: 102_000, power: 11_700, food: 3_550, metal: 3_900, rare: 1_450, uranium: 54_000 } as const;
/** From a year's figure to units a turn. */
export const TO_TURN: Record<keyof typeof WORLD, number> = { oil: 7, power: 1e3 / 52, food: 1e3 / 52, metal: 1e3 / 52, rare: 1e3 / 52, uranium: 1 / 52 };
export const REAL_KEYS: readonly { key: keyof typeof WORLD; id: StockId }[] = [
  { key: 'oil', id: 'OIL' }, { key: 'power', id: 'POWER' }, { key: 'food', id: 'FOOD' }, { key: 'metal', id: 'METAL' }, { key: 'rare', id: 'RARE' }, { key: 'uranium', id: 'URANIUM' },
];

/** Country: oil made, used; gas and coal made, used; food made, used; metals and wood made, used; rare materials made, used; uranium made. */
const ROWS = `
USA 19400 20300 1700 1390 555 420 290 320 50 110 260
CHN 4200 16500 3460 3700 660 810 420 1650 560 780 1700
RUS 11000 3650 1050 690 140 90 190 110 32 12 2700
SAU 11400 4050 140 140 2 15 10 22 4 4 0
IND 730 5450 630 830 345 330 230 250 8 25 480
IRN 4660 1850 312 305 22 36 56 38 2 3 21
IRQ 4350 900 12 23 5 10 0.5 6 0 0.5 0
ARE 3920 1100 69 83 0 4 0 15 0 3 0
KWT 2900 420 16 27 0 1.2 0 3 0 0.5 0
QAT 1850 330 223 50 0 0.8 0 3 0 0.6 0
CAN 5650 2350 277 162 66 45 130 55 10 8 11000
BRA 3500 2570 31 57 290 130 430 85 14 8 43
NOR 2020 210 144 5 1.2 2 9 8 4 2 0
KAZ 1880 330 96 75 17 11 32 8 16 1 21200
MEX 2040 1970 49 130 35 63 30 45 1 8 0
VEN 850 320 37 37 2 4 6 2 0 0.2 0
NGA 1540 470 54 27 29 37 8 12 13 1 0
LBY 1270 200 16 10 0.2 3 0 1.5 0 0.1 0
DZA 1410 440 124 57 3 15 3 10 0 0.5 0
AGO 1150 130 8 2 3 5 2 2 0 0.2 0
OMN 1050 220 53 36 0 1.5 1 4 0 0.3 0
GBR 680 1380 43 83 22 26 7 30 0 20 0
COL 780 430 70 22 4 13 4 8 0 1 0
ARG 640 680 52 57 130 65 9 10 18 2 0
IDN 640 1600 680 205 78 92 85 62 30 6 0
MYS 570 840 102 87 2 11 14 22 1 5 0
EGY 620 780 70 75 23 46 4 17 0 1.5 0
AZE 620 110 44 16 3.2 4.7 1 2 0 0.2 0
AUS 380 1080 610 105 52 18 700 22 115 5 4600
ECU 480 270 1 1 3 5 3 3 0 0.2 0
COG 270 15 1 1 0.3 0.8 1 0.5 0 0 0
GAB 200 15 1 1 0.1 0.3 4 0.5 0 0 0
TCD 130 5 0 0.2 3 3.2 0.3 0.5 0 0 0
GNQ 90 5 8 2 0 0.2 0.5 0.3 0 0 0
SDS 150 10 0 0.1 1 1.6 0.3 0.3 0 0 0
SDN 70 130 0 0.5 5 8 1 2 0 0.1 0
YEM 20 70 1 1 0.5 5 0 1 0 0.1 0
SYR 40 130 4 5 3 6 0.5 1.5 0 0.1 0
TKM 200 150 94 47 1.5 1.8 0.2 1.5 0 0.1 0
UZB 60 130 56 62 8 11 3 6 0.5 0.4 4000
VNM 190 550 49 95 48 62 22 50 1 8 0
THA 400 1300 36 80 40 38 12 35 8 6 0
PAK 90 440 45 66 55 54 6 14 0.5 1 45
BGD 10 230 27 45 62 71 2 13 0 0.8 0
MMR 10 100 20 8 29 26 5 4 40 0.2 0
BRN 90 20 13 5 0 0.2 0.1 0.3 0 0 0
JPN 5 3370 3 268 11 37 14 110 0 90 0
KOR 1 2800 1 170 5 23 4 85 0 90 0
TWN 1 900 0.3 85 1.4 9 0.5 30 0 30 0
DEU 35 2050 47 155 43 46 35 85 0 40 0
FRA 15 1500 1 49 62 36 17 37 0 18 0
ITA 90 1250 4 80 16 34 4 45 0 14 0
ESP 2 1270 1 41 13 37 11 30 0 8 0
POL 20 700 55 77 36 27 26 38 0 6 0
UKR 50 190 37 38 78 22 45 10 3 0.5 288
TUR 80 1120 23 114 42 49 35 62 2 7 0
NLD 20 830 13 40 1 16 1 12 0 6 0
BEL 1 620 0 20 3 8 1.5 13 0 6 0
SGP 0 1300 0 16 0 1.5 0 5 0 8 0
SWE 0 270 0 4 5 4 62 35 0.2 5 0
FIN 0 180 1 6 3.5 3.3 36 28 1 2 0
DNK 60 150 2 4 9 8.5 1.5 4 0 1.5 0
GRC 3 290 2 10 3 5.5 3 4 0 0.7 0
ROU 65 220 14 17 20 11 9 9 0 1 0
CZE 2 210 14 22 8 6 11 14 0 3 0
HUN 20 170 3 12 14 9 3 6 0 4 0
AUT 12 240 1 11 5 6 11 14 0 3 0
CHE 0 200 0 4 1 2 3 5 0 4 0
PRT 0 240 0 7 1 5 8 6 0 1 0
IRL 0 160 1 7 2.2 6.5 2 3 0 2 0
BGR 1 100 8 10 10 4 4 4 0 0.4 0
SRB 13 80 9 12 10 7 4 4 0 0.4 0
SVK 0 80 1 7 4 2.5 5 7 0 1.5 0
BLR 35 140 1 24 8 8 12 6 0 0.4 0
LTU 0 60 0 3 7 3.5 4 2 0 0.3 0
LVA 0 35 0 1.5 3 1.5 8 2 0 0.2 0
EST 0 30 4 4 1.4 0.8 6 2 0 0.2 0
PHL 5 470 14 35 27 36 12 14 4 2 0
ZAF 1 560 202 120 19 17 62 18 6 4 200
ETH 0 110 0 1 31 33 3 5 0 0.2 0
KEN 0 110 0 1 5 8 2 3 0 0.2 0
TZA 0 80 3 3 12 12 2 3 0 0.1 0
MAR 0 300 0 11 5 13 1 6 2 0.6 0
TUN 35 100 2 8 1 4.5 0.3 2 0 0.2 0
PER 130 260 17 11 5 11 22 5 0 0.5 0
CHL 5 380 1 14 3 7 45 12 49 1 0
BOL 40 90 14 4 5 4 2 1.5 1 0.1 0
CUB 35 120 1 1 0.4 2.5 0.3 1 3.5 0.1 0
TTO 75 40 32 19 0 0.3 0 0.5 0 0 0
ISR 5 230 31 20 0.3 5 0 5 0 4 0
JOR 0 100 0 5 0.1 3 0 1.5 0 0.1 0
LBN 0 100 0 0.3 0.1 1.2 0 1 0 0.1 0
NZL 10 150 7 7 1 3 22 4 0 0.6 0
PRK 0 20 15 14 5.5 6.3 4 4 0 0.2 0
MNG 15 35 55 8 0.6 0.9 9 1 0 0 0
AFG 0 40 3 3 5 8 0.3 1.5 0 0 0
NPL 0 50 0 1 11 12 1 2 0 0 0
LKA 0 100 0 2 4 6 0.5 2 0 0.1 0
KHM 0 60 1 5 12 9 1 3 0 0 0
LAO 0 25 15 13 5 4 4 2 0 0 0
GHA 150 100 3 4 5 6 6 3 0 0.1 0
CIV 40 70 3 3 3 5 3 2 0 0.1 0
CMR 60 50 3 2 4 5 3 1.5 0 0.1 0
COD 20 30 0.1 0.2 3 5 12 1 225 0.2 0
ZMB 0 30 2 2 3.5 3.3 5 1.5 1 0.1 0
ZWE 0 35 4 4 2 3 4 1.5 22 0.1 0
MOZ 1 40 18 2 3 5 3 1 6 0 0
GIN 0 25 0 0 4 5 97 0.7 0 0 0
MLI 0 45 0 0 10 10 0.5 0.7 1 0 0
NER 20 15 0.3 0.3 5 6 0.3 0.5 0 0 960
BFA 0 35 0 0 5 6 0.4 0.6 0 0 0
SEN 60 55 0 1 3 5 0.5 1.5 0 0 0
UGA 0 45 0 0 4 4.5 3 2 0 0 0
MWI 0 8 0.1 0.1 4 4.3 1 0.4 0 0 0
MDG 0 20 0 0.5 4 5 3 0.6 5 0 0
NAM 0 25 0 1 0.1 0.4 1 0.5 0 0 7000
MRT 0 25 0 0 0.4 1.4 8 0.3 0 0 0
SLE 0 8 0 0 1 1.4 5 0.2 0 0 0
LBR 0 8 0 0 0.2 0.7 4 0.2 0 0 0
SOM 0 6 0 0 0.2 1.5 0.1 0.3 0 0 0
PRY 0 60 0 0.1 17 6 3 1.5 0 0 0
URY 0 60 0 0.2 5 3 9 3 0 0.1 0
JAM 0 50 0 0.2 0 0.4 6 0.4 0 0 0
NCL 0 25 0 1.5 0 0.1 8 0.5 1 0 0
PNG 35 40 14 0.5 0 0.6 4 0.5 3 0 0
`;
/** nation -> what it makes and uses, in the order of REAL_KEYS (uranium has no everyday use). */
export const REAL_ROWS: ReadonlyMap<string, { made: readonly number[]; used: readonly number[] }> = new Map(ROWS.trim().split('\n').map((line) => {
  const [id, ...n] = line.trim().split(/\s+/), v = n.map(Number);
  return [id, { made: [v[0], v[2], v[4], v[6], v[8], v[10]], used: [v[1], v[3], v[5], v[7], v[9], 0] }];
}));

/** A new field, mine or farm gives by its richness what the world's grounds give on average, or what this country's do where they are better, up to this many times the average. */
export const RICH_GROUND = 3;
/** Works on ores and wood dig faster than the world does on average: works on half of its ground must keep a country in materials (docs/SPEC_DOMINATION.md 8.3). */
export const WORKS_MORE: Partial<Record<StockId, number>> = { METAL: 2.1 };
