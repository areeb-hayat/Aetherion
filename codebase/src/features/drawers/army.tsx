import { recruitOptions } from '@/store/recruit';
import { useEffect, useState } from 'react';
import { tc } from '@/config/tokens';
import { Flag } from '@/ui/Flag';
import { Bar } from '@/ui/Bar';
import { themed as color } from '@/config/themeColor';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { UnitWarControls } from '@/features/war/UnitWarControls';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { CATEGORIES as ARMS_CATEGORIES, CATEGORY_ORDER as ARMS_ORDER, ORDER_SIZES, LEVER_ORDER, LEVER_LABEL, type ArmsCategory } from '@/config/arms';
import { STAGES, FIRST_USE, STRIKE_LABEL, STRIKE_ABOUT, type StrikeKind } from '@/config/nuclear';
import { forcesOf, importedFraction } from '@/sim/military';
import { phaseAt } from '@/sim/reverse';
import { useUnitStore } from '@/store/unitStore';
import { RAISED_AT, INSTALLATION_LABEL } from '@/config/installations';
import { unitName, experienceOf, earnedAwards, domainOfType } from '@/sim/units';
import { UNIT_TYPES, DOMAIN_ORDER, DOMAIN_LABEL, AWARDS, type Domain as UnitDomain } from '@/config/units';
import { RE_PHASES } from '@/config/reverse';
import { PEACE, TRACKS, type Track } from '@/config/peace';
import { termsOf, humiliation, type Peace } from '@/sim/peace';
import { pairKey } from '@/sim/diplomacy';
import type { War } from '@/sim/war';
import { money, pct } from '@/lib/format';
import { balanceColor, SectionTitle, namesOf } from './parts';
import { FinanceButton } from './nation';

/** THE PEACE PROCESS (GDD Ch.28), for one of the player's wars.
 *
 *  Built on the same three rules as the Diplomatic Post: the clock is shown,
 *  every price is named before the choice, and doing nothing is a choice with a
 *  stated consequence — which here is the loudest one in the game, because a
 *  war left alone freezes rather than settles. */
export const STAGE_LABEL: Record<Peace['stage'], string> = {
  CONTACT: 'Contact made',
  CEASEFIRE: 'Ceasefire',
  FRAMEWORK: 'Negotiating',
  RATIFICATION: 'Ratification',
  NORMALIZATION: 'Treaty in force',
};

export const TRACK_LABEL: Record<Track, string> = {
  TERRITORY: 'Territory',
  REPARATIONS: 'Reparations',
  RECOGNITION: 'Recognition',
};

/** GDD Ch.16 names the generations; the player should read the name, not 4.6. */
export const GENERATION_LABEL = (g: number) =>
  g >= 4.75 ? 'Fifth generation' : g >= 4.25 ? 'Fourth generation, modernised' : g >= 3.5 ? 'Fourth generation' : g >= 2.75 ? 'Third generation' : 'Second generation';

export function ForceBar({ label, value, of, tint }: { label: string; value: number; of: number; tint: string }) {
  const share = of > 0 ? Math.max(0, Math.min(1, value / of)) : 0;
  return (
    <div className="py-[3px]">
      <div className="flex items-baseline justify-between">
        <span className="font-sans text-[10.5px] text-th-muted">{label}</span>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: tint }}>
          {Math.round(value).toLocaleString()}
        </span>
      </div>
      <div className="mt-[3px] h-[3px] rounded-full bg-th-header">
        <div className="h-full rounded-full" style={{ width: `${share * 100}%`, background: tint }} />
      </div>
    </div>
  );
}

/** The wars the player is actually in: where the front stands and what it is
 *  costing both sides. A front at zero is the border; a country at 85% is
 *  about to give in whatever the map says. */

