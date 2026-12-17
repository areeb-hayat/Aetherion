/** WebAudio-only sound engine for Aetherion. No audio files: every effect is built
 *  from oscillators and generated noise, and the day/night ambience is a pair of
 *  soft pads that crossfade with the campaign clock. The whole mix is trimmed
 *  quiet by default; volume comes from settingsStore, mute from audioStore. */
import { useSettingsStore } from '@/store/settingsStore';
import { useAudioStore } from './audioStore';

export type SfxName = 'click' | 'build' | 'alert' | 'war' | 'battle' | 'victory';

/** Global headroom so the default 0.8 volumes stay gentle. */
const QUIET = 0.32;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let wired = false;

/* ambience: desired state + nodes (built once, faded in/out with the screen and hour) */
let wantAmbience = false;
let wantDay = 1;
let padsBuilt = false;
let dayGain: GainNode | null = null;
let nightGain: GainNode | null = null;
let lastDaySent = -1;
let lastActiveSent = false;

function volumes() {
  const s = useSettingsStore.getState();
  const muted = useAudioStore.getState().muted;
  return { master: muted ? 0 : Math.max(0, Math.min(1, s.masterVolume)) * QUIET, sfx: Math.max(0, Math.min(1, s.sfxVolume)), music: Math.max(0, Math.min(1, s.musicVolume)) };
}

function applyVolumes(immediate = false) {
  if (!ctx || !master || !sfxBus || !musicBus) return;
  const v = volumes();
  const t = ctx.currentTime;
  const ramp = (p: AudioParam, value: number) => {
    p.cancelScheduledValues(t);
    if (immediate) p.setValueAtTime(value, t);
    else p.setTargetAtTime(value, t, 0.04);
  };
  ramp(master.gain, v.master);
  ramp(sfxBus.gain, v.sfx);
  ramp(musicBus.gain, v.music);
}

function wire() {
  if (wired) return;
  wired = true;
  useSettingsStore.subscribe(() => applyVolumes());
  useAudioStore.subscribe(() => applyVolumes());
}

/** Brown-ish noise generated in code, used for battle and war rumble. */
function makeNoise(c: AudioContext): AudioBuffer {
  const len = Math.floor(c.sampleRate * 1.2);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = Math.max(-1, Math.min(1, last * 3.5));
  }
  return buf;
}

/** Create (or resume) the audio context. Call from a user gesture the first time. */
export function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  wire();
  if (!ctx) {
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const AC = w.AudioContext ?? w.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
    master = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(ctx.destination);
    applyVolumes(true);
    noiseBuf = makeNoise(ctx);
    buildPads();
    applyAmbience(true);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Called on the first gesture: makes sure the context exists and starts any wanted ambience. */
export function unlockAudio() {
  ensureAudio();
}

type ToneOpts = {
  freq: number; to?: number; start?: number; dur: number; type?: OscillatorType; gain: number;
  attack?: number; lp?: number;
};

function tone(o: ToneOpts) {
  const c = ctx, bus = sfxBus;
  if (!c || !bus) return;
  const t0 = c.currentTime + (o.start ?? 0);
  const attack = Math.min(Math.max(0.004, o.attack ?? 0.008), o.dur * 0.5);
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g);
  let out: AudioNode = g;
  if (o.lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    g.connect(f);
    out = f;
  }
  out.connect(bus);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.04);
}

function noiseHit(o: { start?: number; dur: number; gain: number; freq: number; sweepTo?: number; q?: number }) {
  const c = ctx, bus = sfxBus;
  if (!c || !bus || !noiseBuf) return;
  const t0 = c.currentTime + (o.start ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(o.freq, t0);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t0 + o.dur);
  f.Q.value = o.q ?? 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus);
  src.start(t0);
  src.stop(t0 + o.dur + 0.04);
}

function playClick() {
  tone({ freq: 880, to: 620, dur: 0.055, type: 'triangle', gain: 0.16 });
  tone({ freq: 1320, to: 990, dur: 0.04, type: 'sine', gain: 0.05 });
}

function playBuild() {
  // three soft rising bells
  tone({ freq: 523.25, dur: 0.2, type: 'triangle', gain: 0.15 });
  tone({ freq: 659.25, start: 0.09, dur: 0.22, type: 'triangle', gain: 0.15 });
  tone({ freq: 783.99, start: 0.18, dur: 0.4, type: 'triangle', gain: 0.16 });
  tone({ freq: 261.63, start: 0.18, dur: 0.4, type: 'sine', gain: 0.08 });
}

function playAlert() {
  // two quick attention notes
  tone({ freq: 987.77, dur: 0.1, type: 'triangle', gain: 0.17 });
  tone({ freq: 739.99, start: 0.14, dur: 0.16, type: 'triangle', gain: 0.15 });
}

function playWar() {
  // low horn call over a drum
  tone({ freq: 110, dur: 0.6, type: 'sawtooth', gain: 0.13, attack: 0.05, lp: 520 });
  tone({ freq: 164.81, start: 0.14, dur: 0.5, type: 'sawtooth', gain: 0.09, attack: 0.05, lp: 600 });
  tone({ freq: 146.83, start: 0.44, dur: 0.85, type: 'sawtooth', gain: 0.1, attack: 0.05, lp: 520 });
  tone({ freq: 62, to: 42, dur: 0.55, type: 'sine', gain: 0.3 });
  noiseHit({ dur: 0.5, gain: 0.1, freq: 140, sweepTo: 80, q: 0.6 });
}

