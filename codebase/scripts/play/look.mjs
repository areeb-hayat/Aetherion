// Full-size pictures of the whole screen with a panel open: node look.mjs <folder> <name>=<topic|css selector> ... Opens each by real clicks, as a player would.
import fs from 'node:fs';
import { page } from './cdp.mjs';
const [, , dir, ...jobs] = process.argv, { c, js, sleep, close } = await page(); fs.mkdirSync(dir, { recursive: true });
const box = (sel) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
const press = async (sel) => { const b = await box(sel); if (!b) return false; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x: b[0], y: b[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await sleep(450); return true; };
const at = JSON.parse(await js("import('/src/config/hud.ts').then(m=>JSON.stringify(Object.fromEntries(Object.keys(m.TOPICS).map(t=>[t,[m.TOPICS[t].lens,m.panelOf(t)]]))))"));
for (const job of jobs) {
  const i = job.indexOf('='), name = job.slice(0, i), what = job.slice(i + 1);
  await press('[data-card-title] button[aria-label=Close]');
  if (at[what]) { const [lens, panel] = at[what]; if (!(await box(`[data-panel=${panel}]`))) await press(`[data-lens=${lens}]`); await press(`[data-panel=${panel}]`); await press(`[data-topic="${what}"]`); }
  else if (what !== '-') for (const s of what.split('>>')) if (!(await press(s))) console.log(name, 'not found', s);
  await c('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1150, y: 8, button: 'none' }); await sleep(1300);
  const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); fs.writeFileSync(`${dir}/${name}.jpg`, Buffer.from(s.result.data, 'base64')); console.log(name);
}
close();