export function PeaceProcess({ war, playerNation }: { war: War; playerNation: string }) {
  const gameHours = useSimStore((s) => s.gameHours);
  const rev = useDiplomacyStore((s) => s.rev);
  const pk = pairKey(war.attacker, war.defender);
  const talks = useDiplomacyStore((s) => s.peace[pk]);
  const [msg, setMsg] = useState<string | null>(null);
  void rev;

  const foe = war.attacker === playerNation ? war.defender : war.attacker;
  const foeName = useWorldStore.getState().nations.get(foe)?.name ?? foe;
  const d = () => useDiplomacyStore.getState();

  // No process: the one thing worth saying is what happens if none is opened.
  if (!talks) {
    return (
      <div className="mt-1 rounded-sm border border-th-hair bg-th-header p-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="font-sans text-[10px] leading-snug text-th-muted">
            No talks. A war that simply runs out settles nothing — the guns stop, both sides keep
            their claim, and either can start again.
          </p>
          <FinanceButton
            label="Sue for peace"
            tone="gold"
            onClick={() => {
              const ch = d().openContact(pk, playerNation, gameHours);
              setMsg(
                ch === null
                  ? 'No channel is open.'
                  : ch === 'MEDIATOR'
                    ? 'A neutral capital will host. Nothing is admitted publicly.'
                    : ch === 'ALLY_RELAY'
                      ? 'The message goes privately, through an ally.'
                      : ch === 'BACKCHANNEL'
                        ? 'Our people inside their government put it straight in front of the leadership. Deniable.'
                      : `Stated publicly. Every capital now knows we want it to stop (${PEACE.contact.standing.PUBLIC} standing).`,
              );
            }}
            title="Signal that we are open to talks. A mediator or an ally relay costs nothing; a public statement admits it in front of everybody."
          />
        </div>
        {msg && <p className="mt-1 font-sans text-[10px] text-th-ink">{msg}</p>}
      </div>
    );
  }

  const terms = termsOf(talks, war);
  const shame = humiliation(terms, playerNation);
  const conceding = talks.stage === 'FRAMEWORK';

  return (
    <div className="mt-1 rounded-sm border border-th-hair bg-th-header p-1.5">
      <div className="flex items-baseline justify-between">
        <span className="font-mono text-[9px] uppercase tracking-wider text-th-ink">
          {STAGE_LABEL[talks.stage]}
          {talks.mediator &&
            ` · ${useWorldStore.getState().nations.get(talks.mediator)?.name ?? talks.mediator} hosting`}
        </span>
        {talks.stage !== 'NORMALIZATION' && (
          <span
            className="font-mono text-[9.5px] tabular-nums"
            style={{ color: talks.stability > 0.5 ? tc.good : talks.stability > 0.25 ? tc.actionText : tc.war }}
            title="How much longer the ceasefire holds. It decays while the disagreements stand, and slower while they are being settled."
          >
            holding {Math.round(talks.stability * 100)}%
          </span>
        )}
      </div>

      {talks.stage === 'CONTACT' && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-th-muted">
          The approach is made and unanswered. {foeName} has {Math.max(0, Math.ceil(PEACE.contact.windowDays - (gameHours - talks.since) / 24))} days
          to take it up, and silence is a refusal everybody will have seen.
        </p>
      )}

      {(talks.stage === 'CEASEFIRE' || talks.stage === 'FRAMEWORK') && (
        <>
          <div className="mt-1 space-y-1">
            {TRACKS.map((t) => {
              const gap = talks.gaps[t];
              const done = gap <= PEACE.framework.agreedAt;
              const by = talks.conceded[t];
              return (
                <div key={t}>
                  <div className="flex items-baseline justify-between">
                    <span className="font-sans text-[10px] text-th-muted">
                      {TRACK_LABEL[t]}
                      {by && (
                        <span className={by === playerNation ? 'text-th-war' : 'text-th-good'}>
                          {by === playerNation ? ' — conceded' : ' — they conceded'}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-[9.5px] tabular-nums" style={{ color: done ? tc.good : tc.muted }}>
                      {done ? 'agreed' : `${Math.round(gap * 100)}% apart`}
                    </span>
                  </div>
                  <Bar value={1 - gap} color={done ? tc.good : tc.action} height={3} className="mt-0.5" />
                  {conceding && !done && !by && (
                    <div className="mt-0.5 flex justify-end">
                      <FinanceButton
                        label={`Concede ${TRACK_LABEL[t].toLowerCase()}`}
                        tone="crimson"
                        onClick={() => {
                          d().concedeTrack(pk, t, playerNation);
                          setMsg('Settled on their terms. It closes the track — and our own parliament has to live with it.');
                        }}
                        title="Accept their position and close this track at once. It settles on THEIR terms, and a treaty that gives too much away is one a parliament will not ratify."
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <FinanceButton
              label="Renew the ceasefire"
              onClick={() => {
                d().renewCeasefire(pk, gameHours);
                setMsg('Signed on for another term.');
              }}
              title="Ceasefires are time-limited and lapse without explicit renewal."
            />
            <FinanceButton
              label="Walk away"
              tone="crimson"
              onClick={() => {
                d().abandonTalks(pk, playerNation, gameHours);
                setMsg(null);
              }}
              title={`End the talks. The front moves again — and they have had as long as we have to rest (${PEACE.ceasefire.collapseStanding} standing with every capital).`}
            />
          </div>
        </>
      )}

      {talks.stage === 'RATIFICATION' && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-th-muted">
          The text is agreed and goes to be ratified.{' '}
          {shame > 0.5
            ? 'It gives away a great deal, and it will be read at home as a surrender.'
            : shame > 0
              ? 'It concedes ground we argued over, and that will be noticed.'
              : 'Nothing was conceded that was not argued to a close.'}
        </p>
      )}

      {talks.stage === 'NORMALIZATION' && talks.schedule && (
        <div className="mt-1">
          <div className="flex items-baseline justify-between">
            <span className="font-sans text-[10px] text-th-muted">
              {talks.schedule.payer === playerNation ? 'We pay' : 'They pay'} {money(talks.schedule.each)} a quarter
            </span>
            <span className="font-mono text-[9.5px] tabular-nums text-th-muted">
              {talks.schedule.paid}/{talks.schedule.of}
            </span>
          </div>
          <Bar value={talks.schedule.paid / talks.schedule.of} color={color.codeBlue} height={3} className="mt-0.5" />
          {talks.schedule.payer === playerNation && (
            <p className="mt-0.5 font-sans text-[10px] leading-snug text-th-muted">
              A missed instalment breaks the treaty, and the claim it settled comes back.
            </p>
          )}
        </div>
      )}

      {msg && <p className="mt-1 font-sans text-[10px] text-th-ink">{msg}</p>}
    </div>
  );
}

/** GDD 17's first use. Only shown to a nuclear power, and it takes two clicks:
 *  the first says what will happen, the second does it. */
export function NuclearRelease({ foe }: { foe: string }) {
  useNuclearStore((s) => s.rev);
  const [armed, setArmed] = useState<StrikeKind | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const me = playerActor();
  if (!me || forcesOf(me).warheads <= 0) return null;
  const nuc = useNuclearStore.getState();
  const name = useWorldStore.getState().nations.get(foe)?.name ?? foe;

  return (
    <div className="mt-1.5 rounded-sm border border-th-war bg-th-chip-war-bg px-2 py-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {(['TACTICAL', 'STRATEGIC'] as const).map((kind) => {
          const can = nuc.canStrike(kind, foe);
          return (
            <FinanceButton
              key={kind}
              label={armed === kind ? 'Confirm release' : STRIKE_LABEL[kind]}
              tone="crimson"
              disabled={!can.ok}
              title={can.ok ? `${STRIKE_ABOUT[kind]} ${FIRST_USE.warheads[kind]} warhead${FIRST_USE.warheads[kind] > 1 ? 's' : ''}.` : can.reason}
              onClick={() => {
                if (armed !== kind) return setArmed(kind);
                const r = nuc.strike(kind, foe);
                setArmed(null);
                setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
              }}
            />
          );
        })}
        {armed && <FinanceButton label="Stand down" onClick={() => setArmed(null)} />}
      </div>
      {armed && (
        <p className="mt-1 font-sans text-[10px] leading-snug text-th-ink">
          {STRIKE_ABOUT[armed]} Every state that is not our ally will join the war against us,{' '}
          {name} or whoever stands behind it will answer in kind, and world trade will fall by{' '}
          {pct(FIRST_USE.tradeDrop[armed], 0)}. This cannot be taken back.
        </p>
      )}
      {msg && <p className="mt-1 font-sans text-[10px] text-th-war">{msg}</p>}
    </div>
  );
}

export function ActiveWars({ playerNation }: { playerNation: string }) {
  const rev = useDiplomacyStore((s) => s.rev);
  const wars = useDiplomacyStore((s) => s.wars);
  const fatigue = useDiplomacyStore((s) => s.warFatigue[playerNation] ?? 0);
  void rev;

  const mine = Object.values(wars).filter((w) => w.attacker === playerNation || w.defender === playerNation);
  if (mine.length === 0) {
    if (fatigue <= 0.02) return null;
    return (
      <>
        <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-th-war">{pct(fatigue, 0)}</span>}>
          War Weariness
        </SectionTitle>
        <p className="font-sans text-[10.5px] leading-snug text-th-muted">
          The country has not recovered from its last war. Weariness feeds unrest everywhere until it fades,
          and it fades over years.
        </p>
      </>
    );
  }

  return (
    <>
      <SectionTitle right={<span className="font-mono text-[11px] tabular-nums text-th-war">{mine.length}</span>}>
        {mine.length === 1 ? 'At War' : 'Wars'}
      </SectionTitle>
      {mine.map((w) => {
        const attacking = w.attacker === playerNation;
        const foe = attacking ? w.defender : w.attacker;
        // The front runs toward the AGGRESSOR's aims; show it from where the
        // player is standing, or a defender reads their own collapse as a win.
        const ours = attacking ? w.front : -w.front;
        const mineTired = attacking ? w.attackerExhaustion : w.defenderExhaustion;
        const theirsTired = attacking ? w.defenderExhaustion : w.attackerExhaustion;
        const name = useWorldStore.getState().nations.get(foe)?.name ?? foe;
        return (
          <div key={`${w.attacker}|${w.defender}`} className="py-1.5">
            <div className="flex items-baseline justify-between">
              <span className="font-sans text-[11.5px] text-th-ink">
                {attacking ? 'Invading' : 'Invaded by'} {name}
              </span>
              <span className="font-mono text-[11px] tabular-nums" style={{ color: balanceColor(ours) }}>
                {ours >= 0 ? '+' : ''}{Math.round(ours)}
              </span>
            </div>
            {/* The front, with the border at the centre. */}
            <div className="relative mt-1 h-[4px] rounded-full bg-th-header">
              <div
                className="absolute top-0 h-full rounded-full"
                style={{
                  left: ours >= 0 ? '50%' : `${50 + ours / 2}%`,
                  width: `${Math.abs(ours) / 2}%`,
                  background: ours >= 0 ? tc.good : tc.war,
                }}
              />
              <div className="absolute left-1/2 top-[-2px] h-[8px] w-px bg-th-header" />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9.5px] tabular-nums text-th-muted">
              <span title="How much the war is costing you at home">our exhaustion {pct(mineTired, 0)}</span>
              <span title="How much it is costing them">theirs {pct(theirsTired, 0)}</span>
            </div>
            {/* Who else is in it. A war with a coalition in it is a different
                war, and the front bar alone cannot say so. */}
            {(w.attackerAllies.length > 0 || w.defenderAllies.length > 0) && (
              <div className="mt-1 space-y-0.5 font-sans text-[10px] leading-snug">
                {(attacking ? w.attackerAllies : w.defenderAllies).length > 0 && (
                  <div className="text-th-good">With us: {namesOf(attacking ? w.attackerAllies : w.defenderAllies)}</div>
                )}
                {(attacking ? w.defenderAllies : w.attackerAllies).length > 0 && (
                  <div className="text-th-war">Against us: {namesOf(attacking ? w.defenderAllies : w.attackerAllies)}</div>
                )}
              </div>
            )}
            <NuclearRelease foe={foe} />
            <PeaceProcess war={w} playerNation={playerNation} />
          </div>
        );
      })}
      <p className="mt-1 font-serif text-[10.5px] italic leading-relaxed text-th-muted">
        Wars end at the front, at home, or at a table — and only the table settles anything. A war left to run
        out freezes: the guns stop, both sides keep their claim, and either can start again.
      </p>
    </>
  );
}

/** GDD Ch.17: our own weapons programme. Every stage is louder than the one
 *  before, and the panel says so BEFORE the player commits — the whole point
 *  of the stage table is that a programme is a sequence of choices made in
 *  front of a watching world. */
export function NuclearProgramme({ playerNation, hasDeterrent }: { playerNation: string; hasDeterrent: boolean }) {
  // The store's revision turns daily while a programme runs, which is the
  // grain progress moves at.
  useNuclearStore((s) => s.rev);
  const nuc = useNuclearStore.getState();
  const p = nuc.programmes[playerNation];
  const [msg, setMsg] = useState<string | null>(null);
  if (hasDeterrent && !p) return null;

  if (!p) {
    const can = nuc.canStart();
    return (
      <>
        <SectionTitle>Nuclear Programme</SectionTitle>
        <p className="font-sans text-[10.5px] leading-snug text-th-muted">
          Five stages, about ten years, {money(nuc.costPerYear(playerNation))} a year. Each stage is louder than the
          last: enrichment is heard only by the best services, missile tests by everyone who looks, and a test by the
          whole world — which answers with sanctions, an ultimatum, and at the end an embargo.
        </p>
        <div className="mt-1.5">
          <FinanceButton
            label="Begin a weapons programme"
            tone="crimson"
            disabled={!can.ok}
            title={can.ok ? 'There is no way to do this quietly for long.' : can.reason}
            onClick={() => {
              const r = nuc.start();
              setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
            }}
          />
        </div>
        {!can.ok && <p className="mt-1 font-sans text-[10px] text-th-muted">{can.reason}</p>}
        {msg && <p className="mt-1 font-sans text-[10px] text-th-war">{msg}</p>}
      </>
    );
  }

  const stage = STAGES[p.stage];
  const working = p.stage <= 3;
  const yearsLeft = working ? (1 - p.progress) * stage.years : 0;
  return (
    <>
      <SectionTitle right={<span className="font-mono text-[10px] text-th-war">stage {p.stage} of 5</span>}>
        Nuclear Programme
      </SectionTitle>
      <div title={stage.about}>
        <div className="flex items-baseline justify-between">
          <span className="font-sans text-[10.5px] text-th-ink">{stage.label}</span>
          <span className="font-mono text-[10px] text-th-muted">
            {p.halted ? 'halted' : working ? `${yearsLeft.toFixed(1)} yr to go` : `${Math.floor(p.warheads)} warheads`}
          </span>
        </div>
        {working && <Bar value={p.progress} color={tc.war} className="mt-0.5" />}
        <p className="mt-1 font-sans text-[10px] leading-snug text-th-muted">{stage.about}</p>
      </div>
      {working && (
        <div className="mt-1.5 flex items-center gap-1.5">
          <FinanceButton
            label={p.halted ? 'Resume' : 'Halt'}
            onClick={() => nuc.setHalted(!p.halted)}
            title={p.halted ? 'Pick it up where it stopped.' : 'Stop the work and the spending. What the world has already seen, it keeps.'}
          />
          <span className="font-mono text-[9.5px] text-th-muted">{money(nuc.costPerYear(playerNation))}/yr</span>
        </div>
      )}
    </>
  );
}

/** GDD Ch.09: buying hardware abroad. Pick what and how much; every exporter
 *  answers — who would sell, at what generation, and how soon — and the ones
 *  who will not say why. Then what we have on order, and what we have that the
 *  seller still keeps running. */
export function Procurement() {
  useArmsStore((s) => s.rev);
  useDiplomacyStore((s) => s.rev);
  const gameHours = useSimStore((s) => s.gameHours);
  const [category, setCategory] = useState<ArmsCategory>('ARMOUR');
  const [size, setSize] = useState(ORDER_SIZES[1]);
  const [msg, setMsg] = useState<string | null>(null);
  const arms = useArmsStore.getState();
  const offers = arms.offers(category, size);
  const nations = useWorldStore.getState().nations;
  const name = (id: string) => nations.get(id)?.name ?? id;
  const me = playerActor();
  const mine = arms.contracts.filter((c) => c.buyer === me);
  const suppliers = arms.web.filter((l) => l.buyer === me);
  const customers = arms.customers();
  const def = ARMS_CATEGORIES[category];

  return (
    <>
      <SectionTitle>Arms Procurement</SectionTitle>
      <div className="flex flex-wrap gap-1">
        {ARMS_ORDER.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            title={ARMS_CATEGORIES[c].examples}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
              c === category ? 'border-th-ink bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'
            }`}
          >
            {ARMS_CATEGORIES[c].label.split(' ')[0]}
          </button>
        ))}
      </div>
      <p className="mt-1 font-sans text-[10px] leading-snug text-th-muted">
        {def.label}: {def.examples}. {def.months[0]}–{def.months[1]} months to deliver. The seller keeps the spare parts —
        turn on them and {Math.round(def.partsDecayPerMonth * 100)}% of it stops working each month.
      </p>
      <div className="mt-1 flex items-center gap-1">
        {ORDER_SIZES.map((v) => (
          <button
            key={v}
            onClick={() => setSize(v)}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9.5px] ${
              v === size ? 'border-th-ink bg-th-action text-th-onAction' : 'border-th-hair text-th-muted hover:text-th-ink'
            }`}
          >
            {money(v)}
          </button>
        ))}
      </div>
      <div className="mt-1.5 space-y-0.5">
        {offers.map((o) => (
          <div key={o.seller} className="flex items-center justify-between gap-2" title={o.reason}>
            <span className={`flex items-center gap-1.5 font-sans text-[10.5px] ${o.ok ? 'text-th-ink' : 'text-th-muted'}`}>
              <Flag iso2={nations.get(o.seller)?.flag ?? null} className="h-3" />
              {name(o.seller)}
            </span>
            {o.ok ? (
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-[9.5px] text-th-muted">Gen {o.generation.toFixed(1)} · {Math.round(o.months)} mo</span>
                <FinanceButton
                  label="Sign"
                  tone="gold"
                  onClick={() => {
                    const r = arms.buy(o.seller, category, size);
                    setMsg(r.ok ? null : (r.reason ?? 'Unavailable'));
                  }}
                />
              </span>
            ) : (
              <span className="max-w-[55%] truncate font-sans text-[9.5px] text-th-muted">{o.reason}</span>
            )}
          </div>
        ))}
      </div>
      {msg && <p className="mt-1 font-sans text-[10px] text-th-war">{msg}</p>}
      {mine.length > 0 && (
        <div className="mt-2 space-y-1">
          {mine.map((c) => (
            <div key={c.id} className="font-sans text-[10px] leading-snug">
              <div className="flex items-baseline justify-between">
                <span className="text-th-ink">
                  {money(c.value)} {ARMS_CATEGORIES[c.category].label.toLowerCase()} · {name(c.seller)}
                </span>
                <span className="font-mono text-[9.5px]" style={{ color: c.readiness < 1 ? tc.war : undefined }}>
                  {c.delivered ? `${Math.round(c.readiness * 100)}% ready` : `${Math.max(0, Math.ceil((c.due - gameHours) / (30 * 24)))} mo`}
                </span>
              </div>
              {!c.delivered && <Bar value={Math.min(1, (gameHours - c.signed) / Math.max(1, c.due - c.signed))} color={tc.action} className="mt-0.5" />}
            </div>
          ))}
        </div>
      )}
      {suppliers.length > 0 && (
        <div className="mt-2 font-sans text-[10px] leading-snug text-th-muted">
          Our suppliers ({Math.round(importedFraction(me ?? '') * 100)}% of our equipment is imported):{' '}
          {suppliers.map((l) => `${name(l.seller)} ${Math.round(l.share * 100)}%${l.readiness < 1 ? ` (${Math.round(l.readiness * 100)}% ready)` : ''}`).join(' · ')}
          <div className="mt-0.5 flex flex-wrap gap-1">
            {suppliers.filter((l) => !arms.re.some((p) => p.buyer === me && p.seller === l.seller)).map((l) => (
              <FinanceButton key={l.seller} label={`Copy ${name(l.seller)}'s hardware`} tone="gold" onClick={() => setMsg(arms.reverseEngineer(l.seller).reason ?? null)} />
            ))}
          </div>
        </div>
      )}
      {arms.re.filter((p) => p.buyer === me).map((p) => {
        const ph = phaseAt(p, gameHours);
        return (
          <div key={p.id} className="mt-1 font-sans text-[10px] text-th-muted">
            Copying {name(p.seller)}'s hardware: {ph === 'DONE' ? 'done — it is ours' : RE_PHASES[ph].label}
            {p.detected !== undefined ? ` · found out by ${name(p.seller)}` : ''}
          </div>
        );
      })}
      {customers.length > 0 && (
        <div className="mt-2 space-y-0.5">
          <div className="font-sans text-[10px] text-th-muted">States we arm — we keep their parts:</div>
          {customers.map((l) => {
            const chosen = arms.chosen[`${me}>${l.buyer}`] ?? [];
            return (
              <div key={l.buyer} className="font-sans text-[10px]">
                <span className="text-th-ink">
                  {name(l.buyer)} · {Math.round(l.share * importedFraction(l.buyer) * 100)}% of its force
                </span>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {LEVER_ORDER.map((lv) => {
                    const on = chosen.includes(lv);
                    return (
                      <button
                        key={lv}
                        onClick={() => arms.pullLever(l.buyer, lv, !on)}
                        className={`rounded-sm border px-1 py-0.5 font-mono text-[9px] ${on ? 'border-th-war text-th-war' : 'border-th-hair text-th-muted hover:text-th-ink'}`}
                      >
                        {on ? '✓ ' : ''}{LEVER_LABEL[lv]}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** WAR_MODEL slice 1: the player's units — bare, to be redesigned. Rename,
 *  exercise (alone or with a partner), confer what a unit has earned. */
export function OrderOfBattle() {
  useUnitStore((s) => s.rev);
  const me = playerActor();
  const store = useUnitStore.getState();
  useEffect(() => {
    if (me) useUnitStore.getState().ensureOrbat(me);
  }, [me]);
  const [domain, setDomain] = useState<UnitDomain>('land');
  const [open, setOpen] = useState<string | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [partner, setPartner] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const provinces = useWorldStore.getState().provinces;
  const nations = useWorldStore.getState().nations;
  const mine = store.units.filter((u) => u.nation === me);
  const shown = mine.filter((u) => domainOfType(u.type) === domain);
  const partners = store.exercisePartners();
  return (
    <>
      <div className="flex flex-wrap gap-1">
        {DOMAIN_ORDER.map((d) => (
          <button
            key={d}
            onClick={() => setDomain(d)}
            className={`rounded-sm border px-1.5 py-0.5 font-mono text-[9px] uppercase ${d === domain ? 'border-th-ink text-th-ink' : 'border-th-hair text-th-muted'}`}
          >
            {DOMAIN_LABEL[d]} {mine.filter((u) => domainOfType(u.type) === d).length}
          </button>
        ))}
      </div>
      {partners.length > 0 && (
        <div className="mt-1 font-sans text-[10px] text-th-muted">
          Joint exercises with{' '}
          <select value={partner} onChange={(e) => setPartner(e.target.value)} className="bg-transparent text-th-ink">
            <option value="">(alone)</option>
            {partners.map((p) => (
              <option key={p} value={p}>{nations.get(p)?.name ?? p}</option>
            ))}
          </select>
        </div>
      )}
      {msg && <p className="mt-1 font-sans text-[10px] text-th-war">{msg}</p>}
      <div className="mt-1 space-y-0.5">
        {[...new Set(shown.map((u) => u.type))].map((type) => {
          const of = shown.filter((u) => u.type === type);
          return (
            <div key={type}>
              <button aria-expanded={group === type} onClick={() => setGroup(group === type ? null : type)} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header">
                <span className="w-8 shrink-0 font-mono text-th-label">{UNIT_TYPES[type].icon}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{UNIT_TYPES[type].label}</span>
                <span className="font-mono tabular-nums">×{of.length}</span>
              </button>
              {group === type && of.map((u) => (
          <div key={u.id} className="font-sans text-[10px] leading-snug">
            <div className="flex items-center justify-between gap-1">
              <span className="flex min-w-0 items-center gap-1">
                <span className="w-6 shrink-0 font-mono text-[9px] text-th-ink">{UNIT_TYPES[u.type].icon}</span>
                {editing === u.id ? (
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => { store.rename(u.id, draft); setEditing(null); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { store.rename(u.id, draft); setEditing(null); } }}
                    className="w-32 bg-transparent text-th-ink outline outline-1 outline-th-hair"
                  />
                ) : (
                  <span className="truncate text-th-ink" title="Click to rename" onClick={() => { setEditing(u.id); setDraft(u.customName ?? ''); }}>
                    {unitName(u)}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono text-[9px] text-th-muted">
                {provinces.get(u.location)?.name ?? '?'} · xp {Math.round(experienceOf(u.record) * 100)}%{u.awards.length ? ` · ★${u.awards.length}` : ''}
                {u.order ? ' · exercising' : ''}
              </span>
            </div>
            <div className="ml-7 flex flex-wrap gap-1">
              {!u.order && (
                <button className="font-mono text-[9px] text-th-muted hover:text-th-ink" onClick={() => setMsg(store.exercise(u.id, partner || undefined).reason ?? null)}>
                  {partner ? 'joint exercise' : 'exercise'}
                </button>
              )}
              {(domain === 'air' || domain === 'naval' || domain === 'missile') && !u.order && (
                <select
                  value=""
                  onChange={(e) => e.target.value && setMsg(store.rebase(u.id, Number(e.target.value)).reason ?? null)}
                  className="bg-transparent font-mono text-[9px] text-th-muted"
                >
                  <option value="">rebase…</option>
                  {store.installations
                    .filter((i) => i.nation === me && i.kind === (domain === 'naval' ? 'NAVAL_YARD' : 'AIR_BASE') && i.province !== u.location)
                    .map((i) => (
                      <option key={i.id} value={i.province}>{provinces.get(i.province)?.name} {store.occupancy(i)}/{store.capacity(i)}</option>
                    ))}
                </select>
              )}
              {domainOfType(u.type) === 'land' && (<button className="font-mono text-[9px] text-th-ink" onClick={() => setOpen(open === u.id ? null : u.id)}>{open === u.id ? 'hide war' : 'war'}</button>)}
              {earnedAwards(u).map((a) => (
                <button key={a} className="font-mono text-[9px] text-th-ink" onClick={() => setMsg(store.confer(u.id, a).reason ?? null)}>
                  confer {AWARDS[a].label}
                </button>
              ))}
            </div>
            {open === u.id && <div className="ml-7"><UnitWarControls u={u} /></div>}
          </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Bases for the domain on show, with what each can raise (bare). */
export function Installations({ domain, onMsg }: { domain: UnitDomain; onMsg: (m: string | null) => void }) {
  useUnitStore((s) => s.rev);
  const selected = useUIStore((s) => s.selectedProvinceId);
  const me = playerActor();
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const kind = RAISED_AT[domain];
  const mine = store.installations.filter((i) => i.nation === me && i.kind === kind);
  // A drone or a satellite is raised at an air base, beside the aircraft and missiles.
  const options = recruitOptions(me ?? '').filter((o) => RAISED_AT[o.domain as UnitDomain] === kind && (domain !== 'air' || o.domain !== 'missile') && (domain !== 'missile' || o.domain === 'missile'));
  return (
    <div className="mt-1 font-sans text-[10px] text-th-muted">
      <div>{INSTALLATION_LABEL[kind]}s ({mine.length}):</div>
      <div className="max-h-28 overflow-y-auto">
        {mine.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-1">
            <span className="text-th-ink">{provinces.get(i.province)?.name}</span>
            <span className="font-mono text-[9px]">{store.occupancy(i)}/{store.capacity(i)}</span>
            <select className="max-w-32 bg-transparent font-mono text-[9px]" value="" aria-label={`Raise at ${provinces.get(i.province)?.name}`}
              onChange={(e) => {
                const o = options.find((x) => x.code === e.target.value);
                if (o) onMsg(store.raise(o.type, i.province, o.code).reason ?? null);
              }}>
              <option value="">raise…</option>
              {options.map((o) => (
                <option key={o.code} value={o.code} disabled={!o.ok} title={o.reason}>
                  {o.name} {Number.isFinite(o.cost) ? money(o.cost) : ''}{o.ok ? '' : ` (${o.reason})`}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
      {kind === 'ACADEMY' && selected !== null && provinces.get(selected)?.nationId === me && (
        <button className="font-mono text-[9px] text-th-ink" onClick={() => onMsg(store.buildAcademy(selected).reason ?? null)}>
          found an academy in {provinces.get(selected)?.name} ({money(store.academyCost(selected))})
        </button>
      )}
    </div>
  );
}
