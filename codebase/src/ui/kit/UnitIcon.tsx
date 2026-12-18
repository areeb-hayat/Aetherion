/** Unit pictograms (helmet, tank, aircraft, ship, missile...) from game-icons.net, CC BY 3.0: see unitIcons.ts and
 *  scripts/art/build-unit-icons.mjs. Keyed by the glyph string config/units gives each type; drawn in the colour of the text around. */
import { UNIT_ICON_BODY } from './unitIcons';

export function UnitIcon({ glyph, size = 14 }: { glyph: string; size?: number }) {
  const body = UNIT_ICON_BODY[glyph];
  if (!body) return <span>{glyph}</span>;
  return <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden dangerouslySetInnerHTML={{ __html: body }} />;
}
