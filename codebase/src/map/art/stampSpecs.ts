/**
 * What grows where. `cell` indexes the 4x4 atlas baked by
 * scripts/art/build-map-art.mjs (keep the two in step); `w` is the share of
 * that province's stamps. `dens` scales how thickly the terrain is planted
 * (1 = the base coverage in MAP_ART).
 */
export const CELLS = {
  shrub: 0, cactus: 1, boulder: 2, pine: 3, crag: 4, dune: 5, bush: 6, round: 7,
  snowTree: 8, snowPine: 9, broadleaf: 10, dead: 11,
} as const;

interface Spec { dens: number; mix: Array<[number, number]> }
const C = CELLS;

export const STAMP_SPECS: Record<string, Spec> = {
  MOUNTAINS: { dens: 0.9, mix: [[C.crag, 0.55], [C.boulder, 0.3], [C.pine, 0.15]] },
  ALPINE: { dens: 0.8, mix: [[C.crag, 0.5], [C.boulder, 0.3], [C.snowPine, 0.2]] },
  HIGHLANDS: { dens: 0.7, mix: [[C.boulder, 0.35], [C.pine, 0.25], [C.bush, 0.2], [C.shrub, 0.2]] },
  HILLS: { dens: 0.7, mix: [[C.bush, 0.35], [C.round, 0.3], [C.broadleaf, 0.2], [C.boulder, 0.15]] },
  FOREST: { dens: 1.5, mix: [[C.pine, 0.3], [C.round, 0.3], [C.broadleaf, 0.4]] },
  TAIGA: { dens: 1.5, mix: [[C.pine, 0.7], [C.snowPine, 0.3]] },
  TUNDRA: { dens: 0.45, mix: [[C.snowPine, 0.3], [C.boulder, 0.3], [C.shrub, 0.4]] },
  POLAR: { dens: 0.3, mix: [[C.snowTree, 0.4], [C.snowPine, 0.6]] },
  GRASSLAND: { dens: 0.5, mix: [[C.bush, 0.5], [C.round, 0.3], [C.boulder, 0.2]] },
  PLAINS: { dens: 0.5, mix: [[C.bush, 0.5], [C.round, 0.3], [C.boulder, 0.2]] },
  STEPPE: { dens: 0.4, mix: [[C.shrub, 0.6], [C.bush, 0.25], [C.boulder, 0.15]] },
  SAVANNA: { dens: 0.5, mix: [[C.broadleaf, 0.35], [C.shrub, 0.4], [C.bush, 0.25]] },
  DESERT: { dens: 0.4, mix: [[C.cactus, 0.35], [C.shrub, 0.38], [C.dune, 0.1], [C.boulder, 0.17]] },
  WETLAND: { dens: 0.6, mix: [[C.bush, 0.5], [C.round, 0.5]] },
  SWAMP: { dens: 0.8, mix: [[C.dead, 0.5], [C.bush, 0.3], [C.round, 0.2]] },
  MANGROVE: { dens: 0.9, mix: [[C.bush, 0.5], [C.broadleaf, 0.5]] },
  RAINFOREST: { dens: 1.6, mix: [[C.broadleaf, 0.5], [C.round, 0.3], [C.bush, 0.2]] },
};

/** Ground detail family (quadrant of ground.png) per terrain. */
export const GROUND_FAMILY: Record<string, number> = {
  DESERT: 0, STEPPE: 0, SAVANNA: 0, PLAINS: 0,
  GRASSLAND: 1, FOREST: 1, RAINFOREST: 1, WETLAND: 1, SWAMP: 1, MANGROVE: 1, HILLS: 1, TAIGA: 1,
  MOUNTAINS: 2, ALPINE: 2, HIGHLANDS: 2,
  TUNDRA: 3, POLAR: 3,
};
