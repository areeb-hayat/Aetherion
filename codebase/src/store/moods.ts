/** Keeps how each country feels (sim/moods), once a turn, in the save. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { TURN_DAYS } from '@/config/stockpiles';
import { POP_CLASSES } from '@/config/pops';
import { moodRests, setMoodRests, settleMood } from '@/sim/moods';
import { rawPopsFor, resetPops } from '@/sim/popsView';
import { rawLegitimacy } from '@/sim/regime';
import { useRegimeStore } from '@/store/regimeStore';
import { forgetMoods, nationPressure } from '@/store/politicsStore';
import { useWorldStore } from '@/store/worldStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWarMood } from '@/store/warMood';
import { isSovereign } from '@/sim/sovereignty';

interface State { rests: [string, number][]; turn: number; tick: (gameHours: number) => void; reset: () => void }
const round = (v: number) => Math.round(v * 100) / 100;
export const useMoods = create<State>()(persist((set, get) => ({
  rests: [], turn: -1,
  /** Every country once, on the first pass of a turn. */
  tick: (gameHours) => {
    const turn = Math.floor(gameHours / (TURN_DAYS * 24));
    if (turn === get().turn) return;
    useWarMood.getState().fade((id) => useDiplomacyStore.getState().warStanding(id).weariness);
    resetPops(); forgetMoods();
    for (const id of useWorldStore.getState().nations.keys()) {
      if (!isSovereign(id)) continue;
      const pops = rawPopsFor(id, gameHours);
      POP_CLASSES.forEach((cls, i) => settleMood('anger', `${id}:${cls}`, pops[i].militancy));
      settleMood('support', id, rawLegitimacy(useRegimeStore.getState().factsFor(id, gameHours)));
      settleMood('nation', id, nationPressure(id, gameHours));
    }
    resetPops(); forgetMoods();
    set({ turn, rests: [...moodRests()].map(([k, v]) => [k, round(v)]) });
  },
  reset: () => { useWarMood.getState().reset(); setMoodRests([]); resetPops(); forgetMoods(); set({ rests: [], turn: -1 }); },
}), {
  name: 'aetherion-moods', version: 1, storage: deferredStorage(),
  partialize: (s) => ({ rests: s.rests, turn: s.turn }),
}));
// what is felt is what is saved, to the hundredth, however it came here: a turn, a load, a new game
useMoods.subscribe((s, was) => { if (s.rests !== was.rests) setMoodRests(s.rests); });
setMoodRests(useMoods.getState().rests);
