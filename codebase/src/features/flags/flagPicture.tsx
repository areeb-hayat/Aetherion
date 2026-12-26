/** The picture of a flag: a file for the flags of the real countries, a drawing for those made in the game ("own:" and the country, or "unit:" and the unit). */
import { renderToStaticMarkup } from 'react-dom/server';
import { DATA } from '@/config/gameConfig';
import type { FlagDesign } from '@/config/flagParts';
import { useMarks } from '@/store/marks';
import { FlagSvg } from './FlagSvg';

const drawn = new WeakMap<FlagDesign, string>();
/** A design as a picture that can stand anywhere a file can: in a list, on the map, on a wing. */
export function pictureOf(design: FlagDesign): string {
  let url = drawn.get(design);
  if (!url) {
    const svg = renderToStaticMarkup(<FlagSvg design={design} frame={false} />), [, w, h] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)!;
    drawn.set(design, (url = `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"`))}`));
  }
  return url;
}
const NONE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
export function flagUrl(key: string): string {
  if (!key.includes(':')) return `${DATA.map.flags}/${key}.png`;
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1).split('#')[0]], d = kind === 'unit' ? useMarks.getState().units[id] : useMarks.getState().flags[id];
  return d ? pictureOf(d) : NONE;
}
