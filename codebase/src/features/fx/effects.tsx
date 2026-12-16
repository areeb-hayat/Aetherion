/** One drawing per effect type. `t` is seconds into the effect (about 5 s):
 *  telegraph, travel, impact, aftermath. */
import type { Fx } from './fxStore';
import { Burst, CHAR, FIRE, INK, lerp, noise, PAPER, Paper, RED, Ring, Scorch, SMOKE, Smoke, span, star, type Pt } from './shapes';

export interface DrawProps { fx: Fx; t: number; a: string; b: string }

const block = (x: number, y: number, dir: 1 | -1): Pt[] => [[x - 6, y - 4], [x + 4, y - 4], [x + 4 + dir * 3, y], [x + 4, y + 4], [x - 6, y + 4]];
const mirror = (d: Pt[], x: number, dir: 1 | -1): Pt[] => d.map(([px, py]) => [x + (px - x) * dir, py]);

function Ground({ fx, t, a, b }: DrawProps) {
  // the line sways; a taken or repelled ending pushes it one way for good
  const end = fx.outcome === 'taken' || fx.outcome === 'hit' ? 14 : fx.outcome === 'repelled' ? -14 : 0;
  const front = Math.sin(t * 2.1 + fx.seed) * 7 + end * span(t, 2.8, 4.4);
  return (
    <g opacity={fx.loop ? 1 : 1 - span(t, 4.4, 5)}>
      {[-20, -5, 10, 25].map((y, i) => (
        <g key={y}>
          <Paper d={mirror(block(front - 20 - noise(fx.seed, i) * 7, y, 1), front - 20 - noise(fx.seed, i) * 7, 1)} fill={a} />
          <Paper d={mirror(block(front + 20 + noise(fx.seed, i + 7) * 7, y + 5, 1), front + 20 + noise(fx.seed, i + 7) * 7, -1)} fill={b} />
        </g>
      ))}
      {[0, 1, 2, 3].map((i) => {
        const cycle = (t * 1.5 + i * 0.31) % 1;
        const n = Math.floor(t * 1.5 + i * 0.31);
        return <Burst key={i} x={front + (noise(fx.seed + n, i) - 0.5) * 12} y={(noise(fx.seed + n, i + 3) - 0.5) * 56} r={8} p={cycle} seed={i + n} />;
      })}
    </g>
  );
}

const jet = (x: number, y: number): Pt[] => [[x + 16, y], [x + 2, y - 3], [x - 4, y - 14], [x - 9, y - 13], [x - 7, y - 3], [x - 13, y - 2], [x - 17, y - 7], [x - 19, y - 6], [x - 17, y], [x - 19, y + 6], [x - 17, y + 7], [x - 13, y + 2], [x - 7, y + 3], [x - 9, y + 13], [x - 4, y + 14], [x + 2, y + 3]];

function Air({ fx, t, a }: DrawProps) {
  const x = lerp(-80, 80, span(t, 0.5, 2.9));
  const fall = span(t, 1.6, 2.6);
  const downed = fx.outcome === 'intercepted' || fx.outcome === 'destroyed';
  return (
    <g>
      {t > 2.6 && !downed && <Scorch x={4} y={8} r={17} seed={fx.seed} />}
      <Ring x={4} y={8} r={lerp(30, 14, span(t, 0, 1.6))} color={RED} opacity={1 - span(t, 2.4, 2.6)} />
      {t < 2.9 && !(downed && t > 1.7) && <Paper d={jet(x, -22)} fill={a} lift={7} />}
      {downed && <><Burst x={lerp(-80, 80, span(1.7, 0.5, 2.9))} y={-22} r={18} p={span(t, 1.7, 3)} seed={fx.seed} /></>}
      {!downed && fall > 0 && fall < 1 && <Paper d={[[4 - 2, lerp(-22, 8, fall) - 5], [4 + 2, lerp(-22, 8, fall) - 5], [4 + 3, lerp(-22, 8, fall) + 2], [4, lerp(-22, 8, fall) + 6], [4 - 3, lerp(-22, 8, fall) + 2]]} fill={CHAR} />}
      {!downed && <><Burst x={4} y={8} r={30} p={span(t, 2.6, 3.7)} seed={fx.seed} /><Smoke x={4} y={6} r={12} p={span(t, 2.9, 5)} seed={fx.seed} /></>}
    </g>
  );
}

