/**
 * Cursor-following tooltip for the hovered province (TDD Ch.05.4). Shows the
 * province in cartographic serif with its nation (flag + colour swatch), plus
 * terrain and population at a glance — a miniature of the detail panel.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { motion as M, size } from '@/config/tokens';
import { Flag } from '@/ui/Flag';
import { compact } from '@/lib/format';
import { sortedDeposits, resourceColor } from '@/config/resources';

const pretty = (terrain: string) =>
  terrain.charAt(0) + terrain.slice(1).toLowerCase();

export function MapTooltip() {
  const hoveredId = useUIStore((s) => s.hoveredProvinceId);
  const pointer = useUIStore((s) => s.pointer);
  const province = useWorldStore((s) => (hoveredId ? s.provinces.get(hoveredId) : undefined));
  const nation = useWorldStore((s) => (province ? s.nations.get(province.nationId) : undefined));
  const deposits = province ? sortedDeposits(province) : [];
  // the map keeps its last hover when the pointer moves onto a panel
  const overPanel = !!province && !!document.elementFromPoint(pointer.x, pointer.y)?.closest('[data-hud]');

  // it steps to the other side of the pointer rather than off the screen, or over the small map and End turn
  const wide = 200, tall = 120, low = window.innerHeight - size.edge * 2 - size.mini.h - size.end, corner = window.innerWidth - size.edge * 2 - size.mini.w - size.button;
  const right = pointer.x + 18 + wide > window.innerWidth || (pointer.y + 18 + tall > low && pointer.x + 18 + wide > corner && pointer.x < corner), up = pointer.y + 18 + tall > window.innerHeight;
  const people = province?.data.population ?? 0;

  return (
    <AnimatePresence>
      {province && !overPanel && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: M.duration.fast, ease: M.ease.backOut }}
          style={{ left: pointer.x + (right ? -18 : 18), top: pointer.y + (up ? -18 : 18), x: right ? '-100%' : 0, translateY: up ? '-100%' : 0 }}
          className="pointer-events-none fixed z-30"
        >
          <div>
            <div className="min-w-[168px] rounded-th border border-th-hair bg-th-panel px-3 py-2 shadow-th-card">
              <div className=" text-th-row font-medium leading-tight text-th-ink">
                {province.name}
              </div>
              <div className="mt-1 flex items-center gap-2 text-th-micro text-th-muted">
                {nation?.flag ? (
                  <Flag iso2={nation.flag} className="h-2.5" />
                ) : (
                  <span className="h-2 w-2 rounded-th-chip" style={{ backgroundColor: nation?.color }} />
                )}
                <span className="">{nation?.name ?? 'Open sea'}</span>
              </div>
              {people > 0 && <div className="mt-2 flex items-center justify-between gap-4 border-t border-th-hair pt-2">
                <span className=" text-th-micro text-th-muted">
                  {pretty(province.data.terrain)}
                </span>
                <span className="text-th-micro tabular-nums text-th-info">
                  {compact(people)} people
                </span>
              </div>}
              {deposits.length > 0 && (
                <div className="mt-1 flex items-center gap-2">
                  {deposits.map(({ def }) => (
                    <span
                      key={def.id}
                      className="h-1.5 w-1.5 rounded-full ring-1 ring-th-hair"
                      style={{ backgroundColor: resourceColor(def.id) }}
                    />
                  ))}
                  <span className=" text-th-micro text-th-muted">
                    {deposits[0].def.name}
                    {deposits.length > 1 ? ` +${deposits.length - 1}` : ''}
                  </span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
