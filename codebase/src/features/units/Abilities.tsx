/** What a unit is for, what it hurts and how well against the best there is, how far it reaches: the same for every kind there is. */
import { UPKEEP_SHARE, codeOf, modelByCode } from '@/config/models';
import { SPECS, specOf, type Hits } from '@/config/unitSpecs';
import { reachKm } from '@/sim/reach';
import { HITS_WORDS, shoreFire } from '@/sim/specFire';
import { domainOfType, type Unit } from '@/sim/units';
import { provincesReached } from '@/store/shields';
import { jobOf } from '@/config/unitJobs';
import { ROLE_LINE } from './ArmsMix';

const ORDER: Hits[] = ['soft', 'armour', 'air', 'ship', 'sub', 'structure', 'missile'];
/** The hardest any model there is hits each kind of target. */
const BEST = Object.fromEntries(ORDER.map((h) => [h, Math.max(...SPECS.map((s) => s.dmg[h] ?? 0))])) as Record<Hits, number>;

export function hitsWell(u: Unit): { what: Hits; share: number }[] {
  const s = specOf(u);
  if (!s) return [];
  const full = { ...u, strength: 1 };
  return ORDER.map((what) => ({ what, share: (s.mob === 'ship' ? shoreFire(full, what) : s.dmg[what] ?? 0) / BEST[what] })).filter((x) => x.share > 0.01);
}

export function Abilities({ u }: { u: Unit }) {
  const s = specOf(u), hits = hitsWell(u), km = reachKm(u), far = km > 0 ? provincesReached(u.location, km) : 0;
  // a unit with no row of its own: they strike nothing, so they have no fighting figures; their own model says how far and how fast
  const plain = s ? undefined : modelByCode.get(codeOf(u)), wide = plain ? provincesReached(u.location, plain.range) : 0;
  const facts: [string, string][] = [
    ...(plain ? [['Reach', plain.range > 10_000 ? 'The whole world' : wide ? `${wide.toLocaleString('en-US')} provinces` : 'Next door'], ['Upkeep', `${Math.round(UPKEEP_SHARE * 100)}% a year`]] as [string, string][] : []),
    ...(s ? [['Health', s.hp.toLocaleString('en-US')] as [string, string]] : []),
    ...(!plain && km > 0 ? [['Reach', far ? `${far.toLocaleString('en-US')} provinces` : 'Next door'] as [string, string]] : !plain && domainOfType(u.type) === 'land' ? [['Reach', 'Next door'] as [string, string]] : []),
    ...(s && domainOfType(u.type) === 'land' ? [['Speed', `${s.speed} zones a turn`] as [string, string]] : []),
    ...(s ? [['Upkeep', `${Math.round(s.upkeep.money * 100)}% a year`] as [string, string]] : []),
  ];
  return (
    <>
      <p className="text-th-row" data-testid="unit-role">{jobOf(u)?.best ?? ROLE_LINE[u.type]}</p>
      {hits.length > 0 && (
        <dl data-testid="unit-hits" title="A full bar is the best weapon there is against it" className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-th-label">
          {hits.map((h) => (
            <div key={h.what} className="contents">
              <dt className="text-th-muted">{HITS_WORDS[h.what][0].toUpperCase() + HITS_WORDS[h.what].slice(1)}</dt>
              <dd className="h-[var(--th-meter-h)] border border-th-line bg-th-panel" role="meter" aria-valuemin={0} aria-valuemax={1} aria-valuenow={h.share}><div className="h-full bg-th-action" style={{ width: `${Math.min(1, h.share) * 100}%` }} /></dd>
            </div>
          ))}
        </dl>
      )}
      {facts.length > 0 && (
        <dl data-testid="unit-spec" className="grid grid-cols-2 border-l border-t border-th-hair">
          {facts.map(([k, v]) => <div key={k} className="border-b border-r border-th-hair px-2 py-1 last:odd:col-span-2"><dt className="text-th-label text-th-muted">{k}</dt><dd className="text-th-row font-semibold tabular-nums">{v}</dd></div>)}
        </dl>
      )}
    </>
  );
}
