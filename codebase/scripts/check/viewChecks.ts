/** Slice 13g (docs/SPEC_DOMINATION.md 14A.6a): the views of the map, and choosing land on it. Registered from run.ts. */
import { VIEWS, cutsFor, getOverlay, stepColour, wordsAt, zoneCutsFor } from '@/config/overlays';
import { STOCK_IDS } from '@/config/stockpiles';
import { neighbours } from '@/sim/graph';
import { useAsked } from '@/store/asked';
import { pillageAt, useBuildingStore } from '@/store/buildings';
import { endPick, startPick, toggleGroup, togglePick, usePickLand } from '@/store/pickLand';
import { peopleOf } from '@/store/provinceLife';
import { candidates, release, releaseWhyNot } from '@/store/release';
import { lordOf } from '@/store/statecraft';
import { flowsNow } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { capitalProvinceOf } from '@/sim/territory';

export function viewChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const W = () => useWorldStore.getState().provinces, land = (n: string) => provincesOf(n).map((p) => W().get(p)!).filter((p) => !p.isSea && p.data.population > 0), CODE = /[A-Z]{2,}_[A-Z]|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|\[object/;
  run('views: 1. every view paints the whole world, tells places apart, and speaks in plain words', () => {
    freshCampaign('IND'); ok(VIEWS.length >= 36 && new Set(VIEWS.map((v) => v.label)).size === VIEWS.length, `${VIEWS.length} views`); const all = [...W().values()].filter((p) => !p.isSea && p.nationId), slow: string[] = [];
    for (const v of VIEWS) {
      const t0 = performance.now(), by = new Map<string, number>(); for (const p of W().values()) { const c = v.colorFor(p); by.set(c, (by.get(c) ?? 0) + 1); } const ms = performance.now() - t0; if (ms > 900) slow.push(`${v.label} ${ms.toFixed(0)} ms`);
      const bad = [...by.keys()].filter((c) => !/^#[0-9a-f]{6}$/i.test(c)), words = all.filter((_, i) => i % 97 === 0).map((p) => wordsAt(v, p)).filter((x): x is string => !!x);
      ok(!bad.length && (by.size >= (v.group === 'Goods' ? 2 : 3) || v.id === 'fallout' || v.id === 'health' || v.id === 'sides') && !words.some((x) => CODE.test(x)) && !CODE.test(`${v.label} ${v.hint} ${v.measure?.about ?? v.kinds?.about ?? ''}`), `${v.label}: ${by.size} colours, "${words[0] ?? 'nothing'}"${bad.length ? `; ${bad[0]}` : ''}`);
      if (v.measure) { const c = cutsFor(v); ok(c.every((x, i) => !i || x > c[i - 1]) && new Set(c.map(v.measure.say)).size === c.length, `${v.label}: its key reads ${c.map(v.measure.say).join(', ')}`); }
    }
    ok(!slow.length, slow.join(', ') || 'none takes long to paint');
  });
  run('views: 2. the zones of a province add up to it, and what every place makes of a good adds up to what the country makes', () => {
    freshCampaign('IND'); const some = land('IND').filter((_, i) => i % 9 === 0);
    for (const v of VIEWS) { if (!v.measure?.zones || v.id === 'season' || v.id === 'health') continue; const m = v.measure; let worst = 0, seen = 0; for (const p of some) { const n = m.of(p) ?? 0, z = [...m.zones!(p).values()].reduce((a, b) => a + b, 0); if (!n || !m.zones!(p).size) continue; seen++; worst = Math.max(worst, Math.abs(z - n) / Math.max(1, Math.abs(n))); } ok(worst < 0.02, `${v.label}: zones and province agree in ${seen} places (${(worst * 100).toFixed(2)}% off at most)`); const c = zoneCutsFor(v); ok(c.every((x, i) => !i || x > c[i - 1]), `${v.label}: the zones have steps of their own`); }
    for (const [k, id] of STOCK_IDS.entries()) { const v = getOverlay(`good:${id}`), n = land('IND').reduce((t, p) => t + (v.measure!.of(p) ?? 0), 0), made = flowsNow().get('IND')!.made[k]; ok(Math.abs(n - made) <= Math.max(1, made) * 0.03, `${v.label}: ${v.measure!.say(n)} on the map, ${v.measure!.say(made)} in the books`); }
  });
  run('views: 3. they follow what happens: a hit building, units that march, a colour that is the step of its figure', () => {
    freshCampaign('IND'); const v = getOverlay('health'), site = Object.values(useBuildingStore.getState().sites).flat().find((s) => s.nation === 'IND' && s.zone !== undefined && s.doneAt <= 0)!, p = W().get(site.pid)!; const was = v.measure!.of(p)!; pillageAt(site.pid, 'strike', 0, site.id); ok(v.measure!.of(p)! < was, `works of ${p.name}: ${was.toFixed(0)}% to ${v.measure!.of(p)!.toFixed(0)}%`);
    const u = getOverlay('units'), own = useUnitStore.getState().units.filter((x) => x.nation === 'IND' && x.strength > 0), sum = land('IND').reduce((t, q) => t + (u.measure!.of(q) ?? 0), 0); ok(sum >= own.filter((x) => W().get(x.location)?.nationId === 'IND').length, `${sum} units at home`);
    const m = getOverlay('population'), big = land('IND').sort((a, b) => peopleOf(b.id) - peopleOf(a.id)); ok(m.colorFor(big[0]) === stepColour(m, peopleOf(big[0].id)) && m.colorFor(big[0]) !== m.colorFor(big.at(-1)!), 'the biggest city and the emptiest place differ');
  });
  run('views: 4. land is chosen on the map: a click in, a click out, a whole people at one press, and a country of it', () => {
    freshCampaign('IND'); const cap = capitalProvinceOf('IND')!, first = land('IND').find((p) => p.id !== cap && !neighbours(p.id).includes(cap) && p.data.population > 2e6 && neighbours(p.id).filter((q) => W().get(q)?.nationId === 'IND').length >= 3)!.id, ring = [...neighbours(first)].filter((q) => W().get(q)?.nationId === 'IND' && q !== cap && !W().get(q)!.isSea); let got: number[] | null = null, back = 0;
    const open = () => startPick({ title: 'x', says: 'y', can: new Set(land('IND').map((p) => p.id)), had: [first], facts: () => [], why: (l) => releaseWhyNot(l), done: (l) => (got = l), cancel: () => back++ });
    open(); const n = () => usePickLand.getState().chosen.size; ok(n() === 1 && useAsked.getState().asked?.tint?.size === land('IND').length, 'the map is lit where one may choose'); togglePick(ring[0]); ok(n() === 2, 'one more'); togglePick(ring[0]); ok(n() === 1, 'and out again'); togglePick(provincesOf('PAK')[0]); ok(n() === 1, 'not what is not ours'); toggleGroup(ring); ok(n() === 1 + ring.length, 'a whole piece at once'); endPick(false); ok(back === 1 && !got && !useAsked.getState().asked, 'back changes nothing, and the map is as before');
    open(); toggleGroup(ring); endPick(true); ok(got!.length === 1 + ring.length && !releaseWhyNot(got!), releaseWhyNot(got!) ?? 'it hangs together'); const c = candidates(got!), r = release(got!, { name: 'Test land', design: c[0].design }); ok(r.ok && lordOf(r.id!) === 'IND' && got!.every((p) => W().get(p)!.nationId === r.id), `${got!.length} provinces are one vassal`); ok(releaseWhyNot([cap])?.includes('capital') === true, 'never the capital');
  });
}
