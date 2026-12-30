/** The generated arms dictionary (docs/ARMS_DICTIONARY.md): config/armsDictionary in words. `node scripts/combat-dict.mjs` writes it; "arms: 0" fails if it has drifted. */
import { ORDER } from '@/config/dealsDictionary';
import { ENRICH, KINDS, STRIKE_LABEL, WARHEADS } from '@/config/nuclear';
import { ARMS_TRADE, batchOf, DESIGNS, KITS, START_VEHICLES, START_YARDS, MADE, MADE_DEPOT, MISSILE_IDS, MISSILES, PLANTS, SILO, START_AIRCRAFT, START_MISSILES, START_WORKS, STEEL_IN, STUDY, UNIT_OF, WORK_MARKUP, WORKS } from '@/config/armsDictionary';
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
    ...table(['Plant', 'Makes', 'Setting up another design', 'One more line', 'Most lines'], Object.entries(PLANTS).map(([k, p]) => [nameOf(p.code), { MISSILE: 'missiles', AIRCRAFT: 'aircraft', SHIP: 'warships', VEHICLE: 'tanks, guns and carriers', ARMS: 'weapons for the infantry, and ammunition as before' }[k]!, `${p.tool.turns} turns, ${m(p.tool.cost)}`, `${Math.round(p.grow.share * 100)}% of the plant's price, ${p.grow.turns} turns`, p.most])),
    '## Designs',
    ...table(['Design', 'Money each', 'Goods each', 'Made a turn, one line', 'To a unit', 'Research, first year', 'Forces that start with it'], Object.entries(DESIGNS).map(([id, d]) => { const t = techOf(d.tech); return [d.name, m(d.cost), bag(d.needs), d.perTurn < 0.4 ? `one in ${Math.round(1 / d.perTurn)} turns` : d.perTurn, batchOf(id)?.size ?? 'any', t ? `${t.name}, ${t.year}` : 'open to all', !t ? 'all' : t.gen ? `generation ${t.gen} and newer` : 'none']; })),
    `${UNIT_OF.AIRCRAFT.size} aircraft of a kind are recruited as one ${UNIT_OF.AIRCRAFT.word}, with one button; it stands ${UNIT_OF.AIRCRAFT.turns} turns later. It costs nothing more: each was paid for as it was made. The plants a country opens with rest until they are asked for something; any other rests with one ${UNIT_OF.AIRCRAFT.word} in store unless told otherwise. A finished hull is one ship. What one costs is paid as it is made, so a big ship is paid for turn by turn. A brigade of tanks or guns also needs its soldiers, trucks and shells: they cost what an infantry brigade costs. A country with works opens with one aircraft factory at ${START_AIRCRAFT[0]} combat aircraft, one more at ${START_AIRCRAFT[1]} and one more at ${START_AIRCRAFT[2]}.`, '',
    `Naval shipyards at the start: one for ${START_YARDS.join(', another at ')} warships and submarines. A new one stands only where we have a naval base. Tank and gun factories: one for ${START_VEHICLES.join(', another at ')} brigades. An ammunition factory grows into a weapons factory with its first line of weapons; its ammunition goes on. Only militia and rifle brigades are raised for money alone: every other unit is made or bought.`, '',
    '## Working something new out',
    `A new design is worked out in a factory of its kind, which makes nothing meanwhile. What one finds out, all our factories know; two at the same work are twice as fast. It takes at least ${STUDY.least} turns, money every turn and the goods of the prototypes. What was done so far is kept when it is stopped.`, '',
    `Finished units need a home: brigades an army base, aircraft an air base, ships a naval base. With no room anywhere they wait at the factory, which can make no more, but can still work on something new.`, '',
    `A nuclear weapon begins with research: enrichment (a university and a nuclear power station), then a weapon. An enrichment plant turns ${ENRICH.uranium} t of uranium into ${ENRICH.fuel} kg of weapon fuel a turn; a warhead plant builds to order: ${KINDS.map((k) => `${STRIKE_LABEL[k].toLowerCase()} ${WARHEADS[k].fuel} kg and ${WARHEADS[k].turns} turns`).join(', ')}. A warhead is used from a missile silo, a missile submarine or a bomber, and only when loaded.`, '',
    '## What the infantry carries',
    ...table(['Weapon', 'All it does', 'Against tanks', 'Losses'], Object.values(KITS).map((k) => [k.name, k.fire ? `${Math.round(k.fire * 100)}% more` : 'the same', k.armour ? `${Math.round(k.armour * 100)}% more` : 'the same', k.guard ? `${Math.round(k.guard * 100)}% fewer` : 'the same'])),
    `Made by the company set. ${UNIT_OF.ARMS.size} sets go to one infantry, airborne or special forces brigade, with one button. The smart-sight rifle takes the place of the modern one.`, '',
    '## Missiles',
    ...table(['Type', 'Reach, provinces', 'Meets the defences as', 'Against land', 'Against ships', 'Chance to be stopped, less by', 'Forces that start with it'], MISSILE_IDS.map((id) => { const x = MISSILES[id], t = techOf(x.tech); return [x.name, x.reach, x.as.toLowerCase(), x.land || 'cannot', x.ships || 'cannot', `${Math.round(x.dodge * 100)}%`, !t ? 'all' : t.gen ? `generation ${t.gen} and newer` : 'none']; })),
    `A launcher fires ${MISSILE.salvo} at a time. A silo takes every type, fires one salvo when aimed, and then reloads for ${SILO.reload} turn. A country opens with at most ${START_MISSILES.plants} missile plants. A plant rests at the opening stock, or at ${START_MISSILES.keep} if that was smaller, unless told otherwise.`, '',
    '## The arms market',
    `Any country may buy a design it cannot make from one that has a plant for it. One costs what it takes to make and a margin: ${ORDER.margin.slice(2).map((v) => `${v * 100}%`).join(', ')} for an older, a modern and the newest design, and ${ORDER.warBuyer * 100}% more for a buyer at war. It is paid for as it is handed over, ${UNIT_OF.AIRCRAFT.size} aircraft or ${ARMS_TRADE.lot} missiles at a time, and never sooner than ${ORDER.ship} turns after signing.`, '',
    `Nobody sells abroad: ${ARMS_TRADE.kept.map((d) => DESIGNS[d].name.toLowerCase()).join(', ')}. Between other countries the maker must think well enough of the buyer: regard ${ARMS_TRADE.floor.slice(2).join(', ')} for the same three.`, '',
    `A seller that is late loses ${ARMS_TRADE.late.regard} points of regard and ${ARMS_TRADE.late.trust} of trust every ${ARMS_TRADE.late.every} turns, and after ${ARMS_TRADE.late.over} turns the buyer walks away. Walking out of an order costs up to ${ARMS_TRADE.broken.regard} regard, ${ARMS_TRADE.broken.trust} trust and ${ARMS_TRADE.broken.name} of our name, by the share still owed. Filled on time it earns ${ARMS_TRADE.word.regard} and ${ARMS_TRADE.word.trust}.`, '',
    `A country looks at the market every ${ARMS_TRADE.every} turns, spends at most ${ARMS_TRADE.purse * 100}% of its treasury on one order and has one running at a time. It buys missiles once it holds less than ${ARMS_TRADE.refill * 100}% of its opening stock.`, '',
    `A used unit goes for ${ORDER.usedPrice * 100}% of its price new, less ${ARMS_TRADE.used.year * 100}% for each year of service and ${ARMS_TRADE.used.gap * 100}% for each generation it is behind the buyer's army, times its strength.`,
  ].join('\n');
}
