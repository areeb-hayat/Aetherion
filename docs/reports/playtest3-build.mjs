// node docs/reports/playtest3-build.mjs  -> playtest3-2026-12-17.html and .pdf (needs Chrome or Edge)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const img = (f, cap) => `<figure><img src="../img/playtest3/${f}"><figcaption>${cap}</figcaption></figure>`;
const tr = (...c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`;
// USA, read off the top bar in the browser: [date, treasury $tn, balance $bn/mo, people M, 4th figure]
const usa = [['13 Jan 2026', 3.57, -65.4, 328.4, 66], ['5 Oct 2026', 3.37, -66.4, 329.0, 66], ['13 Apr 2027', 3.25, -66.8, 329.6, 69], ['18 Oct 2027', 3.13, -66.9, 330.1, 69], ['24 Apr 2028', 2.99, -66.9, 330.6, 67], ['29 Oct 2028', 2.85, -67.3, 331.2, 83], ['6 May 2029', 2.76, -67.6, 331.7, 75], ['12 Nov 2029', 2.65, -67.8, 332.2, 70], ['18 May 2030', 2.53, -68.1, 332.7, 66], ['23 Nov 2030', 2.42, -68.5, 333.2, 62], ['3 Mar 2031', 2.36, -68.9, 333.4, 60]];
const chart = (() => {
  const W = 660, H = 200, pad = 38; const t0 = 0, t1 = 5.2;
  const X = (i) => pad + (i / (usa.length - 1)) * (W - 2 * pad), Y = (v) => H - pad - ((v - 2) / (3.8 - 2)) * (H - 2 * pad);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%"><rect width="${W}" height="${H}" fill="#fffdf6" stroke="#222"/>`;
  s += `<polyline fill="none" stroke="#2f6f9f" stroke-width="3" points="${usa.map((r, i) => `${X(i)},${Y(r[1])}`).join(' ')}"/>`;
  usa.forEach((r, i) => { s += `<circle cx="${X(i)}" cy="${Y(r[1])}" r="3" fill="#2f6f9f"/>`; });
  s += `<text x="${pad + 6}" y="16" font-size="11" fill="#2f6f9f">USA treasury, $ trillion, 13 Jan 2026 to 3 Mar 2031 (voted out 1 Aug 2028, game went on)</text><text x="${pad}" y="${H - 8}" font-size="10" fill="#444">each dot one two-minute stretch at top speed</text></svg>`;
  return s; void t0; void t1;
})();
const issues = [
  ['1', 'High', 'mine', 'A war the player fights still breaks the country: India (with grounds, brigades ordered to the border, peace table opened in Nov 2026) was overthrown on 28 Sep 2027, 19 months in. The peace talks sat in RATIFICATION from Mar to Aug 2027 while the war cost $23B a month; treasury fell $164B to $46B.', 'Built a border dispute, declared on 28 Feb 2026, ordered 4 brigades, sued for peace on 30 Nov 2026, conceded reparations and recognition.', 'w10-ratification.jpg, w11-overthrown.jpg'],
  ['2', 'High', 'mine', 'No boom is within reach. India without a war: treasury $165B to $76B in 2.9 years, balance -$10B a month all along, growth -0.6% a year, prosperity 23 and voted out on 2 Aug 2028. The export-boom decision never came up in 2.9 years (the player was offered summits and "aid with strings" again and again).', 'Peaceful India, one solar farm, defaults on decisions.', 'c01-india-nation.jpg, c03-voted-out-india.jpg'],
  ['3', 'Medium', 'mine', 'The USA chronicle files the 2028 defeat as "The United States of America Revolution of 1952: Defeated at the polls with legitimacy at 65": a wrong name and year, and 65 is above the line it was meant to be under. Nothing else about the new government shows on the USA Nation drawer (Treaties 0, same credit).', 'History > Open the chronicle, 3 Mar 2031.', 'u02-chronicle.jpg'],
  ['4', 'Medium', 'mine', 'Decisions are repetitive and the world is noisy: summit and "aid with strings" return every few weeks; the USA had almost none in five years; four or five "X moves against Iran - Impose Sanctions" and "X entrenches its autonomy" toasts arrive at once.', 'Inbox, Nov 2027; toasts at war and in peace.', 'c02-inbox.jpg'],
  ['5', 'Medium', 'mine', 'Build times are long from day 1 (solar farm 284 days, nuclear plant 1,724 days, refinery 948 days): early game has nothing to see for most of a year.', 'Build picker.', 'b01-build-picker.jpg'],
  ['6', 'Medium', 'screens', 'The top bar still shows a heart "1.5M" and a scales figure (60, then 9, then 0 during the war, 83 in the USA election year) with no word; the Nation drawer says population 328.2M while the top bar says 333.4M; Treaties reads 0 for both countries.', 'India and USA, whole run.', 'u01-usa-nation.jpg'],
  ['7', 'Medium', 'both', 'The clock keeps running behind the end-of-reign dialog (India voted out 2 Aug 2028, I closed it on 25 Nov); Continue on the main menu offers the dead campaign. (Rule fixed since: coups and lost elections no longer end the game; only conquest does.)', 'Voted out, India peaceful.', 'c03-voted-out-india.jpg'],
  ['8', 'Low', 'screens', 'Picking a build zone at world zoom: zone numbers are tiny stacked markers and the card says "Kalahandi stands here" or "Already built on" in red with no way to see why; it worked once I zoomed in.', 'Build > Solar farm.', 'b02-zone-list.jpg'],
  ['9', 'Low', 'screens', 'The speed buttons move when the nation name is longer ("United States of A..."): my click for Fastest landed on Fast twice and the clock crawled for 4 minutes.', 'USA start.', ''],
];
const fixed = [
  ['Player cannot start or end a war', 'Fixed', 'Country list in the World drawer, build a reason (border dispute $1.16B, 45 days, 90%), grounds notice, Declare War, orders in two clicks (unit, Move, a place), Sue for peace, negotiation with territory, reparations and recognition.'],
  ['Pace (12 min a year)', 'Fixed', 'USA 13 Jan 2026 to 3 Mar 2031 = 5.2 years in about 17 minutes at the top speed (3.3 minutes a year).'],
  ['Pakistan row dead, no way into war on screen', 'Fixed by the other Claude', 'World drawer: Find a country, the row opens the card with Declare War and its price and note.'],
  ['Money numbers unclear', 'Partly', 'Balance and treasury still differ in bond mode; the buttons now carry names ("$3.55T -$65.63B/mo").'],
  ['Crisis not survivable', 'Worse', 'See issue 1 and 2: the war and the peaceful run both end the government within 3 years.'],
  ['Voting out ends the game', 'Fixed (after the run)', 'Owner asked mid-run. The USA was voted out in Aug 2028 and the game carried on to 2031 (that is how the new rule showed); India\'s earlier run ended before the fix.'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Aetherion play test 3</title><style>
body{font-family:Georgia,serif;max-width:900px;margin:24px auto;padding:0 18px;color:#1d1b16;font-size:13px;line-height:1.4}
h1{font-size:26px;margin:0}h2{border-bottom:2px solid #222;padding-bottom:3px;margin-top:26px;page-break-after:avoid}
table{border-collapse:collapse;width:100%;font-size:11.5px}td,th{border:1px solid #aaa;padding:3px 5px;vertical-align:top;text-align:left}th{background:#eee}
tr.High td:nth-child(2){color:#b00;font-weight:bold}figure{margin:6px 0;break-inside:avoid}img{width:100%;border:1px solid #444}figcaption{font-size:11px;color:#444}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.box{border:2px solid #222;padding:8px;background:#fffdf6}small{color:#555}
</style></head><body>
<h1>Aetherion play test 3</h1><small>17 Dec 2026 - claude-darth - main after the UI simplification and playability passes, dev server in Chrome. Compared with playtest-2026-12-16.pdf (report 1) and playtest-2026-12-17.pdf (report 2).</small>
<h2>1. Summary and verdict</h2>
<div class="box"><b>Verdict: playable through the screen, stable, and a first long campaign was finished. Still not fun enough: the middle of every run is waiting, and a developing country cannot win.</b>
<ul>
<li><b>New and good:</b> I played a whole war through the new interface: build a reason (45 days), see "Grounds for war", declare, order four brigades in two clicks each, fight (We hold Gurdaspur, a cut-off brigade, air strikes), sue for peace, sit at a table (territory agreed, reparations and recognition conceded) and read the result. The country list, the zone build flow with a construction site and a progress bar, and the Inbox of decisions all work. 5.2 game years of the USA ran in about 17 minutes; no console error in any of it.</li>
<li><b>Still wrong:</b> the war India fights ends in a coup 19 months in; a peaceful India is voted out in 2.9 years with prosperity 23; no boom ever appeared; decisions repeat; the USA gets almost nothing to decide for five years; the chronicle names the USA's 2028 election defeat "Revolution of 1952".</li>
<li><b>Honest limits:</b> the five-year campaign is the USA on defaults (I answered only a handful of decisions), so it shows stability and pace, not skill. India was played twice (war, peace) and both ended under three years. No boom, no coalition war, no nuclear, no UN vote, no rail or canal were played.</li></ul></div>
<table><tr><th>Measure</th><th>Report 1</th><th>Report 2</th><th>Report 3</th></tr>
${tr('Player can start a war on screen', 'No', 'Yes, no grounds', 'Yes: build a reason, then declare')}
${tr('Player can order and end it', 'No', 'No (idle army, armistice by itself)', 'Yes: 2-click orders, Sue for peace, table')}
${tr('Minutes per game year', '12', '3.2 to 4.6', '3.3 (5.2 years in 17 min)')}
${tr('Longest campaign on screen', '0.8 year', '1.6 years', '5.2 years (USA)')}
${tr('Voted out or overthrown', 'not seen', 'India overthrown at 1.7 years', 'India x2; USA voted out in 2028 and the game went on')}
${tr('Console errors', '0', '0', '0')}
${tr('A boom seen', 'No', 'No', 'No')}
${tr('A crisis survivable', 'not seen', 'No', 'No')}</table>

<h2>2. The war, through the new interface (India against Pakistan)</h2>
<table><tr><th>Date</th><th>What happened</th></tr>
${tr('1 Jan 2026', 'World drawer: "Find a country" lists every nation with its stance. Pakistan row opens the Islamabad card. Declare War shows $9.88B and a red note: "No grounds: ... Build a reason first".')}
${tr('1 Jan', 'Build a reason for war: Border dispute $1.16B 45d 90%, Press a claim $579.8M 98d 80%, Stage an incident $2.32B 30d 60%. I chose the border dispute: "ready 15 Feb 2026".')}
${tr('16 Feb', 'Notice: "Grounds for war against Pakistan". Declare War is free and the note is gone.')}
${tr('28 Feb', 'War declared on Pakistan (treasury unchanged at $161.4B). Army drawer: "Invading Pakistan +8", Tactical strike, Strike on a city, Sue for peace.')}
${tr('28 Feb', 'Three brigades ordered in two clicks each (click a stack, Move, click a place): "5th Infantry Brigade ordered to West Qambar Shahdadkot, 4 days left".')}
${tr('30 Apr', '"We have cut off 1 enemy brigade", "Battle for Gurdaspur", "We hold Gurdaspur". Pakistan exhaustion 16%.')}
${tr('14 Aug', 'Air war: strikes flown; "Ceasefire with Pakistan rejected". Pakistan exhaustion 44%, ours 2%. Treasury $147.9B.')}
${tr('22 Nov', 'Pakistan exhausted at 71%; I pressed SUE FOR PEACE ("Contact made - Switzerland hosting"; Pakistan has 45 days).')}
${tr('29 Jan 2027', 'Negotiating: territory agreed, reparations 35% apart, recognition 28% apart; I conceded both. 9 Mar: RATIFICATION "Settled on their terms".')}
${tr('19 Aug 2027', 'Back to negotiating; treasury $53.5B, balance -$23.2B a month, the scales figure 0.')}
${tr('28 Sep 2027', 'Overthrown: "The army has removed a government presiding over a collapsing economy." Legacy 46/100, India over 1.7 years.')}
</table>
<div class="grid">${img('w01-reasons.jpg', 'Build a reason for war and the no-grounds note.')}${img('w02-grounds-ready.jpg', '16 Feb: "Grounds for war against Pakistan".')}${img('w03-declared.jpg', 'War declared, treasury unchanged.')}${img('w04-army-drawer.jpg', 'Army drawer: the war, strikes and Sue for peace.')}${img('w05-ordered.jpg', 'A brigade ordered in two clicks.')}${img('w06-april.jpg', '30 Apr: a cut-off brigade, Gurdaspur held.')}${img('w07-august.jpg', '14 Aug: air war, ceasefire rejected.')}${img('w08-sue-for-peace.jpg', 'Sue for peace: contact made, Switzerland hosting.')}${img('w09-negotiating.jpg', 'The table: territory agreed, two tracks apart.')}${img('w10-ratification.jpg', 'Ratification, "settled on their terms".')}${img('w11-overthrown.jpg', '28 Sep 2027: overthrown. Legacy 46/100.')}</div>
<p>Compared with report 2: the same war, the same 321-day shape if the player does nothing, but now the player has the levers (grounds, orders, a table). The levers work; what they do not yet do is win: my four brigades took no district in nine months of marching and sitting, and the cost of the war ($23B a month) outlived the peace table.</p>

<h2>3. The long campaign: the USA, 13 Jan 2026 to 3 Mar 2031 (5.2 years)</h2>
${chart}
<table><tr><th>Date</th><th>Treasury $tn</th><th>Balance $bn/month</th><th>People M (top bar)</th><th>4th figure</th></tr>${usa.map((r) => tr(...r)).join('')}</table>
<ul><li>GDP $21.4tn to $26.5tn (+24%), credit A 3.0%, debt 82% of GDP, growth +0.7% a year, treasury $3.57tn to $2.36tn (a -$66 to -$69bn a month balance all five years).</li>
<li>2028: the player was voted out on 1 Aug 2028 (chronicle: "Defeated at the polls with legitimacy at 65", mis-named "Revolution of 1952") and the game carried on under the new government, with the Leftist Front bombing Colfax (Mar 2030), Lincoln (Jun 2030), Crook (Nov 2030) and Tulsa (Feb 2031), 56 to 83 dead each, the only entries in the USA's own history.</li>
<li>Quiet: five years, 27 items in the Inbox at the end, nearly all "X moves against Iran" and briefings.</li></ul>
<div class="grid">${img('u01-usa-nation.jpg', 'USA, 3 Mar 2031: GDP $26.5T, treasury $2.36T, credit A, treaties 0, population 328.2M (top bar says 333.4M).')}${img('u02-chronicle.jpg', 'Chronicle: bombings, and the 2028 defeat filed as "Revolution of 1952".')}${img('c01-india-nation.jpg', 'Peaceful India, Nov 2027: growth -0.6%, debt 72%, credit B.')}${img('c02-inbox.jpg', 'Inbox: another summit and another "aid with strings".')}${img('c03-voted-out-india.jpg', 'India voted out 2 Aug 2028: prosperity 23 (before the rule change).')}${img('b01-build-picker.jpg', 'Build picker: pictures, price and days (solar farm 284 days).')}${img('b02-zone-list.jpg', 'Building on a picked zone.')}${img('b03-construction.jpg', 'A construction site with a progress bar, 284 days left.')}</div>

<h2>4. Ranked issues</h2>
<table><tr><th>#</th><th>Severity</th><th>Owner</th><th>Issue</th><th>What I did / expected / happened</th><th>Screenshot</th></tr>${issues.map((i) => `<tr class="${i[1]}"><td>${i[0]}</td><td>${i[1]}</td><td>${i[2]}</td><td>${i[3]}</td><td>${i[4]}</td><td>${i[5]}</td></tr>`).join('')}</table>
<small>Owner: mine = rules, store, config, checks; screens = src/ui, src/features, src/map; both = a rule and a screen.</small>
<h2>5. What happened to earlier issues</h2>
<table><tr><th>Issue</th><th>Status</th><th>Evidence</th></tr>${fixed.map((f) => tr(...f)).join('')}</table>
<h2>6. What I did not test</h2>
<ul><li>A boom (none appeared), a crash, the bubble decision, an economic crisis I tried to fix, nuclear, UN, alliances and sanctions as the player, rail, canal, trade routes, espionage actions.</li><li>A war with allies on either side; a war I won (four brigades took nothing).</li><li>The new government after a coup on screen (the USA election defeat went by without a visible banner).</li><li>Desktop app: smoke-tested separately (new game, save, load: ok).</li></ul>
<h2>7. What is left to build</h2>
<ol><li>Make the economy livable: India must be able to grow (a boom decision in the first two years, build times halved early on, a debt path that does not drain the treasury 3% a month).</li>
<li>Make a fought war winnable and its cost end with the peace (ratification must not hang for months; war spending stops at the ceasefire).</li>
<li>More kinds of decision, with the USA getting its own (budget, Fed, protests, a summit that matters), and fewer repeats; fold "X moves against Iran" into one line.</li>
<li>Show the new government: a banner, the past reigns, treaties that lapsed, and fix the chronicle name.</li>
<li>Label the top-bar figures, use one population figure, count bloc partners as treaties.</li></ol>
</body></html>`;
const out = path.join(here, 'playtest3-2026-12-17');
fs.writeFileSync(out + '.html', html);
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
execFileSync(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}.pdf`, `file:///${out.replace(/\\/g, '/')}.html`]);
console.log('wrote', out + '.pdf', fs.statSync(out + '.pdf').size);
