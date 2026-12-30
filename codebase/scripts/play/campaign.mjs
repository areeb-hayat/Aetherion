// node campaign.mjs "Pakistan" 780 [again] : a whole campaign by real mouse clicks alone, from the title to the end card. Each turn: answer what waits, one or two jobs (build, factories, recruit, trade, meet, repair, attack), End turn.
// It reads the page to know where things are; it never gives an order any other way. Says how often each job came to its end and where a click led nowhere. Pictures and log: SHOTS/campaign*
import fs from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots', name = process.argv[2] ?? 'Pakistan', TURNS = Number(process.argv[3] ?? 780), again = process.argv[4] === 'again';
const p = await page(Number(process.env.APP_PORT || 9333)), { c, js, sleep, errs } = p, t0 = Date.now(), log = (s) => { fs.appendFileSync(`${S}/campaign.log`, `${s}\n`); console.log(s); };
if (!again) fs.writeFileSync(`${S}/campaign.log`, '');
const tally = {}, bad = {}, count = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
const press = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0 }); };
const key = async (k) => { for (const type of ['keyDown', 'keyUp']) await c('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: k === 'Escape' ? 27 : k === 'Enter' ? 13 : 0 }); };
const HELP = `window.__v=(e)=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2||e.disabled)return false;const x=r.x+r.width/2,y=r.y+r.height/2;if(x<0||y<0||x>innerWidth||y>innerHeight)return false;const t=document.elementFromPoint(x,y);return !!t&&(e===t||e.contains(t))};window.__all=(sel,re)=>[...document.querySelectorAll(sel)].filter(e=>!e.disabled&&e.getBoundingClientRect().width>2&&(!re||re.test((e.innerText||e.getAttribute('aria-label')||'').trim())))`;
/** Finds it, scrolls to it, clicks it as a hand would; says what it was, or null. */
const click = async (sel, re, n = 0) => {
  const at = JSON.parse(await js(`(()=>{const e=__all(${JSON.stringify(sel)},${re ? String(re) : 'null'})[${n}];if(!e)return 'null';e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return JSON.stringify([x,y,(e.innerText||e.getAttribute('aria-label')||'').replace(/\\n+/g,' / ').slice(0,60),!!t&&(e===t||e.contains(t)),t?(t.dataset?.testid||t.className||t.tagName).toString().slice(0,40):''])})()`) || 'null');
  if (!at) return null; if (!at[3]) { if (/Confirm/.test(at[2]) && !bad.__seen) { Object.defineProperty(bad, "__seen", { value: 1 }); await shot("covered"); } count(bad, `covered: ${at[2] || sel} by ${at[4]}`); return null; }
  await press(at[0], at[1]); await sleep(260); return at[2] || sel;
};
const has = (sel, re) => js(`__all(${JSON.stringify(sel)},${re ? String(re) : 'null'}).length`), say = (sel) => js(`document.querySelector(${JSON.stringify(sel)})?.innerText?.replace(/\\n+/g,' / ')??''`);
const id = (t) => `[data-testid=${t}]`, WALK = `if(!window.__mods){const m=new Map(),q=['/src/main.tsx'],seen=new Set(q);while(q.length){await Promise.all(q.splice(0,40).map(async u=>{m.set(u.split('?')[0].replace('/src/','').replace(/\\.tsx?$/,''),u);const t=await(await fetch(u)).text();for(const x of t.matchAll(/(?:from |import\\(|import )"([/]src[/][^"]+\\.tsx?(?:\\?t=\\d+)?)"/g))if(!seen.has(x[1])){seen.add(x[1]);q.push(x[1])}}))}window.__mods=m}const I=n=>import(window.__mods.get(n)||('/src/'+n+'.ts'));`,
  /** What the page's own modules say (the very copies the game runs on). */
  state = (body) => js(`(async()=>{${WALK}${body}})()`);
const shot = async (n) => { const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(`${S}/campaign-${n}.jpg`, Buffer.from(s.result.data, 'base64')); };
const clean = async () => { for (let i = 0; i < 8; i++) {
  if (await js("!!document.querySelector('.room .letter')")) { await click('.room-out [data-close]'); await sleep(420); continue; }
  // a card over the map that only wants to be read: an age, a new government, the front page
  if (await click('[role=dialog] button, [aria-modal=true] button, .z-50 button, .z-modal button', /^(Go on|Take office|Continue|Close|Carry on)$/)) { await sleep(300); continue; }
  const open = await state(`const u=(await I('store/uiStore')).useUIStore.getState(),f=(await I('store/factoryOpen')).useFactory.getState(),m=(await I('store/meeting')).useMeeting.getState();return !!(document.querySelector('.meet')||u.topic||u.thing||u.subject||u.confirm||u.pick||u.selectedProvinceId!==null||f.at||f.list||f.ready||m.them)`); if (open !== true) { await click('.modal button, button', /^Resume$/); return; } await key('Escape'); await sleep(200);
} };
/** A place of the map under the hand: turned to, then clicked where the map draws it. */
const place = async (pid, zone) => { const at = await state(`const {mapControl}=await I('map/mapControl'),W=(await I('store/worldStore')).useWorldStore.getState().provinces.get(${pid});const Z=${zone ?? null}===null?null:(await I('store/zones').catch(()=>null))?.zoneById?.(${zone ?? null});const c=Z?.c??Z?.centroid??W.centroid;mapControl.focus(c[0],c[1],'close');const q={x:0,y:0};for(let k=0,l=NaN;k<30;k++){await new Promise(r=>setTimeout(r,300));mapControl.project(c[0],c[1],q);const n=q.x+q.y*9;if(k>2&&Math.abs(n-l)<0.5)break;l=n}return mapControl.project(c[0],c[1],q)?JSON.stringify([q.x,q.y]):'null'`); const q = JSON.parse(at || 'null'); if (!q) return false; await press(q[0], q[1]); await sleep(450); return true; };
const done = (job, ok, why) => { count(tally, `${job}: ${ok ? 'done' : 'not'}`); if (!ok && why) count(bad, `${job}: ${why}`); return ok; };

const jobs = {
  async build() { // the advice of the ministers: yes to all that fits the sum
    await click('[data-lens=economy]'); await sleep(400); await click(`${id('page-panel')} button`, /^Advice/); for (let i = 0; i < 25 && !(await has(`${id('page-panel')} button`, /^Yes to/)); i++) await sleep(200);
    const yes = await click(`${id('page-panel')} button`, /^Yes to/); await sleep(300); if (await has(id('confirm-go'))) await click(id('confirm-go')); const said = yes ? '' : (await say(id('page-panel'))).slice(0, 200); await clean(); return done('build', !!yes, said || 'the page did not open');
  },
  async buildOne() {
    await click('[data-lens=economy]'); await click(`${id('dock')} button`, /^Advice/); for (let i = 0; i < 25 && !(await has(`${id('dock')} button`, /a turn/)); i++) await sleep(200); const what = await click(`${id('dock')} button`, /a turn/); if (!what) return done('build', false, `no advice: ${(await say(id('dock'))).slice(100, 420)}`);
    if (await has(id('confirm-go'))) await click(id('confirm-go')); const r = await say(id('reply')); return done('build', !/^(Not|No)\b/.test(r), r.slice(0, 90));
  },
  async factory() { // every factory that rests gets work: half of them study
    if (!(await click(id('factories')))) return (await state(`return (await I('store/buildings')).sitesCoded('IND-08').length`), null); await sleep(200);
    const b = await click(`${id('all-factories')} button`, /^(Build|Make|Research|Go on|Study)/); if (!b) { const r = await say(id('all-factories')); await clean(); return done('factory', !/rests/.test(r), `rests, and no button: ${r.slice(0, 100)}`); }
    await sleep(200); const left = await say('.fac-bad'); await clean(); return done('factory', !left, left.slice(0, 100));
  },
  async learn() { // the page of our laboratories: the first open project, begun
    await click('[data-lens=economy]'); await sleep(400); await click(`${id('page-panel')} button`, /^Research/); await sleep(700); const many = await has('.page-go'); let go = many ? await click('.page-go') : null;
    if (!go && (await click(`${id('page-panel')} button`, /\d+ turns/, turn % Math.max(1, await has(`${id('page-panel')} button`, /\d+ turns/))))) { await sleep(300); go = await click('.page-go'); } const s = go ? '' : (await say(id('page-panel'))).slice(-200); await clean(); return done('learn', !!go, `nothing to begin: ${s}`);
  },
  async study() {
    if (!(await click(id('factories')))) return null; await click(`${id('all-factories')} button`, /factory|shipyard/, turn % Math.max(1, await has(`${id('all-factories')} button`, /factory|shipyard/))); if (!(await click('.fac-top button', /^Research/))) { await clean(); return done('study', false, 'no research tab'); }
    const r = (await has('.fac-go')) ? await click('.fac-go') : (await click('.fac-body button', /turns?/)) && await click('.fac-go'); const why = await say('.fac-bad'); await clean(); return done('study', !!r && !why, why.slice(0, 90) || 'nothing to study here');
  },
  async recruit() { // what is finished is placed
    if (!(await has(id('ready')))) return null; if (!(await has(`${id('laid')} button`, /^Recruit/))) await click(id('ready')); if (!(await click('button', /^Recruit$/))) { const why = await say(id('laid')); await clean(); return done('recruit', false, `no Recruit button: ${why.slice(0, 140)}`); }
    const pid = await state(`const u=(await I('store/uiStore')).useUIStore.getState();return u.pick?[...u.pick.valid][0]??null:null`); if (pid === null || typeof pid !== 'number') { const why = await say(id('reply')) || await say(id('laid')); await clean(); return done('recruit', false, `nothing lit: ${why.slice(0, 120)}`); }
    await place(pid); const seen = `${await say(id('confirm-bar'))} | ${await say(id('pick-bar'))}`; if (await has(id('confirm-go'))) await click(id('confirm-go')); await sleep(400); const r = await say(id('reply')) || (/Not here|full/.test(seen) ? seen : ''); await clean(); return done('recruit', !!r, `no answer: ${seen.slice(0, 160)}`);
  },
  async buy() { // what runs out soonest
    const low = await state(`const {stockView}=await I('store/stockpiles'),me=(await I('store/diplomacyStore')).playerActor();const r=[...stockView(me)].filter(x=>x.turnsLeft!==null&&x.turnsLeft<40).sort((a,b)=>a.turnsLeft-b.turnsLeft)[0];return r?.id??null`); if (!low || typeof low !== 'string') return null;
    if (!(await click(`#x,${id(`strip-stock-${low}`)}`))) return done('buy', false, 'no figure to click'); await click(`${id('card')} button`, /^Buy$/); await click(`${id('buy-good')} button`, /^(All we lack)/) || await click(`${id('buy-good')} button`, /^Most/); const s = await click(`${id('buy-good')} button`, /^(Sign|Buy)/), r = await say(id('buy-good')); await clean(); return done('buy', !!s, `${low}: ${r.slice(-140)}`);
  },
  async meet() { // a country sits down with us, and we do the first thing it would sign
    const them = await state(`const D=(await I('store/diplomacyStore')),W=(await I('store/worldStore'));const me=D.playerActor();const l=[...W.useWorldStore.getState().nations.values()].filter(n=>n.id!==me&&W.provincesOf(n.id).length>8);return l[${turn}*7%l.length].name`);
    if (!(await click('#hud-search'))) return done('meet', false, 'no search'); await c('Input.insertText', { text: them }); await sleep(350); await key('Enter'); await sleep(500);
    if (!(await click(id('interact')))) { const s = await say(id('card')); await clean(); return done('meet', false, `no Interact for ${them}: ${s.slice(0, 80)}`); } await sleep(500);
    const a = await click(`${id('meeting')} button`, /They would sign/) ?? await click(`${id('meeting')} button`, /^(Send an envoy|Cultural exchange|Improve relations)/); if (!a) { const s = await say(id('meeting')); await clean(); return done('meet', false, `nothing to do: ${s.slice(0, 160)}`); }
    await sleep(250); const go = await click(`${id('meeting')} .meet-go, ${id('meeting')} button.gold, ${id('meeting')} button`, /^(Offer|Send|Do it|Ask|Propose|Yes|Sign|Hold|Start|Improve)\b/, 0); await sleep(300); const said = await say(id('they-say')); await clean(); return done('meet', !!said, `${a}, then ${go}: silence`);
  },
  async money() { // below zero: a loan, the world fund or bonds, whichever is open
    if (!(await state(`return (await I('store/simStore')).useSimStore.getState().treasury<3e8`))) return null;
    await click(id('strip-money')); await sleep(300); if (!(await click(`${id('card')} button`, /^Get money/))) { await clean(); return done('get money', false, 'no Get money on the card'); } await sleep(500);
    const how = (await click(`${id('get-fund')} button`, /^Ask for it/)) ?? (await click(`${id('get-loan')} button`, /\$/)) ?? (await click(`${id('get-bonds')} button`, /^Sell .* now/)); if (how && await has(id('confirm-go'))) await click(id('confirm-go')); await sleep(200); const s = how ? '' : await say(id('get-money')); await clean(); return done('get money', !!how, `nothing open: ${s.slice(0, 300)}`);
  },
  async repair() {
    if (!(await state(`return (await I('store/damage')).brokenAll().filter(b=>!b.mending&&!b.reason).length`))) return null;
    await click('[data-lens=economy]'); await sleep(400); await click(`${id('page-panel')} button`, /^Being built/); await sleep(400); const b = await click(`${id('page-panel')} button`, /^(Repair|Build it again)/); await sleep(300); const s = b ? '' : await say(id('page-panel')); if (await has(id('confirm-go'))) await click(id('confirm-go')); await clean(); return done('repair', !!b, `no Repair button: ${s.slice(0, 160)}`);
  },
  async goon() {
    if (!(await state(`return Object.keys((await I('store/works')).useWorks.getState().waits).length`))) return null; if (await has('button', /^Go on/)) { await click('button', /^Go on/); await clean(); return done('go on', true); }
    if (!(await click(id('waiting-sheet')))) return null; const b = await click('button', /^Go on/), s = b ? '' : await say(id('card')) || await say(id('dock')); await clean(); return done('go on', !!b || !!s, 'the waiting list opens nothing');
  },
  async attack() {
    const at = await state(`const D=await I('store/diplomacyStore'),me=D.playerActor(),U=await I('store/unitStore'),w=Object.values(D.useDiplomacyStore.getState().wars).filter(w=>w.attacker===me||w.defender===me);if(!w.length)return null;const foes=new Set(w.map(x=>x.attacker===me?x.defender:x.attacker)),W=await I('store/worldStore');const ours=new Set(W.provincesOf(me));for(const p of ours){if(foes.has(U.controllerOf(p)))return p}for(const p of ours)for(const n of U.neighbours?.(p)??[])if(foes.has(U.controllerOf(n)))return n;return null`); if (typeof at !== 'number') return null;
    await place(at); if (!(await click(id('attack')))) { const s = await say(id('laid')); await clean(); return done('attack', false, `no Attack on the row: ${s.slice(0, 120)}`); }
    for (const arm of turn % 2 ? ['air', 'land'] : ['land', 'air']) if (await click(id(`arm-${arm}`))) break; await sleep(300); const go = await click(id('confirm-go'), /^(?!Not yet)/); const why = go ? '' : await say(id('confirm-why')); await clean(); return done('attack', !!go || !!why, 'neither a yes nor a reason') && !!go;
  },
  async peace() { if (turn % 6) return null; const foe = await state(`const D=await I('store/diplomacyStore'),me=D.playerActor(),W=await I('store/worldStore');const w=Object.values(D.useDiplomacyStore.getState().wars).find(w=>w.attacker===me||w.defender===me);return w?1:null`); if (!foe) return null;
    await click('[data-lens=military]'); await sleep(500); const b = await click(id('open-peace')); await sleep(1500); const s = await say(id('peace-desk')); if (!b || !s) { await clean(); return done('talk of peace', false, 'no way from the war to the table'); }
    await shot('peace'); await click(`${id('peace-desk')} button`, /^All they would sign/); await sleep(500); const sent = await click(id('peace-send')); await sleep(600); const r = await say('.peace-says'); await click('.peace-x') ?? await click(`${id('peace-desk')} button`, /^Back to/); await clean(); return done('talk of peace', !!r, `sent: ${!!sent}, and no word`); },
};
/** What waits: a letter is opened and one of its answers clicked. */
const letters = async () => {
  for (let i = 0; i < 3; i++) {
    // the full page: read, answer, on to the next
    for (let k = 0; k < 30 && (await js("!!document.querySelector('.room .letter')")); k++) {
      const many = await has(`${id('answers')} button`); if (many) { const a = await click(`${id('answers')} button`, null, (turn + k) % many); done('letter', !!a, 'no answer could be clicked'); await sleep(450); }
      if (!(await click('.letter-do')) && !(await click('.letter-lines button')) && !many) { await click('.room-out [data-close]'); await sleep(300); } await sleep(350);
    }
    if (await has(id('ending')) || await js(`(async()=>!!(await import('/src/store/reign.ts')).useReign.getState().end)()`)) return 'end';
    if (await has('.week-close, [data-testid=front-page] button', null)) { await click('[data-testid=front-page] button', /Close|×|Go on|Continue/); }
    if (await has(`${id('meeting')} button`)) { const y = await click('.meet-go') ?? await click(`${id('meeting')} button`, /^(Refuse|No|Not now)/); done('their paper', !!y, `neither yes nor no: ${(await say(id('meeting'))).slice(0, 200)}`); await sleep(400); }
    await clean(); if (!(await click(id('notice')))) return null; await sleep(500);
    if (await js("!!document.querySelector('.room .letter')")) continue;
    const a = await click(`${id('notice-actions')} button`); if (!a) await clean(); if (await has(id('confirm-go'))) await click(id('confirm-go')); await clean(); if (a) done('notice', true);
  }
  return null;
};

if (process.env.APP_PORT) await c('Emulation.setDeviceMetricsOverride', { width: 1536, height: 842, deviceScaleFactor: 1, mobile: false });
await js(HELP); let turn = 0, stuck = 0, slow = [];
if (process.argv[4] === 'continue') { await c('Page.navigate', { url: process.env.APP_URL || 'http://localhost:1420/' }); await sleep(25000); await js(HELP); for (let i = 0; i < 40 && !(await has(id('end-turn'))); i++) { await click('button', /^Continue/); await sleep(3000); } }
else if (!again) {
  await c('Page.navigate', { url: process.env.APP_URL || 'http://localhost:1420/' }); await sleep(20000); await js(HELP);
  for (let i = 0; i < 30 && !(await has(id('find-country'))); i++) { await click('button', /^New game/); await sleep(2500); } await click(id('find-country')); await c('Input.insertText', { text: name }); await sleep(300); await key('Enter'); await sleep(1500); await click(id('begin')); await sleep(8000);
  await click('.tape .ringed'); await sleep(1200); await click('[data-ring=chance].hud-lit'); await click(id('confirm-go')); await sleep(1400); await click(id('first-mark')); await sleep(900); await click(`${id('factory-picked')} .fac-go, .fac-go`); await key('Escape'); await sleep(1600); await click(id('first-mark')); await sleep(700); await click(id('interact')); await sleep(900); await key('Escape'); await sleep(600); log(`first steps by clicks: at the end "${await say(id('welcome'))}"`); await shot('start');
}
const now = () => js(`+(document.querySelector('[data-testid=end-turn]')?.innerText.match(/Turn (\\d+)/)?.[1]??0)`);
turn = Number(await now()); log(`turn ${turn}`); const order = ['build', 'factory', 'learn', 'build', 'meet', 'study'];
while (turn < TURNS) {
  if ((await js('typeof __all')) !== 'function') { await js(HELP); if (!(await has(id('end-turn')))) { log(`turn ${turn}: the page has gone back to the title`); break; } }
  if ((await letters()) === 'end') { log(`the campaign has ended on turn ${turn}`); await shot('end'); break; }
  for (const j of turn > 60 && turn % 3 ? ['money', 'goon', 'buy'] : ['money', 'goon', 'repair', 'buy', 'recruit', 'attack', 'peace', order[turn % order.length]]) { try { await clean(); await jobs[j](); } catch (e) { count(bad, `${j}: threw ${String(e).slice(0, 80)}`); } }
  await clean(); const h = Date.now(), before = await now(); await click(id('end-turn')); let ok = false;
  for (let i = 0; i < 300; i++) { await sleep(60); if ((await js(`${JSON.stringify('x')}&&document.querySelector('[data-testid=end-turn]')?.dataset.running`)) !== 'true' && Number(await now()) > before) { ok = true; break; } if (i === 40 && Number(await now()) === before) { await letters(); await clean(); await click(id('end-turn')); } }
  slow.push(Date.now() - h); if (!ok) { count(bad, `End turn did nothing on turn ${turn}`); if (await has(id('ending'))) { log(`the campaign has ended on turn ${turn}`); await shot('end'); break; } if (++stuck > 4) { log(`stuck on turn ${turn}`); await shot('stuck'); break; } } else stuck = 0;
  turn = Number(await now());
  fs.writeFileSync(`${S}/campaign-bad.json`, JSON.stringify(Object.entries(bad).sort((a, b) => b[1] - a[1]), null, 1));
  if (turn % 40 === 0 || turn === 5) { slow.sort((a, b) => a - b); const w = await state(`const s=(await I('store/simStore')).useSimStore.getState(),D=await I('store/diplomacyStore'),me=D.playerActor();return JSON.stringify({treasury:Math.round(s.treasury),units:(await I('store/unitStore')).useUnitStore.getState().units.filter(u=>u.nation===me).length,wars:Object.keys(D.useDiplomacyStore.getState().wars).length,influence:Math.round((await I('store/influence')).influenceOf?.(me)??-1)})`); log(`turn ${turn}, ${Math.round((Date.now() - t0) / 60000)} min, a turn ${slow[slow.length >> 1]} ms (longest ${slow[slow.length - 1]}): ${w} ${JSON.stringify(tally)}`); slow = []; await shot(`t${turn}`); fs.writeFileSync(`${S}/campaign-bad.json`, JSON.stringify(Object.entries(bad).sort((a, b) => b[1] - a[1]), null, 1)); if (errs.length) log(`PAGE ERRORS ${[...new Set(errs)].slice(0, 5).join(' | ').slice(0, 900)}`); }
}
log(`END turn ${turn}, ${Math.round((Date.now() - t0) / 60000)} min ${JSON.stringify(tally)}`); fs.writeFileSync(`${S}/campaign-bad.json`, JSON.stringify(Object.entries(bad).sort((a, b) => b[1] - a[1]), null, 1)); if (errs.length) log(`PAGE ERRORS ${[...new Set(errs)].slice(0, 8).join(' | ').slice(0, 1600)}`); p.close();
