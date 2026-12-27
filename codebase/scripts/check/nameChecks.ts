/** Names a person would use, new names for our cities, and flags of our own (docs/SPEC_REALISM.md 8 and 9). */
import { readFileSync } from 'node:fs';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';
import { FLAGS } from '@/config/flags';
import { flagUrl } from '@/features/flags/flagPicture';
import { giveUnitFlag } from '@/features/flags/flagStore';
import { waterZoneOf } from '@/sim/waterZones';
import { useEmblemStore } from '@/store/emblemStore';
import { useMarks } from '@/store/marks';
import { useNotificationStore } from '@/store/notificationStore';
import { applyNames, citiesIn, namesTurn, renameCity } from '@/store/ownNames';
import { useSimStore } from '@/store/simStore';
import { makeVassal } from '@/store/statecraft';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
const W = () => useWorldStore.getState(), told = () => useNotificationStore.getState().log.map((n) => n.headline);
const flag = (name: string): FlagDesign => ({ ...structuredClone(DEFAULT_FLAG), name });

export function nameChecks({ run, ok, freshCampaign }: Kit) {
  run('real: names 1: every province has a name a person would use, and no country has the same one twice', () => {
    const land = [...W().provinces.values()].filter((p) => !p.isSea && !/ Waters$/.test(p.name)), odd = land.filter((p) => !p.name.trim() || /\d$|[*\n\t]|--|[ÃÅ][\u0080-\u00bf]|^null$/i.test(p.name));
    ok(land.length > 15000 && odd.length === 0, `of ${land.length} provinces ${odd.length} have a number or a broken letter in their name ${odd.slice(0, 4).map((p) => p.name).join(', ')}`);
    const seen = new Set<string>(), twice = land.filter((p) => { const k = `${p.nationId}|${p.name.toLowerCase()}`; if (seen.has(k)) return true; seen.add(k); return false; });
    ok(twice.length === 0, `${twice.length} names stand twice in one country ${twice.slice(0, 4).map((p) => p.name).join(', ')}`);
    const river = [...W().provinces.values()].filter((p) => / at .*\d$/.test(p.name)); ok(river.length === 0, `no stretch of river is numbered (${river.length})`);
  });

  run('real: names 2: a city of ours takes a new name on the map, in its province, on its river and in the news; it keeps it when it is lost', () => {
    const before = W().cities; // (left standing, every later check of the same worker had other capitals)
    freshCampaign('EGY'); useWorldStore.setState({ cities: JSON.parse(readFileSync('public/data/map/cities.json', 'utf8')) });
    const cities = W().cities, city = cities.find((c) => c.name === 'Cairo')!, all = cities.filter((c) => W().provinces.get(c.province)?.nationId === 'EGY'), place = all.find((c) => c.name === W().provinces.get(c.province)!.name && waterZoneOf(c.province) !== undefined) ?? all.find((c) => c.name === W().provinces.get(c.province)!.name)!;
    ok(!!city && !!place, `Egypt has ${all.length} towns on the map; ${place?.name} gave its province its name`);
    const pid = place.province, was = place.name, water = waterZoneOf(pid);
    ok(renameCity(place, '  New   Thebes ').ok && place.name === 'New Thebes', 'the map says New Thebes');
    ok(W().provinces.get(pid)!.name === 'New Thebes', 'so does everything that names the province: news, letters, cards');
    if (water !== undefined) ok(/New Thebes/.test(W().provinces.get(water)!.name), `and the river there: ${W().provinces.get(water)!.name}`);
    ok(told().some((h) => h === `${was} is now New Thebes`), 'and it was in the news');
    ok(!renameCity(all.find((c) => c !== place)!, 'new thebes').ok, 'two cities of ours cannot bear one name');
    ok(!renameCity(cities.find((c) => c.name === 'Paris')!, 'Lutetia').ok, 'nobody renames the city of another country');
    const saved = JSON.parse(JSON.stringify(useMarks.getState())); useMarks.setState({ cities: {} }); ok(place.name === was && W().provinces.get(pid)!.name === was, 'taken back, it has its old name');
    useMarks.setState(saved); ok(place.name === 'New Thebes', 'a saved game opens with the new one');
    W().transfer([pid], 'SDN'); namesTurn(); ok(place.name === 'New Thebes', 'lost, it keeps the name');
    ok(!renameCity(place, 'Again').ok, 'and it is not ours to name any more');
    // a city that was theirs, named by us, goes home
    freshCampaign('EGY'); ok(place.name === was, 'a new game starts with the names of the maps');
    const theirs = cities.find((c) => W().provinces.get(c.province)?.nationId === 'SDN' && citiesIn(c.province)[0] === c)!, old = theirs.name; W().transfer([theirs.province], 'EGY'); useUnitStore.setState((s) => ({ control: { ...s.control, [theirs.province]: 'EGY' } }));
    ok(renameCity(theirs, 'Port Victory').ok, `${old}, taken from Sudan, becomes Port Victory`); namesTurn(); ok(theirs.name === 'Port Victory', 'as long as we hold it');
    W().transfer([theirs.province], 'SDN'); useUnitStore.setState((s) => { const control = { ...s.control }; delete control[theirs.province]; return { control }; }); namesTurn(); ok(theirs.name === old && told().some((h) => h === `Port Victory is ${old} again`), 'and Sudan gives it its old name back when it has it again');
    W().restoreBorders(); useMarks.setState({ cities: {} }); applyNames(); useWorldStore.setState({ cities: before });
  });

  run('real: flags 1: a unit flies its own flag beside the country\'s, and our country and our vassals fly another only by the rules', () => {
    freshCampaign('EGY');
    const mine = useUnitStore.getState().units.find((u) => u.nation === 'EGY')!, real = W().nations.get('EGY')!.flag;
    giveUnitFlag([mine.id], flag('Lions')); ok(useMarks.getState().units[mine.id]?.name === 'Lions', 'the flag is kept with the campaign');
    giveUnitFlag([mine.id], null); ok(!useMarks.getState().units[mine.id], 'and taken down again');
    const E = () => useEmblemStore.getState(), small = E().quote('nation', 'EGY', 0.1), big = E().quote('nation', 'EGY', 0.9);
    ok(small.ok && small.days === 0, 'a small change goes up at once'); ok(big.unrest > small.unrest, `a wholly new flag costs calm: ${big.unrest.toFixed(1)} points against ${small.unrest.toFixed(1)}`);
    ok([...small.why, ...big.why].every((w) => !/%|weight|consent/i.test(w)), `in plain words: ${big.why.join('. ')}`);
    ok(E().propose({ kind: 'nation', target: 'EGY', flagId: 'Eagle', design: flag('Eagle'), change: 0.1 }).ok && W().nations.get('EGY')!.flag!.startsWith('own:EGY') && flagUrl(W().nations.get('EGY')!.flag!).startsWith('data:image/svg'), 'the new flag flies wherever a flag is shown');
    freshCampaign('FRA'); ok(W().nations.get('EGY')!.flag === real, 'a new game has the real flag again');
    const vote = E().propose({ kind: 'nation', target: 'FRA', flagId: 'Lily', design: flag('Lily'), change: 0.9 }); ok(vote.ok && (vote.days ?? 0) === FLAGS.days.REFERENDUM && !W().nations.get('FRA')!.flag!.startsWith('own:'), 'in France the people vote on it first, and the old flag flies until then');
    E().tick(useSimStore.getState().gameHours + FLAGS.days.REFERENDUM * 24 + 1); const said = E().results[0]; ok(!!said && (said.outcome === 'APPROVED') === W().nations.get('FRA')!.flag!.startsWith('own:'), `they said: ${said?.reason}`);
    ok(!E().quote('vassal', 'BEL', 0.2).ok, 'nobody draws a flag for a country that is not theirs'); makeVassal('BEL', 'FRA');
    ok(E().quote('vassal', 'BEL', 0.2).ok, 'a vassal takes a small change'); const no = E().quote('vassal', 'BEL', 1); ok(!no.ok && E().quote('vassal', 'BEL', 1, { force: true }).ok, `but not a new flag: "${no.reason}"; we can force it`);
    ok(E().propose({ kind: 'vassal', target: 'BEL', flagId: 'Two', design: flag('Two'), change: 1, force: true }).ok && W().nations.get('BEL')!.flag!.startsWith('own:BEL') && E().results[0].outcome === 'IMPOSED', 'forced, it flies, and its people are angry');
    useMarks.setState({ flags: {} });
  });

  run('real: flags 2: the maker opens from a unit, a ship, a vassal and our own country, not from the home screen; the home screen is a sheet with one main button', () => {
    const src = (f: string) => readFileSync(`src/${f}`, 'utf8'), home = src('features/menu/MainMenu.tsx');
    ok(!/flagMaker|Flag maker/i.test(home) && !/flagMakerOpen/.test(src('features/menu/GameMenu.tsx')), 'the home screen and the game menu have no flag maker');
    ok(/drawFlag\(/.test(src('features/units/UnitCard.tsx')) && /drawFlag\(/.test(src('features/flags/OurFlag.tsx')) && /<OurFlag/.test(src('features/hud/Topics.tsx')) && /<OurFlag/.test(src('features/hud/Cards.tsx')), 'units, ships, our country and our vassals do');
    ok(/own-flag/.test(src('features/living/page/Forces.tsx')), 'the map shows it beside the flag of the country');
    ok(/home-sheet paper/.test(home) && /turn-go home-go/.test(home), 'the home screen is a sheet of the game\'s paper with a brass button'); ok(!/'Inter'/.test(src('index.css').slice(src('index.css').indexOf('.home {'), src('index.css').indexOf('@keyframes home-in'))), 'in the game\'s own lettering');
  });
}
