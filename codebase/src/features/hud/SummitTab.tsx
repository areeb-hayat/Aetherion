/**
 * The Summit / Escalation Risk panel (GDD 4.2, 8.4, 4.1), bare on purpose: how
 * near the world is to a general war, what the brakes are doing about it, and —
 * for the player — what stands in the way of stepping a war up a rung, in plain
 * words. Every figure comes from the sim; nothing is derived here.
 */
import { turnWord } from '@/lib/turnText';
import { useMemo, useState } from 'react';
import { useWwpiStore } from '@/store/wwpiStore';
import { useOrgStore, sovereigns } from '@/store/orgStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { BANDS, BRAKES, type Band } from '@/config/wwpi';
import { RUNG_LABEL } from '@/config/escalation';
import { levelOf } from '@/sim/wwpi';
import { viewNow } from '@/store/wwpiStore';
import { belligerents } from '@/sim/war';
import { locksForDeclaring, locksForNextStep } from '@/sim/escalationNow';
import type { Lock } from '@/sim/escalation';

const btn = 'rounded-[3px] border border-th-hair px-1.5 py-0.5 font-sans text-[10px] uppercase tracking-[0.08em] text-th-ink hover:border-th-ink hover:text-th-ink';
const sel = 'w-full rounded-[3px] border border-th-hair bg-th-header px-1 py-0.5 font-mono text-[10px] text-th-ink';
const head = 'mb-1 mt-2 font-display text-[9px] uppercase tracking-[0.2em] text-th-ink';

const BAND_WORDS: Record<Band, { title: string; does: string[] }> = {
  NORMAL: { title: 'Calm', does: ['Governments decide as they always do.'] },
  ELEVATED: {
    title: 'Elevated caution',
    does: ['Governments look for the exit: a ceasefire is easier to accept.', 'Neutral countries begin to mediate.'],
  },
  CRISIS: {
    title: 'Crisis',
    does: ['No government will start a new war.', 'A ceasefire is much easier to accept.', 'The great powers have opened back-channels and are warming to each other.'],
  },
  EMERGENCY: {
    title: 'Global Crisis Summit',
    does: ['The Security Council is in emergency session on the war nearest to spreading.', 'Every ceasefire is at its easiest to accept.', 'No government will start a new war.'],
  },
};

function LockList({ locks, rung, who }: { locks: Lock[]; rung: number; who: string }) {
  const blocked = locks.find((l) => l.applies && !l.ok);
  return (
    <div className="mb-1.5 rounded-sm border border-th-hair bg-th-header p-1.5">
      <div className="font-sans text-[11px] text-th-ink">
        {who} — <span className="text-th-ink">{RUNG_LABEL[rung] ?? 'a wider war'}</span>{' '}
        <span className={blocked ? 'text-th-war' : 'text-th-good'}>{blocked ? 'blocked' : 'open'}</span>
      </div>
      {locks.map((l) => (
        <div key={l.id} className="mt-0.5 font-mono text-[10px] text-th-muted">
          <span className={!l.applies ? 'text-th-muted' : l.ok ? 'text-th-good' : 'text-th-war'}>{!l.applies ? '·' : l.ok ? '✓' : '✗'}</span>{' '}
          <span className="text-th-ink">{l.title}</span>
          {l.applies && ` — ${l.now} (needs ${l.need})`}
          <div className="pl-3 text-[10px] text-th-muted">{l.why}</div>
        </div>
      ))}
    </div>
  );
}

export function SummitTab() {
  const hours = useSimStore((s) => s.gameHours);
  const wars = useDiplomacyStore((s) => s.wars);
  const { band, peak, summits, since, reading } = useWwpiStore();
  const me = playerActor();
  const nations = useWorldStore((s) => s.nations);
  const name = (id: string) => nations.get(id)?.name ?? id;
  const day = Math.floor(hours / 24);
  const [target, setTarget] = useState('');
  const [undeclared, setUndeclared] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const world = useMemo(() => sovereigns().sort((a, b) => name(a).localeCompare(name(b))), [nations]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = BAND_WORDS[band];
  const index = reading?.index ?? 0;
  const view = viewNow(day);
  const mine = Object.entries(wars).filter(([, w]) => me && belligerents(w, 'attacker').concat(belligerents(w, 'defender')).includes(me));
  const whatIf = me && target ? locksForDeclaring(me, target, undeclared) : null;

  return (
    <div className="font-sans text-[11px] text-th-ink">
      <div className={head}>How near is a world war</div>
      <div className="text-[13px]">
        <span className="text-th-ink">{Math.round(index)}</span> of {BANDS.emergency}+ · {words.title}
      </div>
      <div className="font-mono text-[10px] text-th-muted">
        {band !== 'NORMAL' ? `held ${turnWord(day - since)} · ` : ''}peak {Math.round(peak)} · summits held {summits}
      </div>
      {reading && (
        <div className="font-mono text-[10px] text-th-muted">
          wars burning {reading.sum} × great powers {reading.superpower.toFixed(2)} × nuclear states {reading.nuclear.toFixed(2)} × allies drawn in {reading.interlock.toFixed(2)}
        </div>
      )}
      <ul className="mt-1 list-disc pl-4 text-[10px] text-th-muted">
        {words.does.map((t) => (
          <li key={t}>{t}</li>
        ))}
        {band !== 'NORMAL' && <li>A call for calm is not called off until the index has stayed lower for {turnWord(BRAKES.holdDays)}.</li>}
      </ul>

      <div className={head}>The wars nearest to spreading</div>
      {reading?.top.length ? (
        reading.top.map((t) => {
          const pk = Object.keys(wars).find((k) => wars[k] === t.war || (wars[k].attacker === t.war.attacker && wars[k].defender === t.war.defender));
          return (
            <div key={t.war.attacker + t.war.defender} className="mb-1 flex items-center justify-between gap-1">
              <span>
                {name(t.war.attacker)} against {name(t.war.defender)} — {RUNG_LABEL[t.level] ?? 'a war'}
              </span>
              {pk && (
                <button className={btn} onClick={() => { useOrgStore.getState().tableCeasefire(pk); setMsg('A ceasefire demand is tabled at the Security Council.'); }}>
                  Call for a ceasefire
                </button>
              )}
            </div>
          );
        })
      ) : (
        <div className="text-th-muted">The world is at peace.</div>
      )}
      {msg && <div className="text-th-ink">{msg}</div>}

      <div className={head}>Your wars: what stands in the way of the next step</div>
      {mine.length === 0 && <div className="text-th-muted">You are not at war.</div>}
      {mine.map(([pk, w]) => {
        const r = locksForNextStep(w, me!);
        if (!r) return null;
        const now = levelOf(w, view);
        return <LockList key={pk} locks={r.locks} rung={r.rung} who={`${name(w.attacker)} against ${name(w.defender)} (now ${RUNG_LABEL[now] ?? 'a war'}), stepping up to`} />;
      })}

      <div className={head}>If you went to war with…</div>
      <select className={sel} value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">choose a country</option>
        {world.filter((n) => n !== me).map((n) => (
          <option key={n} value={n}>
            {name(n)}
          </option>
        ))}
      </select>
      <label className="mt-1 block text-[10px] text-th-muted">
        <input type="checkbox" checked={undeclared} onChange={(e) => setUndeclared(e.target.checked)} /> attack without a declaration (no grounds needed — the world will say so)
      </label>
      {whatIf && <LockList locks={whatIf.locks} rung={whatIf.rung} who={`War on ${name(target)}`} />}
    </div>
  );
}
