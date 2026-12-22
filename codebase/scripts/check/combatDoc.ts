/** The generated combat dictionary document (docs/COMBAT_DICTIONARY.md): the tables of config/combatDictionary in words, and the rules the checks hold them to. */
import { modelByCode } from '@/config/models';
import { UNIT_LIFE, COMMANDERS, COMMANDER_SKILLS, DOCTRINES, DOCTRINE_CHANGE, DRILL, DRILL_AI, DRILL_FRIENDS, type Skill, BLOCKADE, SEA_WAR, SEA_CALIBRATION, SPEED, HOP_COST, HOP_LINK, HOP_WEAK, ZONE_QUIET_CAP, ZONE_BATTLE_CAP, ZONE_URBAN_CAP, LETHALITY, ENTRENCH, SEASON_MOVE, WEATHER, SUPPLY, LUCK, COMPETENCE, SKILL_LABELS, SKILLS_OF, MORALE, CALIBRATION, UNIT_STATE, BATTLE, SIEGE, WAR_SCORE, AIR_WAR, AIR_CALIBRATION } from '@/config/combatDictionary';
import { SPECS } from '@/config/unitSpecs';
import { VERBS } from '@/config/diplomacyDictionary';
import { SKILLS as PEOPLE_SKILLS, type SkillId } from '@/config/people';
import { TERRAIN_NAMES, type TerrainId } from '@/config/terrain';
import { MODELS } from '@/config/models';
import { DIFFICULTY_KNOBS } from '@/config/difficulty';
import { DIFFICULTY } from '@/config/ui';

const name = (code: string) => MODELS.find((m) => m.code === code)?.name ?? code;

