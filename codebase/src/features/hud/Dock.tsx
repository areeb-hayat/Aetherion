/** The right side (S13, SPEC_HUD 10.1): one card about whatever is picked, on the map or in a lens, and the notices under it. It never lies over the map. */
import { LENSES, topicOf, topicsOf } from '@/config/hud';
import { openTopic } from '@/store/askOrder';
import { useBasePanel } from '@/store/basePanel';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { BaseCard } from '@/features/map/BaseMarkers';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { NotificationLayer } from '@/features/notifications/NotificationLayer';
import { GroupCard } from '@/features/units/GroupCard';
import { UnitCard } from '@/features/units/UnitCard';
import { BattleCard, NationCard } from './Cards';
import { TopicCard } from './Topics';

/** Nothing picked: what this lens has to offer. */
function LensHome() {
  const lens = useUIStore((s) => s.lens);
  return (
    <section data-testid="lens-home" data-card-title={LENSES[lens].label} className="text-th-ink">
      <header className="flex min-h-11 items-center gap-2 border-b border-th-hair bg-th-header px-2.5"><Icon name={LENSES[lens].icon} size={18} /><h2 className="text-th-title font-bold">{LENSES[lens].label}</h2></header>
      <div className="p-2.5">
        <p className="mb-2 text-th-row">Click anything on the map, or pick one of these.</p>
        {topicsOf(lens).map((id) => { const t = topicOf(id); return (
          <button key={id} data-topic={id} onClick={() => openTopic(id)} className="flex min-h-11 w-full items-center gap-2.5 border-b border-th-hair px-1 text-left last:border-b-0 hover:bg-th-header">
            <Icon name={t.icon} size={18} /><span className="min-w-0 flex-1 leading-tight"><b className="block text-th-row">{t.title}</b><span className="text-th-label text-th-muted">{t.says}</span></span>
          </button>
        ); })}
      </div>
    </section>
  );
}

function Card() {
  const topic = useUIStore((s) => s.topic), thing = useUIStore((s) => s.thing), sel = useUIStore((s) => s.selectedProvinceId);
  const base = useBasePanel((s) => s.pid), id = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group);
  useUnitStore((s) => s.rev);
  if (topic) return <TopicCard id={topic} />;
  if (thing) return thing.kind === 'battle' ? <BattleCard key={thing.pid} pid={thing.pid} /> : <NationCard key={thing.id} id={thing.id} />;
  if (base !== null) return <BaseCard />;
  if (group.length > 1) return <GroupCard ids={group} />;
  const unit = id ? useUnitStore.getState().units.find((u) => u.id === id) : undefined;
  if (unit) return <UnitCard key={unit.id} unit={unit} />;
  if (sel !== null && useWorldStore.getState().provinces.has(sel)) return <DistrictDetailPanel key={sel} />;
  return <LensHome />;
}

export function Dock() {
  const wide = useUIStore((s) => !!s.topic && !!topicOf(s.topic).wide);
  return (
    <aside data-hud data-testid="dock" aria-label="Card and notices" className={`pointer-events-auto flex h-full flex-col border-l-th border-th-ink bg-th-panel ${wide ? 'w-[30rem]' : 'w-[21.25rem]'}`}>
      <div data-testid="card" className="hud-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden"><Card /></div>
      <NotificationLayer />
    </aside>
  );
}
