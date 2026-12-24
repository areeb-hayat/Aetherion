import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { Country, FlagRow } from '@/ui/Country';
import { Button } from '@/ui/kit';
import { useEffect, useState } from 'react';
import { showUnit } from '@/store/askOrder';
import { dropGroup, useStanding } from '@/store/standing';
import { turnWord, turnsOf, yearsWord } from '@/lib/turnText';
import { PeaceTable } from './PeaceTable';
import { UnitIcon } from '@/ui/kit/UnitIcon';
import { tc } from '@/config/tokens';
import { Flag } from '@/ui/Flag';
import { Bar } from '@/ui/Bar';
import { Tug } from '@/ui/kit/pictures';
import { colorsOf } from '@/features/hud/sides';
import { themed as color } from '@/config/themeColor';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { CATEGORIES as ARMS_CATEGORIES, CATEGORY_ORDER as ARMS_ORDER, ORDER_SIZES, LEVER_ORDER, LEVER_LABEL, type ArmsCategory } from '@/config/arms';
import { atomPace, atomWaits } from '@/store/atom';
import { STAGES, FIRST_USE, STRIKE_LABEL, STRIKE_ABOUT, type StrikeKind } from '@/config/nuclear';
import { forcesOf, importedFraction } from '@/sim/military';
import { phaseAt } from '@/sim/reverse';
import { useUnitStore} from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUIStore } from '@/store/uiStore';
import { unitName, domainOfType} from '@/sim/units';
import { UNIT_TYPES, DOMAIN_ORDER, DOMAIN_LABEL, type Domain as UnitDomain } from '@/config/units';
import { RE_PHASES } from '@/config/reverse';
import { PEACE, TRACKS, type Track } from '@/config/peace';
import { termsOf, humiliation, type Peace } from '@/sim/peace';
import { peaceOutlook } from '@/store/peaceOutlook';
import { pairKey } from '@/sim/diplomacy';
import type { War } from '@/sim/war';
import { money, pct } from '@/lib/format';
import { SectionTitle } from './parts';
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

