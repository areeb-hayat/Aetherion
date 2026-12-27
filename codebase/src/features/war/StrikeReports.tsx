/** The strikes of this turn and the last ones, ours and theirs: what was aimed at, how it went, and how it stands there now. */
import { showPlace } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { useAccount } from '@/store/accountState';
import { nationSays, strikeNotes, strikeSum, targetNow, type StrikeNote } from '@/store/strikeBook';
import { useSimStore } from '@/store/simStore';
import { Painted } from '@/ui/icons/Painted';

const WORD = { hit: 'Hit', repelled: 'Turned back', intercepted: 'Stopped', miss: 'Missed', destroyed: 'Destroyed', taken: 'Taken' } as const;
const SIGN = { air: 'jet', missile: 'missile', ground: 'gun', naval: 'ship', nuke: 'missile', terror: 'siren' } as const;

function Row({ n, ours }: { n: StrikeNote; ours: boolean }) {
  const good = (n.outcome === 'hit') === ours, now = targetNow(n);
  return (
    <li className="border-b border-th-hair py-2 last:border-b-0" data-testid="strike-report">
      <button data-noorder onClick={() => showPlace(n.pid)} title="Show it on the map" className="flex w-full items-center gap-2 bg-transparent text-left text-th-row hover:underline"><Painted name={SIGN[n.kind]} size={20} /><b className="min-w-0 flex-1 truncate">{n.where.replace(/^./, (c) => c.toUpperCase())}</b><b className={`shrink-0 ${good ? 'text-th-good' : 'text-th-war'}`}>{WORD[n.outcome]}</b></button>
      <p className="mt-1 text-th-label">{ours ? n.with.join(', ') : nationSays(n.side)}. {n.says}{n.kind === 'air' && ` ${n.lost ? `${n.lost} aircraft ${ours ? 'lost' : 'shot down'}` : ours ? 'No aircraft lost' : 'None shot down'}${n.downed ? `, ${n.downed} of ${ours ? 'theirs shot down' : 'ours lost'}` : ''}.`} {n.notes.join(' ')}</p>
      {now && <p className="mt-1 text-th-label text-th-muted">{now}</p>}
    </li>
  );
}

export function StrikeReports() {
  useAccount((s) => s.strikes); const h = useSimStore((s) => s.gameHours), me = playerActor(), all = strikeNotes(), turns = [...new Set(all.map((n) => Math.floor(n.at / 168)))].sort((a, b) => b - a), now = Math.floor(h / 168);
  if (!all.length) return <p className="text-th-row text-th-muted">No strikes in the last turns. Pick a squadron or a missile battery, then click a zone of the enemy's.</p>;
  return <>{turns.map((t) => (['ours', 'theirs'] as const).map((who) => {
    const l = all.filter((n) => Math.floor(n.at / 168) === t && (n.side === me) === (who === 'ours')); if (!l.length) return null;
    return <section key={`${t}${who}`} className="mb-4"><h3 className="text-th-row font-semibold">{who === 'ours' ? 'Our strikes' : 'Their strikes on us'}, {t === now ? 'this turn' : t === now - 1 ? 'last turn' : `turn ${t + 1}`}: {strikeSum(l)}</h3><ul>{l.map((n, i) => <Row key={i} n={n} ours={who === 'ours'} />)}</ul></section>;
  }))}</>;
}
