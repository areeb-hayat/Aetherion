/**
 * War theatres projected to screen px, pushed from the renderer a few times a
 * second — the same arrangement as `labelStore`, and for the same reason: this
 * churns at the map's rate and must never re-render a HUD panel.
 *
 * The renderer knows where things are on screen; `<WarTheatres>` just paints
 * them. Everything in a `Theatre` is read off `sim/war` — the position of the
 * marker IS the front, so the picture cannot drift from the simulation.
 */
import { create } from 'zustand';

export interface Theatre {
  /** "ATT|DEF" — stable across frames so the DOM node (and its animation
   *  phase) survives the war moving. */
  key: string;
  attacker: string;
  defender: string;
  /** Screen px of each side's centre of gravity. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Screen px of the front itself — between the two, sliding with the war. */
  fx: number;
  fy: number;
  /** -100..+100 toward the attacker's aims (sim/war). */
  front: number;
  /** Which way the ground is moving right now: +1 the attacker is advancing,
   *  -1 the defender is pushing back, 0 a stalemate. */
  drive: -1 | 0 | 1;
  /** 0..1 — how hard this war is being fought, from the two exhaustions. A
   *  spent war pulses slowly; a fresh one hammers. */
  intensity: number;
  /** True while the PLAYER is one of the belligerents. */
  own: boolean;
  /** How many countries are fighting on each side, principals included. A war
   *  that has drawn a coalition in should not look like a duel. */
  attackers: number;
  defenders: number;
}

interface TheatreState {
  theatres: Theatre[];
  setTheatres: (t: Theatre[]) => void;
}

export const useTheatreStore = create<TheatreState>((set) => ({
  theatres: [],
  setTheatres: (theatres) => set({ theatres }),
}));
