/** A battle on the map: both stacks as four slots with strength bars, a progress line between them, "+N arrive in 2 turns", a gun icon when
 *  artillery beside it is firing. Our own slot has a fall-back button (to a friendly neighbour). Only battles we are part of. */
import { turnsOf, turnWord } from '@/lib/turnText';
import { useEffect, useRef } from 'react';
import { useSimStore } from '@/store/simStore';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { battlePids } from '@/store/landWar';
import { battleView, type BattleView, type Slot } from '@/store/battles';
import { neighbours } from '@/sim/graph';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { tell } from '@/features/units/orderMove';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { z } from '@/config/tokens';

/** Where a unit of ours could fall back to: friendly ground next door. */
export const fallBackTo = (unitId: string): number | null => {
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  if (!u) return null;
  return neighbours(u.location).find((n) => controllerOf(n) === u.nation && !useWorldStore.getState().provinces.get(n)?.isSea) ?? null;
};

function Row({ slots, mine, tone }: { slots: (Slot | null)[]; mine: string | null | undefined; tone: string }) {
  return (
    <div className="flex gap-0.5">
      {slots.map((s, i) => (
        <div key={i} className={`relative grid h-9 w-9 place-items-center border-th border-th-ink ${s ? tone : 'bg-th-header opacity-40'}`}>
          {s && <><UnitIcon glyph={UNIT_TYPES[s.type as UnitType].icon} size={16} />
            <span className="absolute inset-x-0 bottom-0 h-1 bg-th-panel"><span className="block h-full bg-th-ink" style={{ width: `${Math.round(s.strength * 100)}%` }} /></span>
            {s.shaken && <span className="absolute -top-1 right-0 text-th-micro font-bold">!</span>}
            {mine === s.nation && <button title="Fall back" className="absolute -right-1 -top-1 h-3.5 w-3.5 bg-th-ink text-[8px] leading-none text-th-panel" onClick={() => { const to = fallBackTo(s.id); if (to === null) return tell('Nowhere to fall back to', '', 'HIGH'); const r = useUnitStore.getState().move(s.id, to); tell(r.ok ? 'Falling back' : (r.reason ?? 'Cannot'), '', r.ok ? 'INFO' : 'HIGH'); }}>↩</button>}</>}
        </div>
      ))}
    </div>
  );
}

export function BattlePanel() {
  useSimStore((s) => Math.floor(s.gameHours / 24));
  useUnitStore((s) => s.rev);
  const me = playerActor();
  const els = useRef(new Map<number, HTMLElement>());
  useEffect(() => onMapFrame(() => {
    const p = { x: 0, y: 0 };
    for (const [pid, el] of els.current) {
      const c = useWorldStore.getState().provinces.get(pid)?.centroid;
      if (!c || !mapControl.project(c[0], c[1], p)) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = ''; el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    }
  }), []);
  const views = battlePids().map(battleView).filter((v): v is BattleView => !!v && !!me && (v.attacker === me || v.defender === me)).slice(0, 6);
  return (
    <div className="pointer-events-none absolute inset-0" style={{ zIndex: z.mapTheatres + 1 }}>
      {views.map((v) => {
        return (
          <div key={v.pid} data-testid="battle-panel" ref={(el) => { if (el) els.current.set(v.pid, el); else els.current.delete(v.pid); }}
            className="pointer-events-auto absolute -translate-x-1/2 -translate-y-[130%] text-th-ink border-th border-th-ink bg-th-panel p-1 shadow-th-card">
            <Row slots={v.attackers} mine={me} tone="bg-red-200" />
            <div className="my-0.5 flex h-2 items-center border border-th-ink" title={`Turn ${turnsOf(v.days)}`}><span className="h-full bg-red-400" style={{ width: `${Math.round(v.progress * 100)}%` }} /><span className="h-full flex-1 bg-blue-300" /></div>
            <Row slots={v.defenders} mine={me} tone="bg-blue-200" />
            <div className="mt-0.5 flex items-center gap-1 text-th-micro font-semibold">
              <span>Turn {turnsOf(v.days)}</span>
              {(v.support.attacker > 0 || v.support.defender > 0) && <span title="Artillery support">▲{v.support.attacker}/{v.support.defender}</span>}
              {v.arriving.map((a) => <span key={a.nation} title={`${useWorldStore.getState().nations.get(a.nation)?.name ?? ''} reinforcements`}>+{a.count} in {turnWord(a.inDays)}</span>)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