function Missile({ fx, t, a }: DrawProps) {
  const fly = span(t, 1, 2.8);
  const from = noise(fx.seed, 1) > 0.5 ? -1 : 1;
  const tx = fx.outcome === 'miss' ? 20 : 0, ty = 8;
  const at = (p: number): Pt => [lerp(from * 52, tx, p), lerp(24, ty, p) - Math.sin(p * Math.PI) * 34];
  const stop = fx.outcome === 'intercepted' ? 0.7 : 1;
  const p = Math.min(fly, stop);
  const [x, y] = at(p);
  const [nx, ny] = at(Math.min(1, p + 0.02));
  const angle = (Math.atan2(ny - y, nx - x) * 180) / Math.PI;
  return (
    <g>
      {t > 2.8 && stop === 1 && <Scorch x={tx} y={ty} r={18} seed={fx.seed} />}
      {t < 2.8 && [0, 0.33, 0.66].map((o) => <Ring key={o} x={tx} y={ty} r={8 + ((t * 0.9 + o) % 1) * 24} color={RED} opacity={1 - ((t * 0.9 + o) % 1)} />)}
      {fly > 0 && fly < stop && (
        <>
          {[0.06, 0.12, 0.18, 0.24].map((k, i) => (p > k ? <Paper key={k} d={star(at(p - k)[0], at(p - k)[1], 4.5 - i * 0.8, 6, 0.7, i)} fill={i ? SMOKE : FIRE} lift={0} /> : null))}
          <g transform={`rotate(${angle} ${x} ${y})`}>
            <Paper d={[[x + 11, y], [x + 4, y - 3.5], [x - 7, y - 3.5], [x - 11, y - 8], [x - 11, y + 8], [x - 7, y + 3.5], [x + 4, y + 3.5]]} fill={PAPER} lift={4} />
            <Paper d={[[x - 2, y - 3.5], [x + 2, y - 3.5], [x + 2, y + 3.5], [x - 2, y + 3.5]]} fill={a} lift={0} />
          </g>
        </>
      )}
      {stop < 1 ? <Burst x={at(stop)[0]} y={at(stop)[1]} r={18} p={span(t, 1 + 1.8 * stop, 3.6)} seed={fx.seed} /> : <><Burst x={tx} y={ty} r={32} p={span(t, 2.8, 3.9)} seed={fx.seed} /><Smoke x={tx} y={ty} r={13} p={span(t, 3.1, 5)} seed={fx.seed} /></>}
    </g>
  );
}

function Nuclear({ fx, t }: DrawProps) {
  const rise = span(t, 1.1, 3.2);
  const cap = 14 + rise * 20;
  const top = lerp(14, -26, rise);
  return (
    <g>
      {t > 1.2 && <rect x={-200} y={-200} width={400} height={400} fill="#6d665c" opacity={0.72 * span(t, 1.2, 3.5)} />}
      {t < 1 && <Ring x={0} y={10} r={lerp(46, 6, t)} color={RED} width={3} />}
      {t >= 1 && t < 2 && <rect x={-200} y={-200} width={400} height={400} fill={PAPER} opacity={1 - span(t, 1.25, 2)} />}
      {[0, 0.45, 0.9].map((o) => {
        const p = span(t, 1.2 + o, 3 + o);
        return p > 0 && p < 1 ? <Ring key={o} x={0} y={12} r={p * 70} color={PAPER} width={5 * (1 - p) + 1} /> : null;
      })}
      {t > 1.1 && t < 4.8 && (
        <g opacity={1 - span(t, 4.2, 4.8)}>
          <Paper d={[[-13 * rise, 18], [-6 * rise, top + 6], [6 * rise, top + 6], [13 * rise, 18]]} fill={RED} lift={4} />
          <Paper d={[[-5 * rise, 16], [-2, top + 8], [3, top + 8], [5 * rise, 16]]} fill={FIRE} lift={0} />
          <Paper d={[[-cap, top + 6], [-cap * 0.9, top - 7], [-cap * 0.45, top - 16], [0, top - 12], [cap * 0.4, top - 18], [cap * 0.9, top - 8], [cap, top + 5], [cap * 0.5, top + 12], [0, top + 8], [-cap * 0.55, top + 12]]} fill="#a2604a" lift={5} />
          <Paper d={[[-cap * 0.7, top - 2], [-cap * 0.3, top - 11], [cap * 0.3, top - 10], [cap * 0.72, top - 1], [0, top + 3]]} fill={FIRE} lift={0} />
          <Paper d={[[-cap * 0.35, top - 6], [0, top - 10], [cap * 0.35, top - 5], [0, top - 1]]} fill={PAPER} lift={0} />
        </g>
      )}
      <Burst x={0} y={16} r={40} p={span(t, 1.1, 2.2)} seed={fx.seed} />
    </g>
  );
}

