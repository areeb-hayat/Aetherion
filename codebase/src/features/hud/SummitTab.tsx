/**
 * The Summit / Escalation Risk panel (GDD 4.2, 8.4, 4.1), bare on purpose: how
 * near the world is to a general war, what the brakes are doing about it, and —
 * for the player — what stands in the way of stepping a war up a rung, in plain
 * words. Every figure comes from the sim; nothing is derived here.
 */
import { Painted } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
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
import { Meter, Section } from '@/ui/kit';

const btn = 'min-h-8 shrink-0 rounded-th border border-th-hair px-2 text-th-row hover:bg-th-header';
const sel = 'min-h-9 w-full rounded-th border border-th-hair bg-th-panel px-2 text-th-row text-th-ink';
const head = 'mb-1 mt-4 border-t border-th-hair pt-3 text-th-row font-semibold';

const BAND_WORDS: Record<Band, { title: string; does: string[] }> = {
  NORMAL: { title: 'Calm', does: ['Governments decide as they always do.'] },
  ELEVATED: {
    title: 'Uneasy',
    does: ['Governments look for the exit: a ceasefire is easier to accept.', 'Neutral countries begin to mediate.'],
  },
  CRISIS: {
    title: 'Crisis',
    does: ['No government will start a new war.', 'A ceasefire is much easier to accept.', 'The great powers talk in private and grow warmer.'],
  },
  EMERGENCY: {
    title: 'World summit',
    does: ['The Security Council meets on the war most likely to spread.', 'Every ceasefire is at its easiest to accept.', 'No government will start a new war.'],
  },
};

function LockList({ locks, rung, who }: { locks: Lock[]; rung: number; who: string }) {
  const blocked = locks.find((l) => l.applies && !l.ok);
  return (
    <div className="py-2">
      <div className=" text-th-row text-th-ink">
        {who} <span className="text-th-ink">{RUNG_LABEL[rung] ?? 'a wider war'}</span>{' '}
        <span className={blocked ? 'text-th-war' : 'text-th-good'}>{blocked ? 'blocked' : 'open'}</span>
      </div>
      {locks.map((l) => (
        <div key={l.id} className="mt-1 text-th-micro text-th-muted">
          <span className={!l.applies ? 'text-th-muted' : l.ok ? 'text-th-good' : 'text-th-war'}>{!l.applies ? '·' : l.ok ? '✓' : '✗'}</span>{' '}
          <span className="text-th-ink">{l.title}</span>
          {l.applies && `: ${l.now} (needs ${l.need})`}
          <div className="pl-3 text-th-micro text-th-muted">{l.why}</div>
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
    <div className=" text-th-row text-th-ink">
      <div className={head}>How near is a world war</div>
      <Meter label={words.title} value={Math.min(1, index / BANDS.emergency)} tone={band === 'NORMAL' ? 'good' : 'war'} />
      <div className="text-th-label text-th-muted" title={reading ? `The wars now, made worse by ${reading.superpower > 1 ? 'great powers in them, ' : ''}${reading.nuclear > 1 ? 'nuclear states in them, ' : ''}${reading.interlock > 1 ? 'allies drawn in' : 'nobody else yet'}` : undefined}>
        {band !== 'NORMAL' ? `So for ${turnWord(day - since)}. ` : ''}The worst so far: {Math.round(Math.min(100, (peak / BANDS.emergency) * 100))}. World summits held: {summits}.
      </div>
      <ul className="mt-1 text-th-label text-th-muted">
        {words.does.map((t) => (
          <li key={t}>{t}</li>
        ))}
        {band !== 'NORMAL' && <li>The alarm ends when this number has stayed lower for {turnWord(BRAKES.holdDays)}.</li>}
      </ul>

      <div className={head}>The wars nearest to spreading</div>
      {reading?.top.length ? (
        reading.top.map((t) => {
          const pk = Object.keys(wars).find((k) => wars[k] === t.war || (wars[k].attacker === t.war.attacker && wars[k].defender === t.war.defender));
          return (
            <div key={t.war.attacker + t.war.defender} className="mb-1 flex items-center justify-between gap-1">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2"><Country id={t.war.attacker} /><Painted name="war" size={20} title="against" /><Country id={t.war.defender} /><span className="text-th-label text-th-muted">{RUNG_LABEL[t.level] ?? 'a war'}</span></span>
              {pk && (
                <button className={btn} onClick={() => { useOrgStore.getState().tableCeasefire(pk); setMsg('The Security Council is asked to demand a ceasefire.'); }}>
                  Call for a ceasefire
                </button>
              )}
            </div>
          );
        })
      ) : (
        <div className="text-th-muted">{Object.keys(wars).length ? 'No war is close to drawing others in.' : 'The world is at peace.'}</div>
      )}
      {msg && <div className="text-th-ink">{msg}</div>}

      {mine.length > 0 && <Section id="council.next" title="The next step in our wars">
      {mine.map(([pk, w]) => {
        const r = locksForNextStep(w, me!);
        if (!r) return null;
        const now = levelOf(w, view);
        return <LockList key={pk} locks={r.locks} rung={r.rung} who={`${name(w.attacker)} against ${name(w.defender)} (now ${RUNG_LABEL[now] ?? 'a war'}), stepping up to`} />;
      })}</Section>}

      <Section id="council.whatif" title="If we went to war">
      <select className={sel} value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">choose a country</option>
        {world.filter((n) => n !== me).map((n) => (
          <option key={n} value={n}>
            {name(n)}
          </option>
        ))}
      </select>
      <label className="mt-1 block text-th-micro text-th-muted">
        <input type="checkbox" checked={undeclared} onChange={(e) => setUndeclared(e.target.checked)} /> attack without declaring war (the world will hold it against us)
      </label>
      {whatIf && <LockList locks={whatIf.locks} rung={whatIf.rung} who={`War on ${name(target)}:`} />}
      </Section>
    </div>
  );
}
