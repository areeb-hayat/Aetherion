import { useMemo } from 'react';
import { tc } from '@/config/tokens';
import { Flag } from '@/ui/Flag';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { TREATY_LABEL, SANCTION_LABEL } from '@/config/diplomacy';

import { stance } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { Cell, SectionTitle } from './parts';

/** One nation row with its stance chip. Clicking could later fly the camera. */
export function RelationRow({ id, opinion }: { id: string; opinion: number }) {
  const nation = useWorldStore((s) => s.nations.get(id));
  const band = stance(opinion);
  return (
    <div className="flex items-center gap-2 py-[3px]">
      <Flag iso2={nation?.flag ?? null} className="h-3" />
      <span className="min-w-0 flex-1 truncate font-sans text-[11.5px] text-th-ink">{nation?.name ?? id}</span>
      <span className="font-mono text-[10px] tabular-nums" style={{ color: band.color }}>
        {opinion > 0 ? '+' : ''}
        {Math.round(opinion)}
      </span>
      <span className="w-14 text-right font-mono text-[9px] uppercase tracking-wider" style={{ color: band.color }}>
        {band.label}
      </span>
    </div>
  );
}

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
    return { actor, friends, rivals, treaties, sanctions, wars, delegated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerNation, rev, nations]);

  if (!view) return null;

  return (
    <>
      {view.delegated && (
        <p className="mb-2 rounded-sm bg-th-header px-2 py-1.5 font-serif text-[10.5px] italic leading-snug text-th-muted">
          Foreign policy is conducted by {nations.get(view.actor)?.name ?? view.actor} — these are the metropole's
          relations, and yours by law.
        </p>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        <Cell label="Friendly+" value={String(view.friends.length)} accent={tc.good} />
        <Cell label="Hostile−" value={String(view.rivals.length)} accent={view.rivals.length ? tc.war : undefined} />
        <Cell label="At War" value={String(view.wars.length)} accent={view.wars.length ? tc.war : undefined} />
      </div>

      {view.wars.length > 0 && (
        <>
          <SectionTitle>Active Wars</SectionTitle>
          {view.wars.map((id) => (
            <RelationRow key={id} id={id} opinion={useDiplomacyStore.getState().opinionOf(id, view.actor)} />
          ))}
        </>
      )}

      <SectionTitle>Warmest</SectionTitle>
      {view.friends.length ? (
        view.friends.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="font-mono text-[10px] text-th-muted">No close friends — yet.</span>
      )}

      <SectionTitle>Coldest</SectionTitle>
      {view.rivals.length ? (
        view.rivals.map((r) => <RelationRow key={r.id} id={r.id} opinion={r.v} />)
      ) : (
        <span className="font-mono text-[10px] text-th-muted">No open hostility.</span>
      )}

      {view.treaties.length > 0 && (
        <>
          <SectionTitle>Treaties</SectionTitle>
          <div className="flex flex-wrap gap-1">
            {view.treaties.map(({ other, t }, i) => (
              <span key={`${other}${t}${i}`} className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[9px] text-th-ink ring-1 ring-th-hair">
                {TREATY_LABEL[t]} · {nations.get(other)?.name ?? other}
              </span>
            ))}
          </div>
        </>
      )}

      {view.sanctions.length > 0 && (
        <>
          <SectionTitle>Sanctions & Embargoes</SectionTitle>
          <div className="flex flex-wrap gap-1">
            {view.sanctions.map(({ mine, other, s }, i) => (
              <span
                key={`${other}${s}${i}`}
                className="rounded-full bg-th-header px-1.5 py-0.5 font-mono text-[9px] ring-1 ring-th-hair"
                style={{ color: mine ? tc.actionText : tc.war }}
              >
                {mine ? 'On' : 'From'} {nations.get(other)?.name ?? other} · {SANCTION_LABEL[s]}
              </span>
            ))}
          </div>
        </>
      )}

      <p className="mt-3 border-t border-th-hair pt-2 font-serif text-[10.5px] italic leading-relaxed text-th-muted">
        Pick a country in the list to open its card and act.
      </p>
    </>
  );
}

/* -------------------------------------------------------------------------- */
