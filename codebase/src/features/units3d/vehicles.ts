/** The things that run on the network: a freight train and a river barge. */
import type { Part } from './iso';
import { box, drum, mark, move, poly, slab } from './models';

const INK = '#38342e', STEEL = '#8695a0', RED = '#b5482f', SAND = '#d9a93f', GREEN = '#74744a', CREAM = '#e9dfc4', DECK = '#6f767b';

const wheels = (x0: number, x1: number): Part[] => [slab(x0 + 1, x1 - 1, -3.6, 3.6, 0, 2, INK)];
const wagon = (x: number, c: string): Part[] => [...wheels(x - 6, x + 6), slab(x - 6, x + 6, -4.5, 4.5, 2, 6, c), slab(x - 5, x + 5, -3.5, 3.5, 8, 1, DECK)];

export const TRAIN: Part[] = [
  ...wagon(-22, RED), ...wagon(-7, SAND),
  ...wheels(3, 22), slab(2, 23, -4.5, 4.5, 2, 4, GREEN), slab(3, 10, -4.5, 4.5, 6, 6, GREEN), slab(10, 21, -3, 3, 6, 3, GREEN), drum(17, 0, 1.6, 9, 3, INK),
  mark(box(4, 9, -3.5, 3.5), 12, CREAM),
];

export const BARGE: Part[] = [
  poly([[-24, -7], [14, -7], [24, 0], [14, 7], [-24, 7]], 0, 4, INK),
  slab(-10, -1, -5, 5, 4, 4, RED), slab(1, 12, -5, 5, 4, 4, STEEL),
  ...move([slab(-4, 4, -5, 5, 0, 7, CREAM), slab(-3, 3, -4, 4, 7, 1.5, INK)], { x: -17, z: 4, bias: 20 }),
];