export function combatDictionaryMarkdown(): string {
  const L: string[] = [];
  L.push('# Combat dictionary (generated: `node scripts/combat-dict.mjs`; the table is `config/combatDictionary.ts`)', '');
  L.push('Every number the war slices read. Distance is zones and provinces, time is turns (a week). The checks `combat dictionary:` hold the table to the rules below and fail if this file has drifted.', '');
  L.push('## Rules this table obeys', '');
  L.push(`1. **Speed is zones a turn, per model.** Foot ${CALIBRATION.foot}; mechanised ${CALIBRATION.mechanised[0]} to ${CALIBRATION.mechanised[1]}; towed guns ${CALIBRATION.towed}; self-propelled and rocket guns ${CALIBRATION.selfPropelled}; helicopters ${CALIBRATION.helicopter}; surface ships ${CALIBRATION.surfaceShips[0]} to ${CALIBRATION.surfaceShips[1]}; carriers ${CALIBRATION.carriers[0]} to ${CALIBRATION.carriers[1]}; submarines ${CALIBRATION.submarines[0]} to ${CALIBRATION.submarines[1]}. A wheeled carrier is never slower than a tracked tank.`);
  L.push(`2. **Ground slows a hop**; a road leaves ${Math.round(HOP_LINK.road * 100)}% of the cost and a railway ${Math.round(HOP_LINK.rail * 100)}%; a river with no bridge costs ${HOP_LINK.riverCrossing} extra hop; below half strength or out of supply a unit is ${Math.round((1 - HOP_WEAK) * 100)}% slower.`);
  L.push(`3. **A zone holds ${ZONE_QUIET_CAP} units in quiet**, and in a battle the terrain's limit, the same for both sides (a city ${ZONE_URBAN_CAP}).`);
  L.push(`4. **Lethality is a realistic grind**: a fair fight costs each side ${LETHALITY.fairPerDay[0] * 100}% to ${LETHALITY.fairPerDay[1] * 100}% of its strength a day, a decisive breakthrough ${LETHALITY.breakthrough * 100}% or more, and at least ${LETHALITY.surviveShare * 100}% of units survive an ordinary battle.`);
  L.push(`5. **Supply**: ammunition runs out before fuel or food (${SUPPLY.ammoTurns} turns); a push out of supply collapses in ${SUPPLY.collapseTurns[0]} to ${SUPPLY.collapseTurns[1]} turns, never one; mechanised bleeds faster than foot.`);
  L.push(`6. **Luck is small and bounded** (at most ${LUCK.maxSwing * 100}% on a day's fire), seeded, and independent; an upset needs lined-up factors and then happens ${LUCK.upsetRate * 100}% of the time; no single cause is worth more than ${LUCK.singleFactorCap * 100}%.`);
  L.push(`7. **Skill is per skill, 0 to 100**, starts at ${COMPETENCE.start}, is taught by battle (${COMPETENCE.perBattleDay} a day) and drill (${COMPETENCE.perDrillTurn} a turn, ${COMPETENCE.jointFactor} times with allies), up to ${COMPETENCE.drillMost} by drill alone, fades ${COMPETENCE.fadePerTurn * 100}% a turn of what is above ${COMPETENCE.floor}, and moves fire by up to ${COMPETENCE.fireSpread * 100}% either way.`, '');
  L.push('## Speed, zones a turn', '', '| Model | Speed |', '|---|---|');
  for (const s of SPECS) L.push(`| ${name(s.code)} | ${SPEED[s.code]} |`);
  L.push('', '## Ground', '', '| Ground | Hop cost | Units in a battle |', '|---|---|---|');
  for (const t of Object.keys(HOP_COST) as TerrainId[]) L.push(`| ${TERRAIN_NAMES[t]} | ×${HOP_COST[t]} | ${ZONE_BATTLE_CAP[t]} |`);
  L.push('', `Entrenchment: ${ENTRENCH.perTurn * 100}% of cover a turn held, capped by ground (open ${ENTRENCH.cap.open * 100}%, broken ${ENTRENCH.cap.broken * 100}%, hard ${ENTRENCH.cap.hard * 100}%, city ${ENTRENCH.cap.urban * 100}%), worth ${ENTRENCH.defenceBonus * 100}% more defence at the top, lost on moving.`, '');
  L.push('## Seasons', '', '| Season | Snow | Mud | Desert | Other | Bad-weather days |', '|---|---|---|---|---|---|');
  for (const s of Object.keys(SEASON_MOVE) as (keyof typeof SEASON_MOVE)[]) L.push(`| ${s} | ×${SEASON_MOVE[s].snow} | ×${SEASON_MOVE[s].mud} | ×${SEASON_MOVE[s].desert} | ×${SEASON_MOVE[s].other} | ${WEATHER.badDayChance[s] * 100}% |`);
  L.push('', `A bad day cuts air sorties to ${WEATHER.airSorties * 100}%, ship speed to ${WEATHER.shipSpeed * 100}%, sight to ${WEATHER.sight * 100}% and fire to ${WEATHER.fire * 100}%.`, '');
  L.push('## Supply', '', '| Moves by | Turns carried | Strength lost a turn out of supply |', '|---|---|---|');
  for (const k of Object.keys(SUPPLY.carryTurns)) L.push(`| ${k} | ${SUPPLY.carryTurns[k]} | ${(SUPPLY.bleedPerTurn[k] ?? 0) * 100}% |`);
  L.push('', `Reach in zones from a depot ${SUPPLY.reach.depot}, a base ${SUPPLY.reach.base}, a port ${SUPPLY.reach.port}, an airhead ${SUPPLY.reach.airhead}, a leased base ${SUPPLY.reach.leased}. Morale lost a turn out of supply: ${SUPPLY.moraleLossPerTurn}; fire out of supply ×${SUPPLY.fireWhenOut}. Morale routs below ${MORALE.rout} and surrenders below ${MORALE.surrender}.`, '');
  L.push('## Ground battles', '', `A fight goes approach (the first ${BATTLE.approachDays} day), engagement, decision, pursuit, aftermath, and runs until a zone changes hands. Each further direction the attackers come from adds ${BATTLE.flankPerDirection * 100}% fire, up to ${BATTLE.flankCap * 100}%. Reserves go in when the line is down to ${BATTLE.reserveCommitAt * 100}% of its start, adding ${BATTLE.reserveFresh * 100}% fire. A stalemate is ${BATTLE.stalemateDays} days of level losses. A retreat costs ${BATTLE.pursuit.base * 100}% of strength, plus ${BATTLE.pursuit.perMobileShare * 100}% if the winner is all armour, ${BATTLE.pursuit.noRoad * 100}% with no road, ${BATTLE.pursuit.rain * 100}% in rain, ${BATTLE.pursuit.cutOff * 100}% cut off. Fights in touching provinces are one cluster of at most ${BATTLE.clusterCap.big} provinces (${BATTLE.clusterCap.small} for a small nation); a border slower to cross than ${BATTLE.barrierBelow} is a boundary.`, '');
  const S = SIEGE, pct = (x: number) => `${+(x * 100).toFixed(2)}%`;
  L.push('## Sieges', '', `The rule: a city nobody relieves holds out ${CALIBRATION.siegeWeeks[0]} to ${CALIBRATION.siegeWeeks[1]} turns, never days.`, '', '| What | Number |', '|---|---|');
  for (const [k, v] of [
    ['Food when the ring closes, in turns', `${S.stores.base}, up to ${S.stores.big} more for a big city (all of it at ${S.stores.bigAt / 1e6} million people), ${S.stores.capital} more for a capital, ${S.stores.perFort} for each level of fortress, ${S.stores.max} at most`],
    ['Food in while a road or the port is open', `${S.refillPerTurn} turn's worth a turn, on top of what is eaten`],
    ['Flown in', `one transport squadron feeds ${S.airliftFeeds.toLocaleString('en-US')} people`],
    ['Civilians dead a turn, of those inside', `${pct(S.deaths.fed)} while there is food, ${pct(S.deaths.hungryPerTurn)} more for each hungry turn up to ${pct(S.deaths.hungryMax)}, ${pct(S.deaths.shelled)} more under the guns`],
    ['Letting civilians out', `${pct(S.corridor.leavePerTurn)} of the people leave a turn; deaths fall to ${pct(S.corridor.deaths)}, the shame to ${pct(S.corridor.shame)}, the food eaten to ${pct(S.corridor.eats)}`],
    ['Garrison morale lost a turn', `${S.morale.fed} while it eats, ${SUPPLY.moraleLossPerTurn} hungry, ${S.morale.shelled} more under the guns; ${MORALE.loss.encircled} once when the ring closes`],
    ['A hungry garrison gives up', `at morale ${S.giveUpMorale}, or after ${S.lastTurns} turns without food`],
    ['Storming', `fire in the streets at ${pct(S.assault.fire)}, ${pct(S.assault.fire * S.assault.untrained)} with nobody trained for sieges; an AI storms at ${S.assault.aiRatio} to 1`],
    ['Breaking out', `even odds against an equal force where the ring is thinnest, ${pct(S.breakout.perDoubling)} better for each doubling, at ${pct(BATTLE.trapped.breakoutCost)} of strength`],
    ['Unrest in the province', `${S.unrest.surrounded}, and ${S.unrest.perHungryTurn} for each hungry turn, ${S.unrest.max} at most`],
    ['Legitimacy both governments lose a turn', `${S.shame.fed}, ${S.shame.hungry} once people starve; ${S.shame.most} at most, half of it gone after ${S.shame.halfLifeTurns} turns`],
    ['The city falls', `loser ${S.fall.legitimacy.loser} legitimacy and ${S.fall.prestige.loser} prestige, winner gains ${S.fall.legitimacy.winner} and ${S.fall.prestige.winner}, times the city's weight`],
    ['The city is relieved', `its holder gains ${S.relieved.legitimacy} legitimacy and ${S.relieved.prestige} prestige, times the city's weight`],
    ['Output lost while surrounded', `the city's share of its province, ${pct(S.cityShare[0])} to ${pct(S.cityShare[1])}`],
  ]) L.push(`| ${k} | ${v} |`);
  L.push('', `War score (provisional, D2 weighs it): a battle won ${WAR_SCORE.battleWon}, each brigade destroyed ${WAR_SCORE.perBrigade}, a province ${WAR_SCORE.zone}, a siege won ${WAR_SCORE.siegeFell}, a siege broken ${WAR_SCORE.siegeBroken}, a warship sunk ${WAR_SCORE.shipSunk}, a turn of complete blockade ${WAR_SCORE.blockadeTurn}, an enemy squadron's worth of aircraft shot down ${WAR_SCORE.squadronDowned}, an installation knocked out ${WAR_SCORE.knockedOut}.`, '');
  const A = AIR_WAR;
  L.push('## The air war', '',
    `Fighters on patrol over the same sky wear each other down daily; a squadron loses at most ${pct(A.contestMost)} a day of it. A side holds a sky with ${pct(A.holdsAt)} of the fighting strength over it.`,
    `A strike nobody watches for arrives unseen ${pct(A.surprise.chance)} of the time (${pct(A.surprise.stealth)} with stealth aircraft): only ${pct(A.surprise.scramble)} of the fighters that would have gone up do. An early-warning aircraft, a radar vehicle or a large shield site over the target rules it out.`,
    `Bad weather leaves ${pct(WEATHER.airSorties)} of the aircraft flying; the worst runway damage short of closing the base leaves ${pct(A.crateredSorties)}.`,
    `A shield site only crossed on the way in fires at ${pct(A.transit)}. How much of a site's fire finds each aircraft (the rest meet all of it): ${Object.entries(A.exposure).map(([k, v]) => `${modelByCode.get(k)?.name ?? k} ${pct(v)}`).join(', ')}.`, '',
    '| Defence | Missiles it can shoot at a turn | Stops a cruise missile | Stops a ballistic missile |', '|---|---|---|---|',
    ...([['SAM_SHORT', 'Shield site, short-range battery'], ['SAM_LONG', 'Large shield site, long-range battery'], ['ship', 'Warship (shots times its air-defence role)']] as const).map(([k, n]) => `| ${n} | ${A.shotsPerTurn[k]} | ${pct(A.shotChance.CRUISE[k])} | ${pct(A.shotChance.BALLISTIC[k])} |`), '',
    `Against a stealth missile that chance is ${pct(A.slips.stealth)} of itself, against a hypersonic one ${pct(A.slips.hypersonic)}. Each site shoots in turn until the missile is stopped or the shots are gone; the rest leak.`,
    `A site at ${pct(A.absorb.least)} effectiveness or better takes ${pct(A.absorb.share)} of a strike's damage on itself, times its effectiveness; what is left is ignored below ${A.absorb.weak} points.`,
    `An AI keeps ${pct(A.ai.atHome)} of its fighters down to answer strikes and flies at most ${A.ai.patrols} patrols.`,
    `Rules the checks hold: two generations ahead wins at least ${AIR_CALIBRATION.gapWins} of 100; an even day costs each side ${pct(AIR_CALIBRATION.fairDay[0])} to ${pct(AIR_CALIBRATION.fairDay[1])}; a salvo of ${AIR_CALIBRATION.saturated.times} times what a site can shoot at leaks at least ${pct(AIR_CALIBRATION.saturated.leaks)}.`, '');
  const B = BLOCKADE, W = SEA_WAR;
  L.push('## The war at sea', '',
    `Warships at sea and not under way stop a share of the shipping of those they are at war with, or of the country they were told to blockade. It takes ${B.need.base} destroyers to close a bare coast and ${B.need.perHarbour} more for each tier of its harbour. A harbour has one tier for each of these its province reaches: ${B.harbourPeople.map((n) => `${n / 1e6} million`).join(', ')} people; what is built adds to it.`,
    'A port loses as much as the easiest way from it to the open ocean is held: ships off the port, a strait on the only way out, or the weakest link of a line of ships. A gap leaks everything.', '',
    '| Ship on station | Worth, in destroyers | Eyes |', '|---|---|---|',
    ...([['CARRIER', 'Carrier'], ['DESTROYER', 'Destroyer'], ['FRIGATE', 'Frigate'], ['SUBMARINE', 'Submarine'], ['AMPHIBIOUS', 'Amphibious ship']] as const).map(([k, n]) => `| ${n} | ${B.worth[k]} | ${W.eyes[k]} |`), '',
    `Times its strength, its supply and its skill. Enemy ships there count against it, and each battery on the shore as ${B.shoreGuns} destroyers. An enemy sky takes up to ${pct(B.enemySky)} of it, a stormy day leaves ${pct(B.badWeather)} (counted by how many the season has). Far from any port of ours a ship does as little as ${pct(B.supply.least)}, unless a supply ship is with it.`,
    `A besieged port that loses ${pct(B.starves)} of its shipping no longer feeds its city.`,
    `Blockading a country we are not at war with gives it grounds for war and costs ${B.peace.regard} of its regard, ${B.peace.world} of everyone's, and ${B.peace.prestige} prestige.`,
    `Each turn the ${B.neutral.ships} largest neutral trading partners try to run it. Stopped ships are turned back. Only when we are at war with where they are bound, ${pct(B.neutral.resist)} of those stopped are taken, ${pct(B.neutral.sunk)} of them sunk. It costs ${B.neutral.regard['turned back']}, ${B.neutral.regard.seized} or ${B.neutral.regard.sunk} of their country's regard.`,
    `A battle at sea starts with who sees whom first: the side seen first fires at ${pct(W.late)} that day. One ship that hunts submarines finds one ${pct(W.sonar.perShip)} of days, any number at most ${pct(W.sonar.most)}, a quiet boat ${pct(W.sonar.quiet)} as often. A side ${W.breakOff.outmatched} times weaker gets away ${pct(W.breakOff.chance)} of days, more if it is faster.`,
    `${W.convoy.pressed} brigades can be at sea at once, ${W.convoy.perShip} more for each amphibious ship. A destroyer that finds them unescorted takes ${pct(W.convoy.dailyLoss)} of a brigade a day, shared among those sailing together; below ${pct(W.convoy.lost)} strength a brigade is lost.`,
    `Batteries on the beach leave a landing ${pct(W.beach.shoreGuns)} of its attack, an enemy sky ${pct(W.beach.enemySky)}, on top of the crossing itself. Paratroops attack at ${pct(W.drop.light)} on the first day and carry supplies for ${W.drop.carries} turn; ${W.drop.lift} brigades can be in the air at once.`,
    `Rules the checks hold: a carrier alone loses at least ${SEA_CALIBRATION.escortsMatter} times what an escorted one does; three submarines beat two ships that cannot hunt them ${SEA_CALIBRATION.submarinesWin} times in 100; two destroyers leave a great harbour at least ${pct(SEA_CALIBRATION.openAtTwo)} open.`, '');
  L.push('## Training', '',
    `An exercise takes ${DRILL.turns} turns, costs ${pct(DRILL.costShare)} of the unit's yearly running cost, ${pct(DRILL.ammo)} of an attack's ammunition and ${DRILL.fuel} times the fuel it burns standing, and teaches one skill. With a partner it brings ${VERBS.joint_exercise.regard} regard, ${VERBS.joint_exercise.trust} trust and ${VERBS.joint_exercise.prestige} prestige; each rival of either country likes us ${-VERBS.seen_exercising.regard!} less and fears us ${VERBS.seen_exercising.fear} more. ${DRILL.partnerFull} of them make a seller of arms count us ${DRILL_FRIENDS.regard} regard and ${DRILL_FRIENDS.trust} trust closer and take ${pct(DRILL_FRIENDS.margin)} off its margin; half of that is forgotten in ${DRILL.partnerHalfLife} turns.`,
    `Other countries keep one unit in ${DRILL_AI.oneIn} on exercise in peace.`, '',
    '| Doctrine | Skills |', '|---|---|',
    ...Object.values(DOCTRINES).map((d) => `| ${d.name} | ${Object.entries(d.skills).map(([k, v]) => `${SKILL_LABELS[k as Skill].toLowerCase()} ${v > 0 ? '+' : ''}${v}`).join(', ')} |`), '',
    `Changing it costs ${pct(DOCTRINE_CHANGE.cost)} of a year's defence budget, takes ${DOCTRINE_CHANGE.turns} turns to learn (fights are less certain meanwhile) and cannot be done again for ${DOCTRINE_CHANGE.again} turns.`, '',
    '| A general known as | Adds to the units under them |', '|---|---|',
    ...Object.entries(COMMANDER_SKILLS).map(([k, r]) => `| ${PEOPLE_SKILLS[k as SkillId].label} | ${Object.entries(r).map(([s, v]) => `${SKILL_LABELS[s as Skill].toLowerCase()} +${v}`).join(', ')} |`), '',
    `Each battle won makes a general ${pct(COMMANDERS.perWin)} more able, ${pct(COMMANDERS.winMost)} at most. A battle won kills one general in ${Math.round(1 / COMMANDERS.dies.won)}, a battle lost one in ${Math.round(1 / COMMANDERS.dies.lost)}. The best spare their units ${pct(COMMANDERS.steadies)} of a day's loss of morale; losing one costs those units ${COMMANDERS.lost} morale. There is no headquarters and no command range.`, '');
  L.push('## Skills', '', '| Skill | Used by |', '|---|---|');
  for (const k of Object.keys(SKILL_LABELS) as (keyof typeof SKILL_LABELS)[]) L.push(`| ${SKILL_LABELS[k]} | ${Object.entries(SKILLS_OF).filter(([, v]) => v.includes(k)).map(([t]) => t.toLowerCase().replace(/_/g, ' ')).join(', ')} |`);
  L.push('', `Wear is the share of its life a unit has used up, and ${UNIT_STATE.wearPerBattleDay * 100}% for each day of battle. It is as good as new up to ${UNIT_STATE.sound * 100}%, fights at ${UNIT_STATE.atWorn * 100}% when worn out, and is retired at ${UNIT_STATE.spent * 100}%. A missile keeps ${UNIT_STATE.missileYears} years.`, '', '| Unit | Years of service |', '|---|---|', ...MODELS.filter((m) => UNIT_LIFE[m.code]).map((m) => `| ${m.name} | ${UNIT_LIFE[m.code]} |`), '');
  return L.join('\n');
}

