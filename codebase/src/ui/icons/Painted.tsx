/** A painted icon (ui/icons/art), at 20, 24, 32 or 48: drawn twice, first as a thin edge in the colour that parts it from the ground, then plain. */
import { memo } from 'react';
import { ART, type PaintedName } from './art';

export type { PaintedName };
export const Painted = memo(function Painted({ name, size = 24, className = '', title }: { name: PaintedName; size?: 16 | 20 | 24 | 32 | 48; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={`shrink-0 ${className}`} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: `<g stroke="var(--th-icon-edge)" stroke-width="2" stroke-linejoin="round">${ART[name]}</g>${ART[name]}` }} />
  );
});
