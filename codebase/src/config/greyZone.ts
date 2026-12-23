/**
 * ============================================================================
 *  AETHERION — THE GREY ZONE  (GDD Ch.20)
 * ============================================================================
 *  "Conflict exists on a sliding spectrum of deniability." The chapter is one
 *  table: seven rungs, each with how likely it is to be traced to whoever did
 *  it, and how likely it is to provoke an answer further up the ladder. The
 *  instruments themselves already exist — tariffs and sanctions in diplomacy,
 *  the covert operations of GDD 19.1 — so this file is the ladder they stand
 *  on, and what the escalation column means when an act is traced.
 *
 *  WHAT A TRACED ACT EARNS (the escalation column, read as the answer the
 *  victim gives once it knows who):
 *    Low, Low-Medium      — opinion. Tariffs and sanctions are public and
 *                           legal; they are answered in kind or not at all.
 *    Medium               — the victim climbs ONE rung: it sanctions the
 *                           culprit. The anchor is 2016: Russian election
 *                           interference, traced, was answered with
 *                           sanctions and thirty-five expelled diplomats —
 *                           not with grounds for war.
 *    Medium-High and up   — grounds for war (a casus belli): money and arms
 *                           to a state's rebels, or buying its officers, are
 *                           acts of war by proxy, and are treated as such.
 *
 *  ponytail: rungs 4 (cyber), 6 (border provocations) and 7 (covert military)
 *  have no instrument yet — cyber needs an AI economy that can be damaged
 *  (config/covert), provocations need forces that move on the map (naval
 *  movement), covert military needs named figures and supply lines (Ch.18,
 *  Ch.21). Their rows are here so the ladder is whole.
 */
import type { CovertOp } from '@/config/covert';

export type Rung = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Risk = 'NONE' | 'LOW' | 'LOW_MEDIUM' | 'MEDIUM' | 'MEDIUM_HIGH' | 'HIGH' | 'VERY_HIGH' | 'EXTREME';

export interface RungDef {
  label: string;
  /** GDD 20's "Attribution Risk". */
  attribution: Risk;
  /** GDD 20's "Escalation Risk". */
  escalation: Risk;
}

export const LADDER: Record<Rung, RungDef> = {
  1: { label: 'Economic pressure', attribution: 'NONE', escalation: 'LOW' },
  2: { label: 'Diplomatic isolation', attribution: 'NONE', escalation: 'LOW_MEDIUM' },
  3: { label: 'Information warfare', attribution: 'LOW', escalation: 'MEDIUM' },
  4: { label: 'Cyber operations', attribution: 'MEDIUM', escalation: 'MEDIUM_HIGH' },
  5: { label: 'Proxy support', attribution: 'MEDIUM_HIGH', escalation: 'HIGH' },
  6: { label: 'Border provocations', attribution: 'HIGH', escalation: 'VERY_HIGH' },
  7: { label: 'Covert military', attribution: 'VERY_HIGH', escalation: 'EXTREME' },
};

/** Where each covert operation stands. Disinformation and election
 *  interference are the chapter's "disinformation, hack-and-leak, narrative
 *  manipulation"; funding insurgents is "insurgency funding, arming
 *  factions"; buying a country's officers is arming a faction too. */
export const COVERT_RUNG: Record<CovertOp, Rung> = {
  DISINFORMATION: 3,
  ELECTION: 3,
  INSURGENCY: 5,
  COUP: 5,
  THEFT: 3,
  SABOTAGE: 7,
};

export type Answer = 'OPINION' | 'SANCTION' | 'CASUS_BELLI';

const ORDER: Risk[] = ['NONE', 'LOW', 'LOW_MEDIUM', 'MEDIUM', 'MEDIUM_HIGH', 'HIGH', 'VERY_HIGH', 'EXTREME'];

/** What a traced act on `rung` earns from its victim (header). */
export function answerTo(rung: Rung): Answer {
  const e = ORDER.indexOf(LADDER[rung].escalation);
  if (e >= ORDER.indexOf('MEDIUM_HIGH')) return 'CASUS_BELLI';
  if (e >= ORDER.indexOf('MEDIUM')) return 'SANCTION';
  return 'OPINION';
}
