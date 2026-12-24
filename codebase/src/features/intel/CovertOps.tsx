/**
 * GDD 19.1's covert operations, against the nation whose province is selected.
 * Every option says, BEFORE it is launched, what it does, what it costs, how
 * well we would do it and whether their services would catch it — exposure is
 * a clock (config/covert), so the risk is something a player can read.
 */
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { useSimStore } from '@/store/simStore';
import { useCovertStore } from '@/store/covertStore';
import { playerActor } from '@/store/diplomacyStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { evidenceAt } from '@/sim/covert';
import { Bar } from '@/ui/Bar';
import { tc } from '@/config/tokens';
import { COVERT, COVERT_OPS, SABOTAGE, type CovertOp, type SabotageAim } from '@/config/covert';
import { aimsIn } from '@/store/sabotage';
import { money } from '@/lib/format';

const days = (v: number) => (v === Infinity ? 'never' : turnWord(v));

const OP_ICON: Record<CovertOp, PaintedName> = { DISINFORMATION: 'denounce', ELECTION: 'vote', INSURGENCY: 'revolt', COUP: 'coup', THEFT: 'shareIntel', SABOTAGE: 'BLAST' };
export function CovertOps({ targetNationId }: { targetNationId: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  useSimStore((s) => Math.floor(s.treasury / 1e8)); // re-check affordability as it moves
  const ops = useCovertStore((s) => s.ops);
  const [msg, setMsg] = useState<string | null>(null);
  const [aim, setAim] = useState<SabotageAim | null>(null);
  const me = playerActor();
  const them = effectiveForeignPolicyNation(targetNationId);
  if (!me || them === me) return null;

  const mine = ops.filter((o) => o.actor === me && o.target === them);
  const assets = aimsIn(them), goal = (assets.find((a) => a.aim === aim) ?? assets[0])?.aim;

  return (
    <div className="mt-2">
      <div className="mb-1 text-th-micro text-th-muted">Secret operations</div>

      {mine.map((o) => {
        const blown = o.exposedAt !== undefined;
        const done = !blown && gameHours >= o.until;
        const left = Math.max(0, Math.ceil((o.until - gameHours) / 24));
        return (
          <div key={o.id} className="mb-1 rounded-th-chip bg-th-header px-2 py-1">
            <div className="flex items-baseline justify-between">
              <span className="flex items-center gap-2 text-th-row text-th-ink"><Painted name={OP_ICON[o.kind]} size={24} />{COVERT[o.kind].label}</span>
              <span className="text-th-row" style={{ color: blown ? tc.war : done ? tc.muted : tc.good }}>
                {blown ? 'exposed' : done ? 'finished' : `${turnWord(left)} left`}
              </span>
            </div>
            {!blown && !done && (
              <>
                <div
                  className="mt-1 flex items-baseline justify-between text-th-micro text-th-muted"
                  title="How close they are to finding out it was us. At 100% everyone knows."
                >
                  <span>Their evidence</span>
                  <span className="">{Math.round(Math.min(1, evidenceAt(o, gameHours)) * 100)}%</span>
                </div>
                <Bar value={evidenceAt(o, gameHours)} color={evidenceAt(o, gameHours) > 0.66 ? tc.war : tc.action} height={3} className="mt-1" />
                <button
                  onClick={() => useCovertStore.getState().abort(o.id)}
                  title="Stop it now. The money is spent, and nobody finds out."
                  className="mt-1 text-th-micro text-th-muted hover:text-th-ink"
                >
                  stop it
                </button>
              </>
            )}
          </div>
        );
      })}

      {COVERT_OPS.map((kind) => {
        if (mine.some((o) => o.kind === kind && o.exposedAt === undefined && gameHours < o.until)) return null;
        const p = useCovertStore.getState().preview(kind, targetNationId, kind === 'SABOTAGE' ? goal : undefined);
        const def = COVERT[kind];
        return (
          <div key={kind} className="border-t border-th-hair py-1 first:border-0">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-th-row text-th-ink" title={def.about}>
                <Painted name={OP_ICON[kind]} size={24} className={p.ok ? '' : 'opacity-50 grayscale'} />{def.label}
              </span>
              <button
                disabled={!p.ok}
                onClick={() => {
                  const r = useCovertStore.getState().launch(kind, targetNationId, kind === 'SABOTAGE' ? goal : undefined);
                  setMsg(r.ok ? null : (r.reason ?? 'Not possible now'));
                }}
                title={p.ok ? `${def.about} Runs ${turnWord(def.days)}.` : p.reason}
                className={`shrink-0 rounded-th-chip border px-2 py-1 text-th-micro transition-colors ${
                  p.ok
                    ? 'border-th-ink bg-th-header text-th-ink hover:bg-th-header'
                    : 'border-th-hair bg-th-header text-th-muted'
                }`}
              >
                {money(p.cost)}
              </button>
            </div>
            <div className="mt-1 flex justify-between text-th-micro text-th-muted">
              <span title="How well placed our agents are.">reach {Math.round(p.reach * 100)}%</span>
              <span
                title="How soon they would find out it was us."
                style={{ color: p.blown ? tc.war : undefined }}
              >
                {p.blown ? `caught in ${days(p.uncoverDays)}` : `not caught in its ${turnWord(def.days)}`}
              </span>
            </div>
            {kind === 'SABOTAGE' && assets.length > 0 && (
              <select aria-label="What they go for" value={goal} onChange={(e) => setAim(e.target.value as SabotageAim)} className="mt-1 min-h-9 w-full rounded-th border border-th-hair bg-th-panel px-2 text-th-row">
                {assets.map((a) => <option key={a.aim} value={a.aim}>{SABOTAGE.aims[a.aim].label}</option>)}
              </select>
            )}
            {!p.ok && p.reason && p.reason !== 'We have too little money' && (
              <div className=" text-th-micro text-th-muted">{p.reason}</div>
            )}
          </div>
        );
      })}
      {msg && <p className="mt-1 text-th-row text-th-war">{msg}</p>}
    </div>
  );
}
