/** Combined arms, in plain words: what a group of brigades has and lacks, and what that does to its fire.
 *  The war engine already multiplies a side's fire by `synergy` (sim/hold); this shows the same numbers so the player can build a force that works. */
import { ARMS, ARM_ORDER, ARM_OF, type Arm } from '@/config/hardWar';
import { coverage, synergy, type Mix } from '@/sim/hold';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { useUnitStore } from '@/store/unitStore';
import type { UnitType } from '@/config/units';
import { Section } from '@/ui/kit';
import { coveredBy } from '@/store/shields';

/** What each kind does on the field, in a line. */
export const ROLE_LINE: Record<UnitType, string> = {
  INFANTRY: 'Holds ground and fights best from cover. Weak against armour in the open, strong in cities and forests.',
  AIRBORNE: 'Light infantry that can be dropped behind the line. Holds ground, poor against tanks.',
  SPECIAL_FORCES: 'Few and easily hurt; best for raids and scouting.',
  MECHANISED: 'The all-rounder: fights at range and on the move, half armoured.',
  ARMOURED: 'Breaks the line in open ground. Bleeds in cities and mountains, so bring infantry.',
  ARTILLERY: 'Fires from next door and never stands in the line. Softens defenders for the attack, needs a screen to protect it.',
  SUPPORT: 'Engineers, supply and command. Barely fights, but keeps the others supplied and in order.',
  FIGHTER: 'Wins the sky over a battle. Air superiority adds up to a quarter to our fire and takes it from the enemy.',
  STRIKE: 'Hits ground targets and armour from the air. Needs fighters above it.',
  BOMBER: 'Hits depots and cities far behind the line.',
  HELICOPTER: 'Fast reaction and anti-armour fire, easy prey for air defence.',
  DRONE_STRIKE: 'Cheap, hits armour hard. Fragile against air defence.',
  DRONE_ISR: 'Finds the enemy so we are not ambushed.',
  SAM_SHORT: 'Air defence over the columns. Takes away half of the enemy\'s air bonus.',
  SAM_LONG: 'Air defence over a whole province. Takes away half of the enemy\'s air bonus.',
  AEW: 'A flying radar. Finds enemy aircraft from far away, so our fighters meet them first.',
  TANKER: 'Refuels aircraft in the air, so our fighters and bombers reach half as far again.',
  TRANSPORT: 'Carries brigades and supplies by air. Never fights.',
  CARRIER: 'A floating air base. Takes our squadrons to any sea; keep escorts beside it.',
  DESTROYER: 'The strongest escort: fights ships and shoots down aircraft and missiles.',
  FRIGATE: 'Hunts submarines, guards sea lanes and joins a blockade.',
  SUBMARINE: 'Strikes ships unseen. Best alone, on the enemy\'s sea lanes.',
  AMPHIBIOUS: 'Lands brigades on an enemy shore. Has no guns of its own to speak of.',
  AUXILIARY: 'Fuel and stores for the fleet, so ships stay at sea for longer.',
  BALLISTIC: 'Missiles against bases, depots and cities far behind the line. Hard to stop.',
  CRUISE: 'Low-flying missiles against works and bases, over a very long way.',
  COASTAL: 'Hits ships that come near our coast. No use on land.',
  RECON_SAT: 'Sees the enemy\'s armies from space.',
  SIGINT_AIRCRAFT: 'Listens to the enemy\'s radio and finds units that hide.',
  RECON_TEAM: 'A few people behind the line who report what they see.',
  COMSAT: 'Keeps our forces in touch, so orders arrive quicker.',
  ASAT: 'Destroys satellites.',
};

const SHORT: Record<Arm, string> = { screen: 'Infantry screen', punch: 'Armour punch', fires: 'Artillery', air: 'Air superiority', shield: 'Air defence' };

const ADD: Record<Arm, string> = {
  screen: 'infantry',
  punch: 'armour or mechanised',
  fires: 'artillery',
  air: 'fighters in the province',
  shield: 'an air-defence battery',
};

/** The mix of a set of land brigades, with the sky read from our aircraft and batteries in the same provinces. */
export function mixOfUnits(units: readonly Unit[]): Mix {
  const mix: Mix = { screen: 0, punch: 0, fires: 0, air: 0, shield: 0 };
  let total = 0;
  for (const u of units) {
    const arm = ARM_OF[u.type];
    total += u.strength || 0.5;
    if (arm && (arm === 'screen' || arm === 'punch' || arm === 'fires')) mix[arm] += u.strength || 0.5;
  }
  if (total > 0) for (const a of ['screen', 'punch', 'fires'] as const) mix[a] /= total;
  // the sky counts for the brigades that stand under it: the share of the group in a province with our fighters (or batteries)
  const mine = new Set(units.map((u) => u.nation));
  const fighters = new Set<number>(), batteries = new Set<number>();
  for (const o of useUnitStore.getState().units) {
    if (!mine.has(o.nation) || !isActive(o) || o.strength <= 0) continue;
    if (o.type === 'FIGHTER') fighters.add(o.location);
    if (o.type === 'SAM_SHORT' || o.type === 'SAM_LONG') batteries.add(o.location);
  }
  // ...and under the shield sites (store/shields)
  for (const n of mine) for (const p of coveredBy(n)) batteries.add(p);
  if (units.length) {
    mix.air = units.filter((u) => fighters.has(u.location)).length / units.length;
    mix.shield = units.filter((u) => batteries.has(u.location)).length / units.length;
  }
  return mix;
}

export function ArmsMix({ units, role = 'attacker' }: { units: readonly Unit[]; role?: 'attacker' | 'defender' }) {
  const land = units.filter((u) => domainOfType(u.type) === 'land');
  if (land.length === 0) return null;
  const mix = mixOfUnits(land);
  const c = coverage(mix, role);
  const mult = synergy(mix, role);
  const missing = c.missing.slice(0, 2);
  return (
    <Section id="unit.mix" picture="pact" title="Fighting together" summary={<span className={mult >= 1 ? 'text-th-good' : 'text-th-war'}>fire ×{mult.toFixed(2)}</span>}><div className="text-th-row" data-testid="arms-mix">
      <ul className="mt-1 space-y-1">
        {ARM_ORDER.map((a) => {
          const have = Math.max(0, Math.min(1, mix[a] / ARMS[role][a].need));
          return (
            <li key={a} className="flex items-center gap-2 text-th-label" title={ARMS[role][a].label}>
              <span className="w-28 shrink-0">{SHORT[a]}</span>
              <span className="h-2 flex-1 overflow-hidden bg-th-hair"><span className="block h-full bg-th-good" style={{ width: `${Math.round(have * 100)}%` }} /></span>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-th-label text-th-muted">{missing.length ? `Add ${missing.map((a) => ADD[a]).join(' and ')} to fight better. One kind alone fights at ${Math.round(ARMS.min * 100)}%, a full mix at ${Math.round(ARMS.max * 100)}%.` : 'A full mix: this force fights at its best.'}</p>
    </div></Section>
  );
}
