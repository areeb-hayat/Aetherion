/** One card at a time on the right: the picked unit, else the picked province. */
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { useMore } from '@/features/popover/Popovers';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { UnitCard } from './UnitCard';
import { GroupCard } from './GroupCard';

export function RightCard() {
  const id = useUnitMarkerStore((s) => s.selectedUnit);
  useUnitStore((s) => s.rev);
  const group = useUnitMarkerStore((s) => s.group);
  const sel = useUIStore((s) => s.selectedProvinceId);
  const more = useMore((s) => s.pid);
  if (group.length > 1) return <GroupCard ids={group} />;
  const unit = id ? useUnitStore.getState().units.find((u) => u.id === id) : undefined;
  return unit ? <UnitCard key={unit.id} unit={unit} /> : (sel !== null && (more === sel || !useWorldStore.getState().provinces.get(sel)?.isSea) ? <DistrictDetailPanel /> : null);
}
