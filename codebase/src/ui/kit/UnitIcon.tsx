/** A unit's side-profile drawing (features/paper) at text size, in the colour of the text around it. */
import { UnitArt } from '@/features/paper/paper';

export function UnitIcon({ glyph, size = 14 }: { glyph: string; size?: number }) {
  return <UnitArt glyph={glyph} width={size * 1.6} height={size} color="currentColor" />;
}
