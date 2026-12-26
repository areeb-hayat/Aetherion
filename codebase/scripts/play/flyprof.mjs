// node flyprof.mjs LNG LAT [ALT] [N]: flies to a place nobody has looked at yet under the profiler and shows the pictures that took longest, and what each was busy with.
import { page } from './cdp.mjs';
const { c, js, sleep, close } = await page(), [lng, lat, alt = 1.02, most = 5] = process.argv.slice(2).map(Number);
await c('Profiler.enable'); await c('Profiler.setSamplingInterval', { interval: 250 }); await c('Profiler.start');
await js(`(()=>{const g=window.__globe;g.cam.flyTo(${lng}*Math.PI/180,${lat}*Math.PI/180,${alt});g.wake();return 1})()`); await sleep(3500);
const { profile } = (await c('Profiler.stop')).result, N = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) up.set(k, n.id);
const nm = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`, runs = []; let run = null;
profile.samples.forEach((s, i) => { const t = profile.timeDeltas[i] / 1000, idle = /^\((idle|program)\)/.test(N.get(s).callFrame.functionName); if (idle) { if (run) runs.push(run); run = null; return; } run ??= { t: 0, by: new Map() }; run.t += t; const seen = new Set(); for (let k = s; k; k = up.get(k)) { const q = nm(N.get(k)); if (!seen.has(q)) { seen.add(q); run.by.set(q, (run.by.get(q) ?? 0) + t); } } });
runs.sort((a, b) => b.t - a.t); console.log(runs.filter((r) => r.t > 16).length, 'over 16 ms; all the work together', Math.round(runs.reduce((n, r) => n + r.t, 0)), 'ms');
for (const r of runs.slice(0, most)) console.log(Math.round(r.t), 'ms:', [...r.by].filter(([k]) => !/root|\(anon\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => `${Math.round(v)} ${k}`).join(' | '));
close();
