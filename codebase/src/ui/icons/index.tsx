/** One icon family: 24px grid, 2px stroke, square caps, mitred joins (docs/UI_SIMPLIFY.md "Icons"). */
import type { SVGProps } from 'react';

const PATHS = {
  nation: 'M5 21V3M5 4h14l-3 5 3 5H5',
  army: 'M12 3 20 6v6l-8 9-8-9V6z M8 11l4 3 4-3',
  build: 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6',
  wrench: 'M16 4a5 5 0 0 0-6 7l-6 6v3h3l6-6a5 5 0 0 0 7-6l-3 3-3-1-1-3z',
  world: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  people: 'M9 4h4v5H9zM5 20v-5l3-3h6l3 3v5M17 5h3v4h-3M19 13l2 2v5',
  history: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
  inbox: 'M3 13 6 4h12l3 9v7H3zM3 13h5l2 3h4l2-3h5',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  oil: 'M12 3l6 9v4l-3 5H9l-3-5v-4z',
  power: 'M13 3 5 14h6l-1 7 8-11h-6z',
  food: 'M12 21V8M12 8 8 4M12 8l4-4M12 13 7 9M12 13l5-4M12 18l-5-4M12 18l5-4',
  metal: 'M7 9h10l4 9H3zM9 9l1-4h4l1 4',
  rare: 'M7 4h10l4 6-9 11-9-11zM3 10h18',
  ammo: 'M6 21V11c0-4 1-6 2.500-8C10 5 11 7 11 11v10zM13 21V11c0-4 1-6 2.500-8C17 5 18 7 18 11v10zM6 17h5M13 17h5',
  uranium: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 7 6 3M15 7l3-4M9 17l-3 4M15 17l3 4M7 12H3M17 12h4',
  plane: 'M21 12l-2-1h-5l-4-8H8l2 8H6L4 8H3l1 4-1 4h1l2-3h4l-2 8h2l4-8h5z',
  anchor: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 7v14M5 13c0 5 3 8 7 8s7-3 7-8M8 10h8M3 14l2-1 2 2M17 15l2-2 2 1',
  money: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9v.5M18 14.5v.5',
  stability: 'M12 3v18M5 7h14M5 7l-2 7h4zM19 7l-2 7h4zM8 21h8',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  frame: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'M5 9l7 7 7-7',
  right: 'M9 5l7 7-7 7',
  menu: 'M4 6h16M4 12h16M4 18h16',
  flag: 'M5 21V4h13l-3 4 3 4H5',
  edit: 'M4 20l4-1L20 7l-3-3L5 16z',
  repeat: 'M4 9h13l-3-4M20 15H7l3 4',
  intel: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  nuclear: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v7M4.2 16.5l6-3.5M19.8 16.5l-6-3.5M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5',
  undo: 'M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3',
  alert: 'M12 3 2 20h20zM12 9v5M12 17v.5',
  check: 'M4 12l6 6L20 6',
  lock: 'M6 11h12v10H6zM8 11V7h8v4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7v.5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 5v14l11-7z',
  fast: 'M3 5v14l9-7zM12 5v14l9-7z',
  fastest: 'M2 6v12l6-6zM9 6v12l6-6zM16 6v12l6-6z',
  town: 'M3 21V10l5-4 5 4v11M13 21V5h8v16M3 21h18M17 9v1M17 14v1',
  factory: 'M3 21V9l6 4V9l6 4V4h5v17z',
  civic: 'M3 9l9-6 9 6zM5 11v8M10 11v8M14 11v8M19 11v8M3 21h18',
  shield: 'M12 3 20 6v6l-8 9-8-9V6z',
  road: 'M8 3 4 21M16 3l4 18M12 4v3M12 11v3M12 18v3',
  research: 'M9 3h6M10 3v6l-6 12h16l-6-12V3M7 15h10',
  war: 'M4 4l11 11M20 4 9 15M13 17l4 4 3-3-4-4M11 17l-4 4-3-3 4-4',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" strokeLinejoin="miter" aria-hidden {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}
