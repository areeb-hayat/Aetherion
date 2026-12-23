/** The research tree: what we know, what is being studied, what can start. */
import { yearsWord } from '@/lib/turnText';
import { useState } from 'react';
import { Button, Chip, Meter } from '@/ui/kit';
import { useResearchStore, techTree, startResearch, type TechView } from '@/store/research';
import { BUILDINGS } from '@/config/buildings';
import { researchRate } from '@/store/research';
import { Section, useDay } from './common';

const ORDER: TechView['state'][] = ['researching', 'available', 'locked', 'known'];
const TITLE: Record<TechView['state'], string> = { researching: 'Studying now', available: 'Can start', locked: 'Not yet', known: 'Known' };
/** building codes become names; unit codes have no name until those units exist */
const opens = (codes: readonly string[]) => codes.map((c) => Object.values(BUILDINGS).find((b) => b.code === c)?.name).filter(Boolean).join(', ');

export function ResearchTab({ nation }: { nation: string }) {
  useDay();
  useResearchStore((s) => s.current);
  const [error, setError] = useState('');
  const tree = techTree(nation);

  return (
    <>
      <p className="mb-2 text-th-label text-th-muted">Our laboratories work at {Math.round(researchRate(nation))} points a year. Universities add more.</p>
      {error && <p role="status" className="mb-2 text-th-row font-semibold">{error}</p>}
      {ORDER.map((state) => {
        const list = tree.filter((t) => t.state === state);
        if (list.length === 0) return null;
        return (
          <Section key={state} title={TITLE[state]}>
            {list.map((t) => (
              <article key={t.id} className="border border-th-line bg-th-panel p-2">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-th-row font-semibold">{t.name}</h4>
                  {t.years !== undefined && <Chip tone="info">{yearsWord(t.years)}</Chip>}
                </div>
                <p className="text-th-label">{t.says}</p>
                {opens(t.unlocks) && <p className="text-th-label text-th-muted">Opens: {opens(t.unlocks)}</p>}
                {t.why && <p className="text-th-label text-th-muted">{t.why}</p>}
                {state === 'researching' && <Meter value={t.progress} />}
                {state === 'available' && (
                  <Button className="mt-1" onClick={() => { const r = startResearch(t.id, nation); setError(r.ok ? '' : r.reason ?? ''); }}>Study this</Button>
                )}
              </article>
            ))}
          </Section>
        );
      })}
    </>
  );
}
