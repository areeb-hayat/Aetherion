/** The built-in speed test (docs/SPEC_SHIP.md, "How we prove it"): moves the map at four heights, counts the pictures, and writes a few lines to send to us. It changes nothing in the campaign. */
import { useEffect, useRef, useState } from 'react';
import { VERSION } from '@/config/meta';
import { mapControl } from '@/map/mapControl';
import { useSettingsStore } from '@/store/settingsStore';
import { useSessionStore } from '@/store/sessionStore';
import { lastWeek } from '@/store/turns';
import { Button } from '@/ui/kit';

/** Where it looks: name, east, north (degrees), height. The same four as our own measuring. */
const VIEWS = [['World', 40, 25, 0.7], ['Region', 78, 24, 0.32], ['Country', 76, 26, 0.13], ['Province', 77, 28.5, 0.035]] as const;
const SETTLE = 1500, RUN = 3000;
/** What the game promises: pictures a second while the map moves, and the longest stop in a week, in thousandths of a second. */
export const PROMISE = { pictures: 60, stop: 50, week: 1.5 } as const;

export interface Seen { name: string; pictures: number; stop: number }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function count(live: () => boolean): Promise<{ pictures: number; stop: number }> {
  return new Promise((done) => {
    const gaps: number[] = [], t0 = performance.now(); let last = 0;
    const step = (t: number) => {
      if (last) gaps.push(t - last); last = t;
      mapControl.pan(Math.sin((t - t0) / 500) * 9, Math.cos((t - t0) / 700) * 3);
      if (t - t0 < RUN && live()) requestAnimationFrame(step); else done({ pictures: Math.round((gaps.length * 1000) / Math.max(1, gaps.reduce((a, b) => a + b, 0))), stop: Math.round(Math.max(0, ...gaps)) });
    };
    requestAnimationFrame(step);
  });
}
function card(): string {
  const gl = document.createElement('canvas').getContext('webgl2'), x = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = gl && x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : 'unknown'; gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return name.replace(/^ANGLE \((?:[^,]*, )?/, '').replace(/ \(0x.*$| Direct3D.*$/, '');
}
/** The lines to send. */
export function report(seen: readonly Seen[], about: { card: string; width: number; height: number; cores: number; graphics: string; week: { ms: number; stop: number } | null }): string {
  const w = about.week;
  return [`Aetherion ${VERSION}, speed test`, `Graphics card: ${about.card}`, `Window: ${about.width} x ${about.height}, map graphics ${about.graphics}, ${about.cores} processor threads`,
    ...seen.map((s) => `${s.name}: ${s.pictures} pictures a second, longest stop ${s.stop} ms`), w ? `Last week played: ${(w.ms / 1000).toFixed(2)} s, longest stop ${Math.round(w.stop)} ms` : 'No week played yet: end a turn, then test again to add it'].join('\n');
}

export function SpeedTest() {
  useEffect(() => () => { live.current = false; }, []);
  const playing = useSessionStore((s) => s.screen === 'playing'), [at, setAt] = useState<string | null>(null), [text, setText] = useState(''), [ok, setOk] = useState(true), [copied, setCopied] = useState(false), live = useRef(true);
  const run = async () => {
    setText(''); setCopied(false); live.current = true; const home = mapControl.view(), seen: Seen[] = [];
    for (const [name, lng, lat, alt] of VIEWS) { setAt(name); mapControl.setView({ lng: (lng * Math.PI) / 180, lat: (lat * Math.PI) / 180, dist: 1 + alt }); await wait(SETTLE); seen.push({ name, ...(await count(() => live.current)) }); }
    if (home) mapControl.setView(home);
    const r = window.devicePixelRatio || 1; setAt(null); setOk(seen.every((s) => s.pictures >= PROMISE.pictures));
    setText(report(seen, { card: card(), width: Math.round(window.innerWidth * r), height: Math.round(window.innerHeight * r), cores: navigator.hardwareConcurrency, graphics: useSettingsStore.getState().graphics, week: lastWeek() }));
  };
  return (
    <div data-testid="speed-test" className="space-y-2 border-t border-th-hair pt-3">
      <div className="text-th-label text-th-muted">Speed test: moves the map for about 20 seconds</div>
      <Button disabled={!playing || at !== null} onClick={() => void run()}>{at ? `Testing: ${at}` : 'Test the speed'}</Button>
      {!playing && <p className="text-th-label text-th-muted">Start or continue a campaign first.</p>}
      {text && (
        <>
          <p role="status" className={`text-th-row font-semibold ${ok ? 'text-th-good' : 'text-th-war'}`}>{ok ? 'Fast enough: at least 60 pictures a second everywhere.' : 'Slower than we promise. Please send us these lines.'}</p>
          <pre className="select-text whitespace-pre-wrap rounded-th bg-th-header p-3 text-th-label">{text}</pre>
          <Button onClick={() => { void navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => {}); }}>{copied ? 'Copied' : 'Copy the lines'}</Button>
        </>
      )}
    </div>
  );
}
