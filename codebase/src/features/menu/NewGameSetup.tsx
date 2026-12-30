/**
 * New game (docs/SPEC_REALISM.md 16): pick a country on the globe or from the six we recommend, read its card, start. How hard it is comes from the country alone. The middle of the screen stays
 * a live globe: hovering lights a country, a click picks it.
 */
import { RECOMMENDED, START_BARS, type StartBarId } from '@/config/start';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { aimSays, aimsFor } from '@/store/aims';
import { AIM_ICON } from '@/config/aims';
import { useSessionStore } from '@/store/sessionStore';
import { useWorldStore } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';
import { startCard } from '@/store/startCard';
import { HARDNESS, type Hardness } from '@/store/hardness';
import { startCampaign } from '@/features/menu/startCampaign';
import { isDependency, hasNoGovernment, sovereignOf } from '@/sim/sovereignty';
import { Flag } from '@/ui/Flag';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { Button, Toggle } from '@/ui/kit';
import { money, compact } from '@/lib/format';

const pickNation = (id: string) => useSessionStore.getState().setSetupNation(id);

function Search() {
  const nations = useWorldStore((s) => s.nations), [q, setQ] = useState('');
  const list = useMemo(() => [...nations.values()].filter((n) => !hasNoGovernment(n.id)).sort((a, b) => a.name.localeCompare(b.name)), [nations]);
  const t = q.trim().toLowerCase(), hits = !t ? [] : list.filter((n) => n.name.toLowerCase().includes(t) || n.id.toLowerCase() === t).sort((a, b) => Number(isDependency(a.id)) - Number(isDependency(b.id)) || Number(b.name.toLowerCase().startsWith(t)) - Number(a.name.toLowerCase().startsWith(t))).slice(0, 7);
  const take = (id: string) => { pickNation(id); setQ(''); };
  return (
    <div className="relative">
      <input data-testid="find-country" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && hits[0]) take(hits[0].id); }} placeholder="Any other country" aria-label="Find a country"
        className="h-10 w-full border border-th-hair bg-th-header px-3 text-th-row text-th-ink outline-none placeholder:text-th-muted focus:border-th-action" />
      {hits.length > 0 && (
        <div className="absolute inset-x-0 bottom-full z-10 mb-1 border border-th-hair bg-th-panel p-1 shadow-th-card">
          {hits.map((n) => (
            <button key={n.id} onClick={() => take(n.id)} className="flex h-9 w-full items-center gap-3 bg-transparent px-2 text-left hover:bg-th-header">
              <Flag iso2={n.flag} className="h-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-th-row">{n.name}</span>
              {isDependency(n.id) && <span className="shrink-0 text-th-label text-th-muted">under {nations.get(sovereignOf(n.id))?.name}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Recommended({ picked }: { picked: string | null }) {
  const nations = useWorldStore((s) => s.nations);
  return (
    <div data-testid="recommended" className="pointer-events-auto w-80 border-th border-th-line bg-th-panel p-3 text-th-ink shadow-th-card">
      <h2 className="px-2 pb-2 text-th-title font-semibold">Good first countries</h2>
      {RECOMMENDED.map(({ id, says }) => {
        const n = nations.get(id), c = startCard(id); if (!n || !c) return null;
        return (
          <button key={id} data-nation={id} aria-pressed={picked === id} onClick={() => pickNation(id)} className={`flex w-full items-center gap-3 px-2 py-2 text-left leading-tight ${picked === id ? 'bg-th-header ring-2 ring-th-action' : 'bg-transparent hover:bg-th-header'}`}>
            <span className="grid w-10 shrink-0 place-items-center"><Flag iso2={n.flag} className="h-5" /></span>
            <span className="min-w-0"><b className="block truncate text-th-row">{n.name}</b><span className="block text-th-label text-th-muted">{says}</span></span>
          </button>
        );
      })}
      <div className="mt-3"><Search /></div>
    </div>
  );
}

function Card({ id }: { id: string }) {
  const nation = useWorldStore((s) => s.nations.get(id)), stat = getNationStat(id), c = startCard(id);
  if (!nation || !stat || !c) return null;
  const list = (title: string, lines: string[], icon: 'check' | 'alert', tone: string) => (
    <div>
      <h3 className="text-th-label font-semibold text-th-muted">{title}</h3>
      {lines.map((x) => <p key={x} className="mt-1 flex items-start gap-2 text-th-row leading-snug"><Icon name={icon} size={16} className={`mt-px shrink-0 ${tone}`} />{x}</p>)}
    </div>
  );
  return (
    <div data-testid="country-card" className="pointer-events-auto min-h-0 w-full overflow-y-auto border-th border-th-line bg-th-panel p-4 text-th-ink shadow-th-card">
      <div className="flex items-center gap-3">
        <Flag iso2={nation.flag} className="h-10 shrink-0 shadow-th-panel" />
        <div className="min-w-0"><h2 className={`font-semibold leading-tight ${nation.name.length > 18 ? 'text-th-title' : 'text-th-screen'}`}>{nation.name}</h2><p className="truncate text-th-row text-th-muted">{compact(stat.population)} people, {money(stat.gdp)} a year</p></div>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {(Object.keys(START_BARS) as StartBarId[]).map((b) => (
          <div key={b} title={`${START_BARS[b].says}: ${c.bars[b].says}`} className="flex items-center gap-2">
            <Painted name={START_BARS[b].icon} size={20} />
            <span className="w-24 shrink-0 text-th-row">{START_BARS[b].label}</span>
            <span className="h-2 flex-1 overflow-hidden bg-th-header"><span className={`block h-full ${c.bars[b].level < 0.34 ? 'bg-th-war' : c.bars[b].level < 0.6 ? 'bg-th-action' : 'bg-th-good'}`} style={{ width: `${Math.round(c.bars[b].level * 100)}%` }} /></span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-3">
        {list('Strengths', c.strengths, 'check', 'text-th-good')}
        {list('Dangers', c.dangers, 'alert', 'text-th-war')}
      </div>
      <div data-testid="start-aims" className="mt-3 border-t border-th-hair pt-3">
        <h3 className="text-th-label font-semibold text-th-muted">What we set out to do</h3>
        {aimsFor(id).map((a) => <p key={a.k} className="mt-1 flex items-center gap-2 text-th-row leading-snug"><Painted name={AIM_ICON[a.k]} size={20} />{aimSays(a, id)}</p>)}
      </div>
      <p data-testid="hardness" className="mt-3 border-t border-th-hair pt-3 text-th-row"><b>{c.hard.label}.</b> {c.why}</p>
    </div>
  );
}

export function NewGameSetup() {
  const nations = useWorldStore((s) => s.nations), picked = useSessionStore((s) => s.setupNationId), hovered = useSessionStore((s) => s.setupHoverNationId), options = useSessionStore((s) => s.options), { setOptions, goMenu } = useSessionStore.getState();
  const level = options.hardness ?? 'normal';
  const over = hovered && hovered !== picked ? nations.get(hovered) : undefined, name = picked ? nations.get(picked)?.name : undefined;
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="pointer-events-none absolute inset-0 z-40 text-th-ink">
      <div className="pointer-events-auto flex h-14 items-center gap-3 border-b border-th-hair bg-th-panel px-3 text-th-ink">
        <Button onClick={goMenu}>Back</Button>
        <h1 className="text-th-title font-semibold">Pick a country</h1>
        <span className="text-th-row text-th-muted">{over ? over.name : 'Click the globe, or choose one of the six. How hard the game is depends on the country, and on how well the others play.'}</span>
      </div>
      <div className="absolute left-6 top-20"><Recommended picked={picked} /></div>
      <div className="absolute bottom-6 right-6 top-20 flex w-[24rem] flex-col gap-3">
        {picked && <Card key={picked} id={picked} />}
        <div className="pointer-events-auto mt-auto">
          <div role="radiogroup" aria-label="How hard the other countries play" data-testid="hardness-pick" className="mb-2 border-th border-th-line bg-th-panel p-2 text-th-ink">
            <div className="grid grid-cols-3 gap-1">{(Object.keys(HARDNESS) as Hardness[]).map((k) => <button key={k} type="button" role="radio" aria-checked={level === k} data-hardness={k} onClick={() => setOptions({ hardness: k })} className={`h-9 border-th border-th-line text-th-row font-semibold ${level === k ? 'bg-th-action text-th-onAction' : 'bg-th-panel hover:bg-th-header'}`}>{HARDNESS[k].label}</button>)}</div>
            <p className="mt-1 text-th-label text-th-muted">{HARDNESS[level].says}</p>
          </div>
          <button data-testid="begin" disabled={!picked} onClick={() => picked && startCampaign(picked)} className="flex h-16 w-full items-center justify-between border-th border-th-line bg-th-action px-4 text-left leading-tight text-th-onAction shadow-th-card transition duration-th hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50">
            <span className="min-w-0"><b className="block text-th-title">Start</b><span className="block truncate text-th-row">{name ? `as ${name}` : 'Pick a country first'}</span></span>
            <Icon name="play" size={24} fill="currentColor" />
          </button>
          <div className="mt-2 flex items-center justify-between border border-th-hair bg-th-panel px-3 py-1 text-th-ink"><span className="text-th-label text-th-muted">8 to 12 hours, four rivals</span><Toggle on={options.ironman} label="One save only" onChange={(ironman) => setOptions({ ironman })} /></div>
        </div>
      </div>
    </motion.div>
  );
}
