// node war.mjs [turns] : ends so many turns in the open window and says how long each took to watch, how many pictures were drawn and how long the longest stood.
import { page } from './cdp.mjs';
const { js, close } = await page(), rows = [];
for (let i = 0; i < Number(process.argv[2] ?? 4); i++) rows.push(JSON.parse(await js(`(async()=>{const T=await import('/src/store/turns.ts'),l=[];let on=true,last=performance.now();const t0=last,f=(t)=>{if(t>last)l.push(t-last);last=t;if(on)requestAnimationFrame(f)};requestAnimationFrame(f);T.endTurn();while(T.useTurns.getState().running)await new Promise(r=>setTimeout(r,4));on=false;const ms=performance.now()-t0;await new Promise(r=>setTimeout(r,1500));l.sort((a,b)=>a-b);return JSON.stringify({ms:Math.round(ms),pictures:l.length,middle:+l[l.length>>1].toFixed(1),p95:+l[Math.floor(l.length*.95)].toFixed(1),longest:Math.round(l[l.length-1])})})()`)));
console.table(rows); close();
