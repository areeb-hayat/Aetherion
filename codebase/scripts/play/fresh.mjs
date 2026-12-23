// node fresh.mjs : reload the open app (dev build), continue the last campaign, and wait only as long as it takes until the map is up.
import { page } from './cdp.mjs';
const { c, js, sleep, errs, close } = await page(), until = async (what, ms) => { for (let t = 0; t < ms; t += 200) { if ((await js(what)) === true) return true; await sleep(200); } return false; };
await c('Page.navigate', { url: process.env.APP_URL || 'http://localhost:1420/' }); await sleep(500);
const btn = `[...document.querySelectorAll('button')].find(b=>/^continue/i.test(b.innerText.trim()))`;
if (!(await until(`!!${btn}`, 25000))) console.log('no Continue button');
await js(`${btn}?.click();1`);
console.log((await until('!!window.__globe && window.__globe.mode === "play" && window.__globe.names.mesh.visible', 25000)) ? 'the map is up' : 'NO MAP');
if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)]);
close();
