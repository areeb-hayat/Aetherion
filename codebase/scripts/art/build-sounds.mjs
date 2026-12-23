/**
 * build-sounds.mjs : the effects of the game, written to public/audio/fx/*.ogg.
 * Most are made here from nothing: struck metal, drum skins, brass, guns, paper, each with the echo of a room. A few start from
 * Kenney's free (CC0) recordings, kept in art-source/audio (see CREDITS.md). Needs ffmpeg on the path. Usage: node scripts/art/build-sounds.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
const SR = 44100, IN = 'art-source/audio/', OUT = 'public/audio/fx/', TMP = 'node_modules/.cache/aetherion/sounds/';
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });
let seed = 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 31 - 1; };
const TAU = Math.PI * 2, clip = (s) => new Float32Array(Math.ceil(s * SR));
const add = (to, from, at = 0, g = 1) => { const o = Math.round(at * SR); for (let i = 0; i < from.length && i + o < to.length; i++) to[i + o] += from[i] * g; return to; };
/** One pole filters, run twice for a steeper slope. */
const low = (x, f, n = 2) => { const a = 1 - Math.exp((-TAU * f) / SR); for (let k = 0; k < n; k++) { let y = 0; for (let i = 0; i < x.length; i++) x[i] = y += a * (x[i] - y); } return x; };
const high = (x, f) => { const l = low(Float32Array.from(x), f, 1); for (let i = 0; i < x.length; i++) x[i] -= l[i]; return x; };
const noise = (s, decay) => { const x = clip(s); for (let i = 0; i < x.length; i++) x[i] = rnd() * Math.exp(-i / SR / decay); return x; };
/** Struck metal: partials that do not fit together, high ones dying first. */
const metal = (f, s, decay, parts = [[0.5, 0.35, 1.3], [1, 1, 1], [1.19, 0.5, 0.8], [1.5, 0.3, 0.7], [2, 0.55, 0.55], [2.74, 0.3, 0.35], [3.76, 0.2, 0.2], [5.1, 0.12, 0.12]]) => { const x = clip(s); for (const [r, g, d] of parts) { const p = rnd() * 3; for (let i = 0; i < x.length; i++) x[i] += g * Math.sin(TAU * f * r * (i / SR) + p) * Math.exp(-i / SR / (decay * d)) * Math.min(1, i / 60); } return x; };
/** A skin: the pitch falls as it is let go, with the slap of the stick on top. */
const drum = (f, s, decay, slap = 0.35) => { const x = clip(s); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (TAU * f * (1 + 1.1 * Math.exp(-t / 0.028))) / SR; x[i] = Math.sin(p) * Math.exp(-t / decay) * Math.min(1, i / 40); } return add(x, low(noise(0.12, 0.018), 2600), 0, slap * 4); };
/** Brass: many partials that open up with the breath, two players a hair apart. */
const brass = (f, s, loud = 1) => { const x = clip(s + 0.25); for (const off of [0.9965, 1.0035]) for (let h = 1; h <= 16; h++) { const p = rnd() * 3; for (let i = 0; i < x.length; i++) { const t = i / SR, up = Math.min(1, t / 0.07), down = t > s ? Math.exp(-(t - s) / 0.07) : 1, open = up * down * (0.75 + 0.25 * Math.min(1, t / s)); x[i] += (Math.sin(TAU * f * off * h * t * (1 + 0.0015 * Math.sin(TAU * 5.2 * t)) + p) / h ** 0.9) * Math.exp(-h * (1.15 - open * loud) * 0.42) * open * 0.22; } } return x; };
/** A gun far away: the crack, then the body rolling off. */
const gun = (size) => { const s = 0.5 + size * 2, x = clip(s); add(x, high(noise(0.12, 0.012 + size * 0.02), 700), 0, 0.7 * (1 - size * 0.5)); add(x, low(noise(s, 0.09 + size * 0.42), 420 - size * 300), 0, 5 + size * 9); add(x, drum(64 - size * 24, s, 0.12 + size * 0.35, 0), 0, 0.5 + size * 0.6); return x; };
const rifle = () => { const x = clip(0.32); add(x, high(noise(0.05, 0.007), 900), 0, 0.9); add(x, low(noise(0.32, 0.055), 900), 0.002, 1.6); return x; };
/** The room: early echoes and a tail of filtered noise. */
const room = (x, tail, wet, bright = 2600) => { const n = Math.ceil(tail * SR), y = clip(x.length / SR + tail); add(y, x); let k = 1; for (const [d, g] of [[0.013, 0.5], [0.021, 0.42], [0.034, 0.36], [0.047, 0.3], [0.061, 0.25], [0.083, 0.2]]) add(y, x, d * (0.7 + tail / 2), g * wet);
  const combs = [0.0297, 0.0371, 0.0411, 0.0437, 0.0503, 0.0571].map((d) => ({ b: new Float32Array(Math.round(d * SR)), i: 0, l: 0, g: 10 ** ((-3 * d) / tail) })), a = 1 - Math.exp((-TAU * bright) / SR);
  for (let i = 0; i < y.length; i++) { const v = i < x.length ? x[i] : 0; let s = 0; for (const c of combs) { const o = c.b[c.i]; c.l += a * (o - c.l); c.b[c.i] = v + c.l * c.g; c.i = (c.i + 1) % c.b.length; s += o * (k = -k); } y[i] += s * wet * 0.3; }
  for (let i = 0; i < Math.min(n, 2000); i++) y[y.length - 1 - i] *= i / 2000; return y; };
