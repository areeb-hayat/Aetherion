// node p.mjs N : press End turn N times in whatever page is open, timing each
const pg=(await (await fetch('http://127.0.0.1:9333/json')).json()).find(t=>t.type==='page');
const ws=new WebSocket(pg.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const p=new Map(),errs=[];
ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){p.get(d.id)?.(d);p.delete(d.id);}else if(d.method==='Runtime.exceptionThrown')errs.push((d.params.exceptionDetails.exception?.description||'').slice(0,300));};
const c=(method,params={})=>new Promise(r=>{const i=++id;p.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const js=async e=>(await c('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true})).result?.result?.value;
await c('Runtime.enable');
const st=()=>js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/^End turn/.test(b.innerText.trim())&&!b.disabled);if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
for(let n=0;n<+process.argv[2];n++){
 await js(`window.__l=[];window.__po&&window.__po.disconnect();window.__po=new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__l.push(Math.round(e.duration))));window.__po.observe({entryTypes:['longtask']});1`);
 const b=await st();if(!b){console.log('no End turn button');break;}
 const t=Date.now();for(const [ty,o] of [['mouseMoved',{}],['mousePressed',{button:'left',buttons:1,clickCount:1}],['mouseReleased',{button:'left',clickCount:1}]])await c('Input.dispatchMouseEvent',{type:ty,x:b[0],y:b[1],...o});
 await sleep(400);while(Date.now()-t<30000&&!(await st()))await sleep(50);const ms=Date.now()-t;await sleep(400);
 console.log(ms+'ms',await js(`window.__l.filter(x=>x>500).length+' over 500, worst '+Math.max(0,...window.__l)`),'|',await js(`(()=>{const t=document.body.innerText.replace(/\\n+/g,' | ');const h=t.indexOf('Turn ');const i=t.lastIndexOf('Notices');return t.slice(h-14,h+80)+' ... '+(t.match(/Stability \\|.{0,70}/)||[''])[0]+' ... '+(i<0?'no notices':t.slice(i,i+260))})()`),'| KB',await js(`Math.round(Object.keys(localStorage).reduce((a,k)=>a+localStorage[k].length,0)/1024)`));
}
if(errs.length)console.log('PAGE ERRORS',[...new Set(errs)]);ws.close();
