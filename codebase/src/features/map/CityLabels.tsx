/**
 * City name labels — a translucent DOM overlay above the canvas. The renderer
 * projects in-view cities by settlement class (capital / major / town, the same
 * ladder that colours their provinces) and pushes them to labelStore; this
 * paints them as flat Calm Brutal chips. Labels that fall under a
 * HUD panel (anything marked [data-hud]) are dropped so text never shows
 * through the menus.
 */
import type { CSSProperties } from 'react';
import { useLayers } from './layers';
import { declutter, townAlpha } from '@/store/lod';
import { mapControl } from '@/map/mapControl';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useLabelStore, type CityLabel } from '@/store/labelStore';
import { font, z } from '@/config/tokens';

/** Calm Brutal map labels: solid chips (no serif, no glow, no halo). Capital =
 *  yellow action chip, city = panel chip with ink outline, town = quiet small chip. */
const STYLE: Record<CityLabel['cls'], { size: number; weight: number; spacing: string; caps: boolean; bg: string; fg: string; border: string; shadow: string; pad: string }> = {
  1: { size: 11, weight: 800, spacing: '0.08em', caps: true, bg: 'var(--th-action)', fg: 'var(--th-on-action)', border: '2px solid var(--th-ink)', shadow: '2px 2px 0 var(--th-ink)', pad: '1px 6px' },
  2: { size: 10, weight: 700, spacing: '0.03em', caps: false, bg: 'var(--th-panel)', fg: 'var(--th-ink)', border: '1.5px solid var(--th-ink)', shadow: '1.5px 1.5px 0 var(--th-ink)', pad: '0 5px' },
  3: { size: 10, weight: 600, spacing: '0.02em', caps: false, bg: 'var(--th-panel)', fg: 'var(--th-ink)', border: '1px solid var(--th-hair)', shadow: 'none', pad: '0 4px' },
};

function hudRects(): DOMRect[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
}
// A label is centered on its anchor, so test its full text extent (not just the
// anchor) against each panel — that way wide names never bleed over a menu.
const overlaps = (l: CityLabel, r: DOMRect) => {
  const halfW = (l.name.length * STYLE[l.cls].size * 0.62) / 2 + 12;
  return l.x + halfW >= r.left - 2 && l.x - halfW <= r.right + 2 && l.y >= r.top - 16 && l.y <= r.bottom + 4;
};

export function CityLabels() {
  const all = useLabelStore((s) => s.labels);
  const shown = useLayers((s) => s.names);
  const labels = shown ? all : [];
  if (!labels.length) return null;

  const panels = hudRects();
  const alt = mapControl.altitude();
  const picked = useUnitMarkerStore.getState().markers.find((m) => !!useUnitMarkerStore.getState().selectedUnit && m.unitIds.includes(useUnitMarkerStore.getState().selectedUnit!));
  const keep = labels.filter((l) => !panels.some((r) => overlaps(l, r)) && (l.cls !== 3 || townAlpha(alt) > 0));
  // capital > city > town; a name never sits on another or on the picked unit
  const boxes = keep.map((l) => ({ l, x: l.x, y: l.y - 8, w: l.name.length * STYLE[l.cls].size * 0.62 + 12, h: STYLE[l.cls].size + 6, priority: l.cls }));
  const visible = declutter(boxes, picked ? [{ x: picked.x, y: picked.y, w: 60, h: 40 }] : []).map((b) => b.l);

  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapLabels }}>
      {visible.map((l) => {
        const s = STYLE[l.cls];
        const style: CSSProperties = {
          left: l.x,
          top: l.y,
          transform: 'translate(-50%, -140%)',
          fontFamily: font.sans,
          fontSize: s.size,
          fontWeight: s.weight,
          letterSpacing: s.spacing,
          textTransform: s.caps ? 'uppercase' : 'none',
          color: s.fg,
          background: s.bg,
          border: s.border,
          boxShadow: s.shadow,
          padding: s.pad,
          borderRadius: 2,
          lineHeight: 1.35,
          opacity: l.alpha * (l.cls === 3 ? townAlpha(alt) : 1),
          whiteSpace: 'nowrap',
        };
        return (
          <span key={l.id} className="absolute" style={style}>
            {l.name}
          </span>
        );
      })}
    </div>
  );
}
