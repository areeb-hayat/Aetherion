/** Raw resources as small cut-paper pictures, one for each kind of ground wealth. */
import { resourceColor } from '@/config/resources';

const INK = '#231d18';
const rock = 'M3 19l2-8 6-5 7 3 3 7-2 3z';
const ore = <><path d={rock} /><path d="M5 11l6 3 7-5M11 14l1 5" /></>;
const bean = <><ellipse cx="9" cy="10" rx="5" ry="7" transform="rotate(-30 9 10)" /><path d="M7 5c3 3 2 7 4 10" /><ellipse cx="16" cy="15" rx="4" ry="6" transform="rotate(35 16 15)" /></>;
const ear = <><path d="M12 22V9" fill="none" /><path d="M12 2c2 1.5 2.5 4 0 6.500C9.500 6 10 3.500 12 2zM11.500 11C8.500 11 6.500 9.500 6 6.500c3-.3 5 1.200 5.500 4.500zM12.500 11c3 0 5-1.500 5.500-4.500-3-.3-5 1.200-5.500 4.500zM11.500 16C8.500 16 6.500 14.500 6 11.500c3-.3 5 1.200 5.500 4.500zM12.500 16c3 0 5-1.500 5.500-4.500-3-.3-5 1.200-5.500 4.500z" /></>;
const ART: Record<string, JSX.Element> = {
  oil: <><path d="M6 3h12l1.500 4v10L18 21H6l-1.500-4V7z" /><path d="M4.500 8h15M4.500 16h15" fill="none" /></>,
  gas: <path d="M12 2c5 5 7 8 7 12a7 7 0 0 1-14 0c0-3 1-5 3-6 0 2 1 3 2 3 0-4 0-6 2-9z" />,
  coal: <path d="M2 20l2-7 5-2 3 4v5zM12 20v-8l5-4 4 3 1 9z" />,
  uranium: <><circle cx="12" cy="12" r="10" /><path d="M12 12L8.500 6a7 7 0 0 1 7 0zM12 12h7a7 7 0 0 1-3.500 6zM12 12l-3.500 6A7 7 0 0 1 5 12z" fill={INK} stroke="none" /></>,
  wheat: ear, rice: ear,
  maize: <><path d="M12 2c4 2 5 9 3 16H9C7 11 8 4 12 2z" /><path d="M9 7h6M8.500 11h7M9 15h6M12 3v15" fill="none" /><path d="M5 12c0 6 3 9 7 10 4-1 7-4 7-10-3 2-4 5-7 6-3-1-4-4-7-6z" fill="#7a8f3c" /></>,
  livestock: <><path d="M7 6L3 3c-1 4 0 6 3 7M17 6l4-3c1 4 0 6-3 7" fill="#fff6dc" /><path d="M7 6h10l1 6-3 9H9l-3-9z" /><path d="M9 17h6" fill="none" /></>,
  fish: <><path d="M2 12c4-7 11-7 15-1l5-5v12l-5-5c-4 6-11 6-15-1z" /><circle cx="7" cy="11" r="1" fill={INK} /></>,
  timber: <><path d="M3 9h15v5H3zM6 15h15v5H6z" /><circle cx="18" cy="11.500" r="2.500" fill="#e8c99a" /><circle cx="6" cy="17.500" r="2.500" fill="#e8c99a" /></>,
  cotton: <><path d="M12 22v-7" fill="none" /><path d="M6 14a4 4 0 0 1 1-7 5 5 0 0 1 10 0 4 4 0 0 1 1 7z" /></>,
  coffee: bean, cocoa: bean,
  sugar: <path d="M6 22L8 3h3l-1 19zM13 22V6h3l1 16zM11 8l4-4M16 10l4-3" />,
  tea: <><path d="M4 20C3 10 9 4 21 3c-1 12-7 18-17 17z" /><path d="M4 20C9 14 13 10 17 7" fill="none" /></>,
  rubber: <><path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z" /><path d="M9 15c0 2 1 3 3 3.500" fill="none" /></>,
  gold: <path d="M7 6h10l2 6H5zM2 13h9l2 7H0.500zM13 13h9l1.500 7H11z" />,
  gems: <><path d="M7 3h10l5 6-10 13L2 9z" /><path d="M2 9h20M7 3l1.500 6L12 22l3.500-13L17 3" fill="none" /></>,
  rare_earths: <path d="M8 21L4 12l5-9 4 9zM13 21l2-12 5 4-2 8z" />,
  lithium: <path d="M8 21L4 12l5-9 4 9zM13 21l2-12 5 4-2 8z" />,
  cobalt: ore, titanium: ore, iron: ore, copper: ore, bauxite: ore, nickel: ore, zinc: ore, tin: ore, phosphate: ore,
};

/** The picture alone, in a 24×24 box, for use inside another drawing. */
export function RawArt({ res }: { res: string }) {
  return <g fill={resourceColor(res)} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">{ART[res] ?? ore}</g>;
}

export function RawIcon({ res, size = 18 }: { res: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0"><RawArt res={res} /></svg>;
}
