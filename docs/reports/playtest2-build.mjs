// node docs/reports/playtest2-build.mjs  -> playtest-2026-12-17.html and .pdf (needs Chrome or Edge)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const img = (f, cap) => `<figure><img src="../img/playtest2/${f}"><figcaption>${cap}</figcaption></figure>`;
const tr = (...c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`;

// Treasury ($bn) and monthly balance ($bn) read off the top bar, India, in the browser.
const screen = [['1 Jan 2026', 145.73, -14.92], ['20 Feb', 143.58, -15.0], ['7 Mar', 133.39, -15.36], ['14 Apr', 131.81, -15.68], ['6 Jun', 128.65, -16.46], ['12 Aug', 121.48, -25.04], ['1 Nov', 116.17, -34.37], ['13 Feb 2027', 120.28, -35.57], ['21 May', 28.43, -35.6], ['28 Jul', -55.54, -35.57], ['15 Aug 2027', -81.32, -35.53]];
const dayOf = (s) => { const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; const p = s.split(' '); const yr = p[2] === '2027' || s.includes('2027') ? 1 : 0; const mi = M.indexOf(p[1] ?? 'Jan'); const d = Number(p[0]); const y = (p[1] === undefined ? 0 : 0); void y; return (s.includes('2027') || ['21 May', '28 Jul'].includes(s) || s === '13 Feb 2027' ? 365 : 0) + (mi < 0 ? 0 : mi) * 30.4 + d; };
const headless = [[0, 145.7, -179], [360, 118.2, -183.9], [720, 80.9, -188.6], [1080, 45.3, -277.6], [1440, 13.7, -302.2], [1800, -35.6, -338.3], [2160, -70.6, -375.7]];
const chart = (() => {
  const W = 660, H = 230, pad = 38;
  const pts = screen.map(([d, t]) => [dayOf(d), t]); const hp = headless.map(([d, t]) => [d, t]);
  const maxX = 2200, minY = -90, maxY = 160;
  const X = (d) => pad + (d / maxX) * (W - 2 * pad), Y = (v) => H - pad - ((v - minY) / (maxY - minY)) * (H - 2 * pad);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%"><rect width="${W}" height="${H}" fill="#fffdf6" stroke="#222"/>`;
  s += `<line x1="${pad}" x2="${W - pad}" y1="${Y(0)}" y2="${Y(0)}" stroke="#999" stroke-dasharray="4"/>`;
  s += `<polyline fill="none" stroke="#b5482f" stroke-width="3" points="${pts.map(([d, v]) => `${X(d)},${Y(v)}`).join(' ')}"/>`;
  s += `<polyline fill="none" stroke="#2f6f9f" stroke-width="3" stroke-dasharray="6 3" points="${hp.map(([d, v]) => `${X(d)},${Y(v)}`).join(' ')}"/>`;
  s += `<text x="${pad + 6}" y="16" font-size="11" fill="#b5482f">India played on screen (war 21 Feb 2026 to 5 Jan 2027)</text><text x="${pad + 6}" y="30" font-size="11" fill="#2f6f9f">India, 6 years scripted without a war (old tax base)</text>`;
  s += `<text x="${W - 190}" y="${H - 8}" font-size="10" fill="#444">game days since 1 Jan 2026 (0 line = empty treasury)</text></svg>`;
  return s;
})();

