/** One card at a time on the right: the picked unit, else the picked province. */
import { useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { UnitCard } from './UnitCard';

export function RightCard() {
  const id = useUnitMarkerStore((s) => s.selectedUnit);
  useUnitStore((s) => s.rev);
  const unit = id ? useUnitStore.getState().units.find((u) => u.id === id) : undefined;
  return unit ? <UnitCard key={unit.id} unit={unit} /> : <DistrictDetailPanel />;
}
