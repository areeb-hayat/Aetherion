// node panprof.mjs LNG LAT ALT : drags the map for three seconds and lists the functions the time went to (own time, and with what they called).
import { page } from './cdp.mjs';
const { c, js, sleep, close } = await page(), [lng, lat, alt] = process.argv.slice(2).map(Number);
await js(`(()=>{const g=window.__globe;g.cam.flyTo(${lng}*Math.PI/180,${lat}*Math.PI/180,1+${alt});g.wake();return 1})()`); await sleep(2000);
await c('Profiler.enable'); await c('Profiler.setSamplingInterval', { interval: 500 }); await c('Profiler.start');
const n = await js(`new Promise((done)=>{const g=window.__globe,k=${alt}*0.012;let n=0;const t0=performance.now(),f=(t)=>{n++;g.cam.tLng+=Math.sin((t-t0)/900)*k;g.wake();if(t-t0<3000)requestAnimationFrame(f);else done(n)};requestAnimationFrame(f)})`);
const { profile } = (await c('Profiler.stop')).result, by = new Map(profile.nodes.map((x) => [x.id, x])), own = new Map(), all = new Map(), parent = new Map();
for (const x of profile.nodes) for (const k of x.children ?? []) parent.set(k, x.id);
const name = (x) => `${x.callFrame.functionName || '(anonymous)'} ${x.callFrame.url.split('/').pop().split('?')[0]}:${x.callFrame.lineNumber + 1}`;
profile.samples.forEach((s, i) => { const d = profile.timeDeltas[i] / 1000; own.set(name(by.get(s)), (own.get(name(by.get(s))) ?? 0) + d); const seen = new Set(); for (let k = s; k; k = parent.get(k)) { const m = name(by.get(k)); if (!seen.has(m)) { seen.add(m); all.set(m, (all.get(m) ?? 0) + d); } } });
const top = (m, q) => [...m].sort((a, b) => b[1] - a[1]).slice(0, q).map(([k, v]) => `${(v / n).toFixed(2).padStart(7)} ms  ${k}`).join('\n');
console.log(`${n} pictures\nOWN TIME per picture\n${top(own, 16)}\nWITH WHAT IT CALLS\n${top(all, 34)}`);
close();