export function ForceBar({ label, value, of, tint, icon }: { icon: PaintedName; label: string; value: number; of: number; tint: string }) {
  const share = of > 0 ? Math.max(0, Math.min(1, value / of)) : 0;
  return (
    <div className="py-1">
      <div className="flex items-center gap-2">
        <Painted name={icon} size={24} /><span className="flex-1 text-th-label text-th-muted">{label}</span>
        <span className="text-th-row tabular-nums" style={{ color: tint }}>
          {Math.round(value).toLocaleString('en-US')}
        </span>
      </div>
      <div className="mt-1 h-[3px] bg-th-header">
        <div className="h-full" style={{ width: `${share * 100}%`, background: tint }} />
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
      <div className="mt-3 border-t border-th-hair pt-3">
        <PeaceTable pk={pk} us={playerNation} />
        <div className="flex items-center justify-between gap-2">
          <p className=" text-th-micro leading-snug text-th-muted">
            No talks. The war goes on until terms are signed. Suing for peace stops the guns while we talk.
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
        {msg && <p className="mt-1 text-th-row text-th-ink">{msg}</p>}
      </div>
    );
  }

  const terms = termsOf(talks, war);
  const outlook = peaceOutlook(war, talks, playerNation), ratifyLeft = Math.max(0, PEACE.ratification.days - (gameHours - talks.since) / 24);
  const shame = humiliation(terms, playerNation);
  const conceding = talks.stage === 'FRAMEWORK';

  return (
    <div className="mt-3 border-t border-th-hair pt-3">
      <div className="flex items-baseline justify-between">
        <span className="text-th-row font-semibold text-th-ink">
          {STAGE_LABEL[talks.stage]}
          {talks.mediator &&
            ` · ${useWorldStore.getState().nations.get(talks.mediator)?.name ?? talks.mediator} hosting`}
        </span>
        {talks.stage !== 'NORMALIZATION' && (
          <span
            className="text-th-row tabular-nums"
            style={{ color: talks.stability > 0.5 ? tc.good : talks.stability > 0.25 ? tc.actionText : tc.war }}
            title="How much longer the ceasefire holds. It wears out while we disagree, and slower while points are being settled."
          >
            ceasefire {Math.round(talks.stability * 100)}% sure
          </span>
        )}
      </div>

      {talks.stage === 'CONTACT' && (
        <p className="mt-1 text-th-micro leading-snug text-th-muted">
          The approach is made and unanswered. {foeName} has {turnWord(Math.max(0, PEACE.contact.windowDays - (gameHours - talks.since) / 24))}
          to take it up, and silence is a refusal everybody will have seen.
        </p>
      )}

      {(talks.stage === 'CEASEFIRE' || talks.stage === 'FRAMEWORK' || talks.stage === 'RATIFICATION') && (
        <p className={`mt-1 text-th-row ${outlook.result === 'win' ? 'text-th-good' : outlook.result === 'lose' ? 'text-th-war' : 'text-th-muted'}`} data-testid="peace-outlook">{outlook.says}</p>
      )}

      {(talks.stage === 'CEASEFIRE' || talks.stage === 'FRAMEWORK') && (
        <>
          <PeaceTable pk={pk} us={playerNation} />
          <div className="mt-1 space-y-1">
            {TRACKS.map((t) => {
              const gap = talks.gaps[t];
              const done = gap <= PEACE.framework.agreedAt;
              const by = talks.conceded[t];
              return (
                <div key={t}>
                  <div className="flex items-baseline justify-between">
                    <span className=" text-th-micro text-th-muted">
                      {TRACK_LABEL[t]}
                      {by && (
                        <span className={by === playerNation ? 'text-th-war' : 'text-th-good'}>
                          {by === playerNation ? ' : we gave way' : ' : they gave way'}
                        </span>
                      )}
                    </span>
                    <span className="text-th-row tabular-nums" style={{ color: done ? tc.good : tc.muted }}>
                      {done ? 'agreed' : `${Math.round(gap * 100)}% apart`}
                    </span>
                  </div>
                  <Bar value={1 - gap} color={done ? tc.good : tc.action} height={3} className="mt-1" />
                  {conceding && !done && !by && (
                    <div className="mt-1 flex justify-end">
                      <FinanceButton
                        label="Give way"
                        tone="crimson"
                        onClick={() => {
                          d().concedeTrack(pk, t, playerNation);
                          setMsg('Settled on their terms. Our own parliament has to live with it.');
                        }}
                        title="Agree to what they want on this point. If a treaty gives too much away, our parliament will not sign it."
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <FinanceButton
              label="Renew the ceasefire"
              onClick={() => {
                d().renewCeasefire(pk, gameHours);
                setMsg('Signed on for another term.');
              }}
              title="A ceasefire runs out unless it is renewed."
            />
            <FinanceButton
              label="Walk away"
              tone="crimson"
              onClick={() => {
                d().abandonTalks(pk, playerNation, gameHours);
                setMsg(null);
              }}
              title={`End the talks. The fighting starts again, and they have rested too (${PEACE.ceasefire.collapseStanding} standing with every capital).`}
            />
          </div>
        </>
      )}

      {talks.stage === 'RATIFICATION' && (
        <p className="mt-1 text-th-micro leading-snug text-th-muted">
          The text is agreed and the guns are silent. Both parliaments vote on it {ratifyLeft > 0 ? `in ${turnWord(ratifyLeft)}` : 'this turn'}.{' '}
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
            <span className=" text-th-micro text-th-muted">
              {talks.schedule.payer === playerNation ? 'We pay' : 'They pay'} {money(talks.schedule.each)} a quarter
            </span>
            <span className="text-th-micro tabular-nums text-th-muted">
              {talks.schedule.paid}/{talks.schedule.of}
            </span>
          </div>
          <Bar value={talks.schedule.paid / talks.schedule.of} color={color.codeBlue} height={3} className="mt-1" />
          {talks.schedule.payer === playerNation && (
            <p className="mt-1 text-th-micro leading-snug text-th-muted">
              A missed payment breaks the treaty.
            </p>
          )}
        </div>
      )}

      {msg && <p className="mt-1 text-th-row text-th-ink">{msg}</p>}
    </div>
  );
}

/** GDD 17's first use. Only shown to a nuclear power, and it takes two clicks:
 *  the first says what will happen, the second does it. */
export function NuclearRelease({ playerNation }: { playerNation: string }) {
  useDiplomacyStore((s) => s.rev);
  const foes = Object.values(useDiplomacyStore.getState().wars).flatMap((w) => (w.attacker === playerNation ? [w.defender] : w.defender === playerNation ? [w.attacker] : []));
  return <>{foes.map((f) => <Release key={f} foe={f} />)}</>;
}
function Release({ foe }: { foe: string }) {
  useNuclearStore((s) => s.rev);
  const [armed, setArmed] = useState<StrikeKind | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const me = playerActor();
  if (!me || forcesOf(me).warheads <= 0) return null;
  const nuc = useNuclearStore.getState();
  const name = useWorldStore.getState().nations.get(foe)?.name ?? foe;

  return (
    <div className="mt-2 border border-th-war bg-th-chip-war-bg px-2 py-2">
      <p className="mb-1 text-th-row font-semibold">Nuclear weapons against {name}</p>
      <div className="flex flex-wrap items-center gap-2">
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
                setMsg(r.ok ? null : (r.reason ?? 'Not possible now'));
              }}
            />
          );
        })}
        {armed && <FinanceButton label="Stand down" onClick={() => setArmed(null)} />}
      </div>
      {armed && (
        <p className="mt-1 text-th-row text-th-ink">
          {STRIKE_ABOUT[armed]} Every state that is not our ally will join the war against us,{' '}
          {name} or whoever stands behind it will answer in kind, and world trade will fall by{' '}
          {pct(FIRST_USE.tradeDrop[armed], 0)}. This cannot be taken back.
        </p>
      )}
      {msg && <p className="mt-1 text-th-row text-th-war">{msg}</p>}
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
        <SectionTitle right={<span className="text-th-row tabular-nums text-th-war">{pct(fatigue, 0)}</span>}>
          Tired of war
        </SectionTitle>
        <p className=" text-th-micro leading-snug text-th-muted">
          People are still tired from the last war. It feeds unrest, and it takes years to fade.
        </p>
      </>
    );
  }

  return (
    <>
      <SectionTitle right={<span className="text-th-row tabular-nums text-th-war">{mine.length}</span>}>
        {mine.length === 1 ? 'At war' : 'Wars'}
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
          <div key={`${w.attacker}|${w.defender}`} className="py-2">
            <p className="mb-2 text-th-row text-th-muted">{attacking ? `We attacked ${name}` : `${name} attacked us`}, {useSimStore.getState().gameHours - w.since < 168 ? 'this turn' : `${turnWord((useSimStore.getState().gameHours - w.since) / 24)} ago`}</p>
            <Tug score={ours} leftLeft={1 - mineTired} rightLeft={1 - theirsTired} colors={colorsOf(playerNation, foe)}
              left={<Flag iso2={useWorldStore.getState().nations.get(playerNation)?.flag ?? null} className="h-5" />} right={<span className="flex items-center gap-2 text-th-row font-semibold">{name}<Flag iso2={useWorldStore.getState().nations.get(foe)?.flag ?? null} className="h-5" /></span>} />
            <p className="mt-1 text-center text-th-label text-th-muted">The columns show the will to fight on.</p>
            {/* Who else is in it. A war with a coalition in it is a different
                war, and the front bar alone cannot say so. */}
            {(w.attackerAllies.length > 0 || w.defenderAllies.length > 0) && (
              <div className="mt-1 space-y-1 text-th-row">
                {(attacking ? w.attackerAllies : w.defenderAllies).length > 0 && (
                  <div className="flex items-center gap-2 text-th-good">With us <FlagRow ids={attacking ? w.attackerAllies : w.defenderAllies} /></div>
                )}
                {(attacking ? w.defenderAllies : w.attackerAllies).length > 0 && (
                  <div className="flex items-center gap-2 text-th-war">Against us <FlagRow ids={attacking ? w.defenderAllies : w.attackerAllies} /></div>
                )}
              </div>
            )}
            <PeaceProcess war={w} playerNation={playerNation} />
          </div>
        );
      })}
      <p className="mt-1 text-th-micro leading-relaxed text-th-muted">
        Land changes hands only when terms are signed. A country that can fight no longer has to talk.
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
        <SectionTitle>Nuclear weapons programme</SectionTitle>
        <p className=" text-th-micro leading-snug text-th-muted">
          Our nuclear power stations work out the fuel and the warhead, then a missile factory builds it: about three and a half years with one of each, faster with more, {money(nuc.costPerYear(playerNation))} a year. Each stage is harder to hide. A test is heard by the whole world, which answers with sanctions and threats.
        </p>
        <div className="mt-2">
          <FinanceButton
            label="Begin a weapons programme"
            tone="crimson"
            disabled={!can.ok}
            title={can.ok ? 'There is no way to do this quietly for long.' : can.reason}
            onClick={() => {
              const r = nuc.start();
              setMsg(r.ok ? null : (r.reason ?? 'Not possible now'));
            }}
          />
        </div>
        {!can.ok && <p className="mt-1 text-th-micro text-th-muted">{can.reason}</p>}
        {msg && <p className="mt-1 text-th-row text-th-war">{msg}</p>}
      </>
    );
  }

  const stage = STAGES[p.stage];
  const working = p.stage <= 3;
  const pace = atomPace(playerNation, p.stage), yearsLeft = working ? ((1 - p.progress) * stage.years) / Math.max(1, pace) : 0, waits = p.halted ? null : atomWaits(playerNation, p.stage);
  return (
    <>
      <SectionTitle right={<span className="text-th-row text-th-war">stage {p.stage} of 5</span>}>
        Nuclear weapons programme
      </SectionTitle>
      <div title={stage.about}>
        <div className="flex items-baseline justify-between">
          <span className=" text-th-row text-th-ink">{stage.label}</span>
          <span className="text-th-micro text-th-muted">
            {p.halted ? 'halted' : working && !pace ? 'stands still' : working ? `${yearsWord(yearsLeft)} to go` : `${Math.floor(p.warheads)} warheads`}
          </span>
        </div>
        {working && <Bar value={p.progress} color={tc.war} className="mt-1" />}
        <p className="mt-1 text-th-micro leading-snug text-th-muted">{stage.about}</p>
        {waits && <p role="status" className="mt-1 text-th-label text-th-war">{waits}</p>}
        {!waits && p.stage >= 4 && <p className="mt-1 text-th-label">{pace === 1 ? 'One missile factory builds' : `${pace} missile factories build`} warheads.</p>}
      </div>
      {working && (
        <div className="mt-2 flex items-center gap-2">
          <FinanceButton
            label={p.halted ? 'Resume' : 'Halt'}
            onClick={() => nuc.setHalted(!p.halted)}
            title={p.halted ? 'Pick it up where it stopped.' : 'Stop the work and the spending. What the world has already seen, it keeps.'}
          />
          <span className="text-th-micro text-th-muted">{money(nuc.costPerYear(playerNation))} a year</span>
        </div>
      )}
    </>
  );
}

