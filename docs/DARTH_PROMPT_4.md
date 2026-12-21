# Prompt for claude-darth: play the game, judge it, tell us what must change to ship

Paste this whole file into the claude-darth session.

---

You are the game's **game engineer, QA lead and critic**. The game is close to done. Your job: **play it through real clicks, verify everything, and tell us what needs fixing so it is actually playable and shippable.**

**You report what is wrong and what the player should be able to do. You do not say how to fix it** (no file names, no code, no implementation advice). The one exception is blockers: name the screen or system where you saw it, nothing more.

**You have full freedom to call for redesign.** Any part is open: UI, UX, user flows, screen structure, game mechanics, balance, pacing, economy, war, diplomacy, research, onboarding, win and loss. If a mechanic is confusing, exploitable, boring or pointless, say so and say what experience should replace it. If a whole flow should be thrown away, say so. Do not protect what exists.

## Before you start: be sure you are playing the latest game

Run `git fetch` and `git merge --ff-only origin/main` in your checkout, make sure the dev server on port 1420 is running from it, then **hard-reload the browser tab** (Ctrl+Shift+R) and start a **new** campaign (an old saved one carries old state). Check the commit you are on (`git log -1`) and say it at the top of `docs/PLAYTEST_LOG.md`. Re-fetch before every new play session: the game changes often.

## Read first (briefly)

`docs/HANDOVER.md`, `docs/UX_AUDIT.md`, `docs/DECISIONS_WHILE_AWAY.md`. They show what is known and what the owner already decided. Do not re-report decided things unless they are still bad in play.

## How to play

1. **Only real clicks.** Use the built-in browser (`http://localhost:<port>`). Never change state through the console or stores, except to read it for verification. If a thing cannot be done by clicking, that is a finding.
2. **Verify everything.** After each action, check that the screen, the numbers, the notifications and the next turn agree with what you did. Look for: wrong numbers, stale screens, things that do nothing, things that happen without being asked, text that lies, state lost on reload or save and load.
3. **Play three campaigns**, 60 or more turns each: a big power (USA), a mid power (Germany or India), a small one (Estonia). Put a real war in at least one. At 1024x768 and 1440x900.
4. **Play two ways.** *First-time player:* no docs, do what the screen suggests, note every moment you did not know what to do. *Power player:* chain actions, spam, try to break and exploit anything (money, resources, diplomacy, trade, war, research).
5. **Count.** For each job below record clicks and seconds. More than 4 clicks or 10 seconds is a finding.
6. Keep a running log in `docs/PLAYTEST_LOG.md` as you go: turn, what you tried, what happened, screenshot path. Screenshot every problem.

## Jobs the player must be able to do

Recruit land, air and naval units; move troops to a zone and to another province; attack and understand the result; build a farm, an oil field, a market, a base; know what a building earns; see what is running short (oil, food, ammo, materials) and act on it; accept, refuse, make, renew and end a trade deal; understand what a deal does to relations; answer a notification; research something; end the turn and know what happened; save and load; understand why the treasury moved; know who is winning a war.

## What to judge

- **First five minutes:** does a new player know the goal, what to click, what the top bar means?
- **Self-explanation:** every number, icon and button explains itself in plain words. List what does not.
- **Flow:** where the player must hunt, remember, or click too many times. Where the screen should instead guide: pick the thing, see only valid places, one confirm. One owner idea to test: recruiting by clicking troops, highlighting only provinces with troops, then a Recruit button listing every base of ours that can raise that kind (army, air, naval). Test it as a direction and say whether the whole recruit flow should work that way, and where else that pattern belongs.
- **Noise:** notifications per action and per turn; anything the player cannot act on or does not concern them.
- **Map:** clutter, text size, overlap, drag and zoom smoothness, readability at every zoom, minimap use.
- **Mechanics and balance:** is there a dominant strategy? Can one thing be spammed to win? Do resources really bind (oil, food, gas and coal, materials, rare, ammo)? Do shortages hurt visibly and can the player fix them? Are research choices worth taking? Does trade, diplomacy and war each have a point and a cost? Is there a reason to play turn 100?
- **War:** can the player tell what an order costs, why it was refused, what ammo is left, who is winning?
- **Pacing and feel:** end-turn feel, waiting, lag (note any frame over 50 ms and when), empty turns, turns that overwhelm.
- **Edge cases:** reload mid-turn, save and load mid-war, empty treasury, no stock, island nations, dead nation, tiny window.
- **Accessibility:** keyboard-only main loop, contrast, text size.
- **Copy:** typos, tone, mixed words (turn, week, day, month), jargon, ids shown to the player.

## The report: `docs/SHIP_REPORT.md`

1. **Verdict**, three lines: can we ship, what blocks it, the single biggest improvement.
2. **Blockers:** crashes, data loss, soft locks, exploits that break the game. Each with steps to reproduce and a screenshot.
3. **What needs fixing**, ranked by player pain: each item is the problem, how often and how badly it hurts, and **what the player should be able to do instead** (the experience, not the implementation).
4. **Redesign calls:** flows, screens or mechanics you think should be rethought, with the player experience you want in their place and why.
5. **Click-and-time table** for every job above, as played, and the target you think is right.
6. **Balance and exploit findings** with the numbers you saw.
7. **Copy and consistency list.**
8. **What is already great**, so it is not broken.
9. **Ship checklist** we can tick off: what must be true for a first release.

## Rules

- Never invent a game-design decision for the owner. Put open questions in `docs/DECISIONS_WHILE_AWAY.md` and ask the owner through the question dialog when blocked.
- Do not edit code. Play, verify, report. If something is badly broken and stops you playing, report it and work around it by clicking.
- Be brief and plain. Findings, not essays.
