/**
 * ============================================================================
 *  AETHERION — THE BRIEFING  (the world tells you what is happening)
 * ============================================================================
 *  The event log reports CHANGE, one line at a time, as it happens. It is
 *  faithful and it is useless for the question a player actually has, which is
 *  "how are things?" — six years into a campaign you could have read four
 *  hundred dispatches and still not know whether your economy was healthy,
 *  which of the world's wars mattered, or that a neighbour had quietly turned
 *  against you.
 *
 *  The briefing reports STATE, on a fixed cadence. It reads the same stores the
 *  HUD reads and composes a standing report over them:
 *
 *      YOUR NATION   what your economy and your books are actually doing
 *      YOUR WARS     where each front stands and what it is costing
 *      AT HOME       unrest, insurgency, occupied ground
 *      THE WORLD     the wars that matter, who has taken territory, who has
 *                    changed their mind about you
 *
 *  ONE RULE, and it is the whole design: A BRIEFING NEVER PADS. Every line is
 *  a crossing or a magnitude that earned its place against a threshold in
 *  `config/briefing.ts`. A quiet month files three lines. A report that always
 *  runs to twelve teaches people to stop reading it — and then nothing the
 *  simulation knows reaches anyone, which is the state this module exists to
 *  end.
 *
 *  Pure: takes the world as it is and returns the report. Delivery is
 *  `briefingStore`'s; the cadence is the scheduler's.
 */
import { useWwpiStore } from '@/store/wwpiStore';
import { turnWord } from '@/lib/turnText';
import { useOrgStore } from '@/store/orgStore';
import { KIND_LABEL } from '@/config/orgs';
import { BRIEFING } from '@/config/briefing';
import { WAR_RULES } from '@/config/war';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { getNationStat } from '@/features/menu/nationStats';
import { isInsurgencyLevel } from '@/sim/unrest';
import { gameDate, money } from '@/lib/format';
import { useRegimeStore } from '@/store/regimeStore';
import { legitimacyOf, coupPressure, plotting } from '@/sim/regime';
import { popsFor } from '@/sim/popsView';
import { angriest, strikeLoss } from '@/sim/pops';
import { POPS, POP_LABEL } from '@/config/pops';
import { YEAR_HOURS } from '@/config/economy';
import { REGIME } from '@/config/regime';
import { PEACE, TRACKS } from '@/config/peace';
import { tradeOf, tariffRevenue } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { pairKey } from '@/sim/diplomacy';
import type { Severity } from '@/types';

export type BriefingSection = 'NATION' | 'WARS' | 'HOME' | 'WORLD';

export interface BriefingLine {
  section: BriefingSection;
  /** The finding, in the plainest words that are still accurate. */
  text: string;
  severity: Severity;
}

export interface Briefing {
  /** gameHours it was filed. */
  at: number;
  /** The campaign date, formatted once here so the panel never re-derives it. */
  date: string;
  /** The single most important thing in it — what the toast says, and what a
   *  reader sees before deciding to open the rest. */
  headline: string;
  /** How loudly it arrives. The worst severity of any line in it. */
  severity: Severity;
  lines: BriefingLine[];
}

