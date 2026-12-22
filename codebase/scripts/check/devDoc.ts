/** docs/DEVELOPMENT_SPECS.md, written from the tables (config/developments joined to config/buildings, infrastructure, installations, overseas).
 *  `node scripts/dev-specs.mjs` rewrites the file; the check "developments: the document is the table" fails if it has drifted. */
import { BUILDING_BY_CODE, BUILD_PACE, EARLY, DAMAGE, WORKS_BONUS, type BuildingDef } from '@/config/buildings';
import { DEV_SLOTS, DEV_SLOT_ORDER, DEV_TIME } from '@/config/infrastructure';
import { INSTALLATIONS, INSTALLATION_LABEL } from '@/config/installations';
import { RECOVERY } from '@/config/combat';
import { BASES } from '@/config/overseas';
import { DEVS, DEV_RULES, SLOT_CODE, BASE_CODE, OVERSEAS_CODE, type DevSpec } from '@/config/developments';
import { TERRAIN_NAMES } from '@/config/terrain';
import { MACRO } from '@/config/economy';
import { payback, rowOf, priceOf, turnsOf, topUnits, upkeepShare, stockToBuild, crewOf, effectLines, outputScale } from '@/sim/developments';
import type { Bag } from '@/config/stockpiles';
import { TECHS } from '@/config/research';

const fmtMoney = (v: number) => (v >= 1e9 ? `$${+(v / 1e9).toFixed(2)}bn` : `$${Math.round(v / 1e6)}M`);
const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString('en-US') : String(+v.toFixed(3)));
const pct = (v?: number) => (v ? `${+(v * 100).toFixed(2)}%` : '–');
const signed = (v: number) => (v === 0 ? '–' : v > 0 ? `+${num(v)}` : num(v));
const years = (v: number) => (v === Infinity ? 'never' : v >= 100 ? '100+' : v.toFixed(1));
const WORD: Record<string, string> = { OIL: 'oil', POWER: 'gas+coal', FOOD: 'food', METAL: 'materials', RARE: 'rare', URANIUM: 'uranium', AMMO: 'ammo' };
const bag = (b?: Bag) => (b && Object.keys(b).length ? Object.entries(b).map(([k, v]) => `${num(v!)} ${WORD[k] ?? k}`).join(', ') : '–');
const fade = (s: DevSpec) => (s.fade[0] > 0 ? `${s.fade[0]}y → ${Math.round(s.fade[1] * 100)}%` : 'none');
const where = (d: BuildingDef): string => {
  const out: string[] = [];
  if (d.atSea) out.push('at sea');
  if (d.only) out.push(`only ${d.only.map((t) => TERRAIN_NAMES[t].toLowerCase()).join(', ')}`);
  else if (d.ban.length) out.push(`not ${d.ban.map((t) => TERRAIN_NAMES[t].toLowerCase()).join(', ')}`);
  if (d.water) out.push(d.water === 'coast' ? 'coast' : d.water === 'river' ? 'navigable river' : 'coast or river');
  if (d.minPop) out.push(`${num(d.minPop)}+ people`);
  if (d.needs) out.push(`deposit: ${d.needs.join('/')}`);
  if (d.tech) out.push(`research: ${TECHS.find((t) => t.id === d.tech)?.name ?? d.tech}`);
  return out.join('; ') || 'anywhere';
};
const eff = (d: BuildingDef): string => {
  const e = d.eff;
  const parts: string[] = [];
  if (e.living) parts.push(`living ${signed(e.living)}`);
  if (e.legitimacy) parts.push(`legitimacy ${signed(e.legitimacy)}`);
  if (e.security) parts.push(`security ${signed(e.security)}`);
  if (e.pollution) parts.push(`pollution ${signed(e.pollution)}`);
  if (e.power) parts.push(`power ${signed(e.power)} GW`);
  if (e.research) parts.push(`research ${signed(e.research)}`);
  if (e.defence) parts.push(`defence ${signed(e.defence * 100)}%`);
  return parts.join(', ') || '–';
};

