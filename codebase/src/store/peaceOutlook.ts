/**
 * What the peace table would give, in plain numbers, before anything is signed (play test: victory did not
 * seem to matter at the table). Same functions `makePeace` uses: the districts that would pass, the bill,
 * and what it does to the legacy score. Read-only.
 */
import { termsOf, type Peace } from '@/sim/peace';
import { spoilsFrom, spoilsFromOccupation } from '@/sim/territory';
import { occupiedBy } from '@/sim/controlChannel';
import { termWords } from '@/store/statecraft';
import { money } from '@/lib/format';
import { WAR_RULES } from '@/config/war';
import { META } from '@/config/meta';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';
import type { War } from '@/sim/war';

const LEGACY_WEIGHTS = META.legacy.weights;

export interface PeaceOutlook {
  /** 'win': we take the terms; 'lose': they do; 'even': nobody won. */
  result: 'win' | 'lose' | 'even';
  districts: number; districtNames: string[];
  /** $ that changes hands (we receive on a win, pay on a loss). */
  bill: number;
  /** About how many points of 100 our legacy score moves. */
  legacyPoints: number;
  says: string;
}

export function peaceOutlook(war: War, talks: Peace, me: string): PeaceOutlook {
  const foe = war.attacker === me ? war.defender : war.attacker, item = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // terms the two sides wrote themselves stand before anything the front would give
  if (talks.agreed) return { result: 'even', districts: talks.agreed.items.filter((x) => x.kind === 'province').length, districtNames: [], bill: 0, legacyPoints: 0, says: talks.agreed.items.length ? `Agreed: ${talks.agreed.items.map((x) => termWords(x, x.from === me ? foe : me)).join('. ')}.` : 'Agreed: the war stops where it stands and nobody gives anything up.' };
  const t = termsOf(talks, war);
  if (!t.winner || !t.loser) {
    const ours = occupiedBy(me, foe).length, theirs = occupiedBy(foe, me).length, back = [ours ? `the ${item(ours, 'province')} we hold go back to them` : '', theirs ? `the ${item(theirs, 'province')} they hold come back to us` : ''].filter(Boolean);
    return { result: 'even', districts: 0, districtNames: [], bill: 0, legacyPoints: 0, says: `Nobody has won, so the old border returns${back.length ? `: ${back.join(', and ')}` : ' and nobody pays'}. To keep what we hold, put it in the terms.` };
  }
  const win = t.winner === me;
  const taken = occupiedBy(t.winner, t.loser);
  const spoils = taken.length ? spoilsFromOccupation(t.loser, t.territoryFront, taken) : spoilsFrom(t.winner, t.loser, t.territoryFront);
  const decisive = Math.abs(war.front) >= WAR_RULES.milestones.decisive;
  const bill = Math.max(0, (getNationStat(t.loser)?.gdp ?? 0) * (decisive ? WAR_RULES.indemnity.decisive : WAR_RULES.indemnity.negotiated) * t.indemnityShare);
  const base = Math.max(1, provincesOf(me).length);
  // expansion: 400 points of score per share of our districts, weighted; a won war is worth a few points of standing
  const legacyPoints = Math.round(LEGACY_WEIGHTS.expansion * 400 * (win ? 1 : -1) * Math.min(0.25, spoils.length / base) + LEGACY_WEIGHTS.standing * (win ? 5 : -8));
  const names = spoils.slice(0, 4).map((pid) => useWorldStore.getState().provinces.get(pid)?.name ?? String(pid));
  const says = win
    ? `We would take ${spoils.length} province${spoils.length === 1 ? '' : 's'}${names.length ? ` (${names.join(', ')}${spoils.length > names.length ? '...' : ''})` : ''} and receive ${money(bill)}. Our place in history: ${legacyPoints >= 0 ? '+' : '−'}${Math.abs(legacyPoints)}.`
    : `We would give up ${spoils.length} province${spoils.length === 1 ? '' : 's'}${names.length ? ` (${names.join(', ')}${spoils.length > names.length ? '...' : ''})` : ''} and pay ${money(bill)}. Our place in history: ${legacyPoints >= 0 ? '+' : '−'}${Math.abs(legacyPoints)}.`;
  return { result: win ? 'win' : 'lose', districts: spoils.length, districtNames: names, bill, legacyPoints, says };
}