function Artillery({ fx, t }: DrawProps) {
  return (
    <g>
      <Ring x={0} y={4} r={30} color={RED} opacity={1 - span(t, 0.8, 1.2)} />
      {Array.from({ length: 6 }, (_, i) => {
        const x = (noise(fx.seed, i) - 0.5) * 60, y = (noise(fx.seed, i + 11) - 0.5) * 44 + 4;
        const hit = 1.1 + i * 0.42;
        const fall = span(t, hit - 0.5, hit);
        return (
          <g key={i}>
            {t > hit && <Scorch x={x} y={y} r={6} seed={fx.seed + i} />}
            {fall > 0 && fall < 1 && <Paper d={[[x - 14 + fall * 14 - 2, y - 40 + fall * 40 - 5], [x - 14 + fall * 14 + 2, y - 40 + fall * 40 - 3], [x - 14 + fall * 14 + 1, y - 40 + fall * 40 + 3], [x - 14 + fall * 14 - 3, y - 40 + fall * 40 + 1]]} fill={CHAR} />}
            <Burst x={x} y={y} r={13} p={span(t, hit, hit + 0.8)} seed={i} />
          </g>
        );
      })}
    </g>
  );
}

const hull = (x: number, y: number, dir: 1 | -1): Pt[] => ([[-16, 0], [-9, 0], [-9, -5], [-3, -5], [-3, -10], [1, -10], [1, -5], [7, -5], [7, 0], [18, 0], [11, 7], [-12, 7]] as Pt[]).map(([px, py]) => [x + px * dir, y + py]);

function Naval({ fx, t, a, b }: DrawProps) {
  const shots = [0.8, 1.6, 2.4, 3.2];
  return (
    <g>
      {[-18, 4, 26].map((y, i) => <Paper key={y} d={Array.from({ length: 11 }, (_, k) => [-60 + k * 12, y + (k % 2 ? -3 : 0) + Math.sin(t * 2 + i) * 1.5] as Pt).concat([[60, y + 5], [-60, y + 5]])} fill="#5f7f95" lift={0} opacity={0.55} />)}
      <Paper d={hull(-24 + span(t, 0, 4) * 6, -6 + Math.sin(t * 3), 1)} fill={a} />
      <Paper d={hull(24 - span(t, 0, 4) * 6, 14 + Math.cos(t * 3), -1)} fill={b} />
      {shots.map((s, i) => {
        const p = span(t, s, s + 0.7);
        const from = i % 2 ? 1 : -1;
        const x = lerp(from * 22, -from * (14 + noise(fx.seed, i) * 14), p);
        const y = lerp(from < 0 ? -10 : 8, from < 0 ? 18 : -2, p) - Math.sin(p * Math.PI) * 20;
        const splash = span(t, s + 0.7, s + 1.5);
        const sx = -from * (14 + noise(fx.seed, i) * 14), sy = from < 0 ? 18 : -2;
        return (
          <g key={s}>
            {p > 0 && p < 1 && <><Paper d={star(from * 22, from < 0 ? -10 : 10, 6 * (1 - p), 7)} fill={FIRE} lift={0} /><Paper d={star(x, y, 2.6, 5, 0.6)} fill={CHAR} /></>}
            {splash > 0 && splash < 1 && (i < 2 || fx.outcome !== 'hit'
              ? <Paper d={[[sx - 7, sy], [sx - 3, sy - 16 * Math.sin(splash * Math.PI)], [sx, sy - 6], [sx + 3, sy - 20 * Math.sin(splash * Math.PI)], [sx + 7, sy]]} fill={PAPER} />
              : <Burst x={sx} y={sy} r={14} p={splash} seed={i} />)}
          </g>
        );
      })}
    </g>
  );
}

function Drone({ fx, t, a }: DrawProps) {
  const ang = t * 2.2;
  const settle = span(t, 0, 2);
  const x = lerp(-70, Math.cos(ang) * 16, settle), y = lerp(-30, Math.sin(ang) * 7 - 20, settle);
  const gone = span(t, 3.4, 4.4);
  return (
    <g>
      {t > 2.8 && <Scorch x={0} y={10} r={9} seed={fx.seed} />}
      <Ring x={0} y={10} r={14} color={RED} opacity={t < 2.8 ? 1 : 0} />
      <Paper d={[[x + gone * 70 + 9, y], [x + gone * 70 - 7, y - 11], [x + gone * 70 - 3, y], [x + gone * 70 - 7, y + 11]]} fill={a} lift={6} />
      {t > 2.3 && t < 2.8 && <Paper d={star(0, lerp(y, 10, span(t, 2.3, 2.8)), 2.6, 4, 0.5)} fill={CHAR} />}
      <Burst x={0} y={10} r={18} p={span(t, 2.8, 3.7)} seed={fx.seed} />
      <Smoke x={0} y={8} r={7} p={span(t, 3, 5)} seed={fx.seed} />
    </g>
  );
}

