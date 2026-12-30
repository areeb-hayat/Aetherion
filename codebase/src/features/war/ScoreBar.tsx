/** Who is winning, on one line from −100 to 100, and what it is made of (docs/SPEC_DOMINATION.md 12.1). */
import { netScore, scoreParts } from '@/store/peaceTable';

export function ScoreBar({ pk, us, parts = false }: { pk: string; us: string; parts?: boolean }) {
  const n = netScore(pk, us), list = parts ? scoreParts(pk, us) : [];
  return (
    <div className="war-score" data-testid="war-score">
      <div className="war-score-line" role="img" aria-label={`War score ${n}`}><i className={n < 0 ? 'is-bad' : ''} style={n < 0 ? { right: '50%', width: `${-n / 2}%` } : { left: '50%', width: `${n / 2}%` }} /><s /></div>
      <p><small>They win</small><b className={n > 0 ? 'text-th-good' : n < 0 ? 'text-th-war' : ''}>{n > 0 ? '+' : n < 0 ? '−' : ''}{Math.abs(n)}</b><small>We win</small></p>
      {list.length > 0 && <ul>{list.map((x) => <li key={x.label}><span>{x.label}</span><b className={x.points > 0 ? 'text-th-good' : 'text-th-war'}>{x.points > 0 ? '+' : '−'}{Math.abs(Math.round(x.points))}</b></li>)}</ul>}
    </div>
  );
}
