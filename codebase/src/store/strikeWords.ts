/** What a strike would do, in plain words. */
import { bagWords } from '@/features/hud/bagWords';
import type { HitResult } from '@/store/buildings';
import type { StrikePlan } from '@/store/zoneStrike';

const pct = (x: number): number => Math.round(x * 100);
/** The least and most aircraft a raid is likely to cost, whole ones. */
export const lostSpan = (fair: number, of: number): [number, number] => [Math.floor(fair * 0.4), Math.min(of, fair < 0.05 ? 0 : Math.ceil(fair * 1.6))];
/** What a strike would do, in plain words: what it hits, what may be lost, what is in the way, what it takes. */
export function strikeSays(p: Omit<StrikePlan, 'zone'>, sea = false): string {
  const parts: string[] = [`${pct(p.chance)}% chance to hit`];
  {
    for (const u of p.units.slice(0, 3)) parts.push(`${u.name}: ${pct(u.lo)} to ${pct(u.hi)}% lost${u.dug ? ', under cover' : ''}`);
    if (p.units.length > 3) parts.push(`and ${p.units.length - 3} more units`);
    const flat = [p.base, p.building, ...(p.shares ?? []), ...(p.rising ? [{ name: p.rising, next: 'lost' as const }] : [])].filter((x) => !!x), of = (n: HitResult) => flat.filter((x) => x.next === n).map((x) => x.name.toLowerCase()).join(', ');
    if (of('damaged')) parts.push(`knocks out: ${of('damaged')}`);
    if (of('lost')) parts.push(`still being built, a hit ends it: ${of('lost')}`);
    if (of('undone')) parts.push(`under repair, a hit undoes it: ${of('undone')}`);
    if (of('worse')) parts.push(`damaged already, a hit makes it worse: ${of('worse')}`);
    if (of('destroyed')) parts.push(`badly damaged, a hit leaves nothing of it: ${of('destroyed')}`);
    if (p.ground) parts.push(`the ground there stops giving (${p.ground})`);
    if (!p.units.length && !flat.length && !p.ground) parts.push(p.road ? 'Only a road stands there that we know of' : 'Nothing we know of stands there');
    if (p.aircraft) { const [lo, hi] = lostSpan(p.aircraft.lost, p.aircraft.of); parts.push(hi < 1 ? 'no aircraft lost' : `we lose ${lo === hi ? lo : `${lo} to ${hi}`} of ${p.aircraft.of} aircraft`); }
    if (p.missiles) parts.push(p.missiles.stopped ? `about ${p.missiles.stopped} of ${p.missiles.fired} missiles stopped` : `${p.missiles.fired} missiles, none stopped`);
    if (p.answer) parts.push('their guns will answer');
  }
  const guns = p.sites, way = [guns ? sea ? `the missiles of ${guns} ${guns === 1 ? 'ship' : 'ships'}` : `${guns} air defence ${guns === 1 ? 'site' : 'sites'}` : '', p.fighters ? `${p.fighters} fighter ${p.fighters === 1 ? 'squadron' : 'squadrons'}` : ''].filter(Boolean);
  if (way.length) parts.push(`In the way: ${way.join(', ')}`);
  const bag = bagWords(p.bag);
  if (bag) parts.push(`Uses ${bag}`);
  return parts.join(' · ');
}
