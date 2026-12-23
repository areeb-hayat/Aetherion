const pg=(await (await fetch('http://127.0.0.1:9333/json')).json()).find(t=>t.type==='page');
const ws=new WebSocket(pg.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const p=new Map();ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){p.get(d.id)?.(d.result??d);p.delete(d.id);}};
const c=(method,params={})=>new Promise(r=>{const i=++id;p.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const js=async e=>(await c('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true})).result?.value;
await c('Profiler.enable');await c('Profiler.setSamplingInterval',{interval:500});
await c('Profiler.start');
await js("[...document.querySelectorAll('button')].find(b=>/^End turn/.test(b.innerText.trim())).click()");
await new Promise(r=>setTimeout(r,600));
for(let i=0;i<200;i++){if(await js("import('/src/store/turns.ts').then(m=>!m.useTurns.getState().running)"))break;await new Promise(r=>setTimeout(r,50));}
const {profile}=await c('Profiler.stop');
const N=new Map(profile.nodes.map(n=>[n.id,n]));const self=new Map();profile.samples.forEach((s,i)=>self.set(s,(self.get(s)||0)+(profile.timeDeltas[i]||0)/1000));
const parent=new Map();for(const n of profile.nodes)for(const k of n.children||[])parent.set(k,n.id);
const nm=n=>`${n.callFrame.functionName||'(anon)'} ${n.callFrame.url.split('/').pop().split('?')[0]}:${n.callFrame.lineNumber+1}`;
const S=new Map(),I=new Map(),F=new Map();let tot=0;
for(const [i,t] of self){const n=N.get(i);S.set(nm(n),(S.get(nm(n))||0)+t);tot+=t;const seen=new Set();for(let k=i;k;k=parent.get(k)){const q=nm(N.get(k));if(!seen.has(q)){seen.add(q);I.set(q,(I.get(q)||0)+t);}}
 const f=n.callFrame.url.split('/').pop().split('?')[0]||n.callFrame.functionName;F.set(f,(F.get(f)||0)+t);}
const top=(m,k)=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,k).map(([a,b])=>Math.round(b)+'ms '+a).join('\n');
console.log('TOTAL',Math.round(tot));console.log('--FILES\n'+top(F,22));console.log('--SELF\n'+top(S,22));console.log('--INCLUSIVE\n'+top(I,60));ws.close();
