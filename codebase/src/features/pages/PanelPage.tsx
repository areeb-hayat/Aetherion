/** The twelve panels as one full page over the dimmed map (docs/SPEC_DOMINATION.md 11.2): all of them down the left side, the open one with its tabs beside it, in as many columns as there is room for.
 *  It steps aside while a place is being picked on the map, and goes when something on the map is opened. */
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LENSES, LENS_ORDER, PANELS, panelOf, topicOf, viewPanels, type PanelId, type TopicId } from '@/config/hud';
import { motion as M } from '@/config/tokens';
import { openTopic } from '@/store/askOrder';
import { useHints } from '@/store/hints';
import { usePages } from '@/store/pages';
import { useUIStore } from '@/store/uiStore';
import { Painted } from '@/ui/icons/Painted';
import { useSheet } from '@/ui/sheet';
import { TopicBody } from '@/features/hud/Topics';
import '@/features/meeting/meeting.css';
import './pages.css';

/** Pages that lay out their own columns. */
const OWN: ReadonlySet<TopicId> = new Set(['army.weapons', 'nation.goal', 'nation.summary', 'army.strength', 'world.un', 'nation.policy', 'nation.government', 'nation.peoples', 'world.sanctions', 'nation.budget', 'trade', 'army.forces', 'army.nuclear', 'army.war', 'build.research']);
const close = () => useUIStore.getState().openTopic(null);

function Panel({ topic }: { topic: TopicId }) {
  const id = panelOf(topic), p = PANELS[id], hints = useHints(), body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [topic]);
  return (
    <section data-card-title={p.title} aria-label={p.title} className="paper page panel-page" data-testid="card">
      <button data-plain data-noorder type="button" className="meet-leave" aria-label="Close" title="Close (Esc)" onClick={close}>×</button>
      <nav className="panel-rail" aria-label="Every page">
        {LENS_ORDER.map((v) => (
          <div key={v}>
            <b>{v === 'overview' ? 'Home' : LENSES[v].label}</b>
            {viewPanels(v).map((x: PanelId) => <button key={x} data-plain data-noorder data-panel={x} aria-pressed={x === id} className={PANELS[x].topics.some((t) => hints.topics.has(t)) ? 'is-hint' : ''} onClick={() => openTopic(PANELS[x].topics[0])}><Painted name={PANELS[x].icon} size={24} />{PANELS[x].title}</button>)}
          </div>
        ))}
      </nav>
      <div className="panel-main">
        <header className="page-head"><h1>{p.title}</h1><p>{topicOf(topic).says}</p></header>
        {p.topics.length > 1 && <div role="tablist" className="panel-tabs">{p.topics.map((t) => <button key={t} role="tab" data-noorder data-plain data-topic={t} aria-selected={t === topic} title={hints.topics.get(t) ?? topicOf(t).says} onClick={() => openTopic(t)}>{topicOf(t).tab ?? topicOf(t).title}</button>)}</div>}
        <div ref={body} className="page-body hud-scroll"><div key={topic} data-topic-body={topic} className={`laid ${OWN.has(topic) ? '' : 'panel-cols'}`}><TopicBody id={topic} /></div></div>
      </div>
    </section>
  );
}

export function PanelPage() {
  const topic = useUIStore((s) => (s.pick ? null : s.topic)), over = usePages((s) => !!s.now), box = useRef<HTMLDivElement>(null);
  useSheet(topic !== null && !over, box, close);
  return (
    <AnimatePresence>
      {topic && (
        <motion.div ref={box} tabIndex={-1} data-hud data-testid="page-panel" className="meet pointer-events-auto fixed inset-0 z-[53]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={{ duration: M.duration.fast }}
          onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <Panel topic={topic} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
