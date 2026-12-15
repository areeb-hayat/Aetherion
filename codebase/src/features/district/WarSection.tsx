/**
 * The selected district at war (WAR_MODEL slice 12) — bare structure only, to
 * be restyled with the rest of the HUD: who holds it and how far the
 * occupation has got, what it would take to hold it, its obstacles, and (for
 * our own ground) the roads and highways that join it to its neighbours.
 */
import { useState } from 'react';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useRoadStore, linkAt } from '@/store/roadStore';
import { useWorldStore } from '@/store/worldStore';
import { holdInput } from '@/store/landWar';
import { captureDays, resistanceOf } from '@/sim/hold';
import { neighbours } from '@/sim/graph';
import { LINKS, LINK_TIERS } from '@/config/roads';
import { MINES } from '@/config/hardWar';
import { playerActor } from '@/store/diplomacyStore';
import { money } from '@/lib/format';
import type { Province } from '@/types';

export function WarSection({ province }: { province: Province }) {
  useUnitStore((s) => s.rev);
  useRoadStore((s) => s.rev);
  const [msg, setMsg] = useState<string | null>(null);
  if (province.isSea || !province.nationId) return null;
  const me = playerActor();
  const store = useUnitStore.getState();
  const holder = controllerOf(province.id);
  const grip = store.contest[province.id];
  const ours = province.nationId === me && holder === me;
  const mines = store.mines[province.id] ?? 0;
  const works = store.works[province.id] ?? 0;
  const days = captureDays(holdInput(province.id, 1, false));
  const parts = resistanceOf(holdInput(province.id, 1, false)).parts;
  const nations = useWorldStore.getState().nations;
  const links = useRoadStore.getState();
  const hasWar = grip || holder !== province.nationId || mines > 0 || works > 0 || ours;
  if (!hasWar) return null;
  return (
    <div className="mt-2 space-y-1 border-t border-white/5 pt-2 font-mono text-[11px] text-slate">
      <div className="text-[10px] uppercase tracking-wider">War</div>
      {holder !== province.nationId && <div>Held by {nations.get(holder)?.name ?? holder}</div>}
      {grip && (
        <div>
          Being taken by {nations.get(grip.by)?.name ?? grip.by}: {Math.round(grip.p * 100)}%
          <progress className="ml-1 h-1 w-20 align-middle" value={grip.p} max={1} />
        </div>
      )}
      <div title={`urban ${parts.urban.toFixed(1)}, works ${parts.works.toFixed(1)}, ground ${parts.ground.toFixed(1)}, obstacles ${parts.mines.toFixed(1)}`}>
        One brigade would need about {Math.ceil(days)} day{Math.ceil(days) === 1 ? '' : 's'} to take it
        {parts.capital > 0 ? ' (the capital)' : ''}.
      </div>
      {works > 0 && <div>Prepared works: tier {works}</div>}
      {(mines > 0 || store.laying[province.id]) && <div>Obstacles: {mines.toFixed(1)} of {MINES.maxTier}{store.laying[province.id] ? ' (more being laid)' : ''}</div>}
      {ours && (
        <>
          <button className="text-gold-light hover:text-off-white" onClick={() => { const r = store.layMines(province.id); setMsg(r.ok ? `Laying obstacles (${money(r.cost ?? 0)}).` : r.reason ?? null); }}>
            lay obstacles
          </button>
          <div className="pt-1 text-[10px] uppercase tracking-wider">Roads and highways</div>
          {[...neighbours(province.id)].map((nb) => {
            const n = useWorldStore.getState().provinces.get(nb);
            if (!n || n.isSea || n.nationId !== me || controllerOf(nb) !== me) return null;
            const have = linkAt(province.id, nb)?.tier ?? 0;
            const pending = links.projects.find((p) => (p.a === nb && p.b === province.id) || (p.b === nb && p.a === province.id));
            return (
              <div key={nb} className="flex flex-wrap items-center gap-1">
                <span className="text-off-white/80">{n.name}</span>
                <span>{have ? LINKS[have].label : 'no road'}{pending ? ' · being laid' : ''}</span>
                {!pending && LINK_TIERS.filter((t) => t > have).map((t) => {
                  const q = links.quote(province.id, nb, t);
                  return (
                    <button key={t} disabled={!q.ok} title={q.ok ? `${Math.round(q.km!)} km, ${q.days} days` : q.reason} className="text-gold-light hover:text-off-white disabled:opacity-40" onClick={() => { const r = links.lay(province.id, nb, t); setMsg(r.ok ? `${LINKS[t].label} started.` : r.reason ?? null); }}>
                      {LINKS[t].label.toLowerCase()} {q.ok ? money(q.cost!) : ''}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </>
      )}
      {msg && <div className="text-high">{msg}</div>}
    </div>
  );
}
