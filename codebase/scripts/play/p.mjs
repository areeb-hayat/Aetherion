// node p.mjs N [skip] : press End turn N times in the open app with a real click, and measure each week: how long it took, the longest gap between two pictures, pictures a second
import { page } from './cdp.mjs';
const { js, click, sleep, errs, close } = await page();
const at = () => js(`(()=>{const b=document.querySelector('[data-testid="end-turn"]');if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,b.dataset.running==='true']})()`);
await js(`window.__f||(window.__f={gaps:[],last:0},(function g(t){const f=window.__f;if(f.last)f.gaps.push(t-f.last);f.last=t;requestAnimationFrame(g)})(performance.now()));1`);
await js(`window.__loaf||(window.__loaf=[],new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__loaf.push([Math.round(e.duration),Math.round(e.renderStart?e.startTime+e.duration-e.renderStart:0),e.scripts.map(s=>Math.round(s.duration)+' '+s.invoker+' '+s.sourceFunctionName+' forced '+Math.round(s.forcedStyleAndLayoutDuration)).join('; ')]))).observe({type:'long-animation-frame',buffered:false}));1`);
const all = [];
for (let n = 0; n < +process.argv[2]; n++) {
  const b = await at(); if (!b) { console.log('no End turn button'); break; }
  // the page times itself, from the press to the first moment the week is over
  await js(`(()=>{const b=document.querySelector('[data-testid="end-turn"]');window.__w=null;const go=()=>{const t0=performance.now();window.__f.gaps=[];let on=false;const o=setInterval(()=>{const r=document.querySelector('[data-testid="end-turn"]')?.dataset.running==='true';if(r)on=true;else if(on||performance.now()-t0>3000){clearInterval(o);window.__w=performance.now()-t0}},4)};b.addEventListener('pointerdown',go,{once:true,capture:true});return 1})()`);
  await click(b[0], b[1]);
  if (process.argv[3] === 'skip') { await sleep(200); await click(b[0], b[1]); }
  let ms = null; for (let i = 0; i < 900 && ms === null; i++) { await sleep(40); ms = await js('window.__w'); }
  await sleep(700); // what follows the week (the card, the save) counts as well
  const g = await js('window.__f.gaps'), worst = Math.max(...g), long = g.filter((x) => x > 50).length;
  all.push([ms, worst, long]);
  const slow = await js('window.__loaf.splice(0)'); if (long) console.log('   slow frames:', slow.map((x) => `${x[0]} ms (drawing ${x[1]}): ${x[2]}`).join(' | '));
  console.log(`${Math.round(ms)} ms, longest gap ${Math.round(worst)}, over 50 ms: ${long}, ${Math.round(1000 / (g.reduce((a, x) => a + x, 0) / g.length))} pictures a second |`, await js(`(document.body.innerText.match(/Turn (\\d+)/i)||[])[0]`));
}
const med = (i) => all.map((x) => x[i]).sort((a, b) => a - b)[all.length >> 1];
console.log(`MEDIAN week ${Math.round(med(0))} ms, median longest gap ${Math.round(med(1))}, worst of all ${Math.round(Math.max(...all.map((x) => x[1])))}; heap ${await js('Math.round((performance.memory?.usedJSHeapSize||0)/1e6)')} MB`);
if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)]);
close();
