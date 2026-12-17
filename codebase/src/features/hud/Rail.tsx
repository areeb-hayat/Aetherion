/** Left edge: six icons, and the one drawer they open (docs/UI_SIMPLIFY.md "Layout"). */
import { useUIStore, type DrawerId } from '@/store/uiStore';
import { useStateUi } from '@/features/state/StateScreen';
import { useScreenStore } from '@/features/theatre/screenStore';
import { useChronicleUi } from '@/features/chronicle/ChronicleScreen';
import { StatecraftPanel } from '@/features/hud/StatecraftPanel';
import { OperationsTray } from '@/features/hud/OperationsTray';
import { Button, Drawer, IconButton } from '@/ui/kit';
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
  return (
    <nav data-hud data-hud-name="rail" className="pointer-events-auto flex flex-col gap-1.5">
      {RAIL.map((r) => (
        <IconButton key={r.id} icon={r.icon} label={r.label} tip={r.tip} side="right" showLabel active={drawer === r.id} onClick={() => open(r.id)} className="h-12 w-14" />
      ))}
    </nav>
  );
}

/** A drawer that is mostly doors to the full screens. */
function Doors({ title, icon, doors, children }: { title: string; icon: IconName; doors: { label: string; go: () => void }[]; children?: React.ReactNode }) {
  const close = () => useUIStore.getState().openDrawer(null);
  return (
    <Drawer title={title} icon={icon} onClose={close}>
      <div className="flex flex-col gap-1.5 p-2">
        {doors.map((d) => (
          <Button key={d.label} className="min-h-9 text-left" onClick={() => { close(); d.go(); }}>{d.label}</Button>
        ))}
      </div>
      {children}
    </Drawer>
  );
}

export function DrawerHost() {
  const drawer = useUIStore((s) => s.drawer);
  switch (drawer) {
    case 'nation': return <StatecraftPanel key="nation" title="Nation" icon="nation" tabs={['overview', 'budget']} />;
    case 'army': return <StatecraftPanel key="army" title="Army" icon="army" tabs={['forces']} footer={<Button className="min-h-9 w-full" onClick={() => useScreenStore.getState().show('command')}>Commanders</Button>} />;
    case 'world': return <StatecraftPanel key="world" title="World" icon="world" tabs={['relations', 'un', 'summit']} footer={<Button className="min-h-9 w-full" onClick={() => useStateUi.getState().show('abroad')}>Trade and abroad</Button>} />;
    case 'build': return (
      <Doors title="Build" icon="build" doors={[{ label: 'Research', go: () => useStateUi.getState().show('research') }]}>
        <p className="px-2.5 pb-2 text-th-label text-th-muted">To build, click one of our provinces.</p>
        <OperationsTray />
      </Doors>
    );
    case 'people': return (
      <Doors title="People" icon="people" doors={[
        { label: 'Government and ministers', go: () => useScreenStore.getState().show('people') },
        { label: 'Security and plots', go: () => useStateUi.getState().show('security') },
        { label: 'Standing and reputation', go: () => useStateUi.getState().show('standing') },
      ]} />
    );
    case 'history': return (
      <Doors title="History" icon="history" doors={[
        { label: 'Chronicle: history and wars', go: () => useChronicleUi.getState().show() },
        { label: 'Statistics', go: () => useUIStore.getState().setFrontOverlay({ statsOpen: true }) },
      ]} />
    );
    default: return null;
  }
}
