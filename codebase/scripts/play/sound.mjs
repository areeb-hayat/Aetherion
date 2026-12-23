// node sound.mjs : what the open app (dev build) plays: every effect as it starts, and the music while it changes from calm to war. Ends with a table.
import { page } from './cdp.mjs';
const { c, js, sleep, close } = await page();
const click = async (sel) => js(`(()=>{const b=${sel};b?.click();return !!b})()`), by = (t) => `[...document.querySelectorAll('button')].find(b=>b.innerText.trim().startsWith(${JSON.stringify(t)}))`;
await c('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 300, button: 'left', clickCount: 1 }); await c('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 300, button: 'left', clickCount: 1 });
await js(`(async()=>{const e=await import('/src/features/audio/engine.ts');window.__e=e;const k=await import('/src/config/sound.ts');const len={};for(const id of k.FX_IDS){const b=await fetch('/audio/fx/'+id+'.ogg').then(r=>r.arrayBuffer());const a=await new OfflineAudioContext(1,1,48000).decodeAudioData(b);len[a.length]=id}
window.__fx=[];if(!window.__was){window.__was=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){window.__fx.push([Math.round(performance.now()),len[Math.round(this.buffer.duration*48000)]??this.buffer.duration]);return window.__was.apply(this,a)}}return Object.keys(len).length})()`);
const heard = async () => { const r = await js('JSON.stringify(window.__fx.splice(0).map(x=>x[1]))'); return JSON.parse(r).join(', ') || 'nothing'; };
await sleep(800); await heard(); const out = [];
const step = async (what, go, ms = 700) => { await go(); await sleep(ms); out.push([what, await heard()]); };
await step('a plain button', () => click(by('Go on')));
await step('a view opens', () => click(`document.querySelector('[data-lens=economy]')`));
const S = (p) => `await import('/src/store/${p}.ts')`;
await step('build', () => js(`(async()=>{const {order}=${S('undo')},B=${S('buildings')},{provincesOf}=${S('worldStore')},{playerActor}=${S('diplomacyStore')};for(const p of provincesOf(playerActor())){const o=B.buildOptions(p).find(x=>x.ok);if(o){order('Build',()=>B.build(o.code,p));return o.name}}})()`));
await step('take it back', () => js(`(async()=>{const {undoLast}=${S('undo')};undoLast()})()`));
await step('march', () => js(`(async()=>{const {order}=${S('undo')},U=(${S('unitStore')}).useUnitStore.getState(),{playerActor}=${S('diplomacyStore')},{provincesOf}=${S('worldStore')},{domainOfType}=await import('/src/sim/units.ts'),me=playerActor();for(const u of U.units.filter(u=>u.nation===me&&domainOfType(u.type)==='land'))for(const p of provincesOf(me))if(p!==u.location&&U.routeTo(u.id,p)?.route){order('Move',()=>U.order(u.id,p));return u.type}})()`));
await step('a week', () => click(`document.querySelector('[data-testid=end-turn]')`), 3500);
const m = async () => JSON.parse(await js('JSON.stringify(window.__e.nowPlaying())'));
const calm = await m(); await sleep(Math.max(0, 0)); out.push(['music now', `${calm.mood}: ${calm.title}`]);
await js(`(async()=>{const D=(${S('diplomacyStore')});const me=D.playerActor();D.useDiplomacyStore.getState().aiAct(me,'BLR','declare_war','test')})()`); await sleep(900); out.push(['war is declared', await heard()]);
const t0 = Date.now(), track = []; let last = null;
while (Date.now() - t0 < 32000) { const x = await m(); if (x.mood !== last) { track.push(`${((Date.now() - t0) / 1000).toFixed(1)} s: ${x.mood}, ${x.title}`); last = x.mood; } if (x.mood !== calm.mood) { for (let i = 0; i < 10; i++) { const y = await m(); track.push(`${((Date.now() - t0) / 1000).toFixed(1)} s: old at ${y.other.toFixed(2)}`); await sleep(500); } break; } await sleep(250); }
console.log(out.map(([a, b]) => `${a}: ${b}`).join('\n')); console.log(track.join('\n')); close();
