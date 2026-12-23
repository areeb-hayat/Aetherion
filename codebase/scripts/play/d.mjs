// usage: node d.mjs "<cmd>" ["<cmd>" ...]; cmds: goto URL | click X Y | rclick X Y | move X Y | text T (click visible element whose text matches exactly, else contains) | key K | type T | wait MS | shot NAME | js EXPR | read | wheel X Y DY | drag X1 Y1 X2 Y2 | size W H
import fs from 'node:fs';
const S=process.env.SHOTS||'../.scratch/shots'; fs.mkdirSync(S,{recursive:true});
const list=await (await fetch('http://127.0.0.1:9333/json')).json();
const pg=list.find(t=>t.type==='page');
const ws=new WebSocket(pg.webSocketDebuggerUrl); await new Promise(r=>ws.onopen=r);
let id=0; const p=new Map(); const errs=[];
ws.onmessage=m=>{const d=JSON.parse(m.data); if(d.id){p.get(d.id)?.(d);p.delete(d.id);} else if(d.method==='Runtime.exceptionThrown') errs.push('EXC '+(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text).slice(0,400)); else if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error') errs.push('ERR '+d.params.args.map(a=>a.value||a.description||'').join(' ').slice(0,300));};
const c=(method,params={})=>new Promise(r=>{const i=++id;p.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const js=async e=>{const r=await c('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true}); if(r.result?.exceptionDetails) return 'JSERR '+(r.result.exceptionDetails.exception?.description||'').slice(0,300); return r.result?.result?.value;};
await c('Runtime.enable'); await c('Page.enable');
const mouse=(type,x,y,o={})=>c('Input.dispatchMouseEvent',{type,x,y,button:o.button||'none',buttons:o.buttons||0,clickCount:o.cc||0,deltaX:0,deltaY:o.dy||0});
const click=async(x,y,b='left')=>{await mouse('mouseMoved',x,y);await sleep(60);await mouse('mousePressed',x,y,{button:b,buttons:b==='left'?1:2,cc:1});await sleep(40);await mouse('mouseReleased',x,y,{button:b,cc:1});};
for(const a of process.argv.slice(2)){ const [k,...r]=a.split(' '); const rest=r.join(' ');
 if(k==='goto'){await c('Page.navigate',{url:rest});}
 else if(k==='size'){await c('Emulation.setDeviceMetricsOverride',{width:+r[0],height:+r[1],deviceScaleFactor:1,mobile:false});}
 else if(k==='click')await click(+r[0],+r[1]); else if(k==='rclick')await click(+r[0],+r[1],'right');
 else if(k==='move')await mouse('mouseMoved',+r[0],+r[1]);
 else if(k==='wheel')await mouse('mouseWheel',+r[0],+r[1],{dy:+r[2]});
 else if(k==='drag'){const[x1,y1,x2,y2]=r.map(Number);await mouse('mouseMoved',x1,y1);await mouse('mousePressed',x1,y1,{button:'left',buttons:1,cc:1});for(let i=1;i<=10;i++){await mouse('mouseMoved',x1+(x2-x1)*i/10,y1+(y2-y1)*i/10,{buttons:1});await sleep(25);}await mouse('mouseReleased',x2,y2,{button:'left',cc:1});}
 else if(k==='text'){const q=JSON.stringify(rest);const pos=await js(`(()=>{const v=e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0};const n=s=>(s||'').replace(/\\s+/g,' ').trim().toLowerCase();const q=${q}.toLowerCase();const E=[...document.querySelectorAll('button,a,[role=button],[role=tab],input,li,label')].filter(v);const e=E.find(e=>n(e.innerText)===q||n(e.getAttribute('aria-label'))===q)||E.filter(e=>n(e.innerText).includes(q)||n(e.getAttribute('aria-label')).includes(q)).sort((a,b)=>a.innerText.length-b.innerText.length)[0];if(!e){return null}e.scrollIntoView({block:"center"});const b=e.getBoundingClientRect();return [b.x+b.width/2,Math.min(innerHeight-2,b.y+b.height/2),n(e.innerText).slice(0,80),!!e.disabled]})()`);console.log('text',rest,'->',JSON.stringify(pos)); if(pos)await click(pos[0],pos[1]);}
 else if(k==='key'){const K={Enter:['Enter',13],Escape:['Escape',27],Tab:['Tab',9]}[rest]||[rest,rest.toUpperCase().charCodeAt(0)];await c('Input.dispatchKeyEvent',{type:'keyDown',key:K[0],code:rest.length===1?'Key'+rest.toUpperCase():K[0],windowsVirtualKeyCode:K[1],text:rest.length===1?rest:rest==='Enter'?'\r':undefined});await c('Input.dispatchKeyEvent',{type:'keyUp',key:K[0],windowsVirtualKeyCode:K[1]});}
 else if(k==='type')await c('Input.insertText',{text:rest});
 else if(k==='wait')await sleep(+rest);
 else if(k==='until'){const t=Date.now();let ok=false;while(Date.now()-t<45000){if((await js(rest))===true){ok=true;break;}await sleep(100);}console.log('until',ok,(Date.now()-t)+'ms');}
 else if(k==='js')console.log(JSON.stringify(await js(rest))?.slice(0,12000));
 else if(k==='read')console.log(await js('document.body.innerText.replace(/\\n+/g,"\\n").slice(0,9000)'));
 else if(k==='turns'){for(let n=0;n<Number(rest);n++){
  await js("window.__l=[];window.__po&&window.__po.disconnect();window.__po=new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__l.push(Math.round(e.duration))));window.__po.observe({entryTypes:['longtask']});1");
  const g=()=>js("(document.body.innerText.match(/Turn (\\d+)/)||[])[1]");const a=await g();const t=Date.now();
  const b=await js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/^End turn/.test(b.innerText.trim())&&!b.disabled);if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  if(!b){console.log('no End turn button');break;} await click(b[0],b[1]);
  while(Date.now()-t<20000&&!(await js("import('/src/store/turns.ts').then(m=>!m.useTurns.getState().running)")))await sleep(60);
  const ms=Date.now()-t;await sleep(500);
  console.log(JSON.stringify({turn:await g(),day:await js("import('/src/store/simStore.ts').then(m=>Math.round(m.useSimStore.getState().gameHours/2.4)/10)"),ms,long:await js("window.__l.filter(x=>x>500).length+' frames over 500ms, worst '+Math.max(0,...window.__l)")}),(await js("(()=>{const t=document.body.innerText.replace(/\\n+/g,' | ');const i=t.lastIndexOf('Notices (');const h=t.indexOf('Turn ');return t.slice(h-14,h+130)+' ... '+(t.match(/(Stability|Units|Allies|Output) \\|.{0,90}/)||[''])[0]+' ... '+(i<0?'':t.slice(i,i+700))})()")));}}
 else if(k==='pturns'){for(let n=0;n<Number(rest);n++){
  await js("window.__l=[];window.__po&&window.__po.disconnect();window.__po=new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__l.push(Math.round(e.duration))));window.__po.observe({entryTypes:['longtask']});1");
  const st=()=>js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>/^End turn/.test(b.innerText.trim())&&!b.disabled);if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  const b=await st();if(!b){console.log('no End turn');break;}const t=Date.now();await click(b[0],b[1]);await sleep(400);while(Date.now()-t<25000&&!(await st()))await sleep(50);const ms=Date.now()-t;await sleep(500);
  console.log(ms+'ms',await js("window.__l.filter(x=>x>500).length+' over 500, worst '+Math.max(0,...window.__l)"),(await js("(()=>{const t=document.body.innerText.replace(/\\n+/g,' | ');const h=t.indexOf('Turn ');const i=t.lastIndexOf('Notices (');return t.slice(h-14,h+95)+' ... '+(t.match(/(Stability|Output) \\|.{0,80}/)||[''])[0]+' ... '+(i<0?'no notices':t.slice(i,i+330))})()")));}}
 else if(k==='tail')console.log((await js('document.body.innerText.replace(/\\n+/g,"\\n")')).slice(-Number(rest)));
 else if(k==='shot'){const s=await c('Page.captureScreenshot',{format:'jpeg',quality:82});fs.writeFileSync(`${S}/${rest}.jpg`,Buffer.from(s.result.data,'base64'));console.log('shot',rest);}
 await sleep(120);
}
if(errs.length)console.log('PAGE ERRORS:\n'+[...new Set(errs)].join('\n'));
ws.close();