function Terror({ fx, t }: DrawProps) {
  return (
    <g>
      {t > 0.9 && <Scorch x={0} y={10} r={11} seed={fx.seed} />}
      {t < 0.9 && <Ring x={0} y={10} r={lerp(34, 8, t / 0.9)} color={RED} width={3} />}
      <Burst x={0} y={6} r={26} p={span(t, 0.9, 2.1)} seed={fx.seed} />
      {[-12, 2, 14].map((dx, i) => <Smoke key={dx} x={dx} y={10} r={9} p={span(t, 1.2 + i * 0.3, 5)} seed={fx.seed + i} />)}
      {t > 1.4 && [0, 1, 2, 3, 4].map((i) => <Paper key={i} d={star((noise(fx.seed, i) - 0.5) * 46, 10 + (noise(fx.seed, i + 5) - 0.5) * 18, 3, 3, 0.5, i)} fill={CHAR} lift={1} opacity={1 - span(t, 4, 5)} />)}
    </g>
  );
}

function Unrest({ fx, t, b }: DrawProps) {
  return (
    <g opacity={fx.loop ? 1 : 1 - span(t, 4.4, 5)}>
      {Array.from({ length: 7 }, (_, i) => {
        const x = (i - 3) * 11 + (noise(fx.seed, i) - 0.5) * 6, y = 8 + (i % 2) * 11 - Math.abs(Math.sin(t * 3 + i)) * 4;
        return (
          <g key={i}>
            <Paper d={[[x - 4, y + 9], [x - 3, y], [x, y - 3], [x + 3, y], [x + 4, y + 9]]} fill={i % 3 ? CHAR : b} />
            {i % 2 === 0 && <><Paper d={[[x + 2, y - 2], [x + 3.4, y - 2], [x + 3.4, y - 14], [x + 2, y - 14]]} fill={INK} lift={0} /><Paper d={[[x - 2, y - 19], [x + 9, y - 18], [x + 8, y - 12], [x - 1, y - 13]]} fill={PAPER} /></>}
          </g>
        );
      })}
      {[-20, 18].map((x, i) => (
        <g key={x}>
          <Paper d={[[x - 6, -4], [x - 2, -10 - Math.sin(t * 7 + i) * 3], [x, -7], [x + 3, -15 - Math.cos(t * 6) * 3], [x + 6, -4]]} fill={FIRE} />
          <Smoke x={x} y={-10} r={6} p={(t * 0.35 + i * 0.5) % 1} seed={fx.seed + i} />
        </g>
      ))}
    </g>
  );
}

function Coup({ fx, t, a, b }: DrawProps) {
  const march = span(t, 0.3, 2.2);
  const failed = fx.outcome === 'repelled';
  const down = failed ? 0 : span(t, 2.2, 3.2);
  const up = failed ? 0 : span(t, 3.2, 4.2);
  return (
    <g>
      <Paper d={[[-16, 20], [-16, 2], [0, -8], [16, 2], [16, 20]]} fill={PAPER} lift={3} />
      {[-9, -1, 7].map((x) => <Paper key={x} d={[[x, 6], [x + 3, 6], [x + 3, 20], [x, 20]]} fill="#cfc3a8" lift={0} />)}
      <Paper d={[[-0.8, -8], [0.8, -8], [0.8, -34], [-0.8, -34]]} fill={INK} lift={0} />
      {down < 1 && <Paper d={[[1, -34 + down * 18], [17, -31 + down * 18], [1, -26 + down * 18]]} fill={b} />}
      {up > 0 && <Paper d={[[1, -16 - up * 18], [17, -13 - up * 18], [1, -8 - up * 18]]} fill={RED} />}
      {[-1, 1].map((s) => [0, 1, 2].map((i) => {
        const x = s * lerp(70 + i * 9, 24 + i * 9, failed && t > 3 ? 1 - span(t, 3, 4.6) : march);
        return <Paper key={`${s}${i}`} d={[[x - 4, 24], [x - 3, 16], [x - 4, 13], [x, 9], [x + 4, 13], [x + 3, 16], [x + 4, 24]]} fill={a} />;
      }))}
      {failed && <Burst x={0} y={12} r={20} p={span(t, 2.3, 3.4)} seed={fx.seed} />}
    </g>
  );
}

export const DRAW: Record<Fx['type'], (p: DrawProps) => JSX.Element> = {
  ground: Ground, air: Air, missile: Missile, nuclear: Nuclear, artillery: Artillery, naval: Naval, drone: Drone, terror: Terror, unrest: Unrest, coup: Coup,
};
