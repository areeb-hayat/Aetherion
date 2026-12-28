import { memo } from 'react';
import { ART, type PaintedName } from './art';

export type { PaintedName };
/** The sign of what is being studied: the thing itself with a flask at its corner. */
export const studied = (name: PaintedName): string => (name === 'research' ? ART.research : `<mask id="cut-study"><rect width="32" height="32" fill="#fff"/><circle cx="24" cy="23" r="10.5" fill="#000"/></mask><g mask="url(#cut-study)"><g transform="scale(0.84)">${ART[name]}</g></g><g transform="translate(15.5 14) scale(0.56)">${ART.research}</g>`);
export const Studied = memo(function Studied({ name, size = 24, title }: { name: PaintedName; size?: 16 | 20 | 24 | 32 | 48; title?: string }) {
  return <svg viewBox="0 0 32 32" width={size} height={size} className="shrink-0" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} dangerouslySetInnerHTML={{ __html: studied(name) }} />;
});
/** A sign of the interface (ui/icons/art) at 16, 20, 24, 32 or 48: a solid shape in the ink of the words beside it. */
export const Painted = memo(function Painted({ name, size = 24, className = '', title }: { name: PaintedName; size?: 16 | 20 | 24 | 32 | 48; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={`shrink-0 ${className}`} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: ART[name] }} />
  );
});
