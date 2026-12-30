/** The card of one of our bases: recruiting there (its sign on the map is features/war/WarMap). */
import { openPage } from '@/store/pages';
import { tearOf } from '@/store/tearDown';
import { UnitsHere } from '@/features/hud/Cards';
import { BaseHealth, Stationed } from '@/features/units/Stationed';
import { showPlace } from '@/store/askOrder';
import { basesTitle } from '@/store/baseHealth';
import { Button } from '@/ui/kit';
import { useWorldStore } from '@/store/worldStore';
import { useDesk } from '@/store/desk';
import { useBasePanel } from '@/store/basePanel';
import { CardFrame } from '@/features/hud/CardFrame';
import { signOfBase } from '@/config/signs';
import { Painted } from '@/ui/icons/Painted';
import { RecruitHere } from '@/features/district/RecruitHere';


export function BaseCard() {
  const { pid, kind } = useBasePanel();
  const name = useWorldStore((s) => (pid === null ? undefined : s.provinces.get(pid)?.name));
  if (pid === null) return null;
  return (
    <CardFrame title={`${basesTitle(pid, kind)}: ${name}`} icon={<Painted name={kind ? signOfBase(kind) : 'base'} size={32} />} onClose={() => useDesk.setState({ full: false })}>
      <div data-testid="base-panel">{kind && <BaseHealth pid={pid} kind={kind} />}{kind && <Stationed pid={pid} kind={kind} />}<RecruitHere pid={pid} only={kind} />{kind && tearOf(`base:${pid}:${kind}`) && <Button className="mt-2 w-full" data-noorder data-testid="tear-base" onClick={() => openPage({ kind: 'tear', id: `base:${pid}:${kind}` })}>Tear it down</Button>}{!kind && <UnitsHere pid={pid} />}<Button className="mt-2 w-full" onClick={() => showPlace(pid)}>See the whole province</Button></div>
    </CardFrame>
  );
}
