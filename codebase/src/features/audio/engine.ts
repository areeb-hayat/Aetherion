/** Plays what config/sound lists: music on two decks that hand over on the beat, effects from memory. Volumes come from the settings. Sound may fail; the game may not. */
import { FX, FX_IDS, MUSIC, SOUND, type Fx, type Mood, type Piece } from '@/config/sound';
import { useAudioStore } from './audioStore';
import { useSettingsStore } from '@/store/settingsStore';

interface Deck { el: HTMLAudioElement; gain: GainNode; piece: Piece | null }
let ctx: AudioContext | null = null, music: GainNode, fx: GainNode, decks: Deck[] = [], on = 0;
const heard = new Map<Fx, AudioBuffer>();
let mood: Mood | null = null, wanted: Mood | null = null, since = -Infinity, turn: Partial<Record<Mood, number>> = {}, waiting = 0, changing = 0;

const one = (x: number) => Math.max(0, Math.min(1, x));
function volumes(): void {
  if (!ctx) return;
  const s = useSettingsStore.getState(), all = useAudioStore.getState().muted ? 0 : one(s.masterVolume), t = ctx.currentTime;
  music.gain.setTargetAtTime(all * one(s.musicVolume) * SOUND.level.music, t, 0.05); fx.gain.setTargetAtTime(all * one(s.sfxVolume) * SOUND.level.fx, t, 0.05);
}
/** The first key or click opens the sound: browsers let nothing play before. */
export function openSound(): void {
  if (ctx) { if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); const d = decks[on]; if (d?.piece && d.el.paused && !d.el.ended && d.el.currentTime === 0 && !document.hidden) void d.el.play().catch(() => {}); return; }
  try {
    ctx = new AudioContext(); music = ctx.createGain(); fx = ctx.createGain(); music.gain.value = 0; fx.gain.value = 0; music.connect(ctx.destination); fx.connect(ctx.destination);
    decks = [0, 1].map(() => { const el = new Audio(); el.preload = 'auto'; const gain = ctx!.createGain(); gain.gain.value = 0; ctx!.createMediaElementSource(el).connect(gain); gain.connect(music); return { el, gain, piece: null }; });
    decks.forEach((d, i) => { d.el.addEventListener('ended', () => { if (i === on && mood) { window.clearTimeout(waiting); waiting = window.setTimeout(() => { if (mood) start(mood, 0); }, Math.min(SOUND.rest[mood] * 1000, 2 ** 31 - 1)); } }); });
    useSettingsStore.subscribe(volumes); useAudioStore.subscribe(volumes); volumes();
    for (const id of FX_IDS) void fetch(`/audio/fx/${id}.ogg`).then((r) => r.arrayBuffer()).then((b) => ctx!.decodeAudioData(b)).then((b) => { heard.set(id, b); }).catch(() => {});
    if (wanted) { const m = wanted; wanted = null; setMood(m); }
  } catch { ctx = null; }
}
/** Nothing sounds from a window that is put away. */
export function hush(hidden: boolean): void { if (ctx) void (hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); if (ctx && decks[on]?.piece) { if (hidden) decks[on].el.pause(); else if (!decks[on].el.ended) void decks[on].el.play().catch(() => {}); } }
/** How long until the next beat of a piece, in seconds. */
export const untilBeat = (at: number, bpm: number): number => { const beat = 60 / bpm; return beat - (at % beat); };

/** The next piece of a mood comes up on the free deck while the other goes: both over `over` seconds, from the next beat of the one that goes. */
function start(m: Mood, over: number): void {
  if (!ctx) return;
  const list = MUSIC[m], k = turn[m] ?? 0, piece = list[k % list.length], from = decks[on], to = decks[1 - on];
  turn = { ...turn, [m]: k + 1 };
  const playing = !!from.piece && !from.el.paused && !from.el.ended, wait = playing ? untilBeat(from.el.currentTime, from.piece!.bpm) : 0, t = ctx.currentTime + wait;
  to.el.src = piece.file; to.piece = piece; to.el.currentTime = 0; on = 1 - on;
  const go = window.setTimeout(() => { void to.el.play().catch(() => {}); }, wait * 1000); changing = go;
  const curve = (up: boolean, g: number) => Float32Array.from({ length: 33 }, (_, i) => g * (up ? Math.sin((i / 32) * Math.PI / 2) : Math.cos((i / 32) * Math.PI / 2)));
  to.gain.gain.cancelScheduledValues(0); from.gain.gain.cancelScheduledValues(0);
  if (over > 0 && playing) { to.gain.gain.setValueAtTime(0, ctx.currentTime); to.gain.gain.setValueCurveAtTime(curve(true, piece.gain), t, over); from.gain.gain.setValueCurveAtTime(curve(false, from.piece!.gain), t, over); window.setTimeout(() => { if (decks[on] !== from) from.el.pause(); }, (wait + over) * 1000 + 50); }
  else { to.gain.gain.setValueAtTime(piece.gain, ctx.currentTime); from.el.pause(); }
}
/** The music for this moment. A change waits until the mood has held for a while, but the end of the campaign does not wait. */
export function setMood(m: Mood): void {
  wanted = m; if (!ctx || m === mood) return;
  const t = performance.now() / 1000, soon = mood === null || m === 'victory' || m === 'defeat' || m === 'title' || mood === 'title';
  if (!soon && t - since < SOUND.hold) return; // asked again every moment (AudioHost)
  // a calm piece is not cut off because the clock struck eight
  if ((mood === 'day' && m === 'night') || (mood === 'night' && m === 'day')) { mood = m; return; }
  window.clearTimeout(waiting); window.clearTimeout(changing); mood = m; since = t; start(m, SOUND.change);
}
/** One effect, now or in a moment. */
export function playFx(id: Fx, wait = 0, gain = 1): void {
  if (!ctx || useAudioStore.getState().muted) return;
  const b = heard.get(id); if (!b) return;
  try { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = FX[id].gain * gain; s.connect(g); g.connect(fx); s.start(ctx.currentTime + wait); } catch { /* sound may fail, the game may not */ }
}
/** What plays, for the settings and the checks in the app. */
export const nowPlaying = (): { mood: Mood | null; title: string | null; at: number; other: number; ready: number; state: string } => ({ mood, title: decks[on]?.piece && !decks[on].el.paused ? decks[on].piece!.title : null, at: decks[on]?.el.currentTime ?? 0, other: decks[1 - on]?.gain.gain.value ?? 0, ready: heard.size, state: ctx?.state ?? 'closed' });
