/** When things on the map are shown, by how high the camera is (globe radii). How they look: config/mapLook. */

/**
 * Drawings on the ground (developments, units, zone borders) are shown by camera altitude (globe radii),
 * never by how many provinces happen to be on screen. Nothing above `far`, full strength at `full`;
 * zone borders from `zones`. Below `iconPx` (a zone's clear radius on screen) the ordinary developments
 * show as small icons, the drawing itself only when the zone is big enough to hold it.
 */
export const DRAWINGS = { far: 0.085, full: 0.055, zones: 0.065, iconPx: 70 };

/**
 * Zoom tiers (SPEC_INTERACTION 4.1), by camera altitude in globe radii. Far = the world: nation colours, capitals, war lines, no counters
 * unless asked for. Mid = a region: borders, city names, one counter per province, thin links. Near = a province: zones, buildings,
 * individual units, junctions. Counters and labels fade across `fade` of altitude between tiers, they never pop.
 */
/** Height from which down every work has a tag of its own, with its name; above it a province has one for all of its works. */
export const TAGS_NEAR = 0.1;
export const LOD = { /** Height from which down every base has its tag. */ posts: 0.42, mid: 0.32, near: 0.085, fade: 0.05, mergePx: { far: 70, mid: 44, near: 30 } };
