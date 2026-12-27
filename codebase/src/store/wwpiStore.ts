/**
 * ============================================================================
 *  AETHERION — GLOBAL STABILITY MONITOR  (GDD 4.2; the state of sim/wwpi)
 * ============================================================================
 *  Holds what the index cannot derive: which band the world was in yesterday
 *  (so a crossing is one event, not one a day), how long it has held, and the
 *  campaign's peak. `tickWwpi` runs on the daily pass.
 *
 *    ELEVATED  the exits widen (dialogue.ceasefireAccepted reads the band)
 *    CRISIS    no AI starts a war; opposed great powers open a back-channel
 *    EMERGENCY the Global Crisis Summit: the game pauses, every exit is at its
 *              widest, and the heaviest wars between two AI states are brought
 *              to the table (GDD 4.2's forced meeting). That once looked
 *              unsafe — a reloaded save priced the world 0.003% off the live
 *              one — but the talks were innocent: see WAR_MODEL "The brakes bind".
 */
import { seenNuclear } from '@/sim/nuclearChannel';
import { useOrgStore } from '@/store/orgStore';
import { pairKey } from '@/sim/diplomacy';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { BRAKES, type Band } from '@/config/wwpi';
import { bandRank, read, type Reading, type WwpiView } from '@/sim/wwpi';
import { publishWwpi } from '@/sim/wwpiChannel';
import { occupiedBy } from '@/sim/controlChannel';
import { pactPartnersOf } from '@/sim/diplomacy';
import { forcesOf, powerRanking } from '@/sim/military';
import { SUPERPOWERS } from '@/config/wwpi';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { yearsElapsed } from '@/sim/growth';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

let sp: { day: number; set: Set<string>; nuc: Set<string> } | null = null;
/** Great powers and nuclear states, re-ranked monthly: the ranking is dear and
 *  the world's order does not change by the day. */
function powers(day: number) {
  if (sp && day - sp.day < 30 && day >= sp.day) return sp;
  const rank = powerRanking(yearsElapsed(day * 24));
  sp = {
    day,
    set: new Set(rank.slice(0, SUPERPOWERS).map((r) => r.id)),
    nuc: new Set(rank.filter((r) => forcesOf(r.id).warheads > 0 && seenNuclear.open(r.id)).map((r) => r.id)),
  };
  return sp;
}

export function viewNow(day: number): WwpiView {
  const p = powers(day);
  return {
    superpowers: p.set,
    nuclear: p.nuc,
    pactMates: pactPartnersOf,
    occupied: (a, b) => occupiedBy(a, b).length,
    nuclearUse: false,
  };
}

interface WwpiState {
  band: Band;
  since: number; // day the band was entered
  peak: number;
  summits: number;
  reading: Reading | null;
  tickWwpi: (gameHours: number) => void;
  reset: () => void;
}

const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function notify(severity: Severity, headline: string, detail: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'GLOBAL',
    severity,
    headline,
    detail,
  });
}

export const useWwpiStore = create<WwpiState>()(
  persist(
    (set, get) => ({
      band: 'NORMAL',
      since: 0,
      peak: 0,
      summits: 0,
      reading: null,
      tickWwpi: (gameHours) => {
        const day = Math.floor(gameHours / 24);
        const d = useDiplomacyStore.getState();
        const wars = Object.values(d.wars);
        const r = read(wars, viewNow(day));
        const s = get();
        // A band is called off only after it has held a week: a war flickering
        // across a threshold must not fire the summit every other day.
        let band = r.band;
        if (bandRank(band) < bandRank(s.band) && day - s.since < BRAKES.holdDays) band = s.band;
        publishWwpi(r.index, band);
        const peak = Math.max(s.peak, r.index);
        // CRISIS back-channel: the great powers on opposite sides of a war talk.
        if ((band === 'CRISIS' || band === 'EMERGENCY') && day % 30 === 0) {
          const p = viewNow(day).superpowers;
          for (const w of wars)
            for (const a of [w.attacker, ...w.attackerAllies].filter((n) => p.has(n)))
              for (const b of [w.defender, ...w.defenderAllies].filter((n) => p.has(n))) {
                d.applyDelta(a, b, BRAKES.backChannelOpinion);
                d.applyDelta(b, a, BRAKES.backChannelOpinion);
              }
        }
        if (band === s.band) {
          set({ reading: r, peak });
          return;
        }
        const up = bandRank(band) > bandRank(s.band);
        set({ band, since: day, reading: r, peak, summits: s.summits + (up && band === 'EMERGENCY' ? 1 : 0) });
        const top = r.top[0];
        const where = top ? `${name(top.war.attacker)} and ${name(top.war.defender)}` : 'the world';
        const n = Math.round(r.index);
        if (!up) {
          if (band === 'NORMAL') notify('MEDIUM', 'The world steps back from the brink', `The proximity index is down to ${n}. The emergency measures are lifted.`);
          return;
        }
        if (band === 'ELEVATED')
          notify('MEDIUM', `World war proximity is ${n}: elevated caution`, `The war of ${where} is the heaviest. Governments are looking for exits; neutral mediators are stirring.`);
        else if (band === 'CRISIS') {
          notify('HIGH', `World war proximity is ${n}: crisis`, `No government will start a new war while this lasts. The great powers have opened back-channels. Heaviest: ${where}.`);
        } else {
          notify('CRITICAL', `World war proximity has reached ${n}`, `A Global Crisis Summit has been called. ${where} is the war nearest to spreading.`);
          // The summit is the Security Council in emergency session: a ceasefire
          // demand for the war nearest to spreading — which a belligerent on the
          // Council can veto.
          if (top) useOrgStore.getState().tableCeasefire(pairKey(top.war.attacker, top.war.defender));
          // Everyone at the table: the heaviest wars the player is not fighting
          // open talks. (The player's own are offered through the Summit panel.)
          const me = playerActor();
          for (const t of r.top) {
            const pk = pairKey(t.war.attacker, t.war.defender);
            const w = useDiplomacyStore.getState().wars[pk];
            if (!w || useDiplomacyStore.getState().peace[pk] || (me && (w.attacker === me || w.defender === me))) continue;
            useDiplomacyStore.getState().openContact(pk, w.attacker, gameHours);
          }
        }
      },
      reset: () => {
        publishWwpi(0, 'NORMAL');
        sp = null;
        set({ band: 'NORMAL', since: 0, peak: 0, summits: 0, reading: null });
      },
    }),
    {
      name: 'aetherion-wwpi',
      version: 1,
      storage: deferredStorage(),
      partialize: (s) => ({ band: s.band, since: s.since, peak: s.peak, summits: s.summits }),
      onRehydrateStorage: () => (st) => st && publishWwpi(0, st.band),
    },
  ),
);
