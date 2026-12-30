/** The name of a place, wherever it is written: a click shows it on the map (docs/SPEC_DOMINATION.md 14E). Nobody has to know where it is. */
import type { ReactNode } from 'react';
import { closePage } from '@/store/pages';
import { piecesOf } from '@/store/pings';
import { locate } from '@/store/nav';
import { useWorldStore } from '@/store/worldStore';

export const goPlace = (pid: number): void => { closePage(); locate(pid); };
export function Place({ pid, children, className = '' }: { pid: number; children?: ReactNode; className?: string }) {
  const name = useWorldStore((s) => s.provinces.get(pid)?.name); if (!name) return <>{children ?? 'at sea'}</>;
  return <button data-plain data-noorder type="button" className={`place-link ${className}`} title={`Show ${name} on the map`} onClick={(e) => { e.stopPropagation(); goPlace(pid); }}>{children ?? name}</button>;
}
/** A text in which every place it names can be clicked. */
export function Placed({ text }: { text: string }) { return <>{piecesOf(text).map((x, i) => (x.pid === undefined ? x.text : <Place key={i} pid={x.pid}>{x.text}</Place>))}</>; }
