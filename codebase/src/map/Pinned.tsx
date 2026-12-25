/** Pieces of the page that stay on their place on the map (map/pins), and the sheet they lie on. */
import { useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode, type WheelEvent } from 'react';
import { pin, repin, sheet, unpin, type Pin } from './pins';

/** The wheel over something that lies on the map is meant for the map. */
export const overMap = (e: WheelEvent) => { if (!(e.target as HTMLElement).closest('.hud-scroll')) document.querySelector('canvas[data-map]')?.dispatchEvent(new globalThis.WheelEvent('wheel', { deltaY: e.deltaY, deltaMode: e.deltaMode, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey, cancelable: true })); };

/** The sheet that things on the map lie on: slid as one while the map moves. Its children are `Pinned`. */
export function MapSheet({ children, className = '', style, ...rest }: { children?: ReactNode; className?: string; style?: CSSProperties } & HTMLAttributes<HTMLDivElement>) {
  const el = useRef<HTMLDivElement>(null), off = useRef<(() => void) | null>(null);
  const ref = (n: HTMLDivElement | null) => { if (n && n !== el.current) { off.current?.(); off.current = sheet(n); } if (!n) { off.current?.(); off.current = null; } (el as { current: HTMLDivElement | null }).current = n; };
  const keep = useRef(ref);
  return <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} style={style} {...rest} onWheel={overMap}><div ref={keep.current} className="absolute inset-0" style={{ willChange: 'transform' }}>{children}</div></div>;
}

export function Pinned({ at, tail = '', dx = 0, dy = 0, style, className = '', children, ...rest }: { at: readonly [number, number] | readonly number[]; tail?: string; dx?: number; dy?: number; style?: CSSProperties; className?: string; children?: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const el = useRef<HTMLDivElement>(null), mine = useRef<Pin | null>(null);
  useLayoutEffect(() => { if (mine.current) repin(mine.current, at, tail, dx, dy); else if (el.current) mine.current = pin(el.current, at, tail, dx, dy); }, [at, tail, dx, dy]);
  useLayoutEffect(() => () => { unpin(mine.current); mine.current = null; }, []);
  return <div ref={el} className={`absolute left-0 top-0 ${className}`} style={style} {...rest}>{children}</div>;
}
