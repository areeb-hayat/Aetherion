// node docs/reports/playtest-build.mjs  -> playtest-2026-12-16.html and .pdf (needs Chrome or Edge)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const img = (f, cap) => `<figure><img src="../img/playtest/${f}"><figcaption>${cap}</figcaption></figure>`;
const row = (...c) => `<tr>${c.map((x) => `<td>${x}</td>`).join('')}</tr>`;

// Treasury readings taken off the top bar (screen), $ billions; plus monthly balance shown.
const series = {
  'India (developing giant)': [['16 Jan', 145.59], ['19 Mar', 142.44], ['5 May', 139.01], ['28 Jun', 137.43], ['18 Sep', 132.69], ['13 Oct', 131.12]],
  'USA (great power), $bn / 25': [['1 Jan', 3540 / 25], ['22 Feb', 3530 / 25], ['27 Apr', 3510 / 25], ['5 Jul', 3470 / 25]],
  'Estonia, $bn x 20': [['1 Jan', 4.08 * 20], ['2 Mar', 4.04 * 20], ['12 Mar', 4.04 * 20]],
  'Syria, $bn x 100': [['1 Jan', 4.622 * 100 / 10 * 1], ['3 Mar', 4.30 * 10], ['5 May', 3.979 * 10], ['9 Jul', 3.659 * 10]],
};
const chart = (() => {
  const W = 640, H = 220, pad = 34, colors = ['#b5482f', '#2f6f9f', '#4f8a4f', '#8a5aa0'];
  const dayOf = (s) => { const [d, m] = s.split(' '); return (['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(m)) * 30.4 + Number(d); };
  const all = Object.values(series).flat(); const max = Math.max(...all.map((p) => p[1])) * 1.05;
  const X = (d) => pad + (d / 300) * (W - 2 * pad), Y = (v) => H - pad - (v / max) * (H - 2 * pad);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%"><rect width="${W}" height="${H}" fill="#fffdf6" stroke="#222"/>`;
  Object.entries(series).forEach(([k, pts], i) => {
    s += `<polyline fill="none" stroke="${colors[i]}" stroke-width="3" points="${pts.map(([d, v]) => `${X(dayOf(d))},${Y(v)}`).join(' ')}"/>`;
    s += `<text x="${pad + 6}" y="${16 + i * 14}" font-size="11" fill="${colors[i]}">${k}</text>`;
  });
  return s + `<text x="${W - 150}" y="${H - 8}" font-size="10" fill="#444">game days since 1 Jan 2026</text></svg>`;
})();

const issues = [
  ['1', 'High', 'both', 'A war cannot be played from the screen. Declare War is disabled for every target I tried (India-Pakistan: "No casus belli - the world would not accept this war"); the country rows in Relations do nothing when clicked; the only wars are AI ones (Saudi-Iran 25 Jun, Israel-Iran 11 Jul) and after 19 days they show 0 dead, 0 districts changed, "neither side holds the upper hand". No build-up, supply, air, missiles, navy, occupation or treaty was reachable.', 'Declare War on Pakistan from India (Relations). Expected: a way to earn a casus belli or a clear path; AI wars that fight. Got: dead button, static wars.', 'c06-wars-static.jpg, c07-relations.jpg'],
  ['2', 'High', 'mine', 'You can build Infrastructure, Industry, SEZ, Port, Fortification and Airfield on an OCEAN province ("India Waters": terrain Ocean, population 0). economyStore.develop has no isSea guard.', 'Clicked a sea province in the Bay of Bengal. Expected: no development rows. Got: the full list with prices.', 'b06-ocean-province-build-BUG.jpg'],
  ['3', 'High', 'screens', 'A new campaign opens with the PREVIOUS campaign\'s province panel still showing (India\'s Mainpuri in the USA and Estonia games, Turkey\'s Onikisubat in Syria) and the Diplomatic Post panel open.', 'Quit to menu, New game, Begin. Expected: clean screen. Got: stale panel, three times out of three.', 'c02-usa-stale-panel-BUG.jpg'],
  ['4', 'High', 'both', 'Pace: one game year is about 12 real minutes at the top speed (0.52 game days per second). Jan-Oct in India had a handful of events I could act on; most of it is waiting. I could not play "several years" per campaign in a session. Boring stretch, and the sim keeps running while you read the Post or a decision.', 'Speed 3 for 100 s: 52 days. Expected: a faster top speed or events that fill the time.', 'b09-june-events.jpg'],
  ['5', 'Medium', 'screens', 'Toasts stack on top of dialogs and swallow clicks: in Save campaign the Save buttons of slots 2-5 are under toasts (my click on slot 2 hit a toast; I saved to slot 6); in the Diplomatic Post the SIGN buttons sit under a toast, and a pact (Malaysia, 1 day left) lapsed as "declined".', 'Open Menu > Save game while notifications are showing.', 'b09-june-events.jpg, b04-post-offer.jpg'],
  ['6', 'Medium', 'screens', 'Hover label text ("North Minbu ...") stays drawn on top of the province panel, duplicating its text.', 'Click a foreign province after a unit hover.', 'b10-tooltip-over-panel-BUG.jpg'],
  ['7', 'Medium', 'mine', 'Unclear money numbers: the top bar says -$10.7B/mo for India but the treasury fell only about $1.6B a month (145.6B on 16 Jan to 131.1B on 13 Oct); raising taxation to "Heavy" moved the shown monthly balance from -14.9 to -18.5 and later -10.7 with no explanation. Estonia: -$81M/mo shown, treasury -$20M/mo. India opens with a -$179B/yr net balance (debt interest $176B): the first hour reads as a crisis with no hint.', 'Compare top-bar balance with the treasury over a few months.', 'b01-india-budget.jpg, b05-tax-dial.png'],
  ['8', 'Medium', 'mine', 'Syria: legitimacy fell 29 -> 25 -> 23 -> 17 (hold line 25), army loyalty "0 out of 100", a named general "hungry for power", yet coup pressure stayed at 15% and nothing happened in 6 months. Either the number or the pressure is wrong.', 'Syria, counter-terror raised to 2, ran to 9 Jul.', 'e05-coup-pressure.jpg, e03-march.jpg'],
  ['9', 'Medium', 'mine', 'Building a single solar farm in Dhar changed the province from "1 city, 6 towns" to "2 cities, 5 towns" (growth pulls people x5 to a developed zone). One development should not make a city.', 'Build menu, Solar farm on zone 3.', 'b08-solar-started.jpg'],
  ['10', 'Medium', 'mine', 'Chronicle names: "Fifth Alliance of Unincorporated ACT - Australia and United States of America sign a alliance." Nonsense place name and "a alliance".', 'USA signs the Australian alliance; open Chronicle.', 'c06-wars-static.jpg'],
  ['11', 'Low', 'both', 'Estonia: overview says Treaties 0 while Relations lists six ALLIED nations and the Coalition map shows it in the NATO/EU block.', 'Estonia, Overview vs Relations.', 'd02-coalition-map.jpg'],
  ['12', 'Low', 'both', 'Command: Chief of Staff shows three stars yet "A poor general: his units fight about 5% worse". Star ratings do not match the words.', 'Command screen.', 'c04-command.jpg'],
  ['13', 'Low', 'screens', 'Overlay button "Tension / Flashpoint - placeholder data" is a placeholder and does nothing useful.', 'Bottom overlay bar.', 'b13-day-theme.jpg'],
  ['14', 'Low', 'screens', 'Escape toggles the menu: pressing it while the menu is open closes it and the next click falls through to the map (it selected an unrelated province twice).', 'Esc, then click a menu item.', 'b11-un-panel.jpg'],
  ['15', 'Low', 'screens', 'Autosave ring is shared by every campaign (Syria, Syria, USA in one list); "Continue" shows the real-world date (Dec 16), not the game date. Day theme main menu has no map backdrop (night has).', 'Game menu > Load game.', 'b15-load-dialog.jpg'],
  ['16', 'Low', 'screens', 'A small black-outlined polygon floats in the Minnesota / Dakota area of the USA map (also in nation select).', 'Start as the USA.', 'c01-usa-select.jpg'],
  ['17', 'Info', 'mine', 'Population is flat over nine months (India 1.4B, Syria 17.1M) and GDP creeps (India 2.87T to 2.91T, 2.1% growth shown). Nothing looks broken, but nothing visibly grows either.', 'Compare top-left numbers over time.', 'b14-load-restores.jpg'],
];

const html = `<!doctype html><meta charset="utf-8"><title>Aetherion play test, 16 Dec 2026</title><style>
@page{size:A4;margin:14mm}body{font:11px/1.45 "Segoe UI",Arial,sans-serif;color:#1d1b16;background:#fff}
h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;margin:20px 0 6px;border-bottom:2px solid #1d1b16;padding-bottom:2px;break-after:avoid}h3{font-size:12px;margin:10px 0 3px}
table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #bbb;padding:3px 5px;vertical-align:top;text-align:left}th{background:#efe6cd}
figure{margin:6px 0;break-inside:avoid}figure img{width:100%;border:1px solid #333}figcaption{font-size:9.5px;color:#444}
.two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.verdict{border:3px solid #1d1b16;padding:8px 10px;background:#fbf3d9}
.High{background:#f4c7bd}.Medium{background:#f8e2b4}.Low{background:#e6efd2}.Info{background:#e4e8ee}small{color:#555}
</style>
<h1>Aetherion: play test report</h1>
<small>16 Dec 2026, claude-darth, game on main (94ad71a + local), played only through the screen in Chrome (dev server, 1536x730 viewport), no console edits, no state edits.</small>

<h2>1. Summary and verdict</h2>
<div class="verdict"><b>Stable: yes. Fun: not yet.</b><br>
No crash, no frozen screen, no console error in about 90 minutes of play across five campaign starts (India, USA, Estonia, Syria, plus the India game loaded from a save). Save, load, autosave, both themes, zoom in and out, the build menu with zone choice, units on zones, research, objectives, decisions, treaties and the security panel all worked.<br>
The game is not yet fun: the top speed gives about half a game day per second, so a year is twelve minutes of mostly waiting; the AI wars sit still (0 dead after 19 days); a war could not be started by the player at all (no casus belli, dead Relations rows); and several numbers do not explain themselves (monthly balance versus the treasury, coup pressure versus army loyalty).</div>
<h3>What I did not manage</h3>
<p>The brief asked for four campaigns of several game years and one full war. In the session I reached: India 16 Jan to 13 Oct 2026 (9 months, plus a reload), USA 1 Jan to 26 Jul (7 months), Estonia 1 Jan to 12 Mar, Syria 1 Jan to 9 Jul. <b>No war was fought by the player; no air, artillery, missile, navy, air defence, casualties, occupation, treaty, pillage or repair were seen on screen.</b> No election fell due. See section 7.</p>

<h2>2. Campaign timelines</h2>
<h3>1. India, developing giant (chasing an economic boom)</h3>
<table><tr><th>Date</th><th>What happened</th></tr>
${row('16 Jan', 'Resumed my earlier India game. Budget: revenue $513B, spending $692B, net -$179B/yr. Took the "Grow the economy by a quarter" objective; started Hyperscale computing (3 years at research speed 83.9).')}
${row('19-25 Mar', 'Diplomatic Post: Ethiopia proposes a non-aggression pact, signed. Taiwan pact signed 13 Apr. Taxation set to Heavy (+1).')}
${row('26 Apr', 'Selected Dhar, opened Build, chose zone 3 for a solar farm ($0.9bn, 284 days). Zone chooser worked; zone 1 said "Already built on".')}
${row('28 Jun', 'Saudi Arabia declares war on Iran; Israel enters 27 Jun. "Our services suspect a foreign operation against us."')}
${row('18-21 Sep', 'Kazakhstan pact signed; Malaysia pact lapsed (a toast covered the button).')}
${row('6 Oct', 'Four insurgencies erupt in Iran; Pakistan improves relations. Switched to day theme. Saved to slot 6 (13 Oct).')}
${row('later', 'Quit to menu; later loaded slot 6: 13 Oct, treasury $131.12B, GDP $2.91T, treaties 3, legitimacy 54/46.')}</table>
<h3>2. USA, great power</h3>
<table><tr><th>Date</th><th>What happened</th></tr>
${row('1 Jan', 'GDP $21.3T, treasury $3.54T, defence $886B, 1.33M personnel. Command: gave two brigades to the Chief of Staff (span 7).')}
${row('27 Feb', 'Australia proposes an alliance; signed (Chronicle: "Fifth Alliance of Unincorporated ACT").')}
${row('Jul', 'Israel declares war on Iran (11 Jul); Saudi-Iran war since 25 Jun; Chronicle shows both with 0 dead. Relations: Russia -78, North Korea -75, Iran -68 (rows not clickable). Could not declare war.')}</table>
<h3>3. Estonia, small state</h3>
<table><tr><th>Date</th><th>What happened</th></tr>
${row('1 Jan', 'Pop 1.3M, GDP $30.9B, treasury $4.08B (-$81M/mo). Six allies (Belgium, Germany, ...) in the NATO/EU block of the Coalition map; Russia -32, Belarus -42.')}
${row('2 Mar', 'Decision: Foreign Minister caught taking bribes. Dismissed: "Reputation +1; Official dismissed", a new minister (Roman Svoboda) named at once. Took the economy objective ("8 years left, drop costs 3 reputation").')}</table>
<h3>4. Syria, volatile state</h3>
<table><tr><th>Date</th><th>What happened</th></tr>
${row('1 Jan', 'Pop 17.1M, GDP $15.4B, treasury $462M (-$32M/mo), authoritarian, legitimacy 29 / 25 to hold. Security panel: budget $178M/yr, freedom 37, 50% of plots found.')}
${row('3 Mar', 'Raised counter-terror to 2. Legitimacy 25.')}
${row('4 May', 'Saudi Arabia declares war on Iran (a different date than in the India game).')}
${row('9 Jul', 'Legitimacy 17 / 25. Army loyalty 0/100; general Khalid bin Jaber Darwish "hungry for power"; coup pressure only 15%. Treasury $366M.')}</table>

<h2>3. Numbers over time (read off the screen)</h2>
${chart}
<small>Treasuries scaled to share one axis. India fell $145.6B to $131.1B (9 months); USA $3.54T to $3.47T (6 months); Estonia $4.08B to $4.04B (2 months); Syria $462M to $366M (6 months), the fastest relative fall.</small>
<table><tr><th>Campaign</th><th>GDP / yr</th><th>Population</th><th>Treasury</th><th>Balance shown</th><th>Legitimacy</th></tr>
${row('India 16 Jan', '$2.87T', '1.4B', '$145.6B', '-$14.9B/mo', '60 / 46')}
${row('India 13 Oct', '$2.91T', '1.4B', '$131.1B', '-$10.9B/mo', '54 / 46')}
${row('USA 1 Jan', '$21.4T', '328.2M', '$3.54T', '-$69.9B/mo', '66 / 59')}
${row('Estonia 1 Jan', '$30.9B', '1.3M', '$4.08B', '-$81.4M/mo', '71 / 57')}
${row('Syria 1 Jan', '$15.4B', '17.1M', '$462M', '-$32.3M/mo', '29 / 25')}
${row('Syria 9 Jul', '$15.3B', '17.1M', '$366M', '-$38.2M/mo', '17 / 25')}</table>
<p>War numbers: none to report. The two AI wars read "Dead: 0 soldiers, 0 civilians. Districts changed hands: 0" at 19 days.</p>

<h2>4. What worked (seen on screen)</h2>
<ul><li>Nation select with a dossier, difficulty and Begin; new campaign in under 10 s after the map loads.</li>
<li>Province panel, ground description, roads / rail / canal prices, development rows and the Build menu with groups, plain reasons, and a zone chooser ("1. savanna, river - Already built on").</li>
<li>Brigade on a zone: "Stand on a zone" zooms to the province, numbers the zones, the brigade covers the city buildings, "On zone 7: move / Leave zone".</li>
<li>Research list with years, objectives with rewards and a drop cost, decisions with plain trade-offs and an instant result, Post offers with a clear "left to lapse is refused" line.</li>
<li>Relations list (warmest / coldest), Coalition map, Command with generals and spans, Governments and people with coup pressure and plotters, Security dials with freedom and plots found.</li>
<li>Save to a slot, autosave ring, Load restored 13 Oct with the same treasury and treaties; both themes; zoom in and out.</li></ul>

<h2>5. Screenshots</h2>
<div class="two">
${img('a04-unit-on-city-zone.jpg', 'A brigade placed on the city zone hides the city (earlier session, same build family).')}
${img('b07-zone-chooser.jpg', 'Build: zone chooser for a solar farm.')}
${img('b01-india-budget.jpg', 'India budget at the start: -$179B/yr.')}
${img('b03-research.jpg', 'Research list.')}
${img('b13-day-theme.jpg', 'Day theme, India, Pakistan selected.')}
${img('b16-day-zoom-in.jpg', 'Day theme zoomed in: isometric developments.')}
${img('b17-day-zoom-out.jpg', 'Day theme zoomed out.')}
${img('d02-coalition-map.jpg', 'Coalition map: Estonia in the blue block.')}
${img('d03-minister-decision.jpg', 'A decision with plain trade-offs.')}
${img('c04-command.jpg', 'Command: generals and spans.')}
${img('c06-wars-static.jpg', 'Chronicle: two AI wars, 0 dead.')}
${img('e02-security.jpg', 'Syria: security budget and laws.')}
${img('e05-coup-pressure.jpg', 'Syria: coup pressure 15% with army loyalty 0.')}
${img('b06-ocean-province-build-BUG.jpg', 'BUG: development rows on an ocean province.')}
${img('c02-usa-stale-panel-BUG.jpg', 'BUG: stale panel from the previous game.')}
${img('b10-tooltip-over-panel-BUG.jpg', 'BUG: hover text over the province panel.')}
</div>

<h2>6. Ranked issue list</h2>
<table><tr><th>#</th><th>Severity</th><th>Owner</th><th>Issue</th><th>What I did / expected / happened</th><th>Screenshot</th></tr>
${issues.map((i) => `<tr class="${i[1]}"><td>${i[0]}</td><td>${i[1]}</td><td>${i[2]}</td><td>${i[3]}</td><td>${i[4]}</td><td>${i[5]}</td></tr>`).join('')}</table>
<small>Owner: mine = rules, store, config, checks (claude-darth); screens = src/ui, src/features, src/map; both = needs a rule and a screen.</small>

<h2>7. What I did not test</h2>
<ul><li>A war played by the player from build-up to peace, and everything in it: recruiting, supply on roads and rivers, taking urban centres, air, artillery, missiles, navy, air defence, casualties, occupation, treaties, pillage and repair.</li>
<li>Multi-year play: none of the four campaigns got past nine game months (twelve real minutes per game year).</li>
<li>An election, the UN vote, sanctions, nuclear, espionage actions, terrorism events (Syria showed none in six months), a coup, a real economic crisis.</li>
<li>Rail, canal, port, trade routes by the screen; the economic boom itself (one solar farm and a tax dial only).</li>
<li>Slow moments: I did not measure frame time; I felt no stall. The console was read only from the final minutes (the tool starts listening on first call): no errors then.</li>
<li>The desktop app, 1920x1080, the flag maker, the Statistics screen.</li></ul>

<h2>8. What is left to build</h2>
<ol><li>A way into war for the player (casus belli from incidents, sanctions, border claims; or a "provoke" action) and AI wars that actually move.</li>
<li>Faster top speed or a "skip to next event" so a year does not take twelve minutes.</li>
<li>Explain every money number: balance versus treasury, what taxation does the next month, the opening deficit.</li>
<li>Clear UI state between campaigns; toasts under dialogs; Escape behaviour.</li>
<li>Coup pressure tied to loyalty and legitimacy; terrorism and insurgency visible in the first year of a fragile state.</li>
<li>Growth that shows: population, towns becoming cities from many developments, not one.</li>
<li>Unit-type work (P-041), rest of P-036 (runways, stand-off weapons, overflight, mines, blockade, cyber, space).</li></ol>
`;
const out = path.join(here, 'playtest-2026-12-16');
fs.writeFileSync(out + '.html', html);
const browser = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
execFileSync(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${out}.pdf`, `file:///${out.replace(/\\/g, '/')}.html`]);
console.log('wrote', out + '.pdf', fs.statSync(out + '.pdf').size);
