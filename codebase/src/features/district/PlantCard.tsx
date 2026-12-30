/** A plant (what it makes, how many a turn, what that takes) and a missile silo (what is loaded, where it is aimed), inside the province card. store/plants and store/silos do the work. */
import { openTopic } from '@/store/askOrder';
import { Button, Meter } from '@/ui/kit';
import { Paused } from '@/features/money/Money';
import { plantView, usePlants } from '@/store/plants';
import { doing, restOf } from '@/store/factoryBoard';
import { openFactory } from '@/store/factoryOpen';
import '@/features/factory/factory.css';
import { launcherById, reloadTurns, TUBES } from '@/store/silos';
import { openPage } from '@/store/pages';
import { useStockpiles } from '@/store/stockpiles';
import { useWarfare } from '@/store/warfare';

/** A factory on its building's card: what it does now, and the way to its board (features/factory). */
export function PlantCard({ id }: { id: string }) {
  usePlants((s) => s.lines); usePlants((s) => s.studies); useStockpiles((s) => s.rev);
  const v = plantView(id); if (!v) return null;
  const now = doing(id), rest = restOf(id);
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="plant-card">
      <p className="text-th-row font-semibold">{now.word}{now.what ? `: ${now.what}` : ''}</p>
      {v.bar && v.level > 0 && <><Meter value={v.bar.share} /><p>{v.bar.done} of {v.bar.all} turns done</p></>}
      {rest && <p role="status" className="text-th-muted">{rest.says}</p>}
      <Paused id={`line:${id}`} />{v.growing && <Paused id={`grow:${id}`} />}<Paused id={`tool:${id}`} />
      <button data-noorder data-plain data-testid="open-factory" className="fac-go mt-2 w-full" onClick={() => openFactory(id)}>Open the factory</button>
    </div>
  );
}

/** A nuclear works of ours, or the power station a weapon needs: the page is where it all is. */
export const StationCard = () => <Button className="mt-1 w-full" data-testid="station-card" onClick={() => openTopic('army.nuclear')}>Nuclear weapons</Button>;

export function SiloCard({ site }: { site: string }) {
  useWarfare((s) => s.silos);
  const u = launcherById(`silo:${site}`), wait = reloadTurns(`silo:${site}`);
  if (!u) return <p className="mt-1 text-th-label text-th-war">Out of action.</p>;
  return (
    <div className="mt-1 border-b border-th-hair py-3 text-th-label" data-testid="silo-card">
      <p role="status" className="text-th-row font-semibold">{wait > 0 ? `Reloading: ${wait} turn${wait === 1 ? '' : 's'}` : `${u.loaded ?? 0} of ${TUBES} missiles in it`}</p>
      <Button className="mt-1" onClick={() => openPage({ kind: 'silo', site })}>Open the silo</Button>
    </div>
  );
}