function playBattle() {
  // two clashes and a low thump
  noiseHit({ dur: 0.24, gain: 0.2, freq: 1100, sweepTo: 380, q: 0.9 });
  noiseHit({ start: 0.22, dur: 0.3, gain: 0.18, freq: 900, sweepTo: 300, q: 0.9 });
  tone({ freq: 96, to: 50, dur: 0.34, type: 'sine', gain: 0.24 });
  tone({ freq: 330, to: 180, start: 0.04, dur: 0.28, type: 'triangle', gain: 0.07 });
}

function playVictory() {
  // rising fanfare settling on a warm chord
  tone({ freq: 523.25, dur: 0.18, type: 'triangle', gain: 0.14 });
  tone({ freq: 659.25, start: 0.13, dur: 0.18, type: 'triangle', gain: 0.14 });
  tone({ freq: 783.99, start: 0.26, dur: 0.2, type: 'triangle', gain: 0.15 });
  tone({ freq: 1046.5, start: 0.4, dur: 0.75, type: 'triangle', gain: 0.15 });
  tone({ freq: 261.63, start: 0.4, dur: 0.85, type: 'sine', gain: 0.11 });
  tone({ freq: 392, start: 0.4, dur: 0.85, type: 'sine', gain: 0.08 });
  tone({ freq: 523.25, start: 0.4, dur: 0.85, type: 'sine', gain: 0.06 });
}

const VOICES: Record<SfxName, () => void> = {
  click: playClick, build: playBuild, alert: playAlert, war: playWar, battle: playBattle, victory: playVictory,
};

/** Play one effect. Creates the audio context if needed (so call from a gesture or after one). */
export function playSfx(name: SfxName) {
  if (useAudioStore.getState().muted) return;
  ensureAudio();
  if (!ctx) return;
  try { VOICES[name](); } catch { /* audio is never allowed to break the game */ }
}

/* ---- day / night ambience ------------------------------------------------ */

function padChord(c: AudioContext, target: GainNode, freqs: { f: number; g: number; type: OscillatorType }[], cutoff: number, lfoRate: number, wobble: number) {
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  filter.Q.value = 0.3;
  const bed = c.createGain();
  bed.gain.value = 0.16;
  for (const v of freqs) {
    const osc = c.createOscillator();
    osc.type = v.type;
    osc.frequency.value = v.f;
    const g = c.createGain();
    g.gain.value = v.g;
    osc.connect(g);
    g.connect(bed);
    osc.start();
  }
  bed.connect(filter);
  filter.connect(target);
  // slow breathing on the volume and the filter
  const lfo = c.createOscillator();
  lfo.frequency.value = lfoRate;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0.035;
  lfo.connect(lfoGain);
  lfoGain.connect(bed.gain);
  lfo.start();
  const flfo = c.createOscillator();
  flfo.frequency.value = lfoRate * 0.6;
  const fGain = c.createGain();
  fGain.gain.value = wobble;
  flfo.connect(fGain);
  fGain.connect(filter.frequency);
  flfo.start();
}

function buildPads() {
  if (padsBuilt || !ctx || !musicBus) return;
  padsBuilt = true;
  dayGain = ctx.createGain();
  nightGain = ctx.createGain();
  dayGain.gain.value = 0;
  nightGain.gain.value = 0;
  dayGain.connect(musicBus);
  nightGain.connect(musicBus);
  // Day: warm D major pad, lighter filter.
  padChord(ctx, dayGain, [
    { f: 146.83, g: 0.5, type: 'sine' }, { f: 220, g: 0.32, type: 'triangle' },
    { f: 293.66, g: 0.22, type: 'sine' }, { f: 369.99, g: 0.16, type: 'triangle' },
  ], 820, 0.075, 110);
  // Night: darker open fifth on C, lower and slower.
  padChord(ctx, nightGain, [
    { f: 130.81, g: 0.5, type: 'sine' }, { f: 196, g: 0.3, type: 'triangle' },
    { f: 293.66, g: 0.18, type: 'sine' }, { f: 174.61, g: 0.12, type: 'sine' },
  ], 460, 0.045, 70);
}

function applyAmbience(immediate = false) {
  if (!ctx || !dayGain || !nightGain) return;
  const t = ctx.currentTime;
  const day = Math.max(0, Math.min(1, wantDay));
  const dayTarget = wantAmbience ? day * 0.9 : 0;
  const nightTarget = wantAmbience ? (1 - day) * 0.85 : 0;
  const ramp = (p: AudioParam, value: number) => {
    p.cancelScheduledValues(t);
    if (immediate) p.setValueAtTime(value, t);
    else p.setTargetAtTime(value, t, 1.1);
  };
  ramp(dayGain.gain, dayTarget);
  ramp(nightGain.gain, nightTarget);
  lastDaySent = wantDay;
  lastActiveSent = wantAmbience;
}

/** Turn the ambience on while playing and crossfade between day (1) and night (0). */
export function setAmbience(active: boolean, day: number) {
  const d = Math.max(0, Math.min(1, day));
  if (active === lastActiveSent && Math.abs(d - lastDaySent) < 0.01) {
    wantAmbience = active;
    wantDay = d;
    return;
  }
  wantAmbience = active;
  wantDay = d;
  if (ctx) {
    if (!padsBuilt) buildPads();
    applyAmbience();
  }
}