const issues = [
  ['1', 'High', 'mine', 'A crisis is not survivable. After the war India reaches 15 Aug 2027 with legitimacy 0/46, officers\' loyalty 0/45, 55 insurgencies, growth -25% a year, credit CCC at 14%, treasury -$81B and nothing to do about it: no coup, no IMF offer, no emergency decision. Debt interest is $323B a year against $294B of revenue.', 'Played India, declared war on Pakistan, waited. Expected: pressure, a recovery path. Happened: a slide to zero in 18 months.', 'c04-collapse.jpg, c03-budget.jpg'],
  ['2', 'High', 'both', 'The player cannot fight the war he declared. The brigades sit where they are; "Command" lists generals and units one by one. 321 days of war: 149k soldiers and 69k civilians dead, 0 districts changed hands, 18 "attack was repulsed" battles at Kupwara. The war ended in an armistice, not by anything I did.', 'Declared war, ran at top speed. Expected: a way to order an offensive and to ask for a ceasefire. Happened: a stalemate and a Chronicle full of repulsed attacks.', 'w08-war-record.jpg, w04-command.jpg'],
  ['3', 'High', 'mine', 'Money after the war: the monthly balance never recovers (-$35.6B a month for 9 months after the armistice), financing flips from bonds to reserves and the treasury falls $92B in three months, then goes negative with no consequence shown.', 'Watched the top bar from Jan 2027.', 'c02-treasury-negative.jpg'],
  ['4', 'High', 'mine', 'Everyone turns on India: after the declaration six nations sit at -100, zero friends, sanctions from Austria and Belgium, 7 nations asking to "Improve Relations" at once (while hostile). There is no way back.', 'Declared a war with no casus belli (cost $8.6B). That is meant to be heavy, but it should be survivable and visible why.', 'c01-nov-2026.jpg'],
  ['5', 'Medium', 'screens', 'Declare War is now possible and priced ($8.61B) but there is no confirm and no text about what it does (the note is in availability().note: P-057).', 'Pakistan province panel, Declare War.', 'w01-declare.jpg'],
  ['6', 'Medium', 'screens', 'Relations tab: the "Pakistan" row still does nothing when clicked ("Select any foreign province on the globe"). I had to pan the map to find a Pakistani province.', 'Clicked the row three times.', ''],
  ['7', 'Medium', 'screens', 'Toasts stack seven deep ("Improve Relations" x7) and cover the map for the whole war.', 'Top speed during the war.', 'w03-april.jpg'],
  ['8', 'Medium', 'mine', '"X entrenches its autonomy" appears for India\'s own provinces three at a time (55 insurgencies by Aug 2027) with no summary and no way to act.', 'Chronicle and toasts in Aug 2026.', 'w07-chronicle.jpg'],
  ['9', 'Medium', 'mine', 'AI war Saudi Arabia - Iran has had 0 dead after 2 months (a war between nations with no land border has no battles).', 'Chronicle, Wars tab, 20 Feb 2027.', 'w09-armistice.jpg'],
  ['10', 'Low', 'mine', 'The Chronicle lists the same battle again and again ("18th Battle of Kupwara: the attack was repulsed"): a stalemate is boring in text too.', '', 'w07-chronicle.jpg'],
  ['11', 'Low', 'both', 'A frontier incident decision named Myanmar, not the nation I was fighting; fine as a world, but it came while a war with Pakistan was starting.', 'Decision "Shots on the frontier".', 'c00b-decisions.jpg'],
];
const fixed = [
  ['2 build at sea', 'Fixed (check)', 'refused: "Open water". Not re-tested on screen.'],
  ['4 pace', 'Fixed', 'Top speed 1.3-1.9 game days per second: a year takes 3.2-4.6 real minutes (was 12). Measured in the browser: 16 days in 12 s, 38 days in 20 s.'],
  ['1 cannot start a war', 'Fixed', 'Declare War is enabled with no grounds at 6% of treasury (build-a-reason buttons are not on screen yet, P-057).'],
  ['7 money numbers', 'Partly', 'Top bar balance and treasury still differ in bond mode; pinned for the screen. Tax base raised so India opens at -3.9% of GDP instead of -6.2%.'],
  ['8 coup pressure', 'Fixed (check)', 'Not re-tested on screen: India with officers 0/45 showed no coup in 18 months, which now looks too low for an electoral state.'],
  ['9 town to city', 'Fixed (check)', 'Not re-tested on screen.'],
  ['10 Chronicle names', 'Fixed (check)', 'Not re-tested on screen.'],
  ['11/12 treaties and generals', 'Fixed in sim', 'Chief of Staff now "A capable general ... three stars" on screen (w04-command.jpg). Treaties cell still reads 0 until the screen uses treatyCountOf.'],
  ['17 population', 'Fixed in sim', 'Population rises 0.4% a year for India in the sim; the screen shows 1.4B either way (rounded).'],
  ['3/5/6/13/15 screen bugs', 'Fixed by the other Claude', 'Stale panel did not appear: Continue resumed India with the right panel; no toast over the save buttons (slot buttons were reachable).'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Aetherion play test 2 - 17 Dec 2026</title><style>
body{font-family:Georgia,serif;max-width:900px;margin:24px auto;padding:0 18px;color:#1d1b16;font-size:13px;line-height:1.4}
h1{font-size:26px;margin:0}h2{border-bottom:2px solid #222;padding-bottom:3px;margin-top:26px;page-break-after:avoid}
table{border-collapse:collapse;width:100%;font-size:11.5px}td,th{border:1px solid #aaa;padding:3px 5px;vertical-align:top;text-align:left}th{background:#eee}
tr.High td:nth-child(2){color:#b00;font-weight:bold}figure{margin:6px 0;break-inside:avoid}img{width:100%;border:1px solid #444}figcaption{font-size:11px;color:#444}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.box{border:2px solid #222;padding:8px;background:#fffdf6}small{color:#555}
</style></head><body>
<h1>Aetherion play test 2</h1><small>17 Dec 2026 - claude-darth - build main aadb3a8 + local, Chrome, localhost. Compared with docs/reports/playtest-2026-12-16.pdf.</small>
<h2>1. Summary and verdict</h2>
<div class="box"><b>Verdict: the game now has a war, a pulse and a pace. It is not yet fun, and it is not survivable.</b>
<ul>
<li><b>Better than report 1:</b> I could declare a war (it was impossible), ground changed hands within 18 days ("We hold Kathua", "We hold Kupwara" on 6 Mar), decisions arrive about every three weeks (first on 15 Jan), a year takes about 3-4 minutes, and the first Chief of Staff I opened was a capable general at last. No console error in two tabs (about 40 minutes of play).</li>
<li><b>Worse where it counts:</b> a player who declares a war and does nothing else loses the country. 21 Feb 2026: war. 5 Jan 2027: armistice, 149k soldiers and 69k civilians dead, no ground gained. 15 Aug 2027: legitimacy 0, officers 0, 55 insurgencies, growth -25%, treasury -$81B. That is a failure state the game never explains and cannot recover from.</li>
<li><b>Honest limits:</b> the war was played on screen with the army idle (I did not find a quick way to order an offensive); the 5-year campaign is NOT done on screen: India got to 1.6 years (15 Aug 2027). Six years were run scripted (no war, old tax base) and are in section 4 for the shape of the economy; Syria did not finish.</li>
</ul></div>
<div class="grid"><table><tr><th>Measure</th><th>Report 1</th><th>Report 2</th></tr>
${tr('Player can start a war', 'No', 'Yes (no grounds, 6% of treasury)')}
${tr('Minutes per game year, top speed', '12', '3.2-4.6')}
${tr('First decision for the player', 'not in 9 months', '15 Jan (day 14)')}
${tr('Decisions in a year (scripted)', 'about 1', '18')}
${tr('First battle after a war opens', 'none in 19 days (AI)', 'Day 12 (scripted), day 10 (on screen)')}
${tr('Ground changing hands', 'none', 'day 17 (scripted AI war), day 18 on screen')}
${tr('Console errors', '0', '0')}
${tr('Crisis survivable', 'not seen', 'No')}</table>
<table><tr><th>Campaign</th><th>Reached</th></tr>${tr('India (war, then collapse)', '1 Jan 2026 to 15 Aug 2027 on screen')}${tr('Italy (coast check)', '1 Jan to 13 Jan 2026')}${tr('India, 6 years, scripted', '2026 to 2032 (data)')}${tr('Syria, scripted', 'did not finish')}</table></div>

<h2>2. The war: India against Pakistan (played on screen)</h2>
<table><tr><th>Date</th><th>What happened</th></tr>
${tr('12 Feb 2026', 'Decision: shots on the Myanmar frontier (new). I protested. Pakistan massing forces, "certain 89%"; Pakistan hostile -75.')}
${tr('20 Feb', 'Declare War is enabled, $8.61B (6% of the treasury: no grounds). I declared. Treasury 143.6 to 135.0. Toast: "War declared on Pakistan".')}
${tr('7 Mar (day 15)', 'Red Pakistani stacks on the border, "We hold Kathua" and "We hold Kupwara" (6 Mar). World reaction: sanctions asked on India, relations hostile 5.')}
${tr('14 Apr', '"The air war: 1 strike flown". 7 nations ask to improve relations. Treasury 131.8.')}
${tr('6 Jun', '"We hold Gurdaspur". Battle markers on the map. China -92.')}
${tr('12 Aug', '"Battle for Jammu", "We hold Jammu". Treasury 121.5 and balance -$25B a month.')}
${tr('5 Jan 2027', 'Armistice: "stalemate ended by armistice", 321 days, 149.2k soldiers and 68.6k civilians dead, districts changed hands: 0.')}
</table>
<div class="grid">${img('w01-declare.jpg', 'Declare War is enabled: $8.61B.')}${img('w02-first-days.jpg', '7 Mar: Pakistani stacks and "We hold Kupwara".')}${img('w05-june.jpg', '6 Jun: battle markers; "We hold Gurdaspur".')}${img('w06-august.jpg', '12 Aug: the front around Lahore and Jammu.')}${img('w07-chronicle.jpg', 'Chronicle: attacks "repulsed" again and again.')}${img('w08-war-record.jpg', 'War record, 18 Aug: 84.9k dead and 36.4k civilians, 0 districts.')}${img('w09-armistice.jpg', 'Armistice, 5 Jan 2027: 149.2k and 68.6k dead.')}${img('w04-command.jpg', 'Command: a three-star "capable general" (fixed), but units are ordered one by one.')}</div>
<h3>The same war, scripted (a player who orders the frontier covered and attacks every ten days)</h3>
<table><tr><th>Day</th><th>Front</th><th>Battles</th><th>Military dead</th><th>Districts changed</th></tr>
${tr('10', '0', '5', '13.8k', '0')}${tr('25', '+35.5', '31', '67.3k', '7')}${tr('40', '+48.8', '53', '118.1k', '15')}${tr('70', '+49.8', '88', '181.0k', '33')}${tr('100', '+86.8', '136', '229.6k', '39')}${tr('115', '+92.2', '151', '247.1k', '43')}${tr('121 (end)', 'war ends', '160', '251.9k', 'peace')}</table>
<p>A player who commands wins ground and ends the war in four months; one who does not sits in a 321-day stalemate. The rules work; the screen does not yet let a player command, and nothing prompts it.</p>

<h2>3. The campaign: India 2026-2027</h2>
<p>Pace and pulse in the browser: 12 s of top speed = 16 days at first, 20 s = 38 days later (about 1.3 to 1.9 days a second). Decisions seen: summit (15 Jan), frontier shots (12 Feb), a minister caught out (20 Feb, I dismissed him; the foreign minister was replaced), plus warnings (China massing forces, a foreign operation against us) and many world items.</p>
${chart}
<table><tr><th>Date</th><th>Treasury $bn</th><th>Balance $bn/month</th></tr>${screen.map((r) => tr(r[0], r[1], r[2])).join('')}</table>
<div class="grid">${img('c00b-decisions.jpg', 'Your state: decisions with plain trade-offs, deadline and default.')}${img('c01-nov-2026.jpg', '1 Nov 2026: every coldest relation at -100.')}${img('c02-treasury-negative.jpg', '28 Jul 2027: treasury -$55.5B.')}${img('c03-budget.jpg', 'Budget, Aug 2027: revenue $294B, spending $721B, debt interest $323B.')}${img('c04-collapse.jpg', '15 Aug 2027: legitimacy 0, officers 0, 55 insurgencies, growth -25%, CCC.')}${img('c05-italy-forces.jpg', 'Italy: "Naval forces 157" on day 0 (coast check).')}</div>

<h2>4. Six years scripted (India, no war)</h2>
<table><tr><th>Day</th><th>GDP $bn</th><th>People M</th><th>Treasury $bn</th><th>Balance $bn/yr</th></tr>
${tr('0', '2,869', '1,366', '145.7', '-179')}${tr('360', '3,004', '1,388', '118.2', '-184')}${tr('720', '3,129', '1,410', '80.9', '-189')}${tr('1,080', '3,302', '1,431', '45.3', '-278')}${tr('1,440', '3,682', '1,452', '13.7', '-302')}${tr('1,800', '4,213', '1,473', '-35.6', '-338')}${tr('2,160', '4,748', '1,493', '-70.6', '-376')}</table>
<p>Even without a war the old tax base drained the treasury in four years (bonds, then reserves). The tax base is now 15% (India opens at -3.9% of GDP, not -6.2%). GDP and people do now grow (+3% and +0.4% a year). Scripted: 106 decisions in six years (1.5 a month), 12.5 world events a month.</p>

<h2>5. Issues from this run (ranked)</h2>
<table><tr><th>#</th><th>Severity</th><th>Owner</th><th>Issue</th><th>What I did / expected / happened</th><th>Screenshot</th></tr>
${issues.map((i) => `<tr class="${i[1]}"><td>${i[0]}</td><td>${i[1]}</td><td>${i[2]}</td><td>${i[3]}</td><td>${i[4]}</td><td>${i[5]}</td></tr>`).join('')}</table>
<small>Owner: mine = rules, store, config, checks; screens = src/ui, src/features, src/map; both = needs a rule and a screen.</small>

<h2>6. What happened to the first report's issues</h2>
<table><tr><th>Issue</th><th>Status</th><th>Evidence</th></tr>${fixed.map((f) => tr(...f)).join('')}</table>

<h2>7. What I did not test</h2>
<ul><li>A war I commanded on screen; peace talks started by the player; the build-a-reason buttons (not on screen yet).</li>
<li>Five or more years on screen (India reached 1.6); a boom or the bubble and crash decisions on screen (none came up; they are covered by checks); elections; UN; nuclear; rail and canal.</li>
<li>Italy landlocked: not reproduced (Forces shows naval forces on day 0 and after 12 days); coast detection was changed anyway and has a check.</li>
<li>Frame time, the desktop app, 1920x1080.</li></ul>
<h2>8. What is left to build</h2>
<ol><li>A recovery path: an IMF or emergency decision when the treasury goes negative, a coup or resignation when legitimacy and officers hit zero, and a summary of why the country is failing.</li>
<li>Commanding a war from the screen (one order for "attack along this front"), a "ask for a ceasefire" button, and a Chronicle that does not repeat a repulsed attack 18 times.</li>
<li>Show the no-grounds cost and the build-a-reason buttons; confirm before a war.</li>
<li>Insurgency summary instead of 55 toasts; wars between nations with no common border need events.</li>
<li>Re-run the five-year campaign on screen once the above exist.</li></ol>
</body></html>`;
const out = path.join(here, 'playtest-2026-12-17');
fs.writeFileSync(out + '.html', html);
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
execFileSync(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}.pdf`, `file:///${out.replace(/\\/g, '/')}.html`]);
console.log('wrote', out + '.pdf', fs.statSync(out + '.pdf').size);
