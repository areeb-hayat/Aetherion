/**
 * The day's weather over a province (slice S3's missing piece; spec 22.5): a bad day of storm, fog or rain comes as often as the season makes it
 * (config/combatDictionary WEATHER.badDayChance), and provinces close together share it. Seeded by the day and the place: same save, same sky.
 */
import { WEATHER } from '@/config/combatDictionary';
import { foulSky } from '@/sim/hazards';
import { roll } from '@/sim/luck';
import { seasonOf } from '@/sim/zoneMove';
import { latitudeOf } from '@/sim/movement';
import { useWorldStore } from '@/store/worldStore';

/** Side of the square of map that shares a sky, in map units (about 640 km). */
const CELL = 0.1;

export function badWeather(pid: number, gameHours: number): boolean {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  if (!c) return false;
  if (foulSky(pid)) return true;
  const day = Math.floor(gameHours / 24);
  return roll(`${day}|${Math.floor(c[0] / CELL)}|${Math.floor(c[1] / CELL)}|sky`) < WEATHER.badDayChance[seasonOf(latitudeOf(pid), gameHours)];
}
