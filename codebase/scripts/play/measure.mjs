// How fast the finished game is, by real clicks only (works in the installed app, where nothing of ours can be reached from outside).
//   node measure.mjs "India" 200 [evening|evenings|grand]   starts a campaign from the title and plays so many turns
//   node measure.mjs --continue 10                          plays on in whatever is open
// At turn 1, 50 and at the end: drags the map (pictures a second, longest gap) and clicks a figure (time to the next picture). Every turn: how long the week took and the longest stop. Memory at each look.
import fs from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots', [, , who = 'India', n = '10', len = 'evenings'] = process.argv, turns = Number(n), slug = who.replace(/\W+/g, '').toLowerCase() || 'open';
const { c, js, sleep, errs, close } = await page();
const press = async ([x, y]) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await c('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code }); };
const at = async (sel) => JSON.parse(await js(`(()=>{const e=${sel};if(!e)return 'null';const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return JSON.stringify([x,y,!!t&&(e.contains(t)||t.contains(e))])})()`));
const by = (t) => `[...document.querySelectorAll('button')].filter(b=>b.offsetParent).find(b=>b.innerText.trim().startsWith(${JSON.stringify(t)}))`, id = (t) => `document.querySelector('[data-testid=${t}]')`;
const until = async (what, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(`!!(${what})`)) return Date.now() - t; await sleep(40); } return -1; };
const click = async (sel, what) => { await until(sel, 8000); const p = await at(sel); if (!p) throw new Error(`not there: ${what}`); await press(p); };
const shot = async (name) => { const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(`${S}/measure-${slug}-${name}.jpg`, Buffer.from(s.result.data, 'base64')); };
const out = { who, starts: null, weeks: [], stops: [], looks: [] };
await c('Performance.enable'); await c('HeapProfiler.enable');

if (who !== '--continue') {
  await c('Page.navigate', { url: process.env.APP_URL || 'http://tauri.localhost/' }); await sleep(200);
  const title = await until(`(${by('New game')})&&!(${by('New game')}).disabled`); await sleep(500);
  await click(by('New game'), 'New game'); await click(id('find-country'), 'search'); await c('Input.insertText', { text: who }); await sleep(250); await key('Enter', 13); await until(id('country-card'));
  await click(by({ evening: 'One evening', evenings: 'Several evenings', grand: 'Grand campaign' }[len]), 'length'); await sleep(300);
  const t = Date.now(); await click(id('begin'), 'Start'); await until(id('end-turn')); out.starts = { title, playable: Date.now() - t }; await sleep(1500);
  if (await js(`!!${by('Skip')}`)) await click(by('Skip'), 'Skip');
}
await js(`(()=>{if(window.__po)return 1;window.__long=[];window.__ev=[];window.__po=new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__long.push([e.startTime,e.duration])));window.__po.observe({entryTypes:['longtask']});new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(e.name==='click'||e.name==='pointerup')window.__ev.push(Math.round(e.duration))})).observe({type:'event',durationThreshold:16});return 1})()`);

/** Whatever lies over the button goes: Esc, then its own way out. */
const clear = async () => { for (let i = 0; i < 6; i++) { const p = await at(id('end-turn')); if (p?.[2]) return true; await key('Escape', 27); await sleep(350); const q = await at(id('end-turn')); if (q?.[2]) return true; for (const t of ['Play on', 'Take office', 'Go on', 'Continue', 'Close', 'Resume', 'Later']) if (await js(`!!${by(t)}`)) { await click(by(t), t); await sleep(400); break; } } return false; };
async function look(turn) {
  await clear(); const w = await js('innerWidth'), h = await js('innerHeight'); let x = w * 0.55, y = h * 0.5;
  await js(`(()=>{window.__gaps=[];window.__drag=true;let last=0;const f=t=>{if(last)window.__gaps.push(t-last);last=t;if(window.__drag)requestAnimationFrame(f)};requestAnimationFrame(f);return 1})()`);
  await c('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); const t0 = Date.now();
  while (Date.now() - t0 < 3000) { const k = (Date.now() - t0) / 500; await c('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + Math.sin(k) * w * 0.12, y: y + Math.sin(k * 0.7) * h * 0.12, button: 'left', buttons: 1 }); await sleep(6); }
  await c('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  const g = JSON.parse(await js(`(()=>{window.__drag=false;const g=window.__gaps.slice(3).sort((a,b)=>a-b);return JSON.stringify([Math.round(1000/(g.reduce((a,b)=>a+b,0)/g.length)),Math.round(g[Math.floor(g.length*.99)]),Math.round(g[g.length-1])])})()`));
  await js('window.__ev=[];1'); for (let i = 0; i < 4; i++) { const p = await at(`document.querySelectorAll('header button')[${2 + i}]`); if (p) await press(p); await sleep(450); } await key('Escape', 27); await sleep(300);
  const ev = JSON.parse(await js('JSON.stringify(window.__ev)')); await c('HeapProfiler.collectGarbage'); const m = (await c('Performance.getMetrics')).result.metrics, heap = m.find((v) => v.name === 'JSHeapUsedSize').value;
  out.looks.push({ turn, 'pictures/s': g[0], 'gap 99%': g[1], 'longest gap': g[2], 'click ms': ev.length ? Math.max(...ev) : '<16', 'memory MB': Math.round(heap / 1048576) }); await shot(`t${turn}`);
}
const turnNow = async () => Number((await js(`document.querySelector('header').innerText`)).match(/turn (\d+)/i)?.[1] ?? 0);
await look(await turnNow());
for (let i = 0; i < turns; i++) {
  if (!(await clear())) { console.log('End turn cannot be reached in turn', await turnNow()); await shot('stuck'); break; }
  await js('window.__long=[];1'); const p = await at(id('end-turn')), t = Date.now(); await press(p); await sleep(150);
  const w = await until(`${id('end-turn')}?.dataset.running==='false'`, 15000); out.weeks.push(w < 0 ? 15000 : Date.now() - t); await sleep(320); // (End turn takes no click in the first quarter second: a late Skip must not start another week)
  const worst = JSON.parse(await js(`JSON.stringify(window.__long.sort((a,b)=>b[1]-a[1])[0]??[0,0])`)); out.stops.push(Math.round(worst[1])); if (worst[1] > 50) console.log(`turn ${await turnNow()}: a stop of ${Math.round(worst[1])} ms, ${Math.round(worst[0] - (await js('performance.now()')) + (Date.now() - t))} ms after End turn`);
  if ((await turnNow()) === 50 && turns > 60) await look(50);
}
await look(await turnNow());
const q = (a, f) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * f))];
console.log(`== ${who}: ${out.weeks.length} turns, now turn ${await turnNow()}`); if (out.starts) console.log(`title after ${out.starts.title} ms, playable ${out.starts.playable} ms after Start`);
if (out.weeks.length) console.log(`week: median ${q(out.weeks, 0.5)} ms, 95% ${q(out.weeks, 0.95)}, longest ${q(out.weeks, 1)}; longest stop in a week: median ${q(out.stops, 0.5)} ms, 95% ${q(out.stops, 0.95)}, longest ${q(out.stops, 1)}; weeks with a stop over 50 ms: ${out.stops.filter((x) => x > 50).length}`);
console.table(out.looks); if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)].slice(0, 4)); close();
