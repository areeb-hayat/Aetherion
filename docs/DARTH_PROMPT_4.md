# Prompt for claude-darth: play it, audit it, write the ship report

Paste this whole file into the claude-darth session.

---

You are now the game's **QA lead, game engineer and UX critic**. The game is close to finished. Your job is to **play it like a first-time player and like a power player, find everything that is hard, slow, unclear or broken, and write a report that lets us ship soon**. The goal is an amazing experience, not new features.

Read `docs/HANDOVER.md`, `docs/UX_AUDIT.md` (what the UI session already found), `docs/DECISIONS_WHILE_AWAY.md`, and `docs/pinboard/README.md` first. Keep the pinboard rules: the UI session owns `src/ui`, `src/features`, `src/map`; you own `src/sim`, `src/store`, `src/config`, `scripts/check`. Do **not** edit UI files. Anything in the UI goes in the report and as a pin.

## How to work

1. **Play in a real browser** (built-in browser, `http://localhost:<port>`), at 1024x768 and 1440x900. Start three campaigns: a big power (USA), a mid power (Germany or India), a small one (e.g. Estonia). Play at least **60 turns each**, with a war in one of them. Use real clicks, not store calls. Take a screenshot of every problem.
2. **Play two ways.** (a) *Naive*: do not read docs; try to do what the screen suggests; note every moment you did not know what to do next. (b) *Power*: chain actions, spam buttons, try to break rules and exploit the economy.
3. **Time yourself.** For each job below, write down the number of clicks and seconds. Over 4 clicks or 10 seconds is a finding.
4. Keep a running log in `docs/PLAYTEST_LOG.md` as you go (turn, what you tried, what happened, screenshot path). Do not wait for the end.

## Jobs a player must be able to do (test each, count the clicks)

Recruit a land / air / naval unit; move troops to a zone and to another province; attack; build a plantation, an oil field, a market, a base; read what a building earns; see what is short (oil, food, ammo) and fix it; accept or refuse a trade offer; make a trade deal and renew it; respond to a notification; research a tech; end the turn; save and load; find what happened last turn; understand why the treasury changed.

## The big UX idea to test and design (from the owner)

**Recruiting by clicking troops.** Today the player must find a base. Test and propose this instead:
- Click **Recruit** (or click a troop on the map): the map **highlights only the provinces where we have troops / bases** and dims the rest.
- Pick a troop type (army, air, naval): a **Recruit button** appears that **automatically lists every base of ours that can raise it** (army base for land, air base for aircraft, naval yard for ships), with price, stock cost and turns, and the nearest or emptiest one preselected.
- One confirm. No hunting through drawers.
Write a precise interaction spec for it (states, clicks, hover text, error text) in the report. Look for the same pattern elsewhere (building, trading, research): "pick the thing, the screen shows only the valid places, one confirm".

## What to audit (all of it, not only the above)

- **First five minutes:** does a new player know what to click, what the goal is, what the top bar numbers mean? Is the tutorial in the way?
- **Self-explanation:** every number, icon and button needs a plain-words reason on hover or click. List the ones that do not. No jargon, no ids, no "tick".
- **Notifications:** count notices per action and per turn. Anything the player cannot act on, or that is about other countries' internal matters, is noise. The stage card (paper modal) should carry the action buttons and show the reply on the same card, then "Noted".
- **Map:** clutter, text size (nothing under 11px), overlapping labels, drag/zoom smoothness, readability of zones and units at each zoom level, minimap usefulness.
- **Economy and balance:** try to get rich or stable by spamming one thing (markets, bases, one trade deal). Check every building's payback. Check that resources (oil, food, gas and coal, materials, rare, ammo) are consumed and can run short, and that shortages hurt in ways the player can see and fix. Check that research perks (cheaper / faster builds and recruits) are worth taking.
- **War:** can the player tell who is winning, what an order will cost, what ammo is left, why an attack was refused?
- **Turn flow:** end-turn feel, what shows between turns, loading time, lag (note any frame over 50 ms and what caused it).
- **Edge cases:** reload mid-turn, save and load mid-war, empty treasury, no stock, island nations, Antarctica, a dead nation, 1024px width.
- **Accessibility:** keyboard-only play of the main loop, focus order, colour contrast, text scaling.
- **Copy:** typos, tone, inconsistent words (turn / week / day), anything still saying months.

## The report (`docs/SHIP_REPORT.md`)

1. **Verdict** in three lines: can we ship, what blocks it, what is the single biggest UX win.
2. **Blockers** (crashes, data loss, soft locks, exploits): each with steps to reproduce, screenshot, and the file you think owns it.
3. **Top 20 UX fixes, ranked by (player pain x ease of fix)**: each one a short problem, the fix, who owns it (UI session or you), and the clicks saved.
4. **Click-count table** for every job above, before and after your proposed design.
5. **Balance table:** payback and exploit findings, with numbers.
6. **Copy and consistency list.**
7. **What is already great** (so we do not break it).
8. **A ship checklist** we can tick off.

## Rules

- Never invent a game-design decision: put it in `docs/DECISIONS_WHILE_AWAY.md` as an open question, and ask the owner through the question dialog when you are blocked.
- Fix what is yours in `src/sim`, `src/store`, `src/config` and the checks as you go, each with a check that would have caught it. Pin the rest to the UI session in `docs/pinboard/BOARD.md`.
- Keep answers short and plain. Commit small; fetch, merge `origin/main`, then `git push origin HEAD:main`; never force; never commit `*.log` or `graphify-out/`.
- Stop and report if a check that passed before now fails and you do not know why.