const RANK: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
const pct = (v: number, dp = 1) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(dp)}%`;

/** Compose the briefing for `player` as of `now` (gameHours).
 *
 *  `sinceOpinion` is the opinion map as it stood at the LAST briefing — the
 *  diplomatic section reports movement, and movement needs a previous reading.
 *  Absent (the first briefing of a campaign), that section simply stays quiet
 *  rather than inventing a baseline to compare against.
 *
 *  `lastFiled` is when the previous report went out, so the world section can
 *  report the governments that changed SINCE it rather than the same handful
 *  every month. */
export function composeBriefing(
  player: string,
  now: number,
  sinceOpinion?: Record<string, number>,
  lastFiled?: number,
): Briefing {
  const lines: BriefingLine[] = [];
  const add = (section: BriefingSection, severity: Severity, text: string) =>
    lines.push({ section, severity, text });

  const T = BRIEFING.thresholds;
  const eco = useEconomyStore.getState();
  const pol = usePoliticsStore.getState();
  const dip = useDiplomacyStore.getState();
  const world = useWorldStore.getState();
  const name = (id: string) => world.nations.get(id)?.name ?? id;

  /* -- your nation ------------------------------------------------------- */
  const ledger = eco.ledger;
  if (ledger) {
    // THE STATE OF THE NATION, every single month, whatever it is.
    //
    // This line was originally gated on the growth rate being interesting, and
    // measuring it caught what that costs: playing Germany through a decade of
    // ordinary prosperity, the briefing never once mentioned the German
    // economy. "Never pad" governs the world's noise; it must never suppress
    // the answer to the question the report exists to answer.
    const rate = eco.growth.rate;
    const drift = eco.financing?.treasuryDriftPerYear ?? 0;
    const treasury = useSimStore.getState().treasury;
    const trend =
      Math.abs(rate) < T.flatBand
        ? 'is flat'
        : rate < 0
          ? `is contracting at ${pct(rate)} a year`
          : `is growing at ${pct(rate)} a year`;
    add(
      'NATION',
      rate < -T.flatBand ? 'HIGH' : 'INFO',
      `The economy ${trend}, at ${money(ledger.gdp)}. The treasury stands at ${money(treasury)}, ${
        drift >= 0 ? 'rising' : 'falling'
      } by ${money(Math.abs(drift))} a year.`,
    );

    // WHO WE DEPEND ON (GDD Ch.11). Not the volume — the concentration. A
    // country that buys 60% of its supply from one capital has handed that
    // capital a lever, and a standing report that never mentioned it would be
    // leaving out the single most actionable fact about its own economy.
    const actor = player;
    const tp = tradeOf(actor, tradeView());
    if (tp.volume > 0) {
      const top = tp.partners[0];
      const dip3 = useDiplomacyStore.getState();
      const receipts = tp.partners.reduce((n, p) => n + tariffRevenue(dip3.tariffOn(actor, p.id), p.imports), 0);
      if (top && tp.concentration >= T.supplyConcentration) {
        add(
          'NATION',
          tp.concentration >= T.supplyConcentration * 1.6 ? 'HIGH' : 'MEDIUM',
          `${pct(tp.concentration, 0)} of everything we import comes from ${name(top.id)}. They could stop it.`,
        );
      }
      if (receipts > 0) {
        const wars = tp.partners.filter((p) => dip3.tariffOn(p.id, actor) > 0);
        add(
          'NATION',
          wars.length > 0 ? 'MEDIUM' : 'INFO',
          `Tariffs bring in ${money(receipts)} a year.${
            wars.length > 0
              ? ` ${wars.map((p) => name(p.id)).join(', ')} ${wars.length === 1 ? 'has' : 'have'} answered in kind, and both sides sell less.`
              : ''
          }`,
        );
      }
    }

    if (eco.growth.scar < 0.98) {
      add(
        'NATION',
        eco.growth.scar < 0.9 ? 'HIGH' : 'MEDIUM',
        `War and sanctions have cost the economy ${pct(eco.growth.scar - 1)} against the path it was on. Calm rebuilds it, slowly.`,
      );
    }

    // The books. A deficit is ordinary; a deficit with a countable end is not.
    //
    // The LIVE treasury, from the clock — `ledger.treasury` is the campaign's
    // OPENING reserves and never moves, so measuring the runway against it
    // reported the same "three months" every month for a decade while the
    // actual balance drained. The ledger is a statement of the nation; the
    // treasury is a balance, and a balance has to be read where it is kept.
    if (treasury <= 0) {
      // Worse than a countable runway, and the first version reported nothing
      // at all here: the "runs dry in N years" line was gated on there being
      // something left to run down, so the moment the reserves actually went
      // the briefing fell silent about the treasury entirely.
      add('NATION', 'CRITICAL', 'The treasury is empty. Everything now depends on what can be borrowed.');
    } else if (drift < 0) {
      const runway = treasury / -drift;
      if (runway <= T.runwayYears) {
        add(
          'NATION',
          runway <= 1 ? 'CRITICAL' : 'HIGH',
          `The treasury runs dry in about ${runway < 1 ? turnWord(runway * 360) : `${runway.toFixed(1)} years`} at the current deficit of ${money(-drift)} a year.`,
        );
      }
    }
    if (eco.financing && !eco.financing.access && eco.financing.needPerYear > 0) {
      add('NATION', 'CRITICAL', 'Bond markets are closed to us. The deficit is being met out of reserves.');
    }
  }

  /* -- your wars --------------------------------------------------------- */
  const myWars = Object.values(dip.wars).filter((w) => w.attacker === player || w.defender === player);
  for (const w of myWars) {
    const attacking = w.attacker === player;
    const foe = attacking ? w.defender : w.attacker;
    const ours = attacking ? w.front : -w.front;
    const mine = attacking ? w.attackerExhaustion : w.defenderExhaustion;
    const theirs = attacking ? w.defenderExhaustion : w.attackerExhaustion;
    const standing =
      ours > WAR_RULES.milestones.decisive
        ? 'within reach of a decision'
        : ours > WAR_RULES.milestones.breakthrough
          ? 'well over the border'
          : ours > 5
            ? 'making ground'
            : ours < -WAR_RULES.milestones.decisive
              ? 'close to collapse'
              : ours < -WAR_RULES.milestones.breakthrough
                ? 'pushed back into our own territory'
                : ours < -5
                  ? 'losing ground'
                  : 'stalled at the line';
    add(
      'WARS',
      ours < -WAR_RULES.milestones.breakthrough || mine >= WAR_RULES.breakingPoint ? 'CRITICAL' : 'HIGH',
      `The war with ${name(foe)} is ${standing} (front ${ours >= 0 ? '+' : ''}${Math.round(ours)}). It has cost us ${pct(mine, 0).replace('+', '')} of our patience against their ${pct(theirs, 0).replace('+', '')}.`,
    );
    if (mine >= WAR_RULES.wearyEnough && theirs >= WAR_RULES.wearyEnough) {
      add('WARS', 'HIGH', `Both countries have had enough of the war with ${name(foe)}. It can end at any time now.`);
    }
    // Who else is in it, from where the player is standing.
    const withUs = attacking ? w.attackerAllies : w.defenderAllies;
    const against = attacking ? w.defenderAllies : w.attackerAllies;
    if (withUs.length > 0) {
      add('WARS', 'INFO', `${withUs.map(name).join(', ')} ${withUs.length === 1 ? 'is' : 'are'} fighting alongside us.`);
    }
    if (against.length > 0) {
      add('WARS', 'HIGH', `${against.map(name).join(', ')} ${against.length === 1 ? 'has' : 'have'} joined against us.`);
    }
  }
  // WHERE THE TALKS STAND (GDD Ch.28). A war being negotiated is a different
  // war, and a report that described the front without saying a ceasefire was
  // holding would be describing the wrong thing.
  for (const w of myWars) {
    const talks = dip.peace[pairKey(w.attacker, w.defender)];
    const foe = w.attacker === player ? w.defender : w.attacker;
    if (!talks) {
      // The one thing worth saying about a war with no talks, and only once it
      // is old enough for that to be a choice rather than an observation.
      if ((now - w.since) / (360 * 24) > 1) {
        add(
          'WARS',
          'MEDIUM',
          `Nobody is talking to ${name(foe)}. A war that simply runs out settles nothing — the guns stop, both sides keep their claim, and either can begin again.`,
        );
      }
      continue;
    }
    if (talks.stage === 'CONTACT') {
      add('WARS', 'INFO', `An approach to ${name(foe)} is made and unanswered.`);
      continue;
    }
    const open = TRACKS.filter((t) => talks.gaps[t] > PEACE.framework.agreedAt);
    const holding = Math.round(talks.stability * 100);
    add(
      'WARS',
      talks.stability < 0.3 ? 'HIGH' : 'INFO',
      talks.stage === 'RATIFICATION'
        ? `The treaty with ${name(foe)} is agreed and goes to be ratified.`
        : `The ceasefire with ${name(foe)} is holding at ${holding}%${
            talks.mediator ? `, monitored by ${name(talks.mediator)}` : ' and unmonitored'
          }. ${
            open.length === 0
              ? 'Everything is agreed.'
              : `Still open: ${open.map((t) => t.toLowerCase()).join(', ')}.`
          }`,
    );
  }

  const fatigue = dip.warFatigue[player] ?? 0;
  if (myWars.length === 0 && fatigue > 0.15) {
    add(
      'HOME',
      'MEDIUM',
      `The country has not recovered from its last war — ${pct(fatigue, 0).replace('+', '')} weariness still feeds unrest everywhere.`,
    );
  }

  /* -- at home ----------------------------------------------------------- */
  // WHERE THE GOVERNMENT STANDS. Reported every month, whatever it is, for the
  // same reason the state of the economy is: it is one of the two questions
  // this report exists to answer, and a month in which it is fine is an answer.
  const reg = useRegimeStore.getState();
  const facts = reg.factsFor(player, now);
  const standing = legitimacyOf(facts);
  const plotSince = reg.plotVisible(player) ? reg.plots[player] : undefined;
  if (plotSince != null) {
    // The one thing in this report that is about the player's own survival, so
    // it is the one thing that is allowed to shout every month it is true.
    const daysLeft = Math.max(0, Math.round(REGIME.coup.plotDays - (now - plotSince) / 24));
    add(
      'HOME',
      'CRITICAL',
      `Senior officers are meeting without us. Loyalty stands at ${Math.round(
        Math.min(100, standing + facts.boughtLoyalty),
      )}; on present course the government has about ${daysLeft} days.`,
    );
  } else {
    const nextAt = reg.nextElection(player);
    const when =
      nextAt == null
        ? 'There is no election to face.'
        : `The next election is ${Math.max(0, (nextAt - now) / YEAR_HOURS).toFixed(1)} years away.`;
    const mood =
      standing >= 65 ? 'secure' : standing >= 50 ? 'holding' : standing >= 35 ? 'weak' : 'barely governing';
    add(
      'HOME',
      standing < 35 ? 'HIGH' : standing < 50 ? 'MEDIUM' : 'INFO',
      `The government is ${mood} — legitimacy ${standing} under a ${facts.government.toLowerCase()}. ${when}`,
    );
    // A pressure that is building but has not yet become a plot is exactly the
    // kind of thing a standing report exists to catch early.
    const pressure = coupPressure(facts);
    if (!plotting(pressure) && pressure > REGIME.coup.plotThreshold * 0.6) {
      add('HOME', 'HIGH', 'The army has stopped saying what it thinks of us.');
    }
  }

  // WHO IS ANGRY (GDD Ch.13). Only once a class is on GDD 21's ladder — a
  // class that is merely discontented is the ordinary state of every country.
  const pops = popsFor(player, now);
  const worst = angriest(pops);
  if (worst.militancy >= POPS.ladder.protest) {
    const L = POPS.ladder;
    const who = POP_LABEL[worst.cls].toLowerCase();
    const lost = strikeLoss(pops);
    const doing =
      worst.militancy >= L.insurgency
        ? `The ${who} have taken up arms.`
        : worst.militancy >= L.strike
          ? `The ${who} have stopped work.`
          : `The ${who} are in the streets.`;
    add(
      'HOME',
      worst.militancy >= L.strike ? 'HIGH' : 'MEDIUM',
      // Only the labourers can stop the revenue (`strikeLoss`), so the cost is
      // theirs even when another class is angrier.
      `${doing}${
        lost > 0
          ? ` ${worst.cls === 'LABOURERS' ? 'Their' : "The workers'"} action is costing ${pct(lost, 0).replace('+', '')} of what the state can collect.`
          : ''
      }`,
    );
  }

  const breakaways = Object.keys(pol.breakaways).length;
  if (breakaways > 0) {
    const mineBreak = Object.keys(pol.breakaways).filter(
      (id) => world.provinces.get(Number(id))?.nationId === player,
    ).length;
    if (mineBreak > 0) {
      add(
        'HOME',
        'CRITICAL',
        `${mineBreak} ${mineBreak === 1 ? 'province is' : 'provinces are'} in open separatist revolt and no longer under our control.`,
      );
    }
  }
  // Provinces at risk, sampled rather than swept: the daily scan already walks
  // them on a rotation and a briefing must not add a second full pass over a
  // nation that may hold two thousand of them.
  const atRisk = countAtRisk(player);
  if (atRisk >= T.unrestProvinces) {
    add('HOME', atRisk > 3 * T.unrestProvinces ? 'HIGH' : 'MEDIUM', `${atRisk} provinces are close to open revolt.`);
  }
  // A reparations schedule the country is living under, either way.
  for (const talks of Object.values(dip.peace)) {
    const sch = talks.schedule;
    if (!sch || (sch.payer !== player && sch.payee !== player)) continue;
    const left = sch.of - sch.paid;
    add(
      'HOME',
      sch.payer === player ? 'MEDIUM' : 'INFO',
      sch.payer === player
        ? `We owe ${name(sch.payee)} ${money(sch.each)} a quarter for another ${(left / 4).toFixed(1)} years. Missing one breaks the treaty.`
        : `${name(sch.payer)} owes us ${money(sch.each)} a quarter for another ${(left / 4).toFixed(1)} years.`,
    );
  }

  const occupied = Object.values(dip.annexations).filter((a) => a.to === player).length;
  const lost = Object.values(dip.annexations).filter((a) => a.from === player).length;
  if (occupied > 0) {
    add('HOME', 'MEDIUM', `We hold ${occupied} conquered ${occupied === 1 ? 'province' : 'provinces'}, and they resent it.`);
  }
  if (lost > 0) {
    add('HOME', 'HIGH', `${lost} of our ${lost === 1 ? 'province' : 'provinces'} ${lost === 1 ? 'remains' : 'remain'} under a foreign flag.`);
  }

  /* -- the world --------------------------------------------------------- */
  const others = Object.values(dip.wars).filter((w) => w.attacker !== player && w.defender !== player);
  if (others.length > 0) {
    // The wars that matter are the ones between the heaviest countries.
    const weighed = others
      .map((w) => ({
        w,
        weight: (getNationStat(w.attacker)?.gdp ?? 0) + (getNationStat(w.defender)?.gdp ?? 0),
      }))
      .sort((a, b) => b.weight - a.weight || a.w.attacker.localeCompare(b.w.attacker));
    add(
      'WORLD',
      'INFO',
      `${others.length} other ${others.length === 1 ? 'war is' : 'wars are'} being fought.`,
    );
    for (const { w } of weighed.slice(0, T.worldWars)) {
      const wide = w.attackerAllies.length + w.defenderAllies.length;
      add(
        'WORLD',
        'LOW',
        `${name(w.attacker)} against ${name(w.defender)} — front ${w.front >= 0 ? '+' : ''}${Math.round(w.front)}${
          wide > 0 ? `, with ${wide} other ${wide === 1 ? 'country' : 'countries'} drawn in` : ''
        }.`,
      );
    }
  }

  // What the UN is deciding that touches us.
  for (const r of useOrgStore.getState().open) {
    if (r.target !== player && r.proposer !== player) continue;
    add('WORLD', r.target === player ? 'HIGH' : 'LOW', `${r.body === 'ORG' ? r.org : r.body}: ${r.proposer === 'UN' ? 'the Secretary-General' : name(r.proposer)} has asked to ${KIND_LABEL[r.kind]} ${r.target ? name(r.target) : ''}. The vote closes in ${turnWord(Math.max(0, Math.ceil((r.closes - now) / 24)))}.`);
  }

  // GDD 8.4: the Escalation Risk Briefing — the index, and the war nearest to spreading.
  const wwpi = useWwpiStore.getState();
  if (wwpi.band !== 'NORMAL' && wwpi.reading) {
    const top = wwpi.reading.top[0];
    add(
      'WORLD',
      wwpi.band === 'ELEVATED' ? 'MEDIUM' : 'HIGH',
      `World war proximity stands at ${Math.round(wwpi.reading.index)} (${wwpi.band.toLowerCase()}).${top ? ` The war of ${name(top.war.attacker)} and ${name(top.war.defender)} is the nearest to spreading.` : ''}`,
    );
  }

  // Who took power elsewhere since the last report. A coup anywhere is worth a
  // line; an election result only where the country is big enough to move the
  // player's world.
  const changes = reg.history.filter((h) => h.at > (lastFiled ?? -1));
  for (const c of changes.slice(0, T.worldWars)) {
    if (c.id === player) continue;
    const gdp = getNationStat(c.id)?.gdp ?? 0;
    if (c.came !== 'coup' && gdp < 1e12) continue;
    add(
      'WORLD',
      c.came === 'coup' ? 'MEDIUM' : 'LOW',
      c.came === 'coup'
        ? `The army has taken power in ${name(c.id)}.`
        : c.came === 'consolidation'
          ? `The junta in ${name(c.id)} has made itself the state.`
          : `${name(c.id)} has voted its government out.`,
    );
  }

  // Who has changed their mind about us, and by how much. Directed at the
  // player: what matters is how THEY see US, because that is what decides what
  // they will do next.
  if (sinceOpinion) {
    const dip2 = useDiplomacyStore.getState();
    const moved: { id: string; delta: number }[] = [];
    const seen = new Set<string>();
    for (const key of new Set([...Object.keys(sinceOpinion), ...Object.keys(dip2.deltas)])) {
      if (!key.endsWith(`>${player}`)) continue;
      const id = key.slice(0, key.length - player.length - 1);
      if (id === player || seen.has(id)) continue;
      seen.add(id);
      const delta = (dip2.deltas[key] ?? 0) - (sinceOpinion[key] ?? 0);
      if (Math.abs(delta) >= T.opinionSwing) moved.push({ id, delta });
    }
    moved.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.id.localeCompare(b.id));
    for (const m of moved.slice(0, 3)) {
      add(
        'WORLD',
        m.delta < 0 ? 'MEDIUM' : 'INFO',
        `${name(m.id)} has ${m.delta < 0 ? 'turned against us' : 'warmed to us'} (${m.delta >= 0 ? '+' : ''}${Math.round(m.delta)}).`,
      );
    }
  }

  /* -- and what it all comes to ------------------------------------------ */
  const severity = lines.reduce<Severity>(
    (worst, l) => (RANK[l.severity] > RANK[worst] ? l.severity : worst),
    'INFO',
  );
  const lead = lines.find((l) => l.severity === severity);
  return {
    at: now,
    date: gameDate(now),
    headline: lead ? lead.text : 'Nothing of consequence to report.',
    severity,
    lines,
  };
}

/** Provinces of `id` at or above the insurgency line.
 *
 *  Off the cached nation->provinces index, and capped: a briefing is a REPORT
 *  and must never become a second full unrest sweep. China holds 2,369
 *  provinces and the daily scan already walks them on a budget; the number a
 *  reader needs is "a few" against "a great many", and the cap sits well past
 *  where that distinction stops mattering. */
function countAtRisk(id: string): number {
  const provinces = useWorldStore.getState().provinces;
  const pol = usePoliticsStore.getState();
  const ids = provincesOf(id);
  const SAMPLE = Math.min(ids.length, 400);
  let n = 0;
  for (let i = 0; i < SAMPLE; i++) {
    const p = provinces.get(ids[i]);
    if (p && isInsurgencyLevel(pol.unrestOf(p))) n++;
  }
  return n;
}
