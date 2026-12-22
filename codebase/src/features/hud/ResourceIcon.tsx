/** The six resources as small cut-paper pictures: filled, one colour each, ink edge, readable at 16px. */
import type { StockId } from '@/config/stockpiles';

const INK = 'var(--th-ink)';
const ART: Record<StockId, JSX.Element> = {
  // a barrel with a drop on it
  OIL: <><path d="M5 3h14l1.5 4v10L19 21H5l-1.5-4V7z" fill="#55525c" /><path d="M3.5 8h17M3.5 16h17" /><path d="M12 8.5c2 2.4 3 3.9 3 5.2a3 3 0 0 1-6 0c0-1.3 1-2.8 3-5.2z" fill="#f2b705" /></>,
  // a flame over two lumps of coal
  POWER: <><path d="M12 2c4 3.5 5.5 6 5.5 8.8a5.5 5.5 0 0 1-11 0C6.5 9 7.3 7.600 8.600 6.500c.2 1.700 1 2.700 2 3.100C10.200 6.500 10.700 4 12 2z" fill="#e8743b" /><path d="M2.5 21l2-5 4.500-1 2.500 2.500v3.500zM12.5 21v-4l3.500-2.500 4 1.500 1.500 5z" fill="#3d3a40" /></>,
  // an ear of wheat
  FOOD: <><path d="M12 22V9" /><path d="M12 2c2 1.500 2.500 4 0 6.500C9.500 6 10 3.500 12 2zM11.500 11C8.500 11 6.500 9.500 6 6.500c3-.3 5 1.200 5.500 4.500zM12.500 11c3 0 5-1.500 5.500-4.500-3-.3-5 1.200-5.500 4.500zM11.500 16C8.500 16 6.500 14.500 6 11.500c3-.3 5 1.200 5.500 4.500zM12.500 16c3 0 5-1.500 5.500-4.500-3-.3-5 1.200-5.500 4.500z" fill="#e6b52c" /></>,
  // three stacked ingots
  METAL: <><path d="M7.500 5h9l2 6h-13zM2.500 13h8.500l1.500 7H1zM13 13h8.500l1.5 7H11.500z" fill="#8fa3b4" /><path d="M9 7h6M4 15h5M15 15h5" stroke="#eef3f6" /></>,
  // a cut stone
  RARE: <><path d="M7 3h10l5 6-10 13L2 9z" fill="#4fae9f" /><path d="M2 9h20M7 3l1.500 6L12 22l3.500-13L17 3M8.500 9L12 3l3.500 6" /></>,
  // three cartridges
  AMMO: <><path d="M3 11c0-4 1.5-6 3-8 1.5 2 3 4 3 8zM9 11c0-4 1.5-6 3-8 1.5 2 3 4 3 8zM15 11c0-4 1.5-6 3-8 1.5 2 3 4 3 8z" fill="#c96f3b" /><path d="M3 11h6v10H3zM9 11h6v10H9zM15 11h6v10h-6z" fill="#f2b705" /><path d="M3 18h18" /></>,
  // a girder
  STEEL: <><path d="M3 4h18v4h-7v8h7v4H3v-4h7V8H3z" fill="#6f8296" /><path d="M5 6h14" stroke="#dfe7ee" /></>,
  // a rolled sheet
  ALLOY: <><path d="M4 8a4 4 0 0 1 8 0v9H20v4H4z" fill="#c9d3da" /><circle cx="8" cy="8" r="1.6" fill="#8fa3b4" /></>,
  // a chip on its legs
  CHIPS: <><path d="M8 2v4M12 2v4M16 2v4M8 18v4M12 18v4M16 18v4M2 8h4M2 12h4M2 16h4M18 8h4M18 12h4M18 16h4" /><path d="M6 6h12v12H6z" fill="#3f8f6b" /><path d="M10 10h4v4h-4z" fill="#f2c80f" /></>,
  // a stick with a lit fuse
  BLAST: <><path d="M4 10h11v11H4z" fill="#c0453a" /><path d="M4 14h11M9.500 10V7c0-3 6-1 7-4" /><path d="M17 2l1 2 2-.5-1 2 1.500 1.500-2.300.200L17 9l-.7-2z" fill="#f2b705" /></>,
  // the radiation sign
  URANIUM: <><circle cx="12" cy="12" r="10" fill="#f2c80f" /><path d="M12 12L8.500 6a7 7 0 0 1 7 0zM12 12h7a7 7 0 0 1-3.500 6zM12 12l-3.500 6A7 7 0 0 1 5 12z" fill={INK} stroke="none" /><circle cx="12" cy="12" r="2" fill="#f2c80f" /></>,
};

export function ResourceIcon({ id, size = 18 }: { id: StockId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden className="shrink-0">
      {ART[id]}
    </svg>
  );
}
