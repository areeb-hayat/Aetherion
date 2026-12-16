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
import { useWorldStore } from '@/store/worldStore';
import { mapViz, font, z } from '@/config/tokens';

const W = mapViz.war;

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

function Theatre({ t }: { t: Theatre }) {
  const nations = useWorldStore((s) => s.nations);
  const short = (id: string) => nations.get(id)?.name ?? id;

  // The player's own war reads louder than one on the far side of the world —
  // the same information, weighted by whether it is happening to you.
  const weight = t.own ? 1 : 0.62;
  // A fresh war hammers; a spent one barely moves. `intensity` is 1 minus the
  // worse of the two exhaustions, so the pulse literally slows as the war
  // grinds down.
  const pulse = W.pulseSeconds / Math.max(0.2, t.intensity);

  // Which end the advance runs FROM. `drive` is +1 while the attacker is
  // making ground, -1 while the defender is pushing back, 0 in a stalemate —
  // where nothing travels, because nothing is moving.
  const from = t.drive === 1 ? { x: t.ax, y: t.ay } : { x: t.bx, y: t.by };

  return (
    <g>
      {/* The axis the war is fought along: faint, so the eye reads the marker
          and only then sees what it is between. */}
      <line
        x1={t.ax}
        y1={t.ay}
        x2={t.bx}
        y2={t.by}
        stroke={W.axis}
        strokeOpacity={W.axisOpacity * weight}
        strokeWidth={1}
        strokeDasharray="2 5"
      />

      {/* The advance — a dash travelling from the side making ground toward the
          front. This is "units moving" at the only resolution the model has,
          and it stops the moment the front does. */}
      {t.drive !== 0 && (
        <line
          className="aeth-war-anim"
          x1={from.x}
          y1={from.y}
          x2={t.fx}
          y2={t.fy}
          stroke={W.advance}
          strokeWidth={1.6 * weight}
          strokeLinecap="butt"
          strokeDasharray="7 220"
          style={{
            animation: `aeth-advance ${W.advanceSeconds}s linear infinite`,
            opacity: weight,
          }}
        />
      )}

      {/* The engagement. A ring thrown out and fading while the fighting is
          live; a slow breath instead when the front is stalled, so a frozen
          war still reads as a war rather than a dead dot. */}
      <rect
        className="aeth-war-anim"
        x={t.fx - W.pulseRadius}
        y={t.fy - W.pulseRadius}
        width={2 * W.pulseRadius}
        height={2 * W.pulseRadius}
        fill="none"
        stroke={W.clash}
        strokeWidth={1.4}
        style={{
          transformOrigin: `${t.fx}px ${t.fy}px`,
          animation:
            t.drive === 0
              ? `aeth-hold ${pulse * 1.6}s ease-in-out infinite`
              : `aeth-clash ${pulse}s ease-out infinite`,
          opacity: weight,
        }}
      />
      <rect
        x={t.fx - W.markerRadius * weight}
        y={t.fy - W.markerRadius * weight}
        width={2 * W.markerRadius * weight}
        height={2 * W.markerRadius * weight}
        fill={W.clash}
        stroke="#03070C"
        strokeWidth={1}
        opacity={0.9}
      />

      {/* Who, and how it is going. The front number is signed toward the
          ATTACKER's aims, which is how `sim/war` states it — positive means the
          invader is winning, whoever is reading. */}
      <text
        x={t.fx}
        y={t.fy + W.markerRadius + W.labelSize + 3}
        textAnchor="middle"
        fill={W.clash}
        fontFamily={font.mono}
        fontSize={W.labelSize}
        letterSpacing="0.08em"
        opacity={0.85 * weight}
        style={{ paintOrder: 'stroke', stroke: '#03070C', strokeWidth: 3 }}
      >
        {short(t.attacker)}
        {t.attackers > 1 ? `+${t.attackers - 1}` : ''} ⚔ {short(t.defender)}
        {t.defenders > 1 ? `+${t.defenders - 1}` : ''} {t.front >= 0 ? '+' : ''}
        {Math.round(t.front)}
      </text>
    </g>
  );
}
