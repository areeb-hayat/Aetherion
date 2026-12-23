// node view.mjs NAME LNG LAT ALTITUDE [NAME LNG LAT ALTITUDE ...] : fly the open app (dev build) there and take a picture of each. Altitude in globe radii: 0.8 the world, 0.3 a region, 0.1 a country, 0.03 a province. BARE=1 hides the interface.
import fs from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots'; fs.mkdirSync(S, { recursive: true });
const { c, js, sleep, errs, close } = await page(), a = process.argv.slice(2);
if (!(await js('!!window.__globe'))) { console.log('no map open'); process.exitCode = 1; close(); await new Promise((r) => setTimeout(r, 200)); process.exit(); }
const hide = (on) => js(`document.getElementById('__bare')?.remove();${on} && (()=>{const s=document.createElement('style');s.id='__bare';s.textContent='#root>div>*:not(:first-child){visibility:hidden!important}';document.head.append(s)})();1`);
if (process.env.BARE) await hide(true);
for (let i = 0; i + 3 < a.length; i += 4) {
  await js(`(()=>{const g=window.__globe;g.cam.flyTo(${+a[i + 1]}*Math.PI/180,${+a[i + 2]}*Math.PI/180,1+${+a[i + 3]});g.wake();return 1})()`);
  let last = -1; for (let k = 0, calm = 0; k < 60 && calm < 3; k++) { await sleep(200); const m = await js('(window.__globe.land.steps.ready ? 0 : 1) + (window.__globe.cam.settled ? 0 : 1)'); calm = m === 0 || (m === last && k > 40) ? calm + 1 : 0; last = m; await js('window.__globe.wake()'); }
  await sleep(500);
  if (+a[i + 3] < 0.3 && !(await js('window.__globe.land.steps.drawn'))) { console.log('THE STEPPED LAND IS NOT DRAWN'); process.exitCode = 1; }
  const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  fs.writeFileSync(`${S}/${a[i]}.jpg`, Buffer.from(s.result.data, 'base64')); console.log('shot', a[i], last ? `still missing ${last}` : '');
}
if (process.env.BARE) await hide(false);
if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)]);
close();
