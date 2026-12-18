/**
 * WAR THEATRES — the fighting, drawn on the map.
 *
 * A war in this simulation is a FRONT between two capitals and two exhausted
 * countries (sim/war). This layer is that made visible, and it is deliberately
 * NOT decoration: the marker sits exactly where the model says the front is,
 * the advance dash runs in the direction the front is actually moving, and the
 * pulse slows as both sides tire. A war going badly looks like a war going
 * badly, because there is nothing else it could look like.
 *
 * A DOM/SVG overlay above the canvas, in the same arrangement as
 * <CityLabels>: the renderer projects to screen px and pushes to theatreStore
 * a few times a second, and this paints what it finds. Every animation runs on
 * the compositor (transform / opacity / stroke-dashoffset), so a world at war
 * costs the frame nothing.
 */
import { useTheatreStore, type Theatre } from '@/store/theatreStore';
import { z } from '@/config/tokens';

export function WarTheatres() {
  const theatres = useTheatreStore((s) => s.theatres);
  if (theatres.length === 0) return null;
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ zIndex: z.mapTheatres }}
      aria-hidden
    >
      {theatres.map((t) => (
        <Theatre key={t.key} t={t} />
      ))}
    </svg>
  );
}

/** One line between the two sides, split where the front is: the attacker's colour up to it, the defender's beyond. Nothing else. */
function Theatre({ t }: { t: Theatre }) {
  const w = t.own ? 5 : 3.5;
  return (
    <g opacity={t.own ? 1 : 0.7} strokeLinecap="butt">
      <line x1={t.ax} y1={t.ay} x2={t.bx} y2={t.by} stroke="#231d18" strokeWidth={w + 3} opacity={0.55} />
      <line x1={t.ax} y1={t.ay} x2={t.fx} y2={t.fy} stroke="#b23b2e" strokeWidth={w} />
      <line x1={t.fx} y1={t.fy} x2={t.bx} y2={t.by} stroke="#3f6ea5" strokeWidth={w} />
      <rect x={t.fx - 4} y={t.fy - 4} width={8} height={8} fill="#fff6dc" stroke="#231d18" strokeWidth={1.5} />
    </g>
  );
}
