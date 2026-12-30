/** Solid action pictograms for the command ring, the right-click menu and the bars: 24 grid, filled, square ends, one weight. */
import type { SVGProps } from 'react';

const PATHS = {
  move: 'M3 10h11V5l7 7-7 7v-5H3z',
  attack: 'M4 3l7 7-1.5 1.5L7 9l-2 2 2 2-2 2-2-2L2 14l2-2L3 11zM20 3l1 8-2 2-2-2-5 5 2 2-2 3-3-3-3 3-1-3 3-1 1-3 2 1 5-5-2-2 2-2z',
  strike: 'M12 2l3 7h6l-4 4 2 8-7-4-7 4 2-8-4-4h6z',
  posture: 'M12 2l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10V5z',
  port: 'M11 2h2v3h4v2h-4v3h4v2h-4v6.9c3-.5 5-2.600 5.500-5.900H19l-3 4-1 .5L13 21h-2l-2-3.500-1-.5-3-4h1.500C6 14.500 8 16.400 11 16.900V12H7v-2h4V7H7V5h4z',
  mines: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.200 3.800l2.100 2.100-1.400 1.400-2.100-2.100zM19.100 16.700l2.100 2.100-1.400 1.400-2.100-2.100z',
  patrol: 'M12 4a8 8 0 0 1 8 8h3l-4 5-4-5h3a6 6 0 1 0-6 6v2a8 8 0 0 1 0-16z',
  escort: 'M3 4l9 8-9 8zM12 4l9 8-9 8z',
  base: 'M12 3l10 9h-3v9h-5v-6h-4v6H5v-9H2z',
  carrier: 'M2 14h20l-3 5H5zM6 6h8l2 4h-3v2H6z',
  aim: 'M11 1h2v4.100A7 7 0 0 1 18.900 11H23v2h-4.100A7 7 0 0 1 13 18.900V23h-2v-4.100A7 7 0 0 1 5.100 13H1v-2h4.100A7 7 0 0 1 11 5.100zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  halt: 'M5 5h14v14H5z',
  pillage: 'M13 2c1 4 6 6 6 12a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 2 2 2 1-2 1-5 3-7zM12 13c-1 2-3 2-3 5a3 3 0 0 0 6 0c0-2-2-3-3-5z',
  cancel: 'M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z',
  talk: 'M3 4h18v13h-8l-5 4v-4H3z',
  trade: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM11 6v1.200c-1.800.3-3 1.400-3 2.900 0 1.800 1.500 2.500 3.400 3 1.200.3 1.600.6 1.600 1 0 .5-.6.900-1.500.9-1 0-1.600-.4-1.700-1.100H7.800c.1 1.400 1.100 2.400 3.200 2.700V19h2v-1.300c1.900-.3 3.100-1.400 3.100-2.900 0-1.800-1.400-2.500-3.300-3-1.300-.3-1.700-.6-1.700-1s.5-.8 1.400-.8c.9 0 1.400.4 1.500 1H16c-.1-1.200-1.100-2.200-3-2.500V6z',
  ally: 'M2 9l5-3 5 2 5-2 5 3-3 8-5 2-2-1-2 1-5-2zM12 8l-4 3 4 4 4-4z',
  threaten: 'M12 2l11 19H1zM11 9v6h2V9zM11 17v2h2v-2z',
  war: 'M3 20L14 9l-2-2 2-3 6 6-3 2-2-2L5 21zM21 20L10 9l2-2-2-3-6 6 3 2 2-2 9 12z',
  close: 'M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z',
} as const;
export type ActionIcon = keyof typeof PATHS;

export function ActionGlyph({ name, size = 22, ...rest }: { name: ActionIcon; size?: number } & SVGProps<SVGSVGElement>) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...rest}><path d={PATHS[name]} fillRule="evenodd" /></svg>;
}