/** GDD Ch.09: buying hardware abroad. Pick what and how much; every exporter
 *  answers — who would sell, at what generation, and how soon — and the ones
 *  who will not say why. Then what we have on order, and what we have that the
 *  seller still keeps running. */
const LEVER_ICON: Record<(typeof LEVER_ORDER)[number], PaintedName> = { PARTS: 'machines', SOFTWARE: 'hacking', AMMO: 'AMMO', INTEL: 'spy', PERSONNEL: 'expel' };
const BRANCH_ICON: Record<ArmsCategory, PaintedName> = { SMALL_ARMS: 'infantry', ARMOUR: 'apc', TANKS: 'armour', AIR_DEFENCE: 'missile', AIRCRAFT: 'jet', WARSHIPS: 'ship' };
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
      <SectionTitle>Rearm a whole branch</SectionTitle>
      <p className="mb-2 text-th-row text-th-muted">Not pieces, but a lasting contract: another country equips part of our forces and keeps them in spare parts.</p>
      <div className="grid grid-cols-3 gap-2">
        {ARMS_ORDER.map((c) => (
          <button key={c} aria-pressed={c === category} title={ARMS_CATEGORIES[c].examples} onClick={() => setCategory(c)} className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-center text-th-label leading-tight ${c === category ? 'bg-th-hair font-semibold ring-2 ring-th-action' : 'bg-th-header hover:brightness-95'}`}>
            <Painted name={BRANCH_ICON[c]} size={32} />{ARMS_CATEGORIES[c].label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-th-micro leading-snug text-th-muted">
        {def.label}: {def.examples}. {turnsOf(def.months[0] * 30)}–{turnsOf(def.months[1] * 30)} turns to deliver. The seller keeps the spare parts:
        turn on them and {Math.round(def.partsDecayPerMonth * 100)}% of it stops working every four turns.
      </p>
      <div className="mt-1 flex items-center gap-1">
        {ORDER_SIZES.map((v) => (
          <button
            key={v}
            onClick={() => setSize(v)}
            className={`btn text-th-row ${
              v === size ? 'border-th-action bg-th-action text-th-onAction' : 'bg-th-header text-th-ink hover:bg-th-panel'
            }`}
          >
            {money(v)}
          </button>
        ))}
      </div>
      <div className="mt-2">
        {offers.filter((o) => o.ok).map((o) => (
          <div key={o.seller} data-seller={o.seller} className="flex min-h-11 items-center gap-2 border-b border-th-hair text-th-row">
            <Country id={o.seller} className="flex-1 font-semibold" />
            <span className="text-th-label text-th-muted" title={`Generation ${o.generation.toFixed(1)} of 5`}>{GENERATION_LABEL(o.generation)}</span>
            <Bar value={o.generation / 5} color={tc.action} height={6} className="max-w-20" />
            <span className="w-16 text-right text-th-label text-th-muted">{turnWord(o.months * 30)}</span>
            <FinanceButton label="Sign" tone="gold" onClick={() => { const r = arms.buy(o.seller, category, size); setMsg(r.ok ? null : (r.reason ?? 'Not possible now')); }} />
          </div>
        ))}
        {[...new Set(offers.filter((o) => !o.ok).map((o) => o.reason ?? 'They will not'))].map((why) => (
          <div key={why} className="flex items-center gap-3 border-b border-th-hair py-2 text-th-label text-th-muted last:border-b-0"><Painted name="armsStop" size={24} className="opacity-60" /><span className="min-w-0 flex-1">{why}<FlagRow ids={offers.filter((o) => !o.ok && (o.reason ?? 'They will not') === why).map((o) => o.seller)} /></span></div>
        ))}
      </div>
      {msg && <p className="mt-1 text-th-row text-th-war">{msg}</p>}
      {mine.length > 0 && (
        <div className="mt-2 space-y-1">
          {mine.map((c) => (
            <div key={c.id} className=" text-th-row">
              <div className="flex items-baseline justify-between">
                <span className="flex min-w-0 items-center gap-2 text-th-ink"><Painted name={BRANCH_ICON[c.category]} size={24} /><Country id={c.seller}>{name(c.seller)}: {ARMS_CATEGORIES[c.category].label.toLowerCase()}, {money(c.value)}</Country></span>
                <span className="text-th-row" style={{ color: c.readiness < 1 ? tc.war : undefined }}>
                  {c.delivered ? `${Math.round(c.readiness * 100)}% ready` : turnWord((c.due - gameHours) / 24)}
                </span>
              </div>
              {!c.delivered && <Bar value={Math.min(1, (gameHours - c.signed) / Math.max(1, c.due - c.signed))} color={tc.action} className="mt-1" />}
            </div>
          ))}
        </div>
      )}
      {suppliers.length > 0 && (
        <div className="mt-2">
          <p className="text-th-label font-semibold">Our suppliers: {Math.round(importedFraction(me ?? '') * 100)}% of our equipment is imported</p>
          {suppliers.map((l) => (
            <div key={l.seller} className="flex min-h-11 items-center gap-2 border-b border-th-hair text-th-row last:border-b-0">
              <Country id={l.seller} className="flex-1" />
              <Bar value={l.share} color={l.readiness < 1 ? tc.war : tc.action} height={6} className="max-w-28" />
              <span className="w-24 text-right tabular-nums">{Math.round(l.share * 100)}%{l.readiness < 1 ? `, ${Math.round(l.readiness * 100)}% ready` : ''}</span>
              {!arms.re.some((p) => p.buyer === me && p.seller === l.seller) && <Button icon="research" title={`Learn to make ${name(l.seller)}'s hardware ourselves`} onClick={() => setMsg(arms.reverseEngineer(l.seller).reason ?? null)}>Copy it</Button>}
            </div>
          ))}
        </div>
      )}
      {arms.re.filter((p) => p.buyer === me).map((p) => {
        const ph = phaseAt(p, gameHours);
        return (
          <div key={p.id} className="mt-1 text-th-micro text-th-muted">
            Copying {name(p.seller)}'s hardware: {ph === 'DONE' ? 'done, it is ours' : RE_PHASES[ph].label}
            {p.detected !== undefined ? ` · found out by ${name(p.seller)}` : ''}
          </div>
        );
      })}
      {customers.length > 0 && (
        <div className="mt-2 space-y-1">
          <div className=" text-th-micro text-th-muted">Countries we arm. We hold their spare parts:</div>
          {customers.map((l) => {
            const chosen = arms.chosen[`${me}>${l.buyer}`] ?? [];
            return (
              <div key={l.buyer} className=" text-th-row">
                <Country id={l.buyer}>{name(l.buyer)}: {Math.round(l.share * importedFraction(l.buyer) * 100)}% of its force</Country>
                <div className="mt-1 flex flex-wrap gap-1">
                  {LEVER_ORDER.map((lv) => {
                    const on = chosen.includes(lv);
                    return (
                      <button
                        key={lv}
                        onClick={() => arms.pullLever(l.buyer, lv, !on)}
                        aria-pressed={on} className={`flex min-h-9 items-center gap-1 border px-2 py-1 text-th-label ${on ? 'border-th-war text-th-war' : 'border-th-hair hover:bg-th-header'}`}
                      >
                        <Painted name={LEVER_ICON[lv]} size={20} />{LEVER_LABEL[lv]}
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

/** Our army as a list: the groups we have named, then every kind; a unit opens its own card, on the map. */
const DOMAIN_ICON: Record<UnitDomain, PaintedName> = { land: 'armour', air: 'jet', naval: 'ship', missile: 'missile', drone: 'drone', recon: 'camera' };
export function OrderOfBattle() {
  useUnitStore((s) => s.rev);
  const me = playerActor(), store = useUnitStore.getState(), groups = useStanding((s) => s.groups);
  useEffect(() => { if (me) useUnitStore.getState().ensureOrbat(me); }, [me]);
  const [domain, setDomain] = useState<UnitDomain>('land'), [open, setOpen] = useState<string | null>(null);
  const provinces = useWorldStore.getState().provinces, mine = store.units.filter((u) => u.nation === me), shown = mine.filter((u) => domainOfType(u.type) === domain);
  const row = 'flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header';
  return (
    <>
      {groups.length > 0 && <div className="mb-2">
        <b className="text-th-row">Our groups</b>
        {groups.map((g) => { const ids = g.ids.filter((id) => mine.some((u) => u.id === id && u.strength > 0)); return (
          <button key={g.name} className={row} onClick={() => { if (ids.length > 1) { useUIStore.setState({ topic: null, thing: null, selectedProvinceId: null }); useUnitMarkerStore.getState().setGroup(ids); } else if (ids[0]) showUnit(ids[0]); else dropGroup(g.name); }}>
            <Painted name="soldiers" size={24} /><span className="min-w-0 flex-1 truncate font-semibold">{g.name}</span><span className="text-th-label text-th-muted">{ids.length ? `${ids.length} ${ids.length === 1 ? 'unit' : 'units'}` : 'nobody left: click to forget'}</span>
          </button>
        ); })}
      </div>}
      <div className="mb-1 grid grid-cols-3 gap-1">
        {DOMAIN_ORDER.map((d) => <button key={d} aria-pressed={d === domain} onClick={() => setDomain(d)} className={`flex min-h-10 items-center justify-center gap-2 border border-th-hair px-1 text-th-label font-semibold ${d === domain ? 'bg-th-action text-th-onAction' : 'hover:bg-th-header'}`}><Painted name={DOMAIN_ICON[d]} size={24} />{DOMAIN_LABEL[d]} {mine.filter((u) => domainOfType(u.type) === d).length}</button>)}
      </div>
      {!shown.length && <p className="text-th-row text-th-muted">None of this kind.</p>}
      {[...new Set(shown.map((u) => u.type))].map((type) => { const of = shown.filter((u) => u.type === type); return (
        <div key={type}>
          <button aria-expanded={open === type} onClick={() => setOpen(open === type ? null : type)} className={row}>
            <span className="w-10 shrink-0"><UnitIcon glyph={UNIT_TYPES[type].icon} size={22} /></span><span className="min-w-0 flex-1 truncate font-semibold">{UNIT_TYPES[type].label}</span><span className="tabular-nums">{of.length}</span>
          </button>
          {open === type && of.map((u) => (
            <button key={u.id} title="Show it on the map and give orders" onClick={() => showUnit(u.id)} className="flex min-h-10 w-full flex-col justify-center border-b border-th-hair pl-6 text-left leading-tight hover:bg-th-header">
              <span className="text-th-row">{unitName(u)}</span>
              <span className="text-th-micro text-th-muted">{provinces.get(u.location)?.name ?? 'At sea'}, {Math.round(u.strength * 100)}% strong{u.order?.kind === 'EXERCISE' ? ', on exercise' : u.order ? ', under orders' : ''}</span>
            </button>
          ))}
        </div>
      ); })}
    </>
  );
}
