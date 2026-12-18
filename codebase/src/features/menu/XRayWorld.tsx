/** Home-page backdrop: the world's national borders as a thin "x-ray" line drawing in
 *  the ink colour,. Drawn once to a canvas (Equal-Earth XY from the
 *  map data), redrawn on theme change. No globe, no hexes. */
import { useEffect, useRef } from 'react';
import { loadFlatMap } from '@/map/data/mapLoader';
import { useSettingsStore } from '@/store/settingsStore';

const HW = 2.70629, HH = 1.31736;

export function XRayWorld() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useSettingsStore((s) => s.theme);

  useEffect(() => {
    let dead = false;
    loadFlatMap().then((d) => {
      const cv = ref.current;
      if (dead || !cv) return;
      const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = w * dpr; cv.height = h * dpr;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      const s = Math.min(w / (2 * HW), h / (2 * HH)) * 1.15; // slightly oversized: bleeds off the page
      const ox = w / 2, oy = h / 2;
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--th-ink').trim() || '#ececec';
      ctx.strokeStyle = ink; ctx.lineWidth = theme === 'day' ? 1.2 : 0.8; ctx.globalAlpha = 0.9;
      const a = d.bordersIntl;
      ctx.beginPath();
      for (let i = 0; i + 3 < a.length; i += 4) {
        ctx.moveTo(ox + a[i] * s, oy - a[i + 1] * s);
        ctx.lineTo(ox + a[i + 2] * s, oy - a[i + 3] * s);
      }
      ctx.stroke();
    }).catch(() => {});
    return () => { dead = true; };
  }, [theme]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: theme === 'day' ? 0.3 : 0.1 }}>
      <canvas ref={ref} className="h-full w-full" />
    </div>
  );
}
