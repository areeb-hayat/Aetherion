/**
 * Calm Brutal cursor (docs/DESIGN.md): a flat square reticle, no glow, no lag.
 * A 6px ink pip marks the exact point; a 20px square outline (2px ink, with the
 * theme's panel colour as a keyline so it reads on any fill) follows it. Over a
 * hoverable province the square snaps to the action colour. Colours come from the theme variables, so day and night both work.
 */
import { useEffect, useRef } from 'react';
import { useUIStore } from '@/store/uiStore';

export function CustomCursor() {
  const ring = useRef<HTMLDivElement>(null);
  const pip = useRef<HTMLDivElement>(null);
  const hovering = useUIStore((s) => s.hoveredProvinceId !== null);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const t = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      if (ring.current) ring.current.style.transform = t;
      if (pip.current) pip.current.style.transform = t;
    };
    window.addEventListener('pointermove', move);
    return () => {
      window.removeEventListener('pointermove', move);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999]" aria-hidden>
      <div ref={ring} className="absolute left-0 top-0" style={{ transform: 'translate3d(-100px,-100px,0)' }}>
        <div
          className="-ml-[10px] -mt-[10px] h-5 w-5 transition-[transform,border-color] duration-[var(--th-dur)] ease-out"
          style={{
            border: `2px solid ${hovering ? 'var(--th-action)' : 'var(--th-ink)'}`,
            boxShadow: '0 0 0 1px var(--th-panel)',
            borderRadius: 'var(--th-radius)',
            transform: hovering ? 'scale(1.25)' : 'scale(1)',
          }}
        />
      </div>
      <div ref={pip} className="absolute left-0 top-0" style={{ transform: 'translate3d(-100px,-100px,0)' }}>
        <div
          className="-ml-[3px] -mt-[3px] h-[6px] w-[6px]"
          style={{ background: 'var(--th-ink)', boxShadow: '0 0 0 1px var(--th-panel)' }}
        />
      </div>
    </div>
  );
}
