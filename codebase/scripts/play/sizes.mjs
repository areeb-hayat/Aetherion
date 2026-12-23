// One view at the window sizes players have: node sizes.mjs [name]. Says what hangs over an edge or is cut.
import { writeFileSync } from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots', name = process.argv[2] || 'size', { c, js, sleep, close } = await page();
for (const [w, h] of [[1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]]) {
  await c('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1800);
  const bad = await js(`(()=>{const W=innerWidth,H=innerHeight,o=[];for(const e of document.querySelectorAll('header *,button,[role=dialog],[data-testid],aside')){const b=e.getBoundingClientRect(),s=getComputedStyle(e);if(!b.width||s.visibility==='hidden'||e.closest('.map-labels,[data-map]'))continue;if((b.right>W+1&&b.left<W)||(b.left<-1&&b.right>0)||(b.bottom>H+1&&b.top<H&&!e.closest('[class*=overflow]')))o.push('over the edge: '+(e.dataset.testid||e.innerText||e.tagName).slice(0,30));if(e.children.length===0&&e.scrollWidth>e.clientWidth+2&&s.overflow==='hidden')o.push('cut: '+e.innerText.slice(0,30))}return [...new Set(o)].slice(0,8).join(' | ')+' ; text '+getComputedStyle(document.documentElement).fontSize})()`);
  const p = (await c('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).result.data; writeFileSync(`${S}/${name}-${w}.jpg`, Buffer.from(p, 'base64')); console.log(`${w}x${h}: ${bad}`);
}
await c('Emulation.clearDeviceMetricsOverride'); close();
