/** The generated arms dictionary (docs/ARMS_DICTIONARY.md): config/armsDictionary in words. `node scripts/combat-dict.mjs` writes it; "arms: 0" fails if it has drifted. */
import { DESIGNS, MADE, MADE_DEPOT, MISSILE_IDS, MISSILES, PLANTS, SILO, START_AIRCRAFT, START_MISSILES, START_WORKS, STEEL_IN, UNIT_OF, WORK_MARKUP, WORKS } from '@/config/armsDictionary';
import { MISSILE } from '@/config/air';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { BASE_CODE } from '@/config/developments';
import { INSTALLATION_LABEL } from '@/config/installations';
import { TECHS } from '@/config/research';
import { STOCKS, type Bag, type StockId } from '@/config/stockpiles';

const bag = (b: Bag) => Object.entries(b).map(([k, v]) => `${v} ${STOCKS[k as StockId].label.toLowerCase()}`).join(', ');
const m = (v: number) => (v >= 1e9 ? `$${v / 1e9}B` : `$${v / 1e6}M`);
const nameOf = (code: string) => BUILDING_BY_CODE.get(code)?.name ?? INSTALLATION_LABEL[(Object.keys(BASE_CODE) as (keyof typeof BASE_CODE)[]).find((k) => BASE_CODE[k] === code)!] ?? code;
const table = (head: string[], rows: (string | number)[][]) => ['', `| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''];
const techOf = (id?: string) => TECHS.find((x) => x.id === id);

export function armsDictionaryMarkdown(): string {
  return [
    '# Arms dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/armsDictionary.ts`)', '',
    'Every number of the arms track (D3): the made goods, the plants, what each design costs. Time is turns (a week); distance is provinces. The checks `arms: 0` onward hold the game to it.', '',
    '## Made goods',
    ...table(['Goods', 'Made at', 'A turn', 'Out of'], MADE.map((id) => [STOCKS[id].label, nameOf(WORKS[id].code), WORKS[id].makes, bag(WORKS[id].burns)])),
    `A country opens with one works of each kind when its output passes ${START_WORKS.map((v) => `$${v / 1e12} trillion`).join(', and one more at ')}. Every depot opens with ${MADE_DEPOT.opening} more of each. The price is what goes in, times ${WORK_MARKUP}.`, '',
    '## What takes steel to build',
    ...table(['Building', 'Steel'], Object.entries(STEEL_IN).map(([c, n]) => [nameOf(c), n])),
    '## Plants',
    ...table(['Plant', 'Makes', 'Setting up another design', 'One more line', 'Most lines'], Object.entries(PLANTS).map(([k, p]) => [nameOf(p.code), k === 'AIRCRAFT' ? 'aircraft' : `${k.toLowerCase()}s`, `${p.tool.turns} turns, ${m(p.tool.cost)}`, `${Math.round(p.grow.share * 100)}% of the plant's price, ${p.grow.turns} turns`, p.most])),
    '## Designs',
    ...table(['Design', 'Money each', 'Goods each', 'Made a turn, one line', 'Research, first year', 'Forces that start with it'], Object.values(DESIGNS).map((d) => { const t = techOf(d.tech); return [d.name, m(d.cost), bag(d.needs), d.perTurn, t ? `${t.name}, ${t.year}` : 'open to all', !t ? 'all' : t.gen ? `generation ${t.gen} and newer` : 'none']; })),
    `${UNIT_OF.AIRCRAFT.size} aircraft of a kind are recruited as one ${UNIT_OF.AIRCRAFT.word}, with one button; it stands ${UNIT_OF.AIRCRAFT.turns} turns later. It costs nothing more: each was paid for as it was made. The plants a country opens with rest until they are asked for something; any other rests with one ${UNIT_OF.AIRCRAFT.word} in store unless told otherwise. A country with works opens with one aircraft plant at ${START_AIRCRAFT[0]} combat aircraft, one more at ${START_AIRCRAFT[1]} and one more at ${START_AIRCRAFT[2]}.`, '',
    '## Missiles',
    ...table(['Type', 'Reach, provinces', 'Meets the defences as', 'Against land', 'Against ships', 'Chance to be stopped, less by', 'Forces that start with it'], MISSILE_IDS.map((id) => { const x = MISSILES[id], t = techOf(x.tech); return [x.name, x.reach, x.as.toLowerCase(), x.land || 'cannot', x.ships || 'cannot', `${Math.round(x.dodge * 100)}%`, !t ? 'all' : t.gen ? `generation ${t.gen} and newer` : 'none']; })),
    `A launcher fires ${MISSILE.salvo} at a time. A silo takes every type, fires one salvo when aimed, and then reloads for ${SILO.reload} turn. A country opens with at most ${START_MISSILES.plants} missile plants. A plant rests at the opening stock, or at ${START_MISSILES.keep} if that was smaller, unless told otherwise.`, '',
  ].join('\n');
}
