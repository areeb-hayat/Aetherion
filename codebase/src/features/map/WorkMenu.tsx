/** A development clicked on the map: what it is, and what can be done with it
 *  here — put right when looted or bombed, or raised a level. */
import { Paused } from '@/features/money/Money';
import { afterSays, priceEach, priceSays, turnsFor } from '@/store/works';
import { turnWord } from '@/lib/turnText';
import { order } from '@/store/undo';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Mend } from '@/features/district/Broken';
import { developmentsAt, stateWord, speedUp, cancelSite, useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { controllerOf } from '@/store/unitStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { buildBlock, buildCost, buildTimeDays } from '@/sim/infrastructure';
import { DEV_SLOTS, DEV_SLOT_ORDER } from '@/config/infrastructure';
import { SLOT_KIND, shownKind } from '@/config/buildings';
import { money } from '@/lib/format';
import { z } from '@/config/tokens';
import { Button } from '@/ui/kit';
import { BunkerWords, Raise } from '@/features/district/Raise';
import { openFactory } from '@/store/factoryOpen';
import { plantView } from '@/store/plants';
import { earnerOf } from '@/store/zoneHold';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';

const useMenu = create<{ at: { pid: number; zone: number; x: number; y: number } | null }>(() => ({ at: null }));

/** A zone clicked at (x, y): if something stands on it, offer what can be done. */
export function openWork(pid: number, zone: number, x: number, y: number) {
  const plant = developmentsAt(pid).find((d) => d.zone === zone && d.state === 'intact' && plantView(d.id));
  // a factory of ours opens on its board
  if (plant && earnerOf(pid, zone) === playerActor()) { setTimeout(() => openFactory(plant.id), 0); return; }
  if (developmentsAt(pid).some((d) => d.zone === zone)) useMenu.setState({ at: { pid, zone, x, y } });
}

export function WorkMenu() {
  const at = useMenu((s) => s.at);
  const [msg, setMsg] = useState('');
  // picking troops puts the question away: the next click is their order
  const picked = useUnitMarkerStore((s) => s.selectedUnit);
  useEffect(() => { if (picked) useMenu.setState({ at: null }); }, [picked]);
  useBuildingStore((s) => s.hurt);
  useEconomyStore((s) => s.projects);
  const treasury = useSimStore((s) => s.treasury);
  useEffect(() => {
    setMsg('');
    if (!at) return;
    const close = () => useMenu.setState({ at: null });
    const down = (e: PointerEvent) => { if (!(e.target as Element).closest('[data-work-menu]')) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    window.addEventListener('wheel', close, true);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key); window.removeEventListener('wheel', close, true); };
  }, [at]);
  if (!at) return null;
  const p = useWorldStore.getState().provinces.get(at.pid);
  const here = developmentsAt(at.pid).filter((d) => d.zone === at.zone);
  if (!p || !here.length) return null;
  const ours = controllerOf(at.pid) === playerActor();
  const eco = useEconomyStore.getState();
  const levels = eco.levels(at.pid);
  const report = (r: { ok: boolean; reason?: string }) => setMsg(r.ok ? '' : r.reason ?? 'Not possible');
  return (
    <div data-work-menu data-hud role="dialog" aria-label={`Developments in ${p.name}`}
      className="absolute w-60 border border-th-hair bg-th-panel p-2 text-th-ink"
      style={{ zIndex: z.panel, left: Math.min(at.x + 12, window.innerWidth - 256), top: Math.min(at.y + 12, window.innerHeight - 200) }}>
      {here.map((d) => {
        const slot = d.code ? undefined : DEV_SLOT_ORDER.find((s) => SLOT_KIND[s] === d.kind);
        const level = slot ? levels[slot] : 0;
        const project = slot ? eco.projectFor(at.pid, slot) : undefined;
        const blocked = slot ? buildBlock(p, slot, level) : null;
        return (
          <div key={d.id} className="space-y-1">
            <p className="text-th-row font-semibold">{shownKind(d.kind)}{slot || d.level ? `, level ${d.level ?? level}` : ''}</p>
            <p className="text-th-label text-th-muted">{p.name}: {stateWord(d)}{d.daysLeft !== undefined ? `, ${Math.max(1, Math.ceil(d.daysLeft / 7))} turn${Math.ceil(d.daysLeft / 7) <= 1 ? '' : 's'} left` : ''}</p>
            {ours && d.state === 'building' && (
              <div className="flex gap-1">
                <Button kind="primary" className="flex-1" onClick={() => report(order(`Speed up ${shownKind(d.kind).toLowerCase()} in ${p.name}`, () => speedUp(d.id)))}>Speed up</Button>
                <Button className="flex-1" onClick={() => { report(order(`Stop ${shownKind(d.kind).toLowerCase()} in ${p.name}`, () => cancelSite(d.id))); }}>Cancel, half back</Button>
              </div>
            )}
            {!ours && <p className="text-th-label text-th-muted">Not in our hands: nothing to do here.</p>}
            {d.state === 'building' && <Paused id={d.id} />}
            {ours && <Mend pid={at.pid} id={d.id} />}
            <BunkerWords d={d} />
            {ours && <Raise d={d} place={p.name} onSay={setMsg} />}
            {ours && slot && d.state === 'intact' && (project
              ? <p className="text-th-label">Level {level + 1} is being built.</p>
              : level >= DEV_SLOTS[slot].maxTier ? <p className="text-th-label text-th-muted">As high as it goes.</p>
                : blocked ? <p className="text-th-label text-th-muted">{blocked}</p>
                  : (
                    <Button kind="primary" className="w-full" disabled={treasury < buildCost(p, slot, level) / turnsFor(buildTimeDays(p, slot, level))} title={(() => { const x = priceEach(buildCost(p, slot, level), {}, buildTimeDays(p, slot, level)); return `${priceSays(x)} ${afterSays(x)}`; })()} onClick={() => report(order(`${d.kind} in ${p.name}, level ${level + 1}`, () => eco.develop(at.pid, slot)))}>
                      Level {level + 1}: {money(buildCost(p, slot, level) / turnsFor(buildTimeDays(p, slot, level)))} a turn, {turnWord(buildTimeDays(p, slot, level))}
                    </Button>
                  ))}
          </div>
        );
      })}
      {msg && <p role="alert" className="mt-1 text-th-label font-semibold text-th-chip-war-text">{msg}</p>}
    </div>
  );
}
