/**
 * A country at a glance, in the drawer (docs/SPEC_CLEAR_PLAY.md 9): who leads it, how it sees us and why, what is signed, whom it likes and loathes, how big it is.
 * It tells and does nothing: everything that can be done to a country is done at the table, one click away.
 * A dependency without its own foreign policy sees the relations its sovereign holds.
 */
import { FAITH_LAWS } from '@/config/peoples';
import { faithName, peopleName } from '@/sim/peoples';
import { faithLaw, folkOf } from '@/store/peoples';
import { useMemo } from 'react';
import { compact, money } from '@/lib/format';
import { Button } from '@/ui/kit';
import { stance, pairKey, dirKey } from '@/sim/diplomacy';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { effectiveForeignPolicyNation, controls, sovereignOf, isDependency, isSovereign, sovereigntyDescriptor } from '@/sim/sovereignty';
import { TREATY_ICON } from '@/ui/treatyIcons';
import { TREATY_LABEL, SANCTION_LABEL } from '@/config/diplomacy';
import { rankOf } from '@/store/aiTemper';
import { characterOf, whyRegard } from '@/store/regard';
import { openMeeting } from '@/store/meeting';
import { PathStrip, QuarrelTrack } from '@/features/meeting/Quarrel';
import { KnownStrip } from '@/features/meeting/Agents';
import { knownAt } from '@/store/agents';
import '@/features/meeting/meeting.css';
import { speakerFor } from '@/features/theatre/people';
import { Painted, type PaintedName } from '@/ui/icons/Painted';
import { FlagRow } from '@/ui/Country';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n))}`;
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
function Fact({ label, value }: { label: string; value: string }) {
  return <p className="flex items-baseline justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span className="text-th-muted">{label}</span><b className="text-right">{value}</b></p>;
}

export function DiplomacyCard({ targetNationId }: { targetNationId: string }) {
  const nations = useWorldStore((s) => s.nations), playerNation = useSessionStore((s) => s.playerNation), rev = useDiplomacyStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const store = useDiplomacyStore.getState(), actor = playerActor(), them = effectiveForeignPolicyNation(targetNationId), themNation = nations.get(them);

  // who else loves or loathes them
  const world = useMemo(() => {
    void rev;
    const rows: { id: string; v: number }[] = [];
    nations.forEach((_, id) => { if (id !== them && isSovereign(id)) rows.push({ id, v: useDiplomacyStore.getState().opinionOf(them, id) }); });
    rows.sort((a, b) => b.v - a.v);
    return { friends: rows.slice(0, 5).filter((r) => r.v >= 30).map((r) => r.id), rivals: rows.slice(-5).filter((r) => r.v <= -30).reverse().map((r) => r.id) };
  }, [them, rev, nations]);

  if (!actor || !playerNation || !themNation) return null;
  const theirs = store.opinionOf(them, actor), band = stance(theirs), mods = store.pairMods(actor, them), atWar = !!store.wars[pairKey(actor, them)], leader = speakerFor('headOfState', them), size = nationLedger(them);
  const seen = them === actor ? 5 : knownAt(them);
  const closed = controls(playerNation).diplomacy === 'none';
  const dep = isDependency(targetNationId) && targetNationId !== them ? sovereigntyDescriptor(targetNationId, (id) => nations.get(id)?.name) : null;
  const facts = [
    ...(atWar ? [{ icon: 'war', says: 'At war with us' }] : mods.severed ? [{ icon: 'tiesCut', says: 'Ties cut' }] : []), ...mods.treaties.map((t) => ({ icon: TREATY_ICON[t], says: TREATY_LABEL[t] })),
    ...([['Our', actor, them], ['Their', them, actor]] as const).flatMap(([who, a, b]) => (store.sanctions[dirKey(a, b)] ?? []).map((s) => ({ icon: s === 'EMBARGO' ? 'embargo' : 'sanction', says: `${who} ${SANCTION_LABEL[s].toLowerCase()}` }))),
  ] as { icon: PaintedName; says: string }[];
  return (
    <div data-testid="diplomacy" className="flex flex-col gap-2">
      {dep && <p className="text-th-label text-th-muted">{nations.get(targetNationId)?.name}: {dep}. Its foreign affairs are run from {themNation.name}.</p>}
      {closed ? <p className="bg-th-header p-2 text-th-label">{nations.get(sovereignOf(playerNation))?.name ?? 'Another country'} runs our foreign affairs. Win independence to run them ourselves.</p>
        : them !== actor && <Button kind="primary" icon="talk" data-testid="interact" className="min-h-12 w-full text-th-title" onClick={() => openMeeting(them, atWar ? 'war' : 'friendship')}>Interact</Button>}
      <div>
        <p className="flex items-baseline justify-between text-th-row"><span className="text-th-muted">They see us as</span><b className="tabular-nums">{band.label} ({signed(theirs)})</b></p>
        <div className="relative my-1 h-1.5 bg-th-header ring-1 ring-th-hair"><span className="absolute top-0 h-full" style={{ backgroundColor: band.color, left: `${Math.min(50, (theirs + 100) / 2)}%`, width: `${Math.abs(theirs) / 2}%` }} /><span className="absolute left-1/2 top-0 h-full w-px bg-th-ink" /></div>
        {whyRegard(them, actor).slice(0, 3).map((w) => <p key={w.says} data-why className="flex items-baseline justify-between gap-2 text-th-label"><span>{w.says}</span><b className={w.v > 0 ? 'text-th-good' : 'text-th-war'}>{signed(w.v)}</b></p>)}
      </div>
      {them !== actor && <QuarrelTrack them={them} />}
      {them !== actor && !atWar && <PathStrip them={them} />}
      {facts.length > 0 && <p className="flex flex-wrap gap-1">{facts.map((f) => <span key={f.says} className="inline-flex items-center gap-1 bg-th-header px-2 py-1 text-th-label font-semibold text-th-ink"><Painted name={f.icon} size={20} />{f.says}</span>)}</p>}
      <div>
        <Fact label={leader.role} value={leader.name} />
        <Fact label="Character" value={characterOf(them)} />
        {size && <Fact label="What it makes in a year" value={seen >= 1 ? money(size.gdp) : 'Agents would tell us'} />}
        <Fact label="People" value={compact(populationNow(them))} />
        {folkOf(them) && <><Fact label="Its people" value={peopleName(folkOf(them)!.c)} /><Fact label="Its faith" value={faithName(folkOf(them)!.f)} /><Fact label="Religion and the state" value={FAITH_LAWS[faithLaw(them)].label} /></>}
        <Fact label="Its forces" value={`${nth(rankOf(them))} in the world`} />
      </div>
      {them !== actor && <KnownStrip them={them} />}
      <div className="grid grid-cols-2 gap-2">
        <div><p className="pb-1 text-th-label text-th-muted">Close to</p>{world.friends.length ? <FlagRow ids={world.friends} /> : <p className="text-th-label">Nobody much</p>}</div>
        <div><p className="pb-1 text-th-label text-th-muted">At odds with</p>{world.rivals.length ? <FlagRow ids={world.rivals} /> : <p className="text-th-label">Nobody much</p>}</div>
      </div>
    </div>
  );
}
