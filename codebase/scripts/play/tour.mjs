// Clicks things by their test name or css selector and saves a picture after each: node tour.mjs <name>=<selector>[>>selector] ... . An open card is closed first
import { execFileSync } from 'node:child_process';
const S = process.env.SHOTS || '../.scratch/shots', cols = process.env.COLS || '2', files = [];
for (const a of process.argv.slice(2)) {
  const i = a.indexOf('='), name = a.slice(0, i), steps = a.slice(i + 1).split('>>');
  let gone = false;
  for (const [k, sel] of steps.entries()) {
  const at = `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const b=e.getBoundingClientRect();return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})()`;
  const pos = JSON.parse(execFileSync('node', ['scripts/play/d.mjs', ...(k ? [] : ["js document.querySelector('[data-card-title] button[aria-label=Close],[data-card-title] button[title=Close]')?.click()", 'wait 250']), `js ${at}`]).toString().split('\n').find((l) => l.startsWith('[') || l === 'null') ?? 'null');
  if (!pos) { console.log(name, 'NOT FOUND', sel); gone = true; break; }
  execFileSync('node', ['scripts/play/d.mjs', `click ${pos[0]} ${pos[1]}`, k < steps.length - 1 ? 'wait 500' : 'wait 1400']);
  }
  if (!gone) { execFileSync('node', ['scripts/play/d.mjs', `shot ${name}`]); files.push(`${S}/${name}.jpg`); }
}
if (files.length > 1) execFileSync('node', ['scripts/play/sheet.mjs', `${S}/tour.jpg`, cols, ...files]);
console.log(files.length, 'pictures');
