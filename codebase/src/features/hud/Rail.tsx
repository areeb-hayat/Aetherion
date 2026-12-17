/** Left edge: six icons, and the one drawer they open (docs/UI_SIMPLIFY.md "Layout"). */
import { useUIStore, type DrawerId } from '@/store/uiStore';
import { NationDrawer, ArmyDrawer, BuildDrawer, WorldDrawer, PeopleDrawer, HistoryDrawer } from '@/features/drawers/drawers';
import { IconButton } from '@/ui/kit';
import { useWorks } from '@/features/drawers/construction';
import type { IconName } from '@/ui/icons';

const RAIL: { id: DrawerId; icon: IconName; label: string; tip: string }[] = [
  { id: 'nation', icon: 'nation', label: 'Nation', tip: 'Our state: summary and budget' },
  { id: 'army', icon: 'army', label: 'Army', tip: 'War, forces and recruiting' },
  { id: 'build', icon: 'build', label: 'Build', tip: 'What we are building, and research' },
  { id: 'world', icon: 'world', label: 'World', tip: 'Other countries, alliances and the UN' },
  { id: 'people', icon: 'people', label: 'People', tip: 'Government, ministers and security' },
  { id: 'history', icon: 'history', label: 'History', tip: 'What has happened, and the numbers' },
];

export function Rail() {
  const drawer = useUIStore((s) => s.drawer);
  const open = useUIStore((s) => s.openDrawer);
  const building = useWorks().going.length;
  return (
    <nav data-hud data-hud-name="rail" className="pointer-events-auto flex flex-col gap-1.5">
      {RAIL.map((r) => (
        <IconButton key={r.id} icon={r.icon} label={r.label} tip={r.tip} side="right" showLabel badge={r.id === 'build' ? building : undefined} active={drawer === r.id} onClick={() => open(r.id)} className="h-12 w-14" />
      ))}
    </nav>
  );
}

export function DrawerHost() {
  switch (useUIStore((s) => s.drawer)) {
    case 'nation': return <NationDrawer />;
    case 'army': return <ArmyDrawer />;
    case 'build': return <BuildDrawer />;
    case 'world': return <WorldDrawer />;
    case 'people': return <PeopleDrawer />;
    case 'history': return <HistoryDrawer />;
    default: return null;
  }
}
