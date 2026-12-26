/** The card of one of our bases: recruiting there (its sign on the map is features/war/WarMap). */
import { UnitsHere } from '@/features/hud/Cards';
import { BaseHealth, Stationed } from '@/features/units/Stationed';
import { showPlace } from '@/store/askOrder';
import { basesTitle } from '@/store/baseHealth';
import { Button } from '@/ui/kit';
import { useWorldStore } from '@/store/worldStore';
import { type InstallationKind } from '@/config/installations';
import { useDesk } from '@/store/desk';
import { useBasePanel } from '@/store/basePanel';
import { CardFrame } from '@/features/hud/CardFrame';
import { Icon, type IconName } from '@/ui/icons';
import { RecruitHere } from '@/features/district/RecruitHere';

const ICON: Record<InstallationKind, IconName> = { ACADEMY: 'army', AIR_BASE: 'plane', NAVAL_YARD: 'anchor' };

export function BaseCard() {
  const { pid, kind } = useBasePanel();
  const name = useWorldStore((s) => (pid === null ? undefined : s.provinces.get(pid)?.name));
  if (pid === null) return null;
  return (
    <CardFrame title={`${basesTitle(pid, kind)}: ${name}`} icon={<Icon name={kind ? ICON[kind] : 'army'} size={18} />} onClose={() => useDesk.setState({ full: false })}>
      <div data-testid="base-panel">{kind && <BaseHealth pid={pid} kind={kind} />}{kind && <Stationed pid={pid} kind={kind} />}<RecruitHere pid={pid} only={kind} />{!kind && <UnitsHere pid={pid} />}<Button className="mt-2 w-full" onClick={() => showPlace(pid)}>See the whole province</Button></div>
    </CardFrame>
  );
}
