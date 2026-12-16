/**
 * The day map's country colours: a clean pastel per nation, never the same as a neighbour's. Each nation
 * takes the pastel nearest its own colour's hue that no bordering nation holds (CONTOUR.countries), so
 * countries stay recognisable and borders read at a glance. Chosen once per world, so a colour does not
 * jump when territory changes hands.
 */
import { CONTOUR } from '@/config/mapArt';
import { neighbours } from '@/sim/graph';
import type { Nation, Province } from '@/types';

const hue = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return 0;
  return ((max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360;
};

export function countryPastels(provinces: Province[], nations: Map<string, Nation>): Map<string, string> {
  const owner: (string | null | undefined)[] = [];
  for (const p of provinces) if (!p.isSea) owner[p.id] = p.nationId;
  const borders = new Map<string, Set<string>>();
  for (const p of provinces) {
    const a = owner[p.id];
    if (!a) continue;
    let set = borders.get(a);
    if (!set) borders.set(a, (set = new Set()));
    for (const q of neighbours(p.id)) { const b = owner[q]; if (b && b !== a) set.add(b); }
  }
  const pastels = CONTOUR.countries.map((c) => ({ c, h: hue(c), used: 0 }));
  const out = new Map<string, string>();
  // the most crowded nations choose first
  for (const [id, set] of [...borders].sort((x, y) => y[1].size - x[1].size || x[0].localeCompare(y[0]))) {
    const taken = new Set([...set].map((o) => out.get(o)));
    const own = hue(nations.get(id)?.color ?? '#888888');
    const far = (h: number) => Math.min(Math.abs(h - own), 360 - Math.abs(h - own));
    // nearest hue; a small cost per earlier use spreads the set around the world
    const free = pastels.filter((p) => !taken.has(p.c));
    const pick = (free.length ? free : pastels).reduce((best, p) => (far(p.h) + p.used * 4 < far(best.h) + best.used * 4 ? p : best));
    pick.used++;
    out.set(id, pick.c);
  }
  return out;
}
