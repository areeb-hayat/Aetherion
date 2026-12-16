import type { ReactNode } from 'react';
import { useSimStore } from '@/store/simStore';

/** The sim views are plain functions: re-render once a game day. */
export const useDay = () => useSimStore((s) => Math.floor(s.gameHours / 24));

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-3 flex flex-col gap-2 last:mb-0">
      <h3 className="border-b border-th-hair text-th-label font-bold uppercase tracking-widest text-th-muted">{title}</h3>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-th-row text-th-muted">{children}</p>;
}
