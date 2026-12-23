// node pan.mjs [4k] : how smooth the map is (dev build): drags it for three seconds at each zoom level and counts the pictures drawn. 4k = at 3840 x 2160.
import fs from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots', big = process.argv.includes('4k'); fs.mkdirSync(S, { recursive: true });
const { c, js, sleep, close } = await page();
if (big) { await c('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 2, mobile: false }); await js('window.dispatchEvent(new Event("resize"));window.__globe.sharp=2;window.__globe.resize();1'); await sleep(600); }
const out = [];
for (const [name, lng, lat, alt] of [['world', 40, 25, 0.7], ['region', 78, 24, 0.32], ['country', 76, 26, 0.13], ['province', 77, 28.5, 0.035]]) {
  await js(`(()=>{const g=window.__globe;g.cam.flyTo(${lng}*Math.PI/180,${lat}*Math.PI/180,1+${alt});g.wake();return 1})()`); await sleep(2500);
  const r = JSON.parse(await js(`new Promise((done)=>{const g=window.__globe,k=${alt}*0.012,gaps=[];let t0=performance.now(),last=t0,missing=0;const f=(t)=>{if(t>last)gaps.push(t-last);last=t;g.cam.tLng+=Math.sin((t-t0)/900)*k;g.cam.tLat+=Math.cos((t-t0)/700)*k*0.4;g.wake();missing=Math.max(missing,g.land.tiles.missing);if(t-t0<3000)requestAnimationFrame(f);else{gaps.sort((a,b)=>a-b);done(JSON.stringify({fps:Math.round(1000*gaps.length/(last-t0)),p95:+gaps[Math.floor(gaps.length*.95)].toFixed(1),worst:+gaps[gaps.length-1].toFixed(1),missing,size:g.renderer.domElement.width+'x'+g.renderer.domElement.height}))}};requestAnimationFrame(f)})`));
  out.push({ name, ...r });
  if (big) { await sleep(900); const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 85 }); fs.writeFileSync(`${S}/4k-${name}.jpg`, Buffer.from(s.result.data, 'base64')); }
}
console.table(out);
if (big) { await c('Emulation.clearDeviceMetricsOverride'); await js('window.dispatchEvent(new Event("resize"));1'); }
close();
