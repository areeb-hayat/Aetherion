// node runs.mjs [N]: end one turn under the profiler and show the longest unbroken runs of the world's own work, and what each was busy with.
import { page } from './cdp.mjs';
const { c, js, sleep, close } = await page(), most = Number(process.argv[2] || 6);
await c('Profiler.enable'); await c('Profiler.setSamplingInterval', { interval: 300 }); await c('Profiler.start');
await js(`document.querySelector('[data-testid="end-turn"]').click()`); await sleep(400);
for (let i = 0; i < 300 && (await js(`document.querySelector('[data-testid="end-turn"]')?.dataset.running==='true'`)); i++) await sleep(50);
const { profile } = (await c('Profiler.stop')).result, N = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) up.set(k, n.id);
const nm = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber + 1}`, inGo = (i) => { for (let k = i; k; k = up.get(k)) if (/^(go|frame) (engineSingleton|week)/.test(nm(N.get(k)))) return true; return false; };
const runs = []; let run = null;
profile.samples.forEach((s, i) => { const t = profile.timeDeltas[i] / 1000, gc = /garbage/.test(N.get(s).callFrame.functionName); if (inGo(s) || (run && gc)) { run ??= { t: 0, by: new Map(), at: i }; run.t += t; const seen = new Set(); for (let k = s; k; k = up.get(k)) { const q = nm(N.get(k)); if (!seen.has(q)) { seen.add(q); run.by.set(q, (run.by.get(q) ?? 0) + t); } } } else if (run) { runs.push(run); run = null; } });
runs.sort((a, b) => b.t - a.t); console.log(runs.length, 'runs, together', Math.round(runs.reduce((n, r) => n + r.t, 0)), 'ms');
for (const r of runs.slice(0, most)) console.log(Math.round(r.t), 'ms:', [...r.by].filter(([k]) => !/root|engineSingleton|week\.ts|\(anon\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${Math.round(v)} ${k}`).join(' | '));
close();
