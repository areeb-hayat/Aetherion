import { useMemo } from 'react';
import { FlagRing } from '@/ui/kit/pictures';
import { powerRanking } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { showNation } from '@/store/askOrder';
import { useSimStore } from '@/store/simStore';
import { borderingNations } from '@/store/unitStore';
import { Flag } from '@/ui/Flag';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { TREATY_LABEL, SANCTION_LABEL } from '@/config/diplomacy';
import { TREATY_ICON } from '@/ui/treatyIcons';
import { FlagRow } from '@/ui/Country';
import { Painted, type PaintedName } from '@/ui/icons/Painted';

import { stance } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { feelingTone, SectionTitle } from './parts';

/** One nation row with its stance chip. Clicking could later fly the camera. */
export function RelationRow({ id, opinion }: { id: string; opinion: number }) {
  const nation = useWorldStore((s) => s.nations.get(id));
  const band = stance(opinion);
  return (
    <div className="flex items-center gap-2 py-1">
      <Flag iso2={nation?.flag ?? null} className="h-3" />
      <span className="min-w-0 flex-1 truncate text-th-row text-th-ink">{nation?.name ?? id}</span>
      <span className={`text-th-row tabular-nums ${feelingTone(opinion)}`}>
        {opinion > 0 ? '+' : ''}
        {Math.round(opinion)}
      </span>
      <span className={`w-14 text-right text-th-row ${feelingTone(opinion)}`}>
        {band.label}
      </span>
    </div>
  );
}

/** One kind of tie, and the flags of all it binds us to. */
const Bound = ({ icon, label, ids }: { icon: PaintedName; label: string; ids: string[] }) => (
  <div className="flex items-start gap-2 border-b border-th-hair py-2 last:border-b-0" data-bound={icon}>
    <Painted name={icon} size={24} />
    <div className="min-w-0 flex-1"><p className="text-th-row">{label} <span className="text-th-muted">({ids.length})</span></p><FlagRow ids={ids} most={24} /></div>
  </div>
);

export function Relations() {
  const playerNation = useSessionStore((s) => s.playerNation);
  const rev = useDiplomacyStore((s) => s.rev);
  const nations = useWorldStore((s) => s.nations);

  const view = useMemo(() => {
    void rev;
    if (!playerNation) return null;
    const actor = playerActor()!;
    const d = useDiplomacyStore.getState();
    const rows: { id: string; v: number }[] = [];
    nations.forEach((_, id) => {
      if (id === actor || !isSovereign(id)) return;
      rows.push({ id, v: d.opinionOf(id, actor) }); // their view of you
    });
    rows.sort((a, b) => b.v - a.v);
    const friends = rows.filter((r) => r.v >= 30).slice(0, 6);
    const rivals = rows.filter((r) => r.v <= -30).slice(-6).reverse();
    const treaties = Object.entries(d.treaties)
      .filter(([k]) => k.split('|').includes(actor))
      .flatMap(([k, list]) => list.map((t) => ({ other: k.split('|').find((x) => x !== actor)!, t })));
    const sanctions = Object.entries(d.sanctions)
      .filter(([k]) => k.startsWith(`${actor}>`) || k.endsWith(`>${actor}`))
      .flatMap(([k, list]) => {
        const [from, to] = k.split('>');
        return list.map((s) => ({ mine: from === actor, other: from === actor ? to : from, s }));
      });
    const wars = Object.keys(d.wars)
      .filter((k) => k.split('|').includes(actor))
      .map((k) => k.split('|').find((x) => x !== actor)!);
    const delegated = playerNation !== actor;
    // on the ring: those who feel most about us, our neighbours, and the great powers
    const near = new Set(borderingNations(actor)), big = new Set(powerRanking(yearsElapsed(useSimStore.getState().gameHours)).slice(0, 8).map((r) => r.id));
    const ring = [...new Map([...rows.filter((r) => near.has(r.id) || big.has(r.id)), ...rows.slice(0, 8), ...rows.slice(-8)].map((r) => [r.id, r])).values()].slice(0, 30);
    return { actor, ring, friends, rivals, treaties, sanctions, wars, delegated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, rev, nations]);

  if (!view) return null;

  return (
    <>
      {view.delegated && (
        <p className="mb-2 rounded-th-chip bg-th-header px-2 py-2 text-th-micro leading-snug text-th-muted">
          Our foreign affairs are run by {nations.get(view.actor)?.name ?? view.actor} . These are its relations, and ours by law.
        </p>
      )}
      <FlagRing me={<Flag iso2={nations.get(view.actor)?.flag ?? null} className="h-8 rounded-th-chip" />} flags={view.ring.map((r) => ({ id: r.id, name: nations.get(r.id)?.name ?? '', opinion: r.v, says: stance(r.v).label.toLowerCase(), flag: <Flag iso2={nations.get(r.id)?.flag ?? null} className="h-4 rounded-th-chip" /> }))} onPick={showNation} />

      {view.wars.length > 0 && (
        <>
          <SectionTitle>Wars</SectionTitle>
          {view.wars.map((id) => (
            <RelationRow key={id} id={id} opinion={useDiplomacyStore.getState().opinionOf(id, view.actor)} />
          ))}
        </>
      )}

      <SectionTitle>Warmest</SectionTitle>
      {view.friends.length ? (
        view.friends.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="text-th-micro text-th-muted">No close friends yet.</span>
      )}

      <SectionTitle>Coldest</SectionTitle>
      {view.rivals.length ? (
        view.rivals.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="text-th-micro text-th-muted">No open hostility.</span>
      )}

      {view.treaties.length > 0 && (
        <>
          <SectionTitle>Treaties</SectionTitle>
          {[...new Set(view.treaties.map((x) => x.t))].map((t) => <Bound key={t} icon={TREATY_ICON[t]} label={TREATY_LABEL[t]} ids={view.treaties.filter((x) => x.t === t).map((x) => x.other)} />)}
        </>
      )}

      {view.sanctions.length > 0 && (
        <>
          <SectionTitle>Sanctions and embargoes</SectionTitle>
          {([true, false] as const).flatMap((mine) => (['SANCTIONS', 'EMBARGO'] as const).map((s) => { const ids = view.sanctions.filter((x) => x.mine === mine && x.s === s).map((x) => x.other); return ids.length > 0 && <Bound key={`${mine}${s}`} icon={s === 'EMBARGO' ? 'embargo' : 'sanction'} label={`${mine ? 'Ours' : 'Theirs'}: ${SANCTION_LABEL[s].toLowerCase()}`} ids={ids} />; }))}
        </>
      )}

    </>
  );
}

/* -------------------------------------------------------------------------- */
