// Pictures of the panels only, side by side: node cards.mjs out.jpg <topic> [...]. Goes to each by real clicks: its view, its panel, its tab. TALL=1500 makes the window taller, to see a whole card
import fs from 'node:fs';import { createRequire } from 'node:module';
const jpeg = createRequire(import.meta.url)('jpeg-js'), [, , out, ...topics] = process.argv, tall = Number(process.env.TALL || 1500);
const pg = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'), ws = new WebSocket(pg.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); wait.get(d.id)?.(d.result); wait.delete(d.id); };
const c = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); }), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (e) => (await c('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
const box = (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()`);
const press = async (sel) => { const b = await box(sel); if (!b) return false; const x = b[0] + b[2] / 2, y = b[1] + b[3] / 2; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await nap(450); return true; };
await c('Emulation.setDeviceMetricsOverride', { width: 1540, height: tall, deviceScaleFactor: 1, mobile: false }); await nap(600);
const at = JSON.parse(await js("import('/src/config/hud.ts').then(m=>JSON.stringify(Object.fromEntries(Object.keys(m.TOPICS).map(t=>[t,[m.TOPICS[t].lens,m.panelOf(t)]]))))")), pics = [];
for (const t of topics) {
  if (t !== 'now') { const [lens, panel] = at[t] ?? []; if (!lens) { console.log('no topic', t); continue; }
    if (!(await box(`[data-panel=${panel}]`))) await press(`[data-lens=${lens}]`); await press(`[data-panel=${panel}]`); await press(`[data-topic="${t}"]`); await nap(700); }
  const b = await box('[data-testid=dock]'); if (!b) { console.log('nothing open', t); continue; }
  const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: b[0], y: b[1], width: b[2], height: b[3], scale: 1 } }); pics.push(jpeg.decode(Buffer.from(s.data, 'base64')));
}
await c('Emulation.clearDeviceMetricsOverride'); ws.close();
const W = pics.reduce((n, p) => n + p.width + 12, 0), H = Math.max(...pics.map((p) => p.height)), D = Buffer.alloc(W * H * 4, 60); let x = 0;
for (const p of pics) { for (let y = 0; y < p.height; y++) p.data.copy(D, (y * W + x) * 4, y * p.width * 4, (y + 1) * p.width * 4); x += p.width + 12; }
fs.writeFileSync(out, jpeg.encode({ data: D, width: W, height: H }, 88).data); console.log(pics.length, 'cards', W, H);