export function developmentSpecsMarkdown(): string {
  const L: string[] = [];
  const rich = Math.max(...Object.values(MACRO).map((m) => m.pc));
  L.push('# Development specs — the dictionary', '');
  L.push('Source of truth: `codebase/src/config/developments.ts` (what each row does to its province), joined to `config/buildings.ts`, `config/infrastructure.ts`, `config/installations.ts` and `config/overseas.ts` (price, time, ground, national effects). **This file is generated** by `node scripts/dev-specs.mjs`; the check "developments: the document is the table" fails if it drifts.', '');
  const nPending = DEVS.filter((d) => d.pending).length;
  L.push(`${DEVS.length - nPending} developments, one row each${nPending ? `, and ${nPending} reserved row(s) for what another session is still building` : ''}: ${DEVS.filter((d) => d.kind === 'building').length} buildings, ${DEVS.filter((d) => d.kind === 'slot').length} slots (per tier), ${DEVS.filter((d) => d.kind === 'base').length} military bases (per level), ${DEVS.filter((d) => d.kind === 'overseas').length} overseas bases (per tier).`, '');
  L.push('## What the columns say', '');
  L.push('- **Price** at rich-world rates, before the nation\'s price level and the ground; **Upkeep** a year as a share of price; **Turns** weeks to build at full pace on neutral ground (a slot or base: its first tier, then its top).');
  L.push('- **Jobs** people it employs once running (slots and bases: per tier or level); while it is built a crew of about ' + DEV_RULES.jobYearsPerBn.toLocaleString('en-US') + ' job-years per $1bn of price works on it. A service (a hospital, a school, a market) is staffed for the people it really serves, not for its size.');
  L.push('- **Growth** points a year it adds to its province\'s own growth for ' + DEV_RULES.growthYears + ' years after it opens (negative drains it). **Unrest** points on the province\'s unrest at full effect (negative calms). **Fade** years until the effect has settled to the share shown. **Anger** share of a calm that turns to anger while it is out of service.');
  L.push('- **Output** and **Trade**: share of the province\'s output and of its trade revenue it adds (config/buildings; a base brings its own local trade). **Stock to build** is materials at ' + DEV_RULES.metalPerBn + ' per $1bn of price plus the row\'s own; **Stock a turn** is what it burns while it works.');
  L.push('- **Pays** the class the check holds it to; **Payback** years to earn its price back in treasury money at the reference economy (a province as big as what it serves, in a nation of $' + DEV_RULES.ref.pc.toLocaleString('en-US') + ' a head).', '');
  L.push('## The rules this table obeys (held by `scripts/check`: "developments: …")', '');
  L.push('1. **Scale.** An effect lands on the people the building serves: in its own province `covers` over the province\'s people (never more than all), in the national indices `covers` over the nation\'s people. A hospital for two million people moves a small province a lot and a big one little. Two buildings of one kind serve the same people: what they cover together is capped at everyone in the province ("limit by demand"), so a second market in a small town adds nothing, and its staff follow the people served.');
  L.push('2. **The start is not touched.** What a nation starts with (derived slot tiers, seeded bases and overseas postings) is already in its output, tax, growth and unrest; only what is built from now on counts. The world\'s totals at year zero are the same with and without this table (measured, report in `docs/PLAYTEST_LOG.md`).');
  L.push(`3. **No free lunch.** Over its life (${DEV_RULES.ref.life} years) the money a row returns must match its class at the reference economy: years ${DEV_RULES.bands.years[0]}–${DEV_RULES.bands.years[1]}, decades ${DEV_RULES.bands.decades[0]}–${DEV_RULES.bands.decades[1]}, service ${DEV_RULES.bands.service[0]}+ (never in money). None pays back faster than ${DEV_RULES.floor} years in a rich nation ($${DEV_RULES.ref.rich.toLocaleString('en-US')} a head). What a building returns follows what it cost, not how rich the people around it are (scale ×${+outputScale(2500).toFixed(2)} at $2,500 a head, ×1 at $${DEV_RULES.ref.pc.toLocaleString('en-US')}, ×${+outputScale(DEV_RULES.ref.rich).toFixed(2)} at $${DEV_RULES.ref.rich.toLocaleString('en-US')}), so a market pays back in about the same years anywhere.`);
  L.push(`4. **No row runs away when stacked.** Everything one province can have is capped: jobs at ${DEV_RULES.jobsCap * 100}% of its workforce, calm or grievance at ±${DEV_RULES.unrestMax} points, growth at +${DEV_RULES.growthMax} / −${DEV_RULES.growthDrain} points a year (its nation's trend with it stays inside ${DEV_RULES.growthBand.min}..+${DEV_RULES.growthBand.max}%), output and growth lift together at ${DEV_RULES.shareMax * 100}% of the province, people drawn in at ${DEV_RULES.pullMax * 100}%. Output counts the people a building serves up to ${(DEV_RULES.servedMax / 1e6).toFixed(0)}M.`);
  L.push(`5. **Unrest and employment are mechanics.** Jobs fill the people out of work first (${+(DEV_RULES.unemployed.poor * 100).toFixed(0)}% of the workforce in a poor nation, ${+(DEV_RULES.unemployed.rich * 100).toFixed(0)}% in a rich one); each point of the workforce put into work takes ${DEV_RULES.jobsCalm} points off unrest (at most ${DEV_RULES.jobsCalmMax}); jobs beyond that draw households in (${DEV_RULES.household} people a job, ${DEV_RULES.pull * 100}% of them come), who join the nation's population. A development's calm fades as the row says and turns to anger when it is bombed, looted or put out of service; a grievance goes when the thing is gone.`);
  L.push(`6. **Time.** The table's days are realistic (a school about a year, a solar farm about a year, a dam 4–6 years, a nuclear unit 5–7). Buildings are built at \`BUILD_PACE\` ${BUILD_PACE} of them (at least two turns), and the first three years run at ${EARLY.mult} rising to full (\`EARLY\`). \`BUILD_PACE\` is the one pace for everything built: the six slots and the bases take it too (${DEV_SLOTS.infrastructure.buildDays} table days for a first tier of infrastructure, scaled by the province's size and the ground, then times ${BUILD_PACE}, whole turns, two at least); an overseas posting is a request and takes no building time. A slot's money return follows its price like a building's (\`outputScale\`), and the special economic zone's tax lift is treasury tax on the province's output. Research perks (config/research) take 10–20% off cost or time; repair costs ${DAMAGE.repairCost * 100}% and takes ${DAMAGE.repairDays * 100}% of building new, and a pillaged building gives ${DAMAGE.pillagedOutput * 100}% of its output.`);
  L.push(`7. **Military developments are the exception.** They give jobs and local trade (soldiers spend, contractors work) but drain growth or add unrest, and their main product is capacity and strength: a base is a worse neighbour for every level past the first (+${DEV_RULES.overbuild * 100}% of its unrest for each level after the first, on every level).`, '');

  // ---- buildings ------------------------------------------------------------------------------------------------------
  L.push('## Buildings', '');
  L.push('| Code | Name | Group | Price | Upkeep | Turns | Crew | Jobs | Growth | Unrest | Fade | Anger | Output | Trade | Stock to build | Stock a turn | Pays | Payback | Covers | Max | Where | National effects |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const s of DEVS.filter((d) => d.kind === 'building')) {
    const r = rowOf(s.code)!;
    const d = BUILDING_BY_CODE.get(s.code)!;
    const pb = payback(s.code);
    L.push(`| ${s.code} | ${d.name}${d.atSea ? ' (sea)' : ''} | ${d.group} | ${fmtMoney(d.cost)} | ${pct(d.upkeep)} | ${r.turns} | ${num(crewOf(s.code))} | ${num(s.jobs)}${s.serves ? ' *' : ''} | ${signed(s.growth)} | ${signed(s.unrest)}${s.scope === 'nation' ? ' (nation)' : ''} | ${fade(s)} | ${s.anger ? pct(s.anger) : '–'} | ${pct(d.eff.gdp)} | ${pct(d.eff.trade)} | ${bag(stockToBuild(s.code))} | ${bag(s.run)} | ${s.pays} | ${years(pb.years)} | ${num(d.covers ?? 1e6)} | ${d.max} | ${where(d)} | ${eff(d)} |`);
  }
  L.push('', '\\* staffed for the people it really serves. Table days: ' + ['LIF-01', 'PWR-03', 'PWR-05', 'PWR-02'].map((c) => `${BUILDING_BY_CODE.get(c)!.name} ${BUILDING_BY_CODE.get(c)!.days} days (${(BUILDING_BY_CODE.get(c)!.days / 360).toFixed(1)} years)`).join(', ') + `; at \`BUILD_PACE\` ${BUILD_PACE} they take ${['LIF-01', 'PWR-03', 'PWR-05', 'PWR-02'].map((c) => `${turnsOf(c)} turns`).join(', ')}. A resource works adds ${WORKS_BONUS * 100}% of its deposit's stock on top (\`WORKS_BONUS\`); that stock is not counted in its money payback.`, '');
  L.push('Notes on the rows:', '');
  for (const s of DEVS) if (s.note) L.push(`- **${rowOf(s.code)?.name ?? s.code}** (${s.code}): ${s.note}`);
  L.push('');

  // ---- slots ----------------------------------------------------------------------------------------------------------
  L.push('## The six development slots (per tier)', '');
  L.push('A slot is built a tier at a time in a province; price and time are for a province of a million people on neutral ground at tier 1 and grow per tier. Output, trade, tax, movement and capacity per tier stay in `config/infrastructure.ts`; jobs, growth and unrest are scaled per tier here. Jobs scale with the province\'s size (the curve that prices it). The calm of an economic slot is the one province unrest already takes off for each tier delivered (`POLITICS.unrest.devReliefPerTier`).', '');
  L.push('| Code | Slot | Tiers | Price tier 1 → top | Upkeep | Turns tier 1 → top | Crew (tier 1) | Jobs a tier | Growth a tier | Unrest a tier | Anger | Output a tier | Trade a tier | Stock to build (tier 1) | Stock a turn a tier | Pays | Payback | Effect on the nation |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const slot of DEV_SLOT_ORDER) {
    const s = DEVS.find((d) => d.code === SLOT_CODE[slot])!;
    const d = DEV_SLOTS[slot];
    const top = topUnits(s.code);
    const e = d.effect;
    const fx = [e.defensePerTier ? `defence +${e.defensePerTier * 100}%` : '', e.movePerTier ? `army speed +${e.movePerTier * 100}%` : '', e.navalPerTier ? 'a naval wing' : '', e.airPerTier ? 'an air wing' : '', s.effects?.pollution ? `pollution +${s.effects.pollution}` : ''].filter(Boolean).join(', ') || '–';
    L.push(`| ${s.code} | ${d.name} | ${top} | ${fmtMoney(priceOf(s.code, 1))} → ${fmtMoney(priceOf(s.code, top))} | ${pct(d.upkeepFrac)} | ${turnsOf(s.code, 1)} → ${turnsOf(s.code, top)} | ${num(crewOf(s.code))} | ${num(s.jobs)} | ${signed(s.growth)} | ${signed(s.unrest)} | ${s.anger ? pct(s.anger) : '–'} | ${pct(e.gdpPerTier)} | ${pct(e.tradePerTier)} | ${bag(stockToBuild(s.code))} | ${bag(s.run)} | ${s.pays} | ${years(payback(s.code).years)} | ${fx} |`);
  }
  L.push('', `Build time per tier grows by ${DEV_SLOT_ORDER.map((s) => `${DEV_SLOTS[s].name} ×${DEV_SLOTS[s].buildDaysGrowth}`).join(', ')}; price per tier by ${DEV_SLOT_ORDER.map((s) => `×${DEV_SLOTS[s].costGrowth}`).join(', ')}. An effect phases in over ${DEV_TIME.rampDays} days after a tier is finished. The special economic zone's \`taxPerTier\` is in the table but nothing reads it yet (reported).`, '');

  // ---- bases ----------------------------------------------------------------------------------------------------------
  L.push('## Military bases (per level)', '');
  L.push('A base is priced and timed as the slot it is built as (army base: fortification; air base: airfield; naval yard: port). Only what is built from now on counts; the bases a nation starts with are inside its figures. An air base and a naval yard are one to a province and hold ' + INSTALLATIONS.berths + ' units whatever their level; an army base takes levels up to ' + INSTALLATIONS.maxLevel + ' and trains ' + INSTALLATIONS.brigadesPerLevel + ' brigade a level at once. Units heal ' + RECOVERY.onBase + '× as fast on a base of their own kind.', '');
  L.push('| Code | Base | Levels | Price level 1 → top | Upkeep | Turns level 1 → top | Crew | Jobs a level | Growth a level | Unrest a level | Local trade a level | Stock to build | Stock a turn a level | National effects | What it gives |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const gives: Record<string, string> = {
    ACADEMY: `trains ${INSTALLATIONS.brigadesPerLevel} brigade a level at once; units heal ${RECOVERY.onBase}× as fast here`,
    AIR_BASE: `${INSTALLATIONS.berths} squadron berths; squadrons heal ${RECOVERY.onBase}× as fast; raises air units and drones`,
    NAVAL_YARD: `${INSTALLATIONS.berths} hull berths; ships heal ${RECOVERY.onBase}× as fast; raises ships; a harbour that grows`,
  };
  for (const kind of ['ACADEMY', 'AIR_BASE', 'NAVAL_YARD'] as const) {
    const s = DEVS.find((d) => d.code === BASE_CODE[kind])!;
    const top = topUnits(s.code);
    L.push(`| ${s.code} | ${INSTALLATION_LABEL[kind]} | ${top} | ${fmtMoney(priceOf(s.code, 1))} → ${fmtMoney(priceOf(s.code, top))} | ${pct(upkeepShare(s.code))} | ${turnsOf(s.code, 1)} → ${turnsOf(s.code, top)} | ${num(crewOf(s.code))} | ${num(s.jobs)} | ${signed(s.growth)} | ${signed(s.unrest)} | ${pct(s.gdp)} | ${bag(stockToBuild(s.code))} | ${bag(s.run)} | pollution +${s.effects?.pollution ?? 0} | ${gives[kind]} |`);
  }
  L.push('', 'Notes: ' + DEVS.filter((d) => d.kind === 'base' && d.note).map((d) => `**${rowOf(d.code)!.name}**: ${d.note}`).join(' '), '');

  // ---- overseas -------------------------------------------------------------------------------------------------------
  L.push('## Overseas bases (per tier)', '');
  L.push(`Leased through the deal desk (S7b): we pay to build it, then rent and upkeep. A host minds it less the better it likes us (nothing at \`consentAt\` ${BASES.consentAt} opinion, +${BASES.alliedBonus} if allied, ${BASES.perSize} more for each size past the first) and asks more rent for minding; the terms are in DEALS_DICTIONARY.md. Tiers: 1 post, 2 base, 3 large base; price and upkeep rise ×${1 + BASES.tierScale} … by ${BASES.tierScale} a tier. The host feels the grievance in its capital province (the postings we ask for; the opening ones are in its figures); the opinion it holds of us falls by ${BASES.protestPerTier} a tier and ${BASES.protestPerBrigade} a brigade stationed (allies feel half), and below ${BASES.ejectBelow} it tells us to leave within ${BASES.lease.leave} turns.`, '');
  L.push('| Code | Base | Price tier 1 → 3 | Upkeep tier 1 → 3 a year | Jobs in the host a tier | Growth a tier | Unrest in the host a tier | Local trade a tier | Gives |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const kind of ['AIR', 'NAVAL', 'GARRISON'] as const) {
    const s = DEVS.find((d) => d.code === OVERSEAS_CODE[kind])!;
    const k = BASES.kinds[kind];
    L.push(`| ${s.code} | ${k.label} | ${fmtMoney(priceOf(s.code, 1))} → ${fmtMoney(priceOf(s.code, 3))} | ${fmtMoney(k.upkeep)} → ${fmtMoney(k.upkeep * (1 + BASES.tierScale * 2))} | ${num(s.jobs)} | ${signed(s.growth)} | ${signed(s.unrest)} | ${pct(s.gdp)} | ${k.installation ? 'an ' + (k.installation === 'AIR_BASE' ? 'air base' : 'naval yard') + ' our aircraft or ships can rebase to' : 'a garrison and supply hub'} |`);
  }
  L.push('');

  // ---- reserved -------------------------------------------------------------------------------------------------------
  if (nPending) {
    L.push('## Reserved', '');
    for (const s of DEVS.filter((d) => d.kind === 'reserved')) L.push(`- \`${s.code}\`: ${s.note} The check skips it while \`pending\`.`);
    L.push('');
  }

  // ---- plain words ----------------------------------------------------------------------------------------------------
  L.push('## What the player reads (plain words, from `effectLines`)', '');
  for (const s of DEVS) {
    if (s.pending) continue;
    const lines = effectLines(s.code);
    if (lines.length) L.push(`- **${rowOf(s.code)!.name}**: ${lines.join('. ')}.`);
  }
  L.push('');
  L.push(`_Richest nation in the table: $${Math.round(rich).toLocaleString('en-US')} a head. Generated; do not edit by hand._`, '');
  return L.join('\n');
}
