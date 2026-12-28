/** The sign of a raw resource, in the ink of the words beside it; the works on it carry the same one (config/signs). */
import { signOfRaw } from '@/config/signs';
import { ART } from '@/ui/icons/art';

const inkOf = (res: string): string => ART[signOfRaw(res) ?? 'stocks'];
/** The picture alone, in a 24×24 box, for use inside another drawing. */
export function RawArt({ res }: { res: string }) {
  return <g transform="scale(0.75)" fill="currentColor" dangerouslySetInnerHTML={{ __html: inkOf(res) }} />;
}

export function RawIcon({ res, size = 18 }: { res: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="shrink-0" dangerouslySetInnerHTML={{ __html: inkOf(res) }} />;
}
