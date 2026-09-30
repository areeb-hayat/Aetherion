/**
 * GDD 19.1's covert operations, against the nation whose province is selected.
 * Every option says, BEFORE it is launched, what it does, what it costs, how
 * well we would do it and whether their services would catch it — exposure is
 * a clock (config/covert), so the risk is something a player can read.
 */
import { useState } from 'react';
import { useSimStore } from '@/store/simStore';
import { useCovertStore } from '@/store/covertStore';
import { playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { evidenceAt } from '@/sim/covert';
import { Bar } from '@/ui/Bar';
import { color } from '@/config/tokens';
import { COVERT, COVERT_OPS } from '@/config/covert';
import { money } from '@/lib/format';

const days = (v: number) => (v === Infinity ? 'never' : `~${Math.round(v)} days`);

export function CovertOps({ targetNationId }: { targetNationId: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  useSimStore((s) => Math.floor(s.treasury / 1e8)); // re-check affordability as it moves
  const ops = useCovertStore((s) => s.ops);
  const [msg, setMsg] = useState<string | null>(null);
  const me = playerActor();
  const them = effectiveForeignPolicyNation(targetNationId);
  if (!me || them === me) return null;

  const mine = ops.filter((o) => o.actor === me && o.target === them);

  return (
    <div className="mt-2">
      <div className="mb-1 font-sans text-[10px] uppercase tracking-[0.14em] text-slate">Covert operations</div>

      {mine.map((o) => {
        const blown = o.exposedAt !== undefined;
        const done = !blown && gameHours >= o.until;
        const left = Math.max(0, Math.ceil((o.until - gameHours) / 24));
        return (
          <div key={o.id} className="mb-1 rounded-sm bg-ink/40 px-2 py-1">
            <div className="flex items-baseline justify-between">
              <span className="font-sans text-[10.5px] text-off-white/90">{COVERT[o.kind].label}</span>
              <span className="font-mono text-[9.5px]" style={{ color: blown ? color.crimson : done ? color.slate : color.ally }}>
                {blown ? 'EXPOSED' : done ? 'finished' : `${left} days left`}
              </span>
            </div>
            {!blown && !done && (
              <>
                <div
                  className="mt-0.5 flex items-baseline justify-between font-sans text-[9.5px] text-slate"
                  title="How close their services are to tracing it to us. At 100% it is exposed."
                >
                  <span>Their evidence</span>
                  <span className="font-mono">{Math.round(Math.min(1, evidenceAt(o, gameHours)) * 100)}%</span>
                </div>
                <Bar value={evidenceAt(o, gameHours)} color={evidenceAt(o, gameHours) > 0.66 ? color.crimson : color.gold} height={3} className="mt-0.5" />
                <button
                  onClick={() => useCovertStore.getState().abort(o.id)}
                  title="Stand it down now. Nothing is refunded, and nothing is exposed."
                  className="mt-1 font-mono text-[9px] uppercase tracking-wider text-slate hover:text-gold-light"
                >
                  stand down
                </button>
              </>
            )}
          </div>
        );
      })}

      {COVERT_OPS.map((kind) => {
        if (mine.some((o) => o.kind === kind && o.exposedAt === undefined && gameHours < o.until)) return null;
        const p = useCovertStore.getState().preview(kind, targetNationId);
        const def = COVERT[kind];
        return (
          <div key={kind} className="border-t border-steel/20 py-1 first:border-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[10.5px] text-off-white/85" title={def.about}>
                {def.label}
              </span>
              <button
                disabled={!p.ok}
                onClick={() => {
                  const r = useCovertStore.getState().launch(kind, targetNationId);
                  setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
                }}
                title={p.ok ? `${def.about} Runs ${def.days} days.` : p.reason}
                className={`shrink-0 rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                  p.ok
                    ? 'border-gold/50 bg-gold/15 text-gold-light hover:bg-gold/30'
                    : 'border-steel/40 bg-ink/40 text-slate/60'
                }`}
              >
                {money(p.cost)}
              </button>
            </div>
            <div className="mt-0.5 flex justify-between font-sans text-[9.5px] text-slate">
              <span title="How well we can do it — our own reach into them.">reach {Math.round(p.reach * 100)}%</span>
              <span
                title="How soon their services would trace it to us, at today's view of us."
                style={{ color: p.blown ? color.crimson : undefined }}
              >
                {p.blown ? `caught in ${days(p.uncoverDays)}` : `not caught in its ${def.days} days`}
              </span>
            </div>
            {!p.ok && p.reason && p.reason !== 'Not enough in the treasury' && (
              <div className="font-sans text-[9.5px] text-slate/70">{p.reason}</div>
            )}
          </div>
        );
      })}
      {msg && <p className="mt-1 font-sans text-[10px] text-high">{msg}</p>}
    </div>
  );
}
