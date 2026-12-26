// node speed.mjs [turns] [turns: only those] : the limits of docs/SPEC_REALISM.md 17, measured in the window that is open (a campaign must be on).
//   close: flies to places nobody has looked at yet, stays, drags: longest stop, time until the full picture, share of the ground missing on the way
//   paper: opens the papers of provinces: time to the next picture that shows it, longest stop
//   turns: ends so many turns: how long each took and its longest stop
import { page } from './cdp.mjs';
const { c, js, sleep, close } = await page(), turns = Number(process.argv[2] ?? 4);
const PLACES = process.argv[3] === 'turns' ? [] : [['Lagos', 3.4, 6.5], ['Tokyo', 139.7, 35.7], ['Sao Paulo', -46.6, -23.5], ['Paris', 2.35, 48.85], ['Delhi', 77.2, 28.6], ['Chicago', -87.6, 41.9]];
await js(`window.__gaps=()=>{const g={list:[],on:true};let last=performance.now();const f=(t)=>{if(t>last)g.list.push(t-last);last=t;if(g.on)requestAnimationFrame(f)};requestAnimationFrame(f);return g};1`);
const close1 = [];
for (const [name, lng, lat] of PLACES) {
  const r = JSON.parse(await js(`(async()=>{const G=window.__globe,g=window.__gaps(),t0=performance.now();G.cam.flyTo(${lng}*Math.PI/180,${lat}*Math.PI/180,1.02);G.wake();let ready=0,least=1;while(performance.now()-t0<6000){await new Promise(r=>requestAnimationFrame(r));const L=G.closeUp?.();if(L&&L.cover>0.9)least=Math.min(least,L.ready);if(!ready&&L&&L.cover>0.97&&L.ready>=1&&!L.busy&&performance.now()-t0>900)ready=performance.now()-t0;G.wake();}
    const fly=Math.max(...g.list);g.list.length=0;const t1=performance.now();while(performance.now()-t1<2500){await new Promise(r=>requestAnimationFrame(r));G.cam.tLng+=0.0006;const L=G.closeUp?.();if(L)least=Math.min(least,L.ready);G.wake();}g.on=false;const s=[...g.list].sort((a,b)=>a-b);return JSON.stringify({fly:Math.round(fly),ready:Math.round(ready),drag:Math.round(s[s.length-1]),p95:Math.round(s[Math.floor(s.length*.95)]),fps:Math.round(1000*s.length/s.reduce((a,b)=>a+b,0)),least:+least.toFixed(2)})})()`));
  close1.push({ name, ...r });
}
if (close1.length) console.table(close1);
const paper = JSON.parse(await js(`(async()=>{const A=await import('/src/store/askOrder.ts'),W=await import('/src/store/worldStore.ts'),S=await import('/src/store/diplomacyStore.ts'),D=await import('/src/store/desk.ts'),me=S.playerActor(),P=W.useWorldStore.getState().provinces,own=W.provincesOf(me).filter(p=>!P.get(p).isSea),pick=[0,.2,.4,.6,.8].map(x=>own[Math.floor(x*own.length)]),out=[];window.__globe.cam.flyTo(P.get(pick[0]).centroid[0]*Math.PI/180,P.get(pick[0]).centroid[1]*Math.PI/180,1.2);await new Promise(r=>setTimeout(r,1500));D.useDesk.setState({full:true});
  for(const p of pick){const t=performance.now();A.showPlace(p);const name=P.get(p).name;await new Promise(r=>{const f=()=>{const e=document.querySelector('[data-testid=place-card]');if(e&&e.closest('*')&&document.body.innerText.includes(name))requestAnimationFrame(()=>r());else requestAnimationFrame(f)};requestAnimationFrame(f)});out.push(Math.round(performance.now()-t));await new Promise(r=>setTimeout(r,900));}D.useDesk.setState({full:false});return JSON.stringify(out)})()`));
console.log('a province\'s paper, ms:', paper.join(' '));
const rows = [];
for (let i = 0; i < turns; i++) {
  rows.push(JSON.parse(await js(`(async()=>{const T=await import('/src/store/turns.ts'),g=window.__gaps(),t=performance.now();T.endTurn();while(T.useTurns.getState().running)await new Promise(r=>setTimeout(r,5));const ms=performance.now()-t;await new Promise(r=>setTimeout(r,300));g.on=false;const s=[...g.list].sort((a,b)=>a-b);return JSON.stringify({turn:T.useTurns.getState().turn,ms:Math.round(ms),longest:Math.round(s[s.length-1]),over50:s.filter(x=>x>50).length})})()`))); await sleep(500);
}
console.table(rows); close();