const load = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', IN + f + '.ogg', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const slower = (x, k) => { const y = new Float32Array(Math.floor(x.length * k)); for (let i = 0; i < y.length; i++) { const p = i / k, j = Math.floor(p); y[i] = x[j] + ((x[j + 1] ?? 0) - x[j]) * (p - j); } return y; };
/** As loud as asked at its peak, written as a small file. */
const save = (name, x, peak = 0.7) => { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF'); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round((x[i] / m) * peak * 32767), 44 + i * 2); writeFileSync(`${TMP}${name}.wav`, b); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `${TMP}${name}.wav`, '-c:a', 'libvorbis', '-q:a', '4', `${OUT}${name}.ogg`]); console.log(name, (x.length / SR).toFixed(2) + ' s'); };

const paper = () => { const x = clip(0.34); for (let i = 0; i < 26; i++) add(x, high(noise(0.03, 0.004 + Math.abs(rnd()) * 0.008), 1800), Math.abs(rnd()) * 0.26, 0.2 + Math.abs(rnd()) * 0.5); return x; };
const stamp = () => { const x = clip(0.4); add(x, drum(120, 0.25, 0.05, 0.6), 0, 1); add(x, high(noise(0.05, 0.006), 1200), 0.004, 0.5); add(x, load('placement-a'), 0, 0.5); return x; };
const build = (list) => { const x = clip(list.reduce((s, [at, y]) => Math.max(s, at + y.length / SR), 0)); for (const [at, y, g = 1] of list) add(x, y, at, g); return x; };
const beat = (f = 78) => drum(f, 0.7, 0.2);

save('click', build([[0, slower(load('toggle'), 1.6)], [0, slower(load('rotate'), 1.2), 0.35]]), 0.3);
save('open', room(build([[0, paper(), 0.6], [0.01, slower(load('tile-swap'), 1.4), 0.3]]), 0.25, 0.2), 0.3);
save('order-move', room(build([[0, beat(92)], [0.16, beat(92), 0.6], [0.3, beat(74), 1]]), 0.7, 0.35), 0.5);
save('order-attack', room(build([[0, beat(60), 1.2], [0, brass(146.8, 0.26, 1), 0.7], [0.2, beat(60), 1], [0.2, brass(220, 0.5, 1), 0.7]]), 1.1, 0.4), 0.6);
save('order-air', room(build([[0, (() => { const x = low(noise(1.3, 9), 1500); for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= Math.sin(Math.PI * t) ** 2.2; } return x; })(), 3], [0.05, beat(70), 0.5]]), 0.8, 0.4), 0.5);
save('order-sea', room(build([[0, metal(620, 1.6, 0.7), 0.7], [0.24, metal(620, 1.6, 0.8), 0.8]]), 1.2, 0.35), 0.4);
save('order-build', room(build([[0, slower(load('placement-a'), 1.6)], [0.17, slower(load('placement-b'), 1.7), 0.8], [0.36, slower(load('placement-d'), 1.9), 1]]), 0.4, 0.3), 0.5);
save('order-recruit', room(build([0, 0.13, 0.26, 0.4].map((t, i) => [t, build([[0, low(noise(0.12, 0.03), 700), 4], [0, slower(load('land'), 2.2), 1]]), i === 3 ? 1.4 : 0.8])), 0.6, 0.35), 0.5);
save('order-deal', room(build([[0, paper(), 0.7], [0.3, stamp(), 1]]), 0.35, 0.25), 0.5);
save('order-research', room(build([[0, metal(784, 1.2, 0.5), 0.6], [0.12, metal(1175, 1.4, 0.6), 0.5]]), 1.2, 0.4, 4200), 0.35);
save('undo', slower(load('removal-a'), 1.25), 0.35);
save('built', room(build([[0, slower(load('placement-c'), 1.8), 0.9], [0.13, slower(load('placement-a'), 2), 0.9], [0.3, metal(523.3, 1.8, 0.8), 0.45], [0.44, metal(784, 2, 0.9), 0.4]]), 1.2, 0.35), 0.5);
save('coins', room(build([0, 0.06, 0.13, 0.23].map((t, i) => [t, build([[0, load('coin'), 0.8], [0, metal([2093, 2637, 2349, 3136][i], 0.5, 0.16), 0.35]]), 1 - i * 0.12])), 0.4, 0.2, 5000), 0.4);
save('alert-low', room(metal(659.3, 1.6, 0.7), 1, 0.35), 0.3);
save('alert-mid', room(build([[0, metal(587.3, 1.6, 0.7)], [0.22, metal(440, 2, 0.9)]]), 1.3, 0.4), 0.45);
save('alert-high', room(build([[0, metal(110, 3, 1.6), 1], [0, beat(48), 1.1], [0.42, metal(110, 3, 1.6), 0.8], [0.42, beat(48), 1]]), 2, 0.5), 0.65);
save('week', room(build([[0, metal(196, 2.4, 1.1), 0.8], [0.02, paper(), 0.35]]), 1.6, 0.4), 0.32);
save('war', room(build([[0, beat(44), 1.5], [0, brass(98, 1.1, 1)], [0, brass(146.8, 1.1, 1), 0.8], [0.62, beat(44), 1.1], [0.9, beat(44), 1.1], [1.2, beat(40), 1.7], [1.2, brass(116.5, 1.9, 1)], [1.2, brass(174.6, 1.9, 1), 0.8], [1.2, brass(233.1, 1.9, 1), 0.5]]), 2.4, 0.5), 0.8);
save('peace', room(build([0, 0.5, 1, 1.5, 2].map((t, i) => [t, metal([392, 523.3, 440, 587.3, 523.3][i], 3, 1.5), 0.7])), 2.2, 0.45, 3800), 0.5);
const volley = (n, s) => Array.from({ length: n }, () => [Math.abs(rnd()) * s, rifle(), 0.25 + Math.abs(rnd()) * 0.5]);
save('battle-small', room(build(volley(11, 0.9)), 1.1, 0.4, 1800), 0.45);
save('battle-mid', room(build([...volley(16, 1.5), [0.1, gun(0.45), 0.5], [0.8, gun(0.6), 0.6], [1.35, gun(0.4), 0.4]]), 1.8, 0.45, 1500), 0.6);
save('battle-big', room(build([...volley(20, 2.4), [0, gun(0.9), 1], [0.55, gun(0.6), 0.6], [0.95, gun(1), 0.9], [1.6, gun(0.7), 0.7], [1.85, gun(0.9), 0.9], [2.5, gun(1), 1]]), 2.6, 0.5, 1200), 0.75);
rmSync(TMP, { recursive: true, force: true });
