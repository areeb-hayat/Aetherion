/**
 * Cursor-following tooltip for the hovered province (TDD Ch.05.4). Shows the
 * province in cartographic serif with its nation (flag + colour swatch), plus
 * terrain and population at a glance — a miniature of the detail panel.
 */
import { DRAWINGS } from '@/config/mapArt';
import { mapControl } from '@/map/mapControl';
import { zoneName } from '@/sim/zones';
import { zonePeople } from '@/store/census';
import { peopleOf } from '@/store/provinceLife';
import { AnimatePresence, motion } from 'framer-motion';
import { useUIStore } from '@/store/uiStore';
import { heldWords } from '@/store/heldWords';
import { zoneAtScreen } from '@/store/askNuke';
import { useWorldStore } from '@/store/worldStore';
import { motion as M, size } from '@/config/tokens';
import { OrderHint } from '@/features/map/OrderHint';
import { Flag } from '@/ui/Flag';
import { wonderIn } from '@/config/landmarks';
import { landmarksSeen } from '@/features/living/world/stands';
import { compact } from '@/lib/format';
import { getOverlay, wordsAt } from '@/config/overlays';
import { sortedDeposits, resourceColor } from '@/config/resources';

const pretty = (terrain: string) =>
  terrain.charAt(0) + terrain.slice(1).toLowerCase();

export function MapTooltip() {
  const hoveredId = useUIStore((s) => s.hoveredProvinceId);
  const pointer = useUIStore((s) => s.pointer);
  const province = useWorldStore((s) => (hoveredId ? s.provinces.get(hoveredId) : undefined));
  const nation = useWorldStore((s) => (province ? s.nations.get(province.nationId) : undefined));
  const deposits = province ? sortedDeposits(province) : [];
  const known = province ? [...landmarksSeen(province.id).map((l) => l.name), ...(wonderIn(province.id) ? [wonderIn(province.id)!.name] : [])] : [];
  // the map keeps its last hover when the pointer moves onto a panel
  const overPanel = !!province && !!document.elementFromPoint(pointer.x, pointer.y)?.closest('[data-hud]');

  // it steps to the other side of the pointer rather than off the screen or over the table
  const wide = 200, tall = 150, right = pointer.x + 18 + wide > window.innerWidth, up = pointer.y + 18 + tall > window.innerHeight - size.bar;
  const zone = province && mapControl.altitude() < DRAWINGS.zones ? zoneAtScreen(province.id, pointer.x, pointer.y) : undefined, town = zone && zoneName(zone), people = zone ? zonePeople(zone.id) : province ? peopleOf(province.id) : 0, taken = province ? heldWords(province.id, zoneAtScreen(province.id, pointer.x, pointer.y)?.id) : null;

  const view = getOverlay(useUIStore((s) => s.activeOverlay)), says = province && view.id !== 'sovereignty' ? wordsAt(view, province, zone?.id) : null;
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
            <OrderHint pid={province.id} />
            <div className="min-w-[168px] border border-th-hair bg-th-panel px-3 py-2 shadow-th-card">
              <div className=" text-th-row font-medium leading-tight text-th-ink">
                {town && town !== province.name ? `${town}, ${province.name}` : province.name}
              </div>
              <div className="mt-1 flex items-center gap-2 text-th-micro text-th-muted">
                {nation?.flag ? (
                  <Flag iso2={nation.flag} className="h-2.5" />
                ) : (
                  <span className="h-2 w-2" style={{ backgroundColor: nation?.color }} />
                )}
                <span className="">{nation?.name ?? 'Open sea'}</span>
              </div>
              {taken && <div className={`mt-1 max-w-[220px] text-th-label font-semibold ${taken.lost ? 'text-th-war' : 'text-th-ink'}`} data-testid="held-words">{taken.text}</div>}
              {says && <div className="mt-1 max-w-[220px] text-th-label font-semibold text-th-ink" data-testid="view-words">{view.label}: {says}</div>}
              {people > 0 && <div className="mt-2 flex items-center justify-between gap-4 border-t border-th-hair pt-2">
                <span className=" text-th-micro text-th-muted">
                  {pretty(province.data.terrain)}
                </span>
                <span className="text-th-micro tabular-nums text-th-info">
                  {compact(Math.round(people))} {zone ? 'live here' : 'people'}
                </span>
              </div>}
              {known.length > 0 && <div className="mt-1 max-w-[220px] text-th-micro font-semibold text-th-ink">{known.join(', ')}</div>}
              {deposits.length > 0 && (
                <div className="mt-1 flex items-center gap-2">
                  {deposits.map(({ def }) => (
                    <span
                      key={def.id}
                      className="h-1.5 w-1.5 ring-1 ring-th-hair"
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