export function difficultyMarkdown(): string {
  const L: string[] = ['# Difficulty (generated: `node scripts/combat-dict.mjs`; the table is `config/difficulty.ts`)', ''];
  L.push('Easy, Normal and Hard change only four knobs. Normal is the calibrated baseline (every multiplier 1). Reserves, income and the wealth of the world do not change with the level.', '');
  L.push('1. **AI aggression and skill**: how readily an AI nation goes to war, and how well it fights.', '2. **Costs and prices**: what the player pays to build, raise and keep up, and to borrow. An AI nation always pays the calibrated price.', '3. **Luck spread**: how wide a day\'s swing is. An upset stays one in a hundred.', '4. **Warnings and help**: how much is shown before and after an order.', '');
  L.push('| Level | Aggression | AI skill | Costs | Loan interest | Luck spread | Help |', '|---|---|---|---|---|---|---|');
  for (const l of ['easy', 'normal', 'hard'] as const) {
    const k = DIFFICULTY_KNOBS[l];
    L.push(`| ${DIFFICULTY[l].label} | ×${k.aggression} | ×${k.skill} | ×${k.costs} | ×${k.interest} | ×${k.luckSpread} | ${k.help === 'full' ? 'odds, previews and the advisor' : k.help === 'standard' ? 'the standard amount' : 'less shown before you act'} |`);
  }
  L.push('');
  return L.join('\n');
}
