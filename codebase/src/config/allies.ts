/** Allies who fight as one (docs/SPEC_REALISM.md 15.5): every number and word in one place. */
import type { PaintedName } from '@/ui/icons/Painted';

export type WishKind = 'attack' | 'hold' | 'cover';
export const ALLIES = {
  /** Places at an ally's base: the trust (0 to 100) he wants, less when he is sworn to us; and how many of his own places he keeps. */
  leave: { trust: 45, sworn: 25, keeps: 2, rest: 4, /** Turns the guests get to fly or sail home when it ends. */ home: 2 },
  /** Squadrons an ally the computer plays brings to a base nearer the front; the share of them it keeps at home; and the farthest front it bothers to come for. */
  /** `again`: weeks before a helper whose aircraft found no way there looks again. */
  comes: { squadrons: 6, share: 0.35, frontKm: 900, again: 3 },
  /** One request at a time: how long he works at it, by when he must have begun, and what he needs to say yes. */
  wish: { trust: 35, turns: 8, begins: 4, rest: 2, holders: 3, /** How much more the place we named weighs in his plans, and how much smaller an edge he is content with. */ weighs: 6, edge: 0.7, brokenTrust: 2 },
  /** Ground next to where a friend is fighting, or marching to, is worth this much more to an ally's plans. */
  joint: 0.45,
  /** Thanks after a war: trust and regard for the country that fought hardest, less for the others by what they did; what he loses who sees us keep all of the money. */
  thanks: { trust: 12, regard: 15, kept: -14 },
  /** The part of the war money that goes to those who fought beside us, together. */
  share: 0.25,
  /** Worn out: his losses against his army and the turns he has been at it, each to its full weight; he says so at `says`, and leaves this many turns after. */
  worn: { losses: 0.35, turns: 90, says: 0.75, leaves: 8 },
  /** What he may want before he joins a war he is not sworn to: part of our output in money, or our word to defend him. */
  price: { money: 0.0012, free: 45 },
} as const;
export const WISHES: Record<WishKind, { label: string; says: string; icon: PaintedName }> = {
  attack: { label: 'Attack here', says: 'attacks {place}', icon: 'war' },
  hold: { label: 'Hold here', says: 'sends brigades to hold {place}', icon: 'base' },
  cover: { label: 'Cover us from the air', says: 'keeps fighters over {place}', icon: 'jet' },
};
