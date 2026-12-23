// node pantrace.mjs LNG LAT ALT : drags the map for two seconds and says what the browser itself spent per picture (styles, layout, painting, layers).
import { page } from './cdp.mjs';
const { c, js, on, sleep, close } = await page(), [lng, lat, alt] = process.argv.slice(2).map(Number), got = [];
on.set('Tracing.dataCollected', (d) => got.push(...d.value)); let done; const over = new Promise((r) => (done = r)); on.set('Tracing.tracingComplete', done);
await js(`(()=>{const g=window.__globe;g.cam.flyTo(${lng}*Math.PI/180,${lat}*Math.PI/180,1+${alt});g.wake();return 1})()`); await sleep(2000);
await c('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'gpu', 'viz'] } });
const n = await js(`new Promise((done)=>{const g=window.__globe,k=${alt}*0.012;let n=0;const t0=performance.now(),f=(t)=>{n++;g.cam.tLng+=Math.sin((t-t0)/900)*k;g.wake();if(t-t0<2000)requestAnimationFrame(f);else done(n)};requestAnimationFrame(f)})`);
await c('Tracing.end'); await over;
const names = new Map(got.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid}|${e.tid}`, e.args.name])), by = new Map();
for (const e of got) if (e.ph === 'X' && e.dur > 200) { const k = `${(names.get(`${e.pid}|${e.tid}`) ?? '?').slice(0, 22).padEnd(22)} ${e.name}`; const v = by.get(k) ?? [0, 0]; v[0] += e.dur / 1000; v[1]++; by.set(k, v); }
console.log(`${n} pictures`); for (const [k, [ms, q]] of [...by].sort((a, b) => b[1][0] - a[1][0]).slice(0, 40)) console.log(`${(ms / n).toFixed(2).padStart(7)} ms ${String(q).padStart(5)}x  ${k}`);
close();
const st = got.filter((e) => e.name === 'UpdateLayoutTree' && e.dur > 2000); console.log('styles:', st.slice(5, 14).map((e) => `${e.args.elementCount} elements ${(e.dur / 1000).toFixed(1)} ms`).join(', '));
console.log('elements on the page', await 0);
