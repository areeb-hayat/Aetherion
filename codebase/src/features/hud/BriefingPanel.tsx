/**
 * THE BRIEFING — the standing report, in full (toggle: B).
 *
 * The event log is a wire: change, one line at a time, newest first. This is
 * the paper that lands on the desk once a month and says where things actually
 * stand — your economy, your wars, your provinces, and the world's. Composed
 * in `sim/briefing`; this only lays it out, and pages back through the last two
 * years of them so a player can see how a situation developed rather than only
 * where it ended up.
 *
 * Sections are ordered by proximity, not by importance: what is happening TO
 * YOU first, what is happening AROUND you last. A reader who stops halfway has
 * still read the part they can act on.
 */
import { useEffect } from 'react';
import { tc } from '@/config/tokens';
import { briefingMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { Button } from '@/ui/kit';
import { useBriefingStore } from '@/store/briefingStore';
import type { Severity } from '@/types';
import type { BriefingSection } from '@/sim/briefing';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};

/** Nearest first: your books, your wars, your provinces, then the world. */
const ORDER: BriefingSection[] = ['NATION', 'WARS', 'HOME', 'WORLD'];
const TITLE: Record<BriefingSection, string> = {
  NATION: 'The Nation',
  WARS: 'The War',
  HOME: 'At Home',
  WORLD: 'The World',
};

export function BriefingPanel() {
  const history = useBriefingStore((s) => s.history);
  const viewing = useBriefingStore((s) => s.viewing);
  const view = useBriefingStore((s) => s.view);
  const markSeen = useBriefingStore((s) => s.markSeen);
  const b = history[viewing];

  // Opening the panel clears the unread count — and so does a briefing landing
  // while it is already open, which is why this watches the history too.
  useEffect(() => {
    markSeen();
  }, [history.length, markSeen]);

  return (
    <div className="p-2.5">
{history.length > 1 && (
                <div className="flex items-center gap-1 font-mono text-th-micro text-th-muted">
                  <button
                    onClick={() => view(viewing + 1)}
                    disabled={viewing >= history.length - 1}
                    title="The briefing before this one"
                    className="px-1 transition-colors hover:text-th-ink disabled:opacity-25"
                  >
                    ‹
                  </button>
                  <span className="tabular-nums">
                    {viewing + 1}/{history.length}
                  </span>
                  <button
                    onClick={() => view(viewing - 1)}
                    disabled={viewing <= 0}
                    title="The briefing after this one"
                    className="px-1 transition-colors hover:text-th-ink disabled:opacity-25"
                  >
                    ›
                  </button>
                </div>
              )}
          {!b ? (
            <p className="py-1 font-serif text-th-micro italic text-th-muted">
              The first briefing comes after a month. Until then, the chronicle has everything.
            </p>
          ) : (
            <div className=" ">
              <div className="flex items-baseline justify-between pb-1.5">
                <span className="font-mono text-th-micro text-th-muted">
                  How things stand
                </span>
                <span className="flex items-center gap-2 font-mono text-th-micro tabular-nums text-th-muted">
                  {b.date}
                  <Button className="!py-0 !text-th-label" onClick={() => usePaperStore.getState().open(briefingMessage(b))}>Hear it</Button>
                </span>
              </div>

              {b.lines.length === 0 ? (
                <p className="py-1 font-serif text-th-micro italic leading-relaxed text-th-muted">
                  Nothing to report. The economy is steady and the borders are quiet.
                </p>
              ) : (
                ORDER.map((section) => {
                  const rows = b.lines.filter((l) => l.section === section);
                  if (rows.length === 0) return null;
                  return (
                    <div key={section} className="pt-1.5">
                      <div className="font-mono text-th-micro text-th-ink">
                        {TITLE[section]}
                      </div>
                      {rows.map((l, i) => (
                        <div
                          key={i}
                          className="mt-1 border-l-2 py-0.5 pl-2"
                          style={{ borderLeftColor: severityColor[l.severity] }}
                        >
                          <span className="font-sans text-th-micro leading-snug text-th-ink">
                            {l.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })
              )}
            </div>
          )}
    </div>
  );
}
