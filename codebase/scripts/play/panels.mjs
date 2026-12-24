// Opens every topic (or those named) and puts pictures of the right-hand card side by side: SHOTS=dir node scripts/play/panels.mjs out [topic ...]. Long cards are shown in two halves. Also names anything that runs sideways or off the screen.
import fs from 'node:fs';
import sharp from 'sharp';
const [out, ...only] = process.argv.slice(2), S = process.env.SHOTS || '../.scratch/shots', cols = Number(process.env.COLS || 5);
fs.mkdirSync(S, { recursive: true });
const pg = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page');
const ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
ws.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d.result); wait.delete(d.id); };
const c = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (e) => (await c('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
const names = only.length ? only : JSON.parse(await js("import('/src/config/hud.ts').then(m=>JSON.stringify(Object.keys(m.TOPICS)))"));
const pics = [];
for (const n of names) {
  await js(`import('/src/store/uiStore.ts').then(m=>{m.useUIStore.getState().openTopic(null);m.useUIStore.getState().openTopic(${JSON.stringify(n)})})`); await sleep(1100);
  const box = JSON.parse((await js(`(()=>{const e=document.querySelector('[data-card-title]')?.closest('[data-hud]')||document.querySelector('[data-testid=dock]');if(!e)return 'null';const b=e.getBoundingClientRect();return JSON.stringify([b.x,b.y,b.width,b.height,e.querySelector('.hud-scroll')?.scrollHeight??0,e.querySelector('.hud-scroll')?.clientHeight??0])})()`)) ?? 'null');
  if (!box) { console.log(n, 'no card'); continue; }
  const wide = await js("JSON.stringify(window.__overflow?.()??[])"); if (wide !== '[]') console.log(n, wide);
  const snap = async () => Buffer.from((await c('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, box[0] - 4), y: box[1] - 4, width: Math.min(box[2], 420) + 12, height: box[3] + 12, scale: 1 } })).data, 'base64');
  pics.push(await snap());
  if (box[4] > box[5] + 60) { await js("document.querySelector('.hud-scroll')&&[...document.querySelectorAll('[data-hud] .hud-scroll')].forEach(e=>e.scrollTop+=e.clientHeight-40)"); await sleep(250); pics.push(await snap()); }
}
ws.close();
const W = 420, rows = Math.ceil(pics.length / cols), small = await Promise.all(pics.map((p) => sharp(p).resize({ width: W }).png().toBuffer({ resolveWithObject: true }))), hs = Array.from({ length: rows }, (_, r) => Math.max(...small.slice(r * cols, r * cols + cols).map((x) => x.info.height)));
for (let r = 0, k = 1; r < rows; r += 1, k++) await sharp({ create: { width: W * cols, height: hs[r], channels: 3, background: '#888' } }).composite(small.slice(r * cols, r * cols + cols).map((x, i) => ({ input: x.data, left: i * W, top: 0 }))).jpeg({ quality: 82 }).toFile(`${S}/${out}${k}.jpg`);
console.log(pics.length, 'pictures in', rows, 'files');
