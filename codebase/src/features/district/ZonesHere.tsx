/** A province's zones with their people or what they make (docs/SPEC_DOMINATION.md 14B.1): drawn small and shaded, and the greatest of them named. They add up to the province. */
import { compact, money } from '@/lib/format';
import { TERRAIN_NAMES } from '@/config/terrain';
import { ProvinceSketch } from '@/features/pages/ProvinceSketch';
import { isLake, zoneName, zonesOf } from '@/sim/zones';
import { outputByZone, peopleByZone } from '@/store/census';
import { useSettingsStore } from '@/store/settingsStore';
import { SHADE_COLOR, type ShadeId } from '@/store/shades';

export function ZonesHere({ pid, by }: { pid: number; by: ShadeId }) {
  const light = useSettingsStore((s) => s.light), C = SHADE_COLOR[by][light], zones = zonesOf(pid), of = by === 'people' ? peopleByZone(pid) : outputByZone(pid), top = Math.max(1, ...of.values()), say = (n: number) => (by === 'people' ? compact(Math.round(n)) : `${money(n / 52)} a turn`);
  if (!zones.length) return null;
  const list = zones.filter((z) => !isLake(z)).map((z) => ({ z, n: of.get(z.id) ?? 0 })).sort((a, b) => b.n - a.n || a.z.id - b.z.id), tint = new Map(list.map(({ z, n }) => [z.id, C[Math.min(4, Math.floor(4.99 * Math.sqrt(n / top)))]]));
  return (
    <section data-testid={`zones-${by}`}>
      <h2>{by === 'people' ? 'Where they live' : 'Where it is made'}</h2>
      <ProvinceSketch pid={pid} tint={tint} label={by === 'people' ? 'The darker, the more people' : 'The darker, the more it makes'} w={420} h={260} />
      <ul className="raise-list">{list.slice(0, 6).map(({ z, n }) => <li key={z.id}><span>{zoneName(z) ?? TERRAIN_NAMES[z.t] ?? 'Land'}{z.g.includes('urban') ? ', the town' : ''}</span><b className="tabular-nums">{say(n)}</b></li>)}
        {list.length > 6 && <li><span>{list.length - 6} more</span><b className="tabular-nums">{say(list.slice(6).reduce((t, x) => t + x.n, 0))}</b></li>}</ul>
    </section>
  );
}
