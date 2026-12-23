// node start.mjs "Estonia" [evening|evenings|grand] : begins a campaign by real clicks from the title, does the three first steps, plays to turn 5 and answers what is asked. Says how long each part took and what had come by when. Pictures: SHOTS/start-<name>-*.jpg
import fs from 'node:fs';
import { page } from './cdp.mjs';
const S = process.env.SHOTS || '../.scratch/shots', name = process.argv[2] ?? 'Estonia', pace = { evening: 'One evening', evenings: 'Several evenings', grand: 'Grand campaign' }[process.argv[3] ?? 'evenings'];
const { c, js, sleep, errs, close } = await page(), out = [], slug = name.toLowerCase().replace(/\W+/g, '-');
const at = async (sel) => JSON.parse(await js(`(()=>{const e=${sel};if(!e)return 'null';const r=e.getBoundingClientRect();return JSON.stringify([r.x+r.width/2,r.y+r.height/2])})()`));
const press = async ([x, y]) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await c('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const click = async (sel, what) => { const p = await at(sel); if (!p) { out.push(`NOT THERE: ${what}`); return false; } await press(p); return true; };
const by = (t) => `[...document.querySelectorAll('button')].filter(b=>b.offsetParent).find(b=>b.innerText.trim().startsWith(${JSON.stringify(t)}))`, id = (t) => `document.querySelector('[data-testid=${t}]')`;
const until = async (what, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(`!!(${what})`)) return Date.now() - t; await sleep(40); } return -1; };
const shot = async (n) => { const s = await c('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(`${S}/start-${slug}-${n}.jpg`, Buffer.from(s.result.data, 'base64')); };
await c('Page.navigate', { url: process.env.APP_URL || 'http://localhost:1420/' }); await sleep(300);
out.push(`title ready to click: ${await until(`(${by('New game')})&&!(${by('New game')}).disabled`)} ms`); await sleep(400);
await click(by('New game'), 'New game'); await until(id('find-country')); await sleep(300);
const six = await at(`[...document.querySelectorAll('[data-nation]')].find(b=>b.innerText.startsWith(${JSON.stringify(name)}))`);
if (six) await press(six); else { await click(id('find-country'), 'search'); await c('Input.insertText', { text: name }); await sleep(200); for (const type of ['keyDown', 'keyUp']) await c('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); }
await until(id('country-card')); await click(by(pace), pace); await sleep(1200); await shot('card'); out.push(`the card: ${(await js(`${id('country-card')}.innerText`)).replace(/\n+/g, ' / ')}`);
await click(id('begin'), 'Start'); out.push(`playable after Start: ${await until(`${id('end-turn')}&&window.__globe?.mode==='play'`)} ms`);
await until(id('welcome')); await sleep(1500); await shot('1');
out.push(`step 1: ${await js(`${id('welcome')}?.innerText.split('\\n')[0]`)}`); await click(`document.querySelector('header .hud-lit')`, 'the lit figure'); await sleep(1300); await shot('2');
out.push(`step 2: ${await js(`${id('welcome')}?.innerText.split('\\n')[0]`)}`);
if ((await js(`${id('welcome')}?.dataset.step`)) === '1') { await click(`[...document.querySelectorAll('button.hud-lit')].find(b=>b.dataset.testid!=='end-turn')`, 'the lit ring'); await sleep(500); out.push(`asks: ${await js(`${id('confirm-bar')}?.innerText.replace(/\\n+/g,' / ')`)}`); await click(id('confirm-go'), 'Confirm'); await sleep(500); }
await shot('3'); out.push(`step 3: ${await js(`${id('welcome')}?.innerText.split('\\n')[0]`)}, End turn lit: ${await js(`${id('end-turn')}.classList.contains('hud-lit')`)}`);
const state = () => js(`(async()=>{const V=(await import('/src/store/victories.ts')).useVictories.getState(),St=(await import('/src/store/stories.ts')).storyNow(),{raceSays}=await import('/src/store/victories.ts'),D=(await import('/src/store/dilemmas.ts')).dilemmas(),T=(await import('/src/store/turns.ts')).useTurns.getState();return JSON.stringify({turn:T.turn,rival:V.races.map(raceSays).join('; '),story:St?.label??'',questions:D.map(d=>d.title).join('; ')})})()`);
for (let t = 1; t < 5; t++) {
  await js(`(async()=>{const D=await import('/src/store/dilemmas.ts');const d=D.dilemmas().find(x=>!/^story/.test(x.tpl));if(d)D.choose(d.id,d.options?.[0]?.id??D.optionsOf?.(d.tpl)?.[0]?.id)})()`);
  await click(id('end-turn'), 'End turn'); await until(`${id('end-turn')}.dataset.running==='false'`, 8000); await sleep(500); out.push(`after End turn: ${await state()}`);
}
await sleep(800); await shot('5'); console.log(`== ${name}, ${pace}`); console.log(out.join('\n')); if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)].slice(0, 4)); close();
