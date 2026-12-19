/** Unit pictograms: one flat, solid, square-cornered set on a 24 grid, drawn in the colour of the text around.
 *  Keyed by the glyph string config/units gives each type. A mark small enough to read at 14 px. */
const SHAPES: Record<string, string> = {
  // land: the NATO box with its sign cut out of it
  '⊠': 'M3 6h18v12H3zM5 8v8h14V8zM6 9h1.500l4.500 4 4.500-4H18v.8L13.200 14 18 15.200V16h-1.500L12 14.500 7.500 16H6v-.8L10.800 14 6 9.800z',
  '⊠̸': 'M3 6h18v12H3zM6 15l12-6v6zM6 9l12 6V9z',
  '⬭': 'M2 8h20v8H2zM6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 10h4v4h-4z',
  '●': 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  '⊠ᵛ': 'M3 6h18v12H3zM6 9h12l-6 7z',
  SF: 'M12 2l3 7 7 .5-5.500 4.500L18 21l-6-4-6 4 1.500-7L2 9.500 9 9z',
  '⊞': 'M3 6h18v12H3zM11 8h2v3h3v2h-3v3h-2v-3H8v-2h3z',
  // air: aeroplane seen from above
  '✈': 'M11 2h2l1 7 8 5v2l-8-2.500V19l2.500 2v1L12 21l-4.500 1v-1L10 19v-5.500L2 16v-2l8-5z',
  // sea: hull with a mast
  CV: 'M2 15h20l-3 5H5zM4 11h16v3H4zM8 8h5v3H8z',
  DD: 'M2 15h20l-3 5H5zM6 11h10l2 4H6zM9 7h4v4H9z',
  FF: 'M3 15h18l-3 5H6zM7 11h8l2 4H7zM10 8h3v3h-3z',
  SS: 'M2 14a6 4 0 0 1 6-4h8a6 4 0 0 1 6 4 6 4 0 0 1-6 4H8a6 4 0 0 1-6-4zM10 5h4v5h-4z',
  LH: 'M2 14h20l-3 6H5zM3 10h18v4H3z',
  AO: 'M2 15h20l-3 5H5zM5 10h14v5H5zM9 7h3v3H9z',
  // missiles
  '△': 'M12 3l10 18H2zM11 9v6h2V9z',
  '▲': 'M12 2l4 6v10l3 4h-4l-3-3-3 3H5l3-4V8z',
  '◇': 'M12 2l10 10-10 10L2 12zM12 8l-4 4 4 4 4-4z',
  '◉': 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z',
  '◎': 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM11 10h2v4h-2z',
  '⊗': 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM7 8.500L8.500 7 12 10.500 15.500 7 17 8.500 13.500 12 17 15.500 15.500 17 12 13.500 8.500 17 7 15.500 10.500 12z',
  SR: 'M12 3a7 7 0 0 1 7 7c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 7-7zM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
};
/** The key for a glyph: exact, else its first symbol (the type letter after it is the subtype). */
const keyOf = (g: string) => (SHAPES[g] ? g : SHAPES[g[0]] ? g[0] : SHAPES[g.slice(0, 2)] ? g.slice(0, 2) : '');

export function UnitIcon({ glyph, size = 14 }: { glyph: string; size?: number }) {
  const k = keyOf(glyph);
  if (!k) return <span style={{ fontSize: size * 0.8 }} className="font-bold leading-none">{glyph}</span>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden><path d={SHAPES[k]} /></svg>;
}
